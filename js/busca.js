// patrimonio-sc — Busca de bens (regra 3.1.1)
// Busca nos 4 últimos dígitos com prioridade: começo > meio > fim

let _bensCached = [];
let _fotosCached = [];
let _locaisCached = [];
let _setoresCached = [];
let _gruposCached = [];
let _subgruposCached = [];
let _timeoutBusca = null;
let _lancPendBens = new Set(); // bens com algum lançamento pendente no Wareline
let _eventosBem = {};          // bem_id → [[tipo, dia], ...] (filtro de movimentação e data)
let _cadastradoEm = {};        // bem_id → quando foi incorporado (ms), para "Mais recentes"
let _buscaMovs = [];           // tipos de movimentação marcados no filtro

async function carregarCacheBusca() {
  _bensCached      = ((await cacheLer('bens')) || []).filter(b => b.status !== 'RASCUNHO'); // rascunho só na tela Rascunhos
  _fotosCached     = (await cacheLer('fotos'))     || [];
  _locaisCached    = (await cacheLer('locais'))    || [];
  _setoresCached   = (await cacheLer('setores'))   || [];
  _gruposCached    = (await cacheLer('grupos'))    || [];
  _subgruposCached = (await cacheLer('subgrupos')) || [];
  _lancPendBens = new Set((await lancPendentes()).map(x => x.bem.id));
  const movs = (await cacheLer('movimentacoes')) || [];
  _eventosBem = _eventosDosBens(_bensCached, movs);
  const quando = v => { const n = v ? new Date(v).getTime() : 0; return isNaN(n) ? 0 : n; };
  _cadastradoEm = {};
  movs.forEach(m => { if (m.tipo === 'INCORPORACAO') _cadastradoEm[m.bem_id] = Math.max(_cadastradoEm[m.bem_id] || 0, quando(m.criado_em)); });
  _bensCached.forEach(b => { if (!_cadastradoEm[b.id]) _cadastradoEm[b.id] = quando(b.criado_em); });
  _mostrarOrdemBusca();
  _popularFiltros();
  const campo = document.getElementById('campo-busca');
  if (campo) _executarBusca(campo.value);
}

function _popularFiltros() {
  const selSetor = document.getElementById('filtro-setor');
  const selGrupo = document.getElementById('filtro-grupo');
  if (selSetor && _setoresCached.length) {
    const atual = selSetor.value;
    selSetor.innerHTML = '<option value="">Todos os setores</option>' +
      _setoresCached.slice()
        .sort((a, b) => normalizar(a.nome).localeCompare(normalizar(b.nome)))
        .map(s => `<option value="${escHTML(s.id)}" ${s.id === atual ? 'selected' : ''}>${escHTML(s.nome)}${_inativo(s) ? ' (desativado)' : ''}</option>`)
        .join('');
  }
  _popularLocaisBusca();
  if (selGrupo && _gruposCached.length) {
    const atual = selGrupo.value;
    selGrupo.innerHTML = '<option value="">Todos os grupos</option>' +
      _gruposCached.slice()
        .sort((a, b) => normalizar(a.nome).localeCompare(normalizar(b.nome)))
        .map(g => `<option value="${escHTML(g.id)}" ${g.id === atual ? 'selected' : ''}>${escHTML(g.nome)}${_inativo(g) ? ' (desativado)' : ''}</option>`)
        .join('');
  }
}

// Locais do setor escolhido; sem setor, mostra todos com o nome do setor ao lado
function _popularLocaisBusca() {
  const sel = document.getElementById('filtro-local');
  if (!sel) return;
  const setor = document.getElementById('filtro-setor')?.value || '', atual = sel.value;
  const nomeSetor = Object.fromEntries(_setoresCached.map(s => [s.id, s.nome]));
  sel.innerHTML = '<option value="">Todos os locais</option>' +
    _locaisCached.filter(l => !setor || l.setor_id === setor)
      .map(l => ({ l, n: l.nome + (!setor && nomeSetor[l.setor_id] ? ` (${nomeSetor[l.setor_id]})` : '') + (_inativo(l) ? ' (desativado)' : '') }))
      .sort((a, b) => normalizar(a.n).localeCompare(normalizar(b.n)))
      .map(({ l, n }) => `<option value="${escHTML(l.id)}" ${l.id === atual ? 'selected' : ''}>${escHTML(n)}</option>`)
      .join('');
}
function mudarSetorBusca() { _popularLocaisBusca(); aplicarFiltros(); }
// Escolher o local já marca o setor dele
function mudarLocalBusca() {
  const l = _locaisCached.find(x => x.id === document.getElementById('filtro-local').value);
  const selSetor = document.getElementById('filtro-setor');
  if (l && l.setor_id && !selSetor.value) { selSetor.value = l.setor_id; _popularLocaisBusca(); }
  aplicarFiltros();
}

