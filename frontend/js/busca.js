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

async function carregarCacheBusca() {
  _bensCached      = (await cacheLer('bens'))      || [];
  _fotosCached     = (await cacheLer('fotos'))     || [];
  _locaisCached    = (await cacheLer('locais'))    || [];
  _setoresCached   = (await cacheLer('setores'))   || [];
  _gruposCached    = (await cacheLer('grupos'))    || [];
  _subgruposCached = (await cacheLer('subgrupos')) || [];
  _lancPendBens = new Set((await lancPendentes()).map(x => x.bem.id));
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
  if (selGrupo && _gruposCached.length) {
    const atual = selGrupo.value;
    selGrupo.innerHTML = '<option value="">Todos os grupos</option>' +
      _gruposCached.slice()
        .sort((a, b) => normalizar(a.nome).localeCompare(normalizar(b.nome)))
        .map(g => `<option value="${escHTML(g.id)}" ${g.id === atual ? 'selected' : ''}>${escHTML(g.nome)}${_inativo(g) ? ' (desativado)' : ''}</option>`)
        .join('');
  }
}

function _inativo(i) { return i.ativo === false || String(i.ativo).toUpperCase() === 'FALSE'; }

function buscar(texto) {
  clearTimeout(_timeoutBusca);
  _timeoutBusca = setTimeout(() => _executarBusca(texto), 120);
}

function _executarBusca(texto) {
  texto = texto.trim();
  const container = document.getElementById('resultados-busca');
  if (!container) return;

  const filtroStatus = document.getElementById('filtro-status')?.value || 'ATIVO';
  const filtroSetor  = document.getElementById('filtro-setor')?.value  || '';
  const filtroGrupo  = document.getElementById('filtro-grupo')?.value  || '';
  const filtroEstado = document.getElementById('filtro-estado')?.value || '';
  const filtroWare   = document.getElementById('filtro-wareline')?.checked || false;
  const filtroOrigem = document.getElementById('filtro-origem')?.value || '';
  const filtroSemNum = document.getElementById('filtro-sem-num')?.checked || false;

  const nFiltros = [filtroSetor, filtroGrupo, filtroEstado, filtroWare, filtroOrigem, filtroSemNum].filter(Boolean).length;
  document.getElementById('filtros-ativos')?.classList.toggle('oculto', !nFiltros);

  // Busca por número (digitado ou escaneado) acha o bem em qualquer situação, até desincorporado
  const porNumero = /^\d+$/.test(texto);
  let resultados = filtrarBens(_bensCached, { filtroStatus: porNumero ? '' : filtroStatus, filtroSetor, filtroGrupo, filtroEstado, filtroWare, filtroOrigem, filtroSemNum });
  resultados = texto ? ordenarPorBusca(resultados, texto)
    : resultados.slice().sort((a, b) => normalizar(a.descricao).localeCompare(normalizar(b.descricao)));

  const cont = document.getElementById('busca-contagem');
  if (cont) cont.textContent = resultados.length === 1 ? '1 bem' : `${resultados.length} bens`;

  if (resultados.length === 0) {
    container.innerHTML = `<p class="texto-suave texto-centro" style="padding:32px 0">${texto ? 'Nenhum patrimônio encontrado' : 'Nenhum bem nesta lista'}</p>`;
    return;
  }

  const primeiros20 = resultados.slice(0, 20);
  container.innerHTML = primeiros20.map(b => cardBemHTML(b, texto)).join('');

  if (resultados.length > 20) {
    container.insertAdjacentHTML('beforeend',
      `<button class="btn-secundario w100 btn-carregar-mais" onclick="carregarMaisResultados('${encodeURIComponent(texto)}', 20)">
        Ver mais ${resultados.length - 20} resultados
      </button>`
    );
  }
}

function filtrarBens(bens, { filtroStatus, filtroSetor, filtroGrupo, filtroEstado, filtroWare, filtroOrigem, filtroSemNum }) {
  return bens.filter(b => {
    if (filtroStatus && b.status !== filtroStatus) return false;
    if (filtroSetor  && b.setor_id !== filtroSetor) return false;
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

function cardBemHTML(bem, textoBusca) {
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
  <button class="item-bem${st === 'BAIXADO' ? ' item-bem-baixado' : ''}" data-bem="${bem.id}" onclick="abrirBem('${bem.id}')">
    ${foto
      ? `<img class="item-bem-foto" src="${escHTML(foto)}" alt="" loading="lazy" onerror="this.outerHTML='<span class=&quot;item-bem-foto item-bem-sem-foto&quot;>📦</span>'">`
      : `<span class="item-bem-foto item-bem-sem-foto">📦</span>`}
    <span class="item-bem-info">
      <span class="item-bem-desc">${escHTML(bem.descricao || 'Sem descrição')}</span>
      <span class="item-bem-linha">${estado}<b class="item-bem-num">${numFormatado}</b>${alt}<span>·</span><span class="item-bem-local">${escHTML(local || 'sem local')}</span></span>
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

function escolherStatusBusca(btn) {
  document.querySelectorAll('#chips-status .chip-st').forEach(b => b.classList.toggle('ativo', b === btn));
  document.getElementById('filtro-status').value = btn.dataset.st;
  aplicarFiltros();
}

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
  const filtroStatus = document.getElementById('filtro-status')?.value || 'ATIVO';
  const filtroSetor  = document.getElementById('filtro-setor')?.value  || '';
  const filtroGrupo  = document.getElementById('filtro-grupo')?.value  || '';
  const filtroEstado = document.getElementById('filtro-estado')?.value || '';
  const filtroWare   = document.getElementById('filtro-wareline')?.checked || false;
  const filtroOrigem = document.getElementById('filtro-origem')?.value || '';
  const filtroSemNum = document.getElementById('filtro-sem-num')?.checked || false;
  const porNumero = /^\d+$/.test(texto.trim());
  let resultados = filtrarBens(_bensCached, { filtroStatus: porNumero ? '' : filtroStatus, filtroSetor, filtroGrupo, filtroEstado, filtroWare, filtroOrigem, filtroSemNum });
  resultados = texto.trim() ? ordenarPorBusca(resultados, normalizar(texto))
    : resultados.slice().sort((a, b) => normalizar(a.descricao).localeCompare(normalizar(b.descricao)));
  const container = document.getElementById('resultados-busca');
  if (!container) return;
  const proximo = resultados.slice(offset, offset + 20);
  const ultimo = container.querySelector('.btn-carregar-mais');
  if (ultimo) ultimo.remove();
  proximo.forEach(b => container.insertAdjacentHTML('beforeend', cardBemHTML(b, texto)));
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
