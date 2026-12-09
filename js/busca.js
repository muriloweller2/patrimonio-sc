// patrimonio-sc — Busca de bens (regra 3.1.1)
// Busca nos 4 últimos dígitos com prioridade: começo > meio > fim

let _bensCached = [];
let _fotosCached = [];
let _locaisCached = [];
let _setoresCached = [];
let _gruposCached = [];
let _subgruposCached = [];
let _timeoutBusca = null;

async function carregarCacheBusca() {
  _bensCached      = (await cacheLer('bens'))      || [];
  _fotosCached     = (await cacheLer('fotos'))     || [];
  _locaisCached    = (await cacheLer('locais'))    || [];
  _setoresCached   = (await cacheLer('setores'))   || [];
  _gruposCached    = (await cacheLer('grupos'))    || [];
  _subgruposCached = (await cacheLer('subgrupos')) || [];
  _popularFiltros();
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

  if (!texto) {
    container.innerHTML = '<p class="texto-suave texto-centro">Digite para buscar ou escaneie uma plaqueta</p>';
    return;
  }

  // Busca por número (digitado ou escaneado) acha o bem em qualquer situação, até desincorporado
  const porNumero = /^\d+$/.test(texto);
  let resultados = filtrarBens(_bensCached, { filtroStatus: porNumero ? '' : filtroStatus, filtroSetor, filtroGrupo, filtroEstado, filtroWare });
  resultados = ordenarPorBusca(resultados, texto);

  if (resultados.length === 0) {
    container.innerHTML = '<p class="texto-suave texto-centro">Nenhum patrimônio encontrado</p>';
    return;
  }

  const primeiros20 = resultados.slice(0, 20);
  container.innerHTML = primeiros20.map(b => cardBemHTML(b, texto)).join('');

  if (resultados.length > 20) {
    container.insertAdjacentHTML('beforeend',
      `<button class="btn-secundario w100" onclick="carregarMaisResultados('${encodeURIComponent(texto)}', 20)">
        Ver mais ${resultados.length - 20} resultados
      </button>`
    );
  }
}

function filtrarBens(bens, { filtroStatus, filtroSetor, filtroGrupo, filtroEstado, filtroWare }) {
  return bens.filter(b => {
    if (filtroStatus && b.status !== filtroStatus) return false;
    if (filtroSetor  && b.setor_id !== filtroSetor) return false;
    if (filtroGrupo  && b.grupo_id !== filtroGrupo) return false;
    if (filtroEstado && b.estado_conservacao !== filtroEstado) return false;
    if (filtroWare   && b.lancado_wareline)  return false;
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
  const numFormatado = destacar(String(bem.patrimonio || ''), textoBusca);
  const grupo = _gruposCached.find(g => g.id === bem.grupo_id);
  const sub = _subgruposCached.find(s => s.id === bem.subgrupo_id);
  const nomeGrupo = [grupo?.nome, sub?.nome].filter(Boolean).join(' · ');
  const marcaModelo = [bem.marca, bem.modelo].filter(Boolean).join(' / ');
  const alt = bem.patrimonio_alternativo
    ? `<span class="card-bem-alt">alt. ${destacar(String(bem.patrimonio_alternativo), textoBusca)}</span>` : '';
  const status = bem.status && bem.status !== 'ATIVO'
    ? `<span class="card-bem-chip chip-status-${bem.status.replace(/ /g, '-')}">${escHTML(chipStatus(bem.status))}</span>` : '';
  const estado = bem.estado_conservacao
    ? `<span class="card-bem-chip chip-estado chip-${escHTML(bem.estado_conservacao)}">${escHTML(bem.estado_conservacao)}</span>` : '';

  return `
  <button class="card-bem${bem.status === 'BAIXADO' ? ' card-bem-desinc' : ''}" onclick="abrirBem('${bem.id}')">
    ${foto
      ? `<img class="card-bem-foto" src="${escHTML(foto)}" alt="Foto" loading="lazy" onerror="this.outerHTML='<div class=&quot;card-bem-foto card-bem-sem-foto&quot;>📷</div>'">`
      : `<div class="card-bem-foto card-bem-sem-foto">📦</div>`
    }
    <div class="card-bem-info">
      <div class="card-bem-numero">${numFormatado} ${alt}</div>
      <div class="card-bem-desc">${escHTML(bem.descricao || '—')}</div>
      ${marcaModelo || bem.numero_serie ? `<div class="card-bem-local">${escHTML(marcaModelo)}${marcaModelo && bem.numero_serie ? ' · ' : ''}${bem.numero_serie ? 'S/N ' + escHTML(bem.numero_serie) : ''}</div>` : ''}
      ${nomeGrupo ? `<div class="card-bem-local">${escHTML(nomeGrupo)}</div>` : ''}
      <div class="card-bem-local">📍 ${escHTML(local || 'sem local')}</div>
      ${estado || status ? `<div class="card-bem-chips">${estado}${status}</div>` : ''}
      ${bem.status === 'BAIXADO' ? '<div class="card-bem-baixado">⛔ DESINCORPORADO · número não pode ser reutilizado</div>' : ''}
    </div>
  </button>`;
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
  const porNumero = /^\d+$/.test(texto.trim());
  let resultados = filtrarBens(_bensCached, { filtroStatus: porNumero ? '' : filtroStatus, filtroSetor, filtroGrupo, filtroEstado, filtroWare });
  resultados = ordenarPorBusca(resultados, normalizar(texto));
  const container = document.getElementById('resultados-busca');
  if (!container) return;
  const proximo = resultados.slice(offset, offset + 20);
  const ultimo = container.querySelector('.btn-carregar-mais');
  if (ultimo) ultimo.remove();
  proximo.forEach(b => container.insertAdjacentHTML('beforeend', cardBemHTML(b, texto)));
  if (resultados.length > offset + 20) {
    container.insertAdjacentHTML('beforeend',
      `<button class="btn-secundario w100 btn-carregar-mais" onclick="carregarMaisResultados('${encodeURIComponent(textoEnc)}', ${offset + 20})">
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