function _inativo(i) { return i.ativo === false || String(i.ativo).toUpperCase() === 'FALSE'; }

// Ordem da lista: mais recentes primeiro ou alfabética (fica guardada no aparelho)
const _buscaRecentes = () => localStorage.getItem('busca_ordem') !== 'az';
function _mostrarOrdemBusca() { _setText('busca-ordem', _buscaRecentes() ? 'Mais recentes primeiro' : 'Ordem de A a Z'); }
function trocarOrdemBusca() {
  localStorage.setItem('busca_ordem', _buscaRecentes() ? 'az' : 'recentes');
  _mostrarOrdemBusca();
  _executarBusca(document.getElementById('campo-busca')?.value || '');
}

function buscar(texto) {
  clearTimeout(_timeoutBusca);
  _timeoutBusca = setTimeout(() => _executarBusca(texto), 120);
}

// Lista de bens conforme o texto e todos os filtros da tela (usada na busca e no "Ver mais")
function _resultadosBusca(texto) {
  const filtroStatus = document.getElementById('filtro-status')?.value || '';
  const filtroSetor  = document.getElementById('filtro-setor')?.value  || '';
  const filtroLocal  = document.getElementById('filtro-local')?.value  || '';
  const filtroGrupo  = document.getElementById('filtro-grupo')?.value  || '';
  const filtroEstado = document.getElementById('filtro-estado')?.value || '';
  const filtroWare   = document.getElementById('filtro-wareline')?.checked || false;
  const filtroOrigem = document.getElementById('filtro-origem')?.value || '';
  const filtroSemNum = document.getElementById('filtro-sem-num')?.checked || false;

  const [de, ate] = _buscaPeriodo();
  const comMov = !!(_buscaMovs.length || de || ate);

  const nFiltros = [filtroSetor, filtroLocal, filtroGrupo, filtroEstado, filtroWare, filtroOrigem, filtroSemNum, comMov].filter(Boolean).length;
  document.getElementById('filtros-ativos')?.classList.toggle('oculto', !nFiltros);

  // Busca por número (digitado ou escaneado) acha o bem em qualquer situação, até desincorporado
  const porNumero = /^\d+$/.test(texto);
  let resultados = filtrarBens(_bensCached, { filtroStatus: porNumero ? '' : filtroStatus, filtroSetor, filtroLocal, filtroGrupo, filtroEstado, filtroWare, filtroOrigem, filtroSemNum });
  const achados = {}; // movimentações de cada bem que atendem ao filtro
  if (comMov) {
    const juntas = _buscaMovs.length > 1 && !!document.getElementById('filtro-juntas')?.checked;
    resultados = resultados.filter(b => (achados[b.id] = _eventosNoFiltro(_eventosBem[b.id], _buscaMovs, juntas, de, ate)));
  }
  const ultimo = b => achados[b.id][achados[b.id].length - 1][1];
  resultados = texto ? ordenarPorBusca(resultados, texto)
    : resultados.slice().sort((a, b) => (comMov ? ultimo(b).localeCompare(ultimo(a)) : _buscaRecentes() ? _cadastradoEm[b.id] - _cadastradoEm[a.id] : 0)
      || normalizar(a.descricao).localeCompare(normalizar(b.descricao)));
  return { resultados, achados, resumo: comMov ? _buscaResumoMov(de, ate) : '' };
}

function _executarBusca(texto) {
  texto = texto.trim();
  const container = document.getElementById('resultados-busca');
  if (!container) return;
  const { resultados, achados, resumo } = _resultadosBusca(texto);

  const cont = document.getElementById('busca-contagem');
  if (cont) cont.textContent = (resultados.length === 1 ? '1 bem' : `${resultados.length} bens`) + _buscaPorSituacao(resultados) + (resumo ? ' · ' + resumo : '');

  document.getElementById('busca-exportar')?.classList.toggle('oculto', !resultados.length);

  if (resultados.length === 0) {
    container.innerHTML = `<p class="texto-suave texto-centro" style="padding:32px 0">${texto ? 'Nenhum patrimônio encontrado' : 'Nenhum bem nesta lista'}</p>`;
    return;
  }

  const primeiros20 = resultados.slice(0, 20);
  container.innerHTML = primeiros20.map(b => cardBemHTML(b, texto, achados[b.id])).join('');

  if (resultados.length > 20) {
    container.insertAdjacentHTML('beforeend',
      `<button class="btn-secundario w100 btn-carregar-mais" onclick="carregarMaisResultados('${encodeURIComponent(texto)}', 20)">
        Ver mais ${resultados.length - 20} resultados
      </button>`
    );
  }
}

// Com setor ou local escolhido, diz quantos são de cada situação (desincorporado e retirado não estão mais lá)
function _buscaPorSituacao(bens) {
  const v = id => document.getElementById(id)?.value;
  if (!v('filtro-setor') && !v('filtro-local')) return '';
  const q = [['ATIVO', 'ativo'], ['FORA DO HOSPITAL', 'retirado'], ['BAIXADO', 'desincorporado']]
    .map(([st, n]) => [bens.filter(b => (b.status || 'ATIVO') === st).length, n]).filter(x => x[0]);
  return q.length > 1 ? ' (' + q.map(([k, n]) => `${k} ${n}${k > 1 ? 's' : ''}`).join(', ') + ')' : '';
}

// ── PDF ou Excel da lista que está na tela ─────────────────────
function abrirExportarBusca() {
  const { resultados } = _resultadosBusca(document.getElementById('campo-busca').value.trim());
  if (!resultados.length) return;
  abrirModal(`${cabModal('Gerar arquivo da lista', 'documento', 'verde', resultados.length === 1 ? '1 bem' : resultados.length + ' bens')}
    <p class="texto-suave" style="margin-bottom:12px">${escHTML(_buscaFiltrosTexto() || 'Todos os bens, sem filtro')}</p>
    <div class="exp-botoes">
      <button class="btn-primario inv-btn" onclick="exportarBusca('pdf')">${ic('documento')} PDF</button>
      <button class="btn-secundario inv-btn" onclick="exportarBusca('xlsx')">${ic('grafico')} Excel</button>
    </div>`);
}

async function exportarBusca(tipo) {
  const { resultados } = _resultadosBusca(document.getElementById('campo-busca').value.trim());
  const setor = document.getElementById('filtro-setor').value, local = document.getElementById('filtro-local').value;
  exportarRelatorio(_relBens(await _relBase(), { bens: resultados, agrupar: setor || local ? 'local' : 'setor', sub: _buscaFiltrosTexto() }), tipo);
}

// Filtros da tela por extenso, para o cabeçalho do arquivo
function _buscaFiltrosTexto() {
  const texto = document.getElementById('campo-busca').value.trim();
  const op = id => { const s = document.getElementById(id); return s?.value ? s.selectedOptions[0].textContent : ''; };
  const marcado = id => document.getElementById(id)?.checked;
  const st = /^\d+$/.test(texto) ? '' : document.getElementById('filtro-status').value;
  const rot = (r, v) => v && `${r}: ${v}`;
  return [rot('Setor', op('filtro-setor')), rot('Local', op('filtro-local')), rot('Grupo', op('filtro-grupo')), rot('Estado', op('filtro-estado')),
    rot('Origem', op('filtro-origem')), rot('Situação', st && REL_STATUS_NOME[st]), _buscaResumoMov(..._buscaPeriodo()),
    marcado('filtro-wareline') && 'Lançamentos pendentes', marcado('filtro-sem-num') && SEM_NUM, rot('Busca', texto)].filter(Boolean).join(' · ');
}

// ── Filtro de movimentação e data ──────────────────────────────
const _MOV_COM_DATA = ['INCORPORACAO', 'BAIXA', 'RETIRADA', 'RETORNO', 'TRANSFERENCIA'];

// Mesma regra da planilha: do mais antigo ao mais novo; desincorporação estornada não conta;
// bem sem registro de incorporação usa a data do cadastro
function _eventosDosBens(bens, movs) {
  const ms = v => { const n = v ? new Date(v).getTime() : 0; return isNaN(n) ? 0 : n; };
  const ev = {};
  movs.filter(m => m.bem_id && (m.tipo === 'ESTORNO_BAIXA' || _MOV_COM_DATA.includes(m.tipo)))
    .map(m => ({ m, q: ms(m.criado_em || m.data_hora) })).sort((a, b) => a.q - b.q)
    .forEach(({ m }) => {
      const l = ev[m.bem_id] = ev[m.bem_id] || [];
      if (m.tipo === 'ESTORNO_BAIXA') {
        const i = l.map(x => x[0]).lastIndexOf('BAIXA');
        if (i >= 0) l.splice(i, 1);
        return;
      }
      const dia = diaLocal(m.data_hora || m.criado_em || '');
      if (dia) l.push([m.tipo, dia]);
    });
  bens.forEach(b => {
    const l = ev[b.id] = ev[b.id] || [], dia = diaLocal(b.criado_em || '');
    if (b.status !== 'RASCUNHO' && dia && !l.some(x => x[0] === 'INCORPORACAO')) l.unshift(['INCORPORACAO', dia]);
    l.sort((x, y) => x[1].localeCompare(y[1]));
  });
  return ev;
}

function _eventosNoFiltro(evs, tipos, todosOsTipos, de, ate) {
  const r = (evs || []).filter(([t, d]) => (!tipos.length || tipos.includes(t)) && (!de || d >= de) && (!ate || d <= ate));
  return !r.length || (todosOsTipos && tipos.some(t => !r.some(x => x[0] === t))) ? null : r;
}

// Período escolhido: [de, até] em AAAA-MM-DD ('' = sem limite)
function _buscaPeriodo() {
  const v = id => document.getElementById(id)?.value || '';
  const de = v('filtro-de'), ate = v('filtro-ate'), h = new Date(), a = h.getFullYear(), m = h.getMonth();
  switch (v('filtro-periodo')) {
    case 'dia': return [de, de];
    case 'periodo': return de && ate && de > ate ? [ate, de] : [de, ate];
    case 'hoje': return [diaLocal(), diaLocal()];
    case '7': return [diaMais(-6), diaLocal()];
    case 'mes': return [diaLocal(new Date(a, m, 1)), diaLocal(new Date(a, m + 1, 0))];
    case 'mesp': return [diaLocal(new Date(a, m - 1, 1)), diaLocal(new Date(a, m, 0))];
    case 'ano': return [`${a}-01-01`, `${a}-12-31`];
    default: return ['', ''];
  }
}

function _buscaResumoMov(de, ate) {
  const juntas = document.getElementById('filtro-juntas')?.checked;
  const tipos = _buscaMovs.map(t => _TIPO_MOV[t]).join(juntas ? ' e ' : ' ou ');
  const data = de && de === ate ? diaBR(de) : de && ate ? `${diaBR(de)} a ${diaBR(ate)}` : de ? `desde ${diaBR(de)}` : ate ? `até ${diaBR(ate)}` : '';
  return [tipos, data].filter(Boolean).join(' · ');
}

function _mostrarFiltroMov() {
  document.querySelectorAll('#chips-movs [data-mov]').forEach(b => b.classList.toggle('ativo', _buscaMovs.includes(b.dataset.mov)));
  document.getElementById('filtro-juntas-l')?.classList.toggle('oculto', _buscaMovs.length < 2);
  const p = document.getElementById('filtro-periodo')?.value;
  document.getElementById('filtro-datas')?.classList.toggle('oculto', p !== 'dia' && p !== 'periodo');
  document.getElementById('filtro-ate-l')?.classList.toggle('oculto', p === 'dia');
  const r = document.getElementById('filtro-de-r');
  if (r) r.textContent = p === 'dia' ? 'Dia' : 'De';
}

// Marcar uma movimentação mostra os bens de todas as situações
function toggleBuscaMov(btn) {
  const t = btn.dataset.mov;
  if (_buscaMovs.includes(t)) _buscaMovs = _buscaMovs.filter(x => x !== t);
  else { _buscaMovs.push(t); _marcarStatusBusca(''); }
  _mostrarFiltroMov();
  aplicarFiltros();
}

function mudarPeriodoBusca() { _mostrarFiltroMov(); aplicarFiltros(); }

function limparFiltrosBusca() {
  ['filtro-setor', 'filtro-local', 'filtro-grupo', 'filtro-estado', 'filtro-origem', 'filtro-periodo', 'filtro-de', 'filtro-ate'].forEach(id => {
    const el = document.getElementById(id); if (el) el.value = '';
  });
  ['filtro-wareline', 'filtro-sem-num', 'filtro-juntas'].forEach(id => { const el = document.getElementById(id); if (el) el.checked = false; });
  _buscaMovs = [];
  _marcarStatusBusca('');
  _popularLocaisBusca();
  _mostrarFiltroMov();
  aplicarFiltros();
}

function filtrarBens(bens, { filtroStatus, filtroSetor, filtroLocal, filtroGrupo, filtroEstado, filtroWare, filtroOrigem, filtroSemNum }) {
  return bens.filter(b => {
    if (filtroStatus && b.status !== filtroStatus) return false;
    if (filtroSetor  && b.setor_id !== filtroSetor) return false;
    if (filtroLocal  && b.local_id !== filtroLocal) return false;
    if (filtroGrupo  && b.grupo_id !== filtroGrupo) return false;
    if (filtroEstado && b.estado_conservacao !== filtroEstado) return false;
    if (filtroOrigem && (b.aquisicao || 'SEM') !== filtroOrigem) return false;
    if (filtroSemNum && numPat(b.patrimonio)) return false;
    if (filtroWare   && !_lancPendBens.has(b.id)) return false;
    return true;
  });
}

function ordenarPorBusca(bens, texto) {
  texto = normalizar(texto);
  const soDigitos = /^\d+$/.test(texto);

  // Regra 3.1.1: se só zeros ou duplo zero sem mais nada, não mostrar
  if (texto === '0' || texto === '00') return [];

  if (soDigitos && _buscarEm().bem) {
    const comecaComDuplo0 = texto.startsWith('00');

    if (comecaComDuplo0) {
      // Texto começa com 00: buscar pelo início do número completo de 6 dígitos
      // A partir do 3º dígito
      if (texto.length < 3) return [];
      return bens
        .filter(b => numPat(b.patrimonio).startsWith(texto) || (b.patrimonio_alternativo && numPat(b.patrimonio_alternativo).startsWith(texto)))
        .sort((a, b) => Number(a.patrimonio) - Number(b.patrimonio));
    }

    // Buscar nos 4 últimos dígitos
    const grupos = { comeco: [], meio: [], fim: [] };
    for (const b of bens) {
      const p  = String(b.patrimonio || '').padStart(6, '0');
      const pa = String(b.patrimonio_alternativo || '').padStart(6, '0');
      const ult4p  = p.slice(-4);
      const ult4pa = pa.slice(-4);

      const posP  = _classificarDigitos(ult4p, texto);
      const posPa = _classificarDigitos(ult4pa, texto);
      const melhor = _melhorPosicao(posP, posPa);
      if (melhor) grupos[melhor].push(b);
    }

    return [
      ...grupos.comeco.sort((a, b) => Number(a.patrimonio) - Number(b.patrimonio)),
      ...grupos.meio  .sort((a, b) => Number(a.patrimonio) - Number(b.patrimonio)),
      ...grupos.fim   .sort((a, b) => Number(a.patrimonio) - Number(b.patrimonio)),
    ];
  }

  // Busca por texto — só nos campos marcados em "Buscar em"
  const palavras = texto.split(/\s+/);
  const em = _buscarEm();
  return bens
    .filter(b => {
      const partes = [];
      if (em.bem) partes.push(b.patrimonio, b.patrimonio_alternativo, b.descricao, b.marca, b.modelo, b.numero_serie);
      if (em.grupo) partes.push(_gruposCached.find(g => g.id === b.grupo_id)?.nome);
      if (em.subgrupo) partes.push(_subgruposCached.find(s => s.id === b.subgrupo_id)?.nome);
      if (em.setor) partes.push(_setoresCached.find(s => s.id === b.setor_id)?.nome);
      if (em.local) partes.push(_locaisCached.find(l => l.id === b.local_id)?.nome);
      const haystack = normalizar(partes.join(' '));
      return palavras.every(p => haystack.includes(p));
    })
    .sort((a, b) => normalizar(a.descricao).localeCompare(normalizar(b.descricao)));
}

function _classificarDigitos(ult4, texto) {
  if (!ult4 || !texto) return null;
  if (ult4 === texto.padStart(4, '0')) return 'comeco'; // exato
  if (ult4.startsWith(texto)) return 'comeco';
  if (ult4.includes(texto) && !ult4.startsWith(texto) && !ult4.endsWith(texto)) return 'meio';
  if (ult4.endsWith(texto)) return 'fim';
  if (ult4.includes(texto)) return 'meio';
  return null;
}

const _prioridade = { comeco: 0, meio: 1, fim: 2 };
function _melhorPosicao(a, b) {
  if (!a && !b) return null;
  if (!a) return b;
  if (!b) return a;
  return _prioridade[a] <= _prioridade[b] ? a : b;
}

function normalizar(str) {
  return String(str || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// ── HTML DO CARD DE BEM ───────────────────────────────────────

function cardBemHTML(bem, textoBusca, movs) {
  const foto = _fotoParaBem(bem.id);
  const local = _nomeLocal(bem.local_id, bem.setor_id);
  const numFormatado = bem.patrimonio ? destacar(String(bem.patrimonio), textoBusca) : SEM_NUM;
  const alt = bem.patrimonio_alternativo && /^\d+$/.test(textoBusca || '') && String(bem.patrimonio_alternativo).includes(textoBusca)
    ? ` <span class="item-bem-alt">alt. ${destacar(String(bem.patrimonio_alternativo), textoBusca)}</span>` : '';
  const st = bem.status || 'ATIVO';
  const pill = { 'ATIVO': ['Ativo', 'pill-ok'], 'FORA DO HOSPITAL': ['Retirado', 'pill-aviso'],
    'RASCUNHO': ['Rascunho', ''], 'BAIXADO': ['Baixado', 'pill-erro'] }[st] || [st, ''];
  const estado = bem.estado_conservacao
    ? `<span class="ponto-estado chip-${escHTML(bem.estado_conservacao)}" title="${escHTML(bem.estado_conservacao)}"></span>` : '';

  return `
  <button class="item-bem${st === 'BAIXADO' ? ' item-bem-baixado' : st === 'FORA DO HOSPITAL' ? ' item-bem-retirado' : ''}" data-bem="${bem.id}" onclick="abrirBem('${bem.id}')">
    ${foto
      ? `<img class="item-bem-foto" src="${escHTML(foto)}" alt="" loading="lazy" onerror="this.outerHTML='<span class=&quot;item-bem-foto item-bem-sem-foto&quot;>📦</span>'">`
      : `<span class="item-bem-foto item-bem-sem-foto">📦</span>`}
    <span class="item-bem-info">
      <span class="item-bem-desc">${escHTML(bem.descricao || 'Sem descrição')}</span>
      <span class="item-bem-linha">${estado}<b class="item-bem-num">${numFormatado}</b>${alt}<span>·</span><span class="item-bem-local">${escHTML(local || 'sem local')}</span></span>
      ${movs ? `<span class="item-bem-mov">${movs.map(([t, d]) => `${_TIPO_MOV[t]} ${diaBR(d)}`).join(' · ')}</span>` : ''}
    </span>
    <span class="pill ${pill[1]}">${escHTML(pill[0])}</span>
  </button>`;
}

// ── MENU DO BEM (segurar o dedo, ou botão direito no computador) ──

async function abrirMenuBem(bemId) {
  const bem = ((await cacheLer('bens')) || []).find(b => b.id === bemId);
  if (!bem) return;
  const st = bem.status || 'ATIVO';
  const item = (icone, cor, rotulo, fn) => `
    <button class="menu-bem-item" onclick="fecharModal();${fn}('${bem.id}')"><span class="ficha-linha-ic ${cor}">${ic(icone)}</span><span>${rotulo}</span></button>`;
  const copia = item('documento', 'c-verde', 'Fazer cópia', 'copiarBem');
  const acoes = st === 'RASCUNHO' ? item('check', 'c-verde', 'Completar cadastro', 'completarRascunhoServidor')
    : st === 'BAIXADO' ? copia + item('termo', 'c-vermelho', 'Ver termo', 'termoDaBaixa')
    : st === 'FORA DO HOSPITAL' ? copia + item('desfazer', 'c-laranja', 'Registrar retorno', 'registrarRetorno') + item('termo', 'c-azul', 'Ver termo', 'termoDoBem')
    : copia + item('lapis', 'c-azul', 'Editar', 'editarBem') + item('transferir', 'c-roxo', 'Transferir', 'iniciarTransferencia')
      + item('caminhao', 'c-laranja', 'Retirar para manutenção', 'iniciarRetirada') + item('camera', 'c-verde', 'Adicionar foto', 'anexarFotoBem')
      + item('etiqueta', 'c-azul', 'Etiqueta', 'iniciarEtiquetas') + item('lixeira', 'c-vermelho', 'Desincorporar', 'iniciarDesincorporacao');
  document.activeElement?.blur?.();
  abrirModal(`
    <div class="menu-bem-cab">
      <div><span class="texto-suave">${bem.patrimonio ? 'Patrimônio ' + escHTML(bem.patrimonio) : SEM_NUM}</span><h3>${escHTML(bem.descricao || 'Sem descrição')}</h3></div>
      <button onclick="fecharModal()" class="btn-quadrado" title="Fechar">${ic('fechar')}</button>
    </div>
    <div class="menu-bem-lista">${acoes}</div>`);
}

(() => {
  let timer = null, x = 0, y = 0, segurou = false, toque = false;
  const cartao = e => e.target.closest?.('#resultados-busca .item-bem[data-bem]');
  const cancelar = () => { clearTimeout(timer); timer = null; };
  const abrir = c => {
    cancelar();
    if (toque) { if (segurou) return; segurou = true; try { navigator.vibrate?.(30); } catch (e) {} }
    abrirMenuBem(c.dataset.bem);
  };
  document.addEventListener('pointerdown', e => {
    cancelar(); segurou = false; toque = e.pointerType !== 'mouse';
    const c = cartao(e);
    if (!c || !toque || !e.isPrimary) return;
    x = e.clientX; y = e.clientY;
    timer = setTimeout(() => abrir(c), 500);
  });
  document.addEventListener('pointermove', e => { if (timer && Math.hypot(e.clientX - x, e.clientY - y) > 10) cancelar(); });
  document.addEventListener('pointerup', cancelar);
  document.addEventListener('pointercancel', cancelar); // rolou a lista
  document.addEventListener('contextmenu', e => {
    const c = cartao(e);
    if (c) { e.preventDefault(); abrir(c); }
    else if (segurou) e.preventDefault();
  });
  // Ao soltar o dedo depois de segurar, não abre a ficha nem fecha o menu
  document.addEventListener('click', e => { if (segurou && e.detail) { segurou = false; e.preventDefault(); e.stopPropagation(); } }, true);
})();

function _marcarStatusBusca(st) {
  document.querySelectorAll('#chips-status .chip-st').forEach(b => b.classList.toggle('ativo', b.dataset.st === st));
  document.getElementById('filtro-status').value = st;
}
function escolherStatusBusca(btn) { _marcarStatusBusca(btn.dataset.st); aplicarFiltros(); }

function destacar(texto, busca) {
  if (!busca || !/^\d+$/.test(busca)) return escHTML(texto);
  const idx = texto.indexOf(busca);
  if (idx === -1) return escHTML(texto);
  return escHTML(texto.slice(0, idx))
    + `<mark class="destaque">${escHTML(busca)}</mark>`
    + escHTML(texto.slice(idx + busca.length));
}

function chipStatus(status) {
  const mapa = {
    'ATIVO': '✓', 'RASCUNHO': 'Rascunho',
    'FORA DO HOSPITAL': 'Fora', 'BAIXADO': 'Baixado',
  };
  return mapa[status] || status;
}

// Primeira foto do bem (a editada, se houver), como imagem de miniatura do Drive
function _fotoParaBem(bemId) {
  const f = _fotosCached.filter(f => f.bem_id === bemId && (f.link_editada || f.link_original))
    .sort((a, b) => (+a.ordem || 0) - (+b.ordem || 0))[0];
  return f ? linkImagemDrive(f.link_editada || f.link_original, 400) : null;
}

function _nomeLocal(localId, setorId) {
  const local  = _locaisCached.find(l => l.id === localId);
  const setor  = _setoresCached.find(s => s.id === setorId);
  if (local && setor) return `${setor.nome} · ${local.nome}`;
  if (local) return local.nome;
  if (setor) return setor.nome;
  return '';
}

// Número de patrimônio sempre com 6 dígitos (1792 → 001792)
function numPat(v) {
  const s = String(v ?? '').trim();
  return /^\d{1,6}$/.test(s) ? s.padStart(6, '0') : s;
}
// Bem sem número: mostra o aviso no lugar do número
const SEM_NUM = 'Sem Nº de Patrimônio';
function numOuSem(v) { return numPat(v) || SEM_NUM; }
function mesmoPat(b, num) {
  const n = numPat(num);
  return !!n && (numPat(b.patrimonio) === n || numPat(b.patrimonio_alternativo) === n);
}

function escHTML(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// Reaplicar filtros sem nova busca (mudança de filtro)
function aplicarFiltros() {
  const campo = document.getElementById('campo-busca');
  if (campo) buscar(campo.value);
}

function carregarMaisResultados(textoEnc, offset) {
  const texto = decodeURIComponent(textoEnc);
  const { resultados, achados } = _resultadosBusca(texto);
  const container = document.getElementById('resultados-busca');
  if (!container) return;
  const proximo = resultados.slice(offset, offset + 20);
  const ultimo = container.querySelector('.btn-carregar-mais');
  if (ultimo) ultimo.remove();
  proximo.forEach(b => container.insertAdjacentHTML('beforeend', cardBemHTML(b, texto, achados[b.id])));
  if (resultados.length > offset + 20) {
    container.insertAdjacentHTML('beforeend',
      `<button class="btn-secundario w100 btn-carregar-mais" onclick="carregarMaisResultados('${encodeURIComponent(texto)}', ${offset + 20})">
        Ver mais ${resultados.length - offset - 20} resultados
      </button>`);
  }
}

function toggleFiltrosAvancados() {
  const el = document.getElementById('filtros-avancados');
  if (el) el.classList.toggle('oculto');
}

function abrirCameraParaBusca() {
  abrirCamera({ modo: 'busca', onLeitura: (num) => {
    const campo = document.getElementById('campo-busca');
    if (campo) { campo.value = num; buscar(num); }
    fecharCamera();
  }});
}

// ── "Buscar em": escolher onde o texto é procurado ──────────────

const _BUSCAR_EM = [['bem', 'Bem'], ['grupo', 'Grupo'], ['subgrupo', 'Subgrupo'], ['setor', 'Setor'], ['local', 'Local']];

function _buscarEm() {
  let v = null;
  try { v = JSON.parse(localStorage.getItem('busca_em') || 'null'); } catch {}
  if (!v || !Object.values(v).some(Boolean)) v = { bem: true, grupo: true, subgrupo: true, setor: true, local: true };
  return v;
}

function renderChipsBuscarEm() {
  const el = document.getElementById('chips-buscar-em');
  if (!el) return;
  const em = _buscarEm();
  const todos = _BUSCAR_EM.every(([k]) => em[k]);
  el.innerHTML = `<span class="chips-rotulo">Buscar em:</span>` +
    `<button class="chip-buscar ${todos ? 'ativo' : ''}" onclick="toggleBuscarEm('todos')">Tudo</button>` +
    _BUSCAR_EM.map(([k, n]) => `<button class="chip-buscar ${em[k] && !todos ? 'ativo' : ''}" onclick="toggleBuscarEm('${k}')">${em[k] && !todos ? '✓ ' : ''}${n}</button>`).join('');
}

function toggleBuscarEm(k) {
  let em = _buscarEm();
  const todos = _BUSCAR_EM.every(([c]) => em[c]);
  if (k === 'todos') em = Object.fromEntries(_BUSCAR_EM.map(([c]) => [c, true]));
  else if (todos) em = Object.fromEntries(_BUSCAR_EM.map(([c]) => [c, c === k])); // de "Tudo" → só este
  else em[k] = !em[k];
  localStorage.setItem('busca_em', JSON.stringify(em));
  renderChipsBuscarEm();
  aplicarFiltros();
}

document.addEventListener('DOMContentLoaded', renderChipsBuscarEm);

// ── Botão ＋ da busca ───────────────────────────────────────────

function abrirMenuNovoBusca() {
  const txt = (document.getElementById('campo-busca')?.value || '').trim().replace(/'/g, '');
  const nomeIni = /^\d+$/.test(txt) ? '' : txt;
  const novo = (tipo) => `fecharModal();setTimeout(()=>abrirNovoCadastro('${tipo}','${escHTML(nomeIni)}',()=>aplicarFiltros()),50)`;
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
      <h3>Adicionar</h3>
      <button onclick="fecharModal()" class="btn-icone">✕</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px">
      <button class="btn-primario btn-incorporar" onclick="fecharModal();iniciarIncorporacao()">📦 Novo bem (incorporação)</button>
      <button class="btn-secundario" onclick="${novo('grupo')}">🗂️ Novo grupo</button>
      <button class="btn-secundario" onclick="${novo('subgrupo')}">📁 Novo subgrupo</button>
      <button class="btn-secundario" onclick="${novo('setor')}">🏥 Novo setor</button>
      <button class="btn-secundario" onclick="${novo('local')}">📍 Novo local</button>
    </div>
  `);
}
