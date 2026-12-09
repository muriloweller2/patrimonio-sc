// patrimonio-sc — Inventário (Etapa 9 / spec 5.10)
// Leituras ficam no celular na hora (funciona sem internet) e sobem pela fila de Pendências.

const INV_MOTIVOS = ['emprestado', 'em outro setor', 'aguardando investigação', 'outro'];
const INV_ROTULO = {
  CONFERIDO: 'Conferido', FORA_DO_LUGAR: 'Fora do lugar', NAO_CADASTRADO: 'Não cadastrado',
  NAO_ENCONTRADO: 'Não encontrado', BAIXADO: 'Consta como baixado',
};
const _inv = { id: null, aba: 'faltam', filtro: '', novoTipo: 'setor', novoSetor: null, novoLocais: [] };

// ── Dados locais ─────────────────────────────────────────────────

// Inventários: os do servidor + os criados/alterados neste celular (que ainda não subiram)
async function _invLista() {
  const srv = (await cacheLer('inventarios')) || [];
  const loc = (await cacheLer('inv_locais')) || {};
  const m = {};
  srv.forEach(i => { m[i.id] = i; });
  let mudou = false;
  Object.values(loc).forEach(i => {
    if (m[i.id] && m[i.id].status === i.status) { delete loc[i.id]; mudou = true; return; } // já sincronizado
    m[i.id] = { ...m[i.id], ...i };
  });
  if (mudou) await cacheSalvar('inv_locais', loc);
  return Object.values(m).sort((a, b) => String(b.inicio || '').localeCompare(String(a.inicio || '')));
}

async function _invObter(id) { return (await _invLista()).find(i => i.id === id); }

async function _invSalvar(inv) {
  const loc = (await cacheLer('inv_locais')) || {};
  loc[inv.id] = inv;
  await cacheSalvar('inv_locais', loc);
  const { escopo, totais } = inv;
  await enfileirar('INVENTARIO', {
    ...inv,
    escopo: typeof escopo === 'string' ? escopo : JSON.stringify(escopo || {}),
    totais: typeof totais === 'string' ? totais : JSON.stringify(totais || {}),
  }, { silencioso: true });
}

function _invEscopo(inv) {
  if (inv.escopo && typeof inv.escopo === 'object') return inv.escopo;
  try { return JSON.parse(inv.escopo || '{}'); } catch { return {}; }
}
function _invTotais(inv) {
  if (inv.totais && typeof inv.totais === 'object') return inv.totais;
  try { return JSON.parse(inv.totais || '{}'); } catch { return {}; }
}

// Leituras: as do servidor (inventários abertos) + as deste celular
async function _invLeituras(invId) {
  const srv = ((await cacheLer('inventarioItens')) || []).filter(l => l.inventario_id === invId);
  const loc = (await cacheLer('inv_leit_' + invId)) || {};
  const m = {};
  srv.forEach(l => { m[l.id] = { ...l, patrimonio_lido: numPat(l.patrimonio_lido) }; });
  Object.values(loc).forEach(l => { m[l.id] = l; });
  return Object.values(m).sort((a, b) => String(b.data_hora || '').localeCompare(String(a.data_hora || '')));
}

async function _invGravarLeitura(inv, l) {
  const leit = {
    id: l.id || crypto.randomUUID(), inventario_id: inv.id,
    bem_id: '', patrimonio_lido: '', resultado: '', local_esperado_id: '', local_encontrado_id: '',
    data_hora: new Date().toISOString(), usuario: ajuste('nome') || '', observacao: '',
    ...l,
  };
  const loc = (await cacheLer('inv_leit_' + inv.id)) || {};
  loc[leit.id] = leit;
  await cacheSalvar('inv_leit_' + inv.id, loc);
  await enfileirar('INVENTARIO_ITEM', leit, { silencioso: true });
  return leit;
}

// Locais que fazem parte do escopo (null = todo o hospital)
async function _invLocaisEscopo(inv) {
  const esc = _invEscopo(inv);
  if (esc.tipo === 'hospital') return null;
  const locais = (await cacheLer('locais')) || [];
  if (esc.tipo === 'setor') return locais.filter(l => l.setor_id === esc.setor_id && l.ativo !== false && String(l.ativo).toUpperCase() !== 'FALSE');
  return (esc.local_ids || []).map(id => locais.find(l => l.id === id)).filter(Boolean);
}

// Bens esperados no escopo (sem os baixados)
async function _invEsperados(inv) {
  const esc = _invEscopo(inv);
  const bens = ((await cacheLer('bens')) || []).filter(b => b.status !== 'BAIXADO');
  if (esc.tipo === 'hospital') return bens;
  const locais = (await cacheLer('locais')) || [];
  const ids = new Set(esc.tipo === 'setor' ? locais.filter(l => l.setor_id === esc.setor_id).map(l => l.id) : (esc.local_ids || []));
  return bens.filter(b => ids.has(b.local_id) || (esc.tipo === 'setor' && !b.local_id && b.setor_id === esc.setor_id));
}

function _invCalcular(esperados, leituras) {
  const achado = {};
  leituras.forEach(l => { if (l.bem_id && ['CONFERIDO', 'FORA_DO_LUGAR'].includes(l.resultado)) achado[l.bem_id] = l; });
  const contam = esperados.filter(b => b.status !== 'FORA DO HOSPITAL' && b.status !== 'RASCUNHO');
  return {
    achado,
    contam,
    conferidos: contam.filter(b => achado[b.id]),
    faltam: contam.filter(b => !achado[b.id]),
    foraHospital: esperados.filter(b => b.status === 'FORA DO HOSPITAL'),
    rascunhos: esperados.filter(b => b.status === 'RASCUNHO'),
    lidos: leituras.filter(l => ['CONFERIDO', 'FORA_DO_LUGAR', 'BAIXADO'].includes(l.resultado)),
    foraLugar: leituras.filter(l => l.resultado === 'FORA_DO_LUGAR'),
    naoCad: leituras.filter(l => l.resultado === 'NAO_CADASTRADO'),
    naoEnc: leituras.filter(l => l.resultado === 'NAO_ENCONTRADO'),
  };
}

async function _invNomes() {
  const setores = (await cacheLer('setores')) || [];
  const locais = (await cacheLer('locais')) || [];
  const s = {}, l = {};
  setores.forEach(x => { s[x.id] = x.nome; });
  locais.forEach(x => { l[x.id] = x.nome; });
  return { setor: id => s[id] || '', local: id => l[id] || '—', localObj: id => locais.find(x => x.id === id) };
}

function _invData(iso) {
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleDateString('pt-BR');
}

// ── Lista de inventários ─────────────────────────────────────────

async function iniciarInventario() {
  _inv.id = null;
  navegar('inventario');
  const lista = await _invLista();
  const card = i => {
    const t = _invTotais(i);
    const resumo = i.status === 'CONCLUÍDO' && t.esperados !== undefined
      ? `${t.conferidos}/${t.esperados} conferidos · ${t.nao_encontrados} não encontrado(s)`
      : `Iniciado em ${_invData(i.inicio)}`;
    return `<div class="card-bem" style="cursor:pointer" onclick="abrirInventario('${i.id}')">
      <div class="card-bem-info">
        <div class="card-bem-numero" style="font-size:calc(15px * var(--ft, 1))">${escHTML(i.nome || 'Inventário')}</div>
        <div class="card-bem-local">${escHTML(resumo)}</div>
      </div>
    </div>`;
  };
  const abertos = lista.filter(i => i.status !== 'CONCLUÍDO');
  const concluidos = lista.filter(i => i.status === 'CONCLUÍDO');
  document.getElementById('tela-inventario').innerHTML = `
    <div class="pagina-cabecalho">
      <button onclick="navegar('inicio')" class="btn-icone">←</button>
      <h2>Inventário</h2>
    </div>
    <button class="btn-primario w100" style="margin-bottom:18px" onclick="_invNovo()">➕ Novo inventário</button>
    <h3 class="secao-titulo">Em andamento (${abertos.length})</h3>
    ${abertos.map(card).join('') || '<p class="texto-suave" style="margin-bottom:14px">Nenhum.</p>'}
    <h3 class="secao-titulo" style="margin-top:18px">Concluídos (${concluidos.length})</h3>
    ${concluidos.map(card).join('') || '<p class="texto-suave">Nenhum.</p>'}
    <div style="height:20px"></div>
  `;
}

// ── Novo inventário ──────────────────────────────────────────────

function _invNovo() {
  Object.assign(_inv, { novoTipo: 'setor', novoSetor: null, novoLocais: [] });
  _invRenderNovo();
}

function _invRenderNovo() {
  const t = _inv.novoTipo;
  const btn = (v, n) => `<button class="tab-btn ${t === v ? 'tab-ativo' : ''}" onclick="_inv.novoTipo='${v}';_invRenderNovo()">${n}</button>`;
  let campo = '';
  if (t === 'setor') {
    campo = `<div class="campo-grupo">
      <label class="campo-label">Setor *</label>
      <input type="text" id="inv-setor" class="campo-input" placeholder="Buscar setor..." autocomplete="off"
        value="${escHTML(_inv.novoSetor?.nome || '')}"
        oninput="buscaCadastroGenerico('setor',this.value,'inv-setor-lista',_invEscolherSetor)">
      <div id="inv-setor-lista" class="lista-sugestoes"></div>
    </div>`;
  } else if (t === 'locais') {
    campo = `<div class="campo-grupo">
      <label class="campo-label">Locais * (pode escolher vários)</label>
      <div id="inv-locais-chips" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">
        ${_inv.novoLocais.map((l, k) => `<button class="btn-chip" onclick="_inv.novoLocais.splice(${k},1);_invRenderNovo()">${escHTML(l.nome)} ✕</button>`).join('')}
      </div>
      <input type="text" id="inv-local" class="campo-input" placeholder="Buscar local..." autocomplete="off"
        oninput="buscaCadastroGenerico('local',this.value,'inv-local-lista',_invEscolherLocal)">
      <div id="inv-local-lista" class="lista-sugestoes"></div>
    </div>`;
  } else {
    campo = '<p class="texto-suave" style="margin-bottom:16px">Todos os bens do hospital (menos os baixados).</p>';
  }
  document.getElementById('tela-inventario').innerHTML = `
    <div class="pagina-cabecalho">
      <button onclick="iniciarInventario()" class="btn-icone">←</button>
      <h2>Novo inventário</h2>
    </div>
    <label class="campo-label">O que conferir?</label>
    <div class="cad-tabs" style="margin-bottom:16px">${btn('setor', 'Setor inteiro')}${btn('locais', 'Locais')}${btn('hospital', 'Todo o hospital')}</div>
    ${campo}
    <button class="btn-primario w100" onclick="_invCriar()">Criar e começar</button>
  `;
}

function _invEscolherSetor(id, nome) {
  _inv.novoSetor = { id, nome };
  document.getElementById('inv-setor').value = nome;
  document.getElementById('inv-setor-lista').innerHTML = '';
}

function _invEscolherLocal(id, nome) {
  if (!_inv.novoLocais.some(l => l.id === id)) _inv.novoLocais.push({ id, nome });
  _invRenderNovo();
}

async function _invCriar() {
  const t = _inv.novoTipo;
  let escopo, rotulo;
  if (t === 'setor') {
    if (!_inv.novoSetor) { mostrarToast('Escolha o setor', 'erro'); return; }
    escopo = { tipo: 'setor', setor_id: _inv.novoSetor.id };
    rotulo = _inv.novoSetor.nome;
  } else if (t === 'locais') {
    if (!_inv.novoLocais.length) { mostrarToast('Escolha ao menos um local', 'erro'); return; }
    const nomes = await _invNomes();
    const locais = _inv.novoLocais.map(l => nomes.localObj(l.id)).filter(Boolean);
    escopo = { tipo: 'locais', local_ids: _inv.novoLocais.map(l => l.id) };
    const setores = [...new Set(locais.map(l => nomes.setor(l.setor_id)).filter(Boolean))];
    rotulo = (setores.length === 1 ? setores[0] + ' · ' : '') + _inv.novoLocais.map(l => l.nome).join(', ');
  } else {
    escopo = { tipo: 'hospital' };
    rotulo = 'Todo o hospital';
  }
  const agora = new Date().toISOString();
  const inv = {
    id: crypto.randomUUID(),
    nome: `Inventário · ${rotulo} · ${_invData(agora)}`,
    escopo: JSON.stringify(escopo), inicio: agora, fim: '', status: 'EM ANDAMENTO', totais: '{}',
  };
  await _invSalvar(inv);
  mostrarToast('Inventário criado', 'ok');
  abrirInventario(inv.id);
}

// ── Tela do inventário ───────────────────────────────────────────

async function abrirInventario(id) {
  _inv.id = id; _inv.aba = 'faltam'; _inv.filtro = '';
  navegar('inventario');
  const inv = await _invObter(id);
  if (!inv) { mostrarToast('Inventário não encontrado', 'erro'); iniciarInventario(); return; }
  // Concluído aberto em outro celular: busca as leituras no servidor
  if (inv.status === 'CONCLUÍDO' && !(await _invLeituras(id)).length && navigator.onLine) {
    try {
      const r = await chamarBackend('lerInventarioItens', { inventario_id: id });
      const loc = {};
      (r.itens || []).forEach(l => { loc[l.id] = { ...l, patrimonio_lido: numPat(l.patrimonio_lido) }; });
      await cacheSalvar('inv_leit_' + id, loc);
    } catch {}
  }
  await _invRender();
}

function _invLocalAtual() { return localStorage.getItem('inv_local_' + _inv.id) || ''; }

async function _invRender() {
  const tela = document.getElementById('tela-inventario');
  const inv = await _invObter(_inv.id);
  if (!inv || !tela) return;
  if (inv.status === 'CONCLUÍDO') return _invRenderConcluido(inv);

  const [esperados, leituras, nomes, locEsc] = await Promise.all([
    _invEsperados(inv), _invLeituras(inv.id), _invNomes(), _invLocaisEscopo(inv),
  ]);
  const c = _invCalcular(esperados, leituras);
  const localAtual = _invLocalAtual();
  // Um local só: já vem escolhido
  if (!localAtual && locEsc && locEsc.length === 1) localStorage.setItem('inv_local_' + inv.id, locEsc[0].id);
  const locId = _invLocalAtual();

  const seletor = locEsc
    ? `<select id="inv-onde" class="campo-input" onchange="localStorage.setItem('inv_local_${inv.id}',this.value);_invRender()">
        <option value="">— escolha —</option>
        ${locEsc.sort((a, b) => a.nome.localeCompare(b.nome)).map(l => `<option value="${l.id}" ${l.id === locId ? 'selected' : ''}>${escHTML(l.nome)}</option>`).join('')}
      </select>`
    : `<input type="text" id="inv-onde" class="campo-input" placeholder="Buscar local..." autocomplete="off"
        value="${escHTML(locId ? nomes.local(locId) : '')}"
        oninput="buscaCadastroGenerico('local',this.value,'inv-onde-lista',(id)=>{localStorage.setItem('inv_local_${inv.id}',id);_invRender()})">
      <div id="inv-onde-lista" class="lista-sugestoes"></div>`;

  const abas = [
    ['faltam', `Faltam (${c.faltam.length})`],
    ['lidos', `Lidos (${c.lidos.length})`],
    ['fora', `Fora do lugar (${c.foraLugar.length})`],
    ['naocad', `Não cadastrados (${c.naoCad.length})`],
    ['forahosp', `Fora do hospital (${c.foraHospital.length})`],
    ['rasc', `Rascunhos (${c.rascunhos.length})`],
  ];

  tela.innerHTML = `
    <div class="pagina-cabecalho">
      <button onclick="iniciarInventario()" class="btn-icone" title="Pausar e voltar">←</button>
      <div style="min-width:0"><h2 style="font-size:calc(17px * var(--ft, 1))">${escHTML(inv.nome)}</h2>
        <p style="font-size:calc(12px * var(--ft, 1));opacity:.6">Em andamento · pode pausar e voltar depois</p></div>
    </div>

    <div class="cards-resumo" style="margin-bottom:14px">
      <div class="card-resumo"><span class="card-numero">${c.contam.length}</span><span class="card-label">esperados</span></div>
      <div class="card-resumo"><span class="card-numero" style="color:#1e8c46">${c.conferidos.length}</span><span class="card-label">conferidos</span></div>
      <div class="card-resumo"><span class="card-numero" style="color:#d9822b">${c.faltam.length}</span><span class="card-label">faltam</span></div>
    </div>

    <div class="campo-grupo">
      <label class="campo-label">Onde você está agora *</label>
      ${seletor}
    </div>

    <button class="btn-primario btn-incorporar w100" style="margin-bottom:8px" onclick="_invAbrirCamera()">📷 Ler plaquetas</button>
    <div style="display:flex;gap:8px;margin-bottom:16px">
      <input type="text" id="inv-dig" class="campo-input" placeholder="Digitar número" maxlength="6" inputmode="numeric" autocomplete="off"
        oninput="this.value=this.value.replace(/\\D/g,'').slice(0,6)" onkeydown="if(event.key==='Enter')_invDigitar()">
      <button class="btn-secundario" onclick="_invDigitar()">OK</button>
    </div>

    <div class="cad-tabs" style="overflow-x:auto;flex-wrap:nowrap;margin-bottom:10px">
      ${abas.map(([k, n]) => `<button class="tab-btn ${_inv.aba === k ? 'tab-ativo' : ''}" style="white-space:nowrap" onclick="_inv.aba='${k}';_invRender()">${n}</button>`).join('')}
    </div>
    <div id="inv-lista">${_invHtmlAba(c, nomes)}</div>

    <button class="btn-secundario w100" style="margin-top:18px" onclick="_invEncerrar()">🏁 Encerrar inventário</button>
    <div style="height:20px"></div>
  `;
}

function _invLinhaBem(b, nomes, extra = '') {
  return `<div class="item-pendencia" style="cursor:pointer" onclick="abrirBem('${b.id}')">
    <div class="item-pendencia-info">
      <div class="item-pendencia-tipo" style="font-variant-numeric:tabular-nums">${escHTML(b.patrimonio || '(sem número)')}</div>
      <div class="item-pendencia-desc">${escHTML(b.descricao || '—')}</div>
      <div class="item-pendencia-hora">${escHTML(nomes.local(b.local_id))}${extra}</div>
    </div>
  </div>`;
}

function _invHtmlAba(c, nomes) {
  const bens = {};
  c.contam.concat(c.foraHospital, c.rascunhos).forEach(b => { bens[b.id] = b; });
  const vazio = t => `<p class="texto-suave" style="padding:8px 0">${t}</p>`;
  const hora = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };

  switch (_inv.aba) {
    case 'faltam': {
      const f = normalizar(_inv.filtro || '');
      const lista = c.faltam.filter(b => !f || normalizar(`${b.patrimonio} ${b.descricao} ${nomes.local(b.local_id)}`).includes(f));
      return `<input type="text" class="campo-input" style="margin-bottom:8px" placeholder="Filtrar os que faltam..."
          value="${escHTML(_inv.filtro || '')}" oninput="_inv.filtro=this.value;_invFiltrar()">
        <div id="inv-faltam">${_invHtmlFaltam(lista, nomes)}</div>`;
    }
    case 'lidos':
      return c.lidos.map(l => {
        const cor = l.resultado === 'CONFERIDO' ? '#1e8c46' : '#d9822b';
        return `<div class="item-pendencia"><div class="item-pendencia-info">
          <div class="item-pendencia-tipo"><span style="color:${cor}">●</span> ${escHTML(l.patrimonio_lido)} · ${INV_ROTULO[l.resultado] || l.resultado}</div>
          <div class="item-pendencia-desc">${escHTML(bens[l.bem_id]?.descricao || '')}</div>
          <div class="item-pendencia-hora">${hora(l.data_hora)} · lido em ${escHTML(nomes.local(l.local_encontrado_id))}</div>
        </div></div>`;
      }).join('') || vazio('Nenhuma leitura ainda.');
    case 'fora':
      return c.foraLugar.map(l => {
        const transferido = /transferido/.test(l.observacao || '');
        const foraHosp = /fora do hospital/.test(l.observacao || '');
        const acao = transferido ? '<span style="color:#1e8c46;font-size:calc(13px * var(--ft, 1))">✓ Transferido</span>'
          : foraHosp ? '<span style="font-size:calc(12px * var(--ft, 1));opacity:.7">Consta fora do hospital: registre o retorno</span>'
          : `<button class="btn-secundario" style="padding:6px 10px;font-size:calc(13px * var(--ft, 1))" onclick="_invTransferir('${l.id}')">Transferir agora</button>`;
        return `<div class="item-pendencia"><div class="item-pendencia-info">
          <div class="item-pendencia-tipo">${escHTML(l.patrimonio_lido)} · ${escHTML(bens[l.bem_id]?.descricao || '')}</div>
          <div class="item-pendencia-hora">Cadastrado em ${escHTML(nomes.local(l.local_esperado_id))} → achado em ${escHTML(nomes.local(l.local_encontrado_id))}</div>
        </div>${acao}</div>`;
      }).join('') || vazio('Nenhum bem fora do lugar.');
    case 'naocad':
      return c.naoCad.map(l => {
        const feito = /rascunho/.test(l.observacao || '');
        return `<div class="item-pendencia"><div class="item-pendencia-info">
          <div class="item-pendencia-tipo">${escHTML(l.patrimonio_lido)}</div>
          <div class="item-pendencia-hora">Lido em ${escHTML(nomes.local(l.local_encontrado_id))} · ${hora(l.data_hora)}</div>
        </div>${feito ? '<span style="color:#1e8c46;font-size:calc(13px * var(--ft, 1))">✓ Rascunho criado</span>'
          : `<button class="btn-secundario" style="padding:6px 10px;font-size:calc(13px * var(--ft, 1))" onclick="_invCriarRascunho('${l.id}')">Criar rascunho</button>`}</div>`;
      }).join('') || vazio('Nenhuma plaqueta sem cadastro.');
    case 'forahosp':
      return c.foraHospital.map(b => _invLinhaBem(b, nomes, ' · não conta como faltando')).join('') || vazio('Nenhum bem fora do hospital.');
    case 'rasc':
      return c.rascunhos.map(b => _invLinhaBem(b, nomes, c.achado[b.id] ? ' · ✓ lido' : ' · a completar')).join('') || vazio('Nenhum rascunho neste escopo.');
  }
  return '';
}

function _invHtmlFaltam(lista, nomes) {
  if (!lista.length) return '<p class="texto-suave" style="padding:8px 0">Nada faltando aqui. 👏</p>';
  const max = 200;
  return lista.slice(0, max).map(b => _invLinhaBem(b, nomes)).join('') +
    (lista.length > max ? `<p class="texto-suave" style="padding:8px 0">… e mais ${lista.length - max}. Use o filtro.</p>` : '');
}

let _invFiltroT = null;
function _invFiltrar() {
  clearTimeout(_invFiltroT);
  _invFiltroT = setTimeout(async () => {
    const inv = await _invObter(_inv.id);
    const [esperados, leituras, nomes] = await Promise.all([_invEsperados(inv), _invLeituras(inv.id), _invNomes()]);
    const c = _invCalcular(esperados, leituras);
    const f = normalizar(_inv.filtro || '');
    const lista = c.faltam.filter(b => !f || normalizar(`${b.patrimonio} ${b.descricao} ${nomes.local(b.local_id)}`).includes(f));
    const div = document.getElementById('inv-faltam');
    if (div) div.innerHTML = _invHtmlFaltam(lista, nomes);
  }, 200);
}

// ── Leitura ──────────────────────────────────────────────────────

function _invAbrirCamera() {
  if (!_invLocalAtual()) { mostrarToast('Escolha onde você está antes de ler', 'erro'); return; }
  abrirCamera({ modo: 'plaqueta', continuo: true, onLeitura: _invLer });
}

async function _invDigitar() {
  const el = document.getElementById('inv-dig');
  const num = el?.value.trim();
  if (!num) return;
  const m = await _invLer(num);
  if (m) mostrarToast(m.texto, m.tipo === 'ok' ? 'ok' : m.tipo === 'erro' ? 'erro' : 'info');
  const novo = document.getElementById('inv-dig');
  if (novo) { novo.value = ''; novo.focus(); }
}

// Registra uma plaqueta lida e devolve a mensagem para a câmera
async function _invLer(num) {
  num = numPat(num);
  if (!/^\d{6}$/.test(num)) return { texto: 'Número inválido', tipo: 'erro' };
  const inv = await _invObter(_inv.id);
  if (!inv || inv.status === 'CONCLUÍDO') return { texto: 'Inventário concluído: reabra para ler', tipo: 'erro' };
  const localId = _invLocalAtual();
  if (!localId) return { texto: 'Escolha onde você está', tipo: 'erro' };

  const bens = (await cacheLer('bens')) || [];
  const bem = bens.find(b => mesmoPat(b, num));
  const leituras = await _invLeituras(inv.id);
  let msg;

  if (!bem) {
    if (leituras.some(l => l.resultado === 'NAO_CADASTRADO' && l.patrimonio_lido === num)) {
      msg = { texto: `${num} · já lido (não cadastrado)`, tipo: 'info' };
    } else {
      await _invGravarLeitura(inv, { patrimonio_lido: num, resultado: 'NAO_CADASTRADO', local_encontrado_id: localId });
      msg = { texto: `${num} · NÃO CADASTRADO`, tipo: 'erro', vibrar: [80, 60, 80] };
    }
  } else if (leituras.some(l => l.bem_id === bem.id && ['CONFERIDO', 'FORA_DO_LUGAR', 'BAIXADO'].includes(l.resultado))) {
    msg = { texto: `${num} · já conferido`, tipo: 'info' };
  } else if (bem.status === 'BAIXADO') {
    await _invGravarLeitura(inv, { bem_id: bem.id, patrimonio_lido: num, resultado: 'BAIXADO', local_esperado_id: bem.local_id || '', local_encontrado_id: localId });
    msg = { texto: `${num} · consta como BAIXADO`, tipo: 'erro', vibrar: [80, 60, 80] };
  } else {
    const foraHosp = bem.status === 'FORA DO HOSPITAL';
    const resultado = bem.local_id === localId && !foraHosp ? 'CONFERIDO' : 'FORA_DO_LUGAR';
    await _invGravarLeitura(inv, {
      bem_id: bem.id, patrimonio_lido: num, resultado,
      local_esperado_id: bem.local_id || '', local_encontrado_id: localId,
      observacao: foraHosp ? 'consta fora do hospital' : '',
    });
    const desc = (bem.descricao || '').slice(0, 40);
    msg = resultado === 'CONFERIDO'
      ? { texto: `✓ ${num} · ${desc}`, tipo: 'ok' }
      : { texto: `⚠ ${num} · FORA DO LUGAR${foraHosp ? ' (consta fora do hospital)' : ''} · ${desc}`, tipo: 'aviso', vibrar: [60, 50, 60] };
  }

  // Atualiza a tela por trás da câmera e o contador
  await _invRender();
  const c = _invCalcular(await _invEsperados(inv), await _invLeituras(inv.id));
  msg.contador = `${c.conferidos.length} de ${c.contam.length} conferidos · faltam ${c.faltam.length}`;
  return msg;
}

// ── Ações sobre leituras ─────────────────────────────────────────

async function _invTransferir(leituraId) {
  const inv = await _invObter(_inv.id);
  const l = (await _invLeituras(inv.id)).find(x => x.id === leituraId);
  if (!l) return;
  const bens = (await cacheLer('bens')) || [];
  const bem = bens.find(b => b.id === l.bem_id);
  const nomes = await _invNomes();
  const dest = nomes.localObj(l.local_encontrado_id);
  if (!bem || !dest) { mostrarToast('Bem ou local não encontrado', 'erro'); return; }
  if (!confirm(`Transferir ${bem.patrimonio} para ${dest.nome}?`)) return;

  await enfileirar('TRANSFERENCIA', {
    bem_id: bem.id, setor_destino_id: dest.setor_id || '', local_destino_id: dest.id,
    motivo: `Inventário: ${inv.nome}`, inventario_id: inv.id,
    data: new Date().toISOString().slice(0, 10),
  }, { silencioso: true });
  bem.setor_id = dest.setor_id || ''; bem.local_id = dest.id;
  await cacheSalvar('bens', bens);
  await _invGravarLeitura(inv, { ...l, observacao: 'transferido no inventário' });
  mostrarToast('Transferência registrada ✓', 'ok');
  _invRender();
}

async function _invCriarRascunho(leituraId) {
  const inv = await _invObter(_inv.id);
  const l = (await _invLeituras(inv.id)).find(x => x.id === leituraId);
  if (!l) return;
  const nomes = await _invNomes();
  const loc = nomes.localObj(l.local_encontrado_id);
  await enfileirar('RASCUNHO', {
    id: crypto.randomUUID(), patrimonio: l.patrimonio_lido, descricao: '',
    grupo_id: '', subgrupo_id: '', setor_id: loc?.setor_id || '', local_id: l.local_encontrado_id,
    status: 'RASCUNHO', data: new Date().toISOString().slice(0, 10),
  }, { silencioso: true });
  await _invGravarLeitura(inv, { ...l, observacao: 'rascunho criado' });
  mostrarToast('Rascunho criado: complete em Pendências', 'ok');
  _invRender();
}

// ── Encerrar ─────────────────────────────────────────────────────

async function _invEncerrar() {
  const inv = await _invObter(_inv.id);
  const [esperados, leituras, nomes] = await Promise.all([_invEsperados(inv), _invLeituras(inv.id), _invNomes()]);
  const c = _invCalcular(esperados, leituras);
  const motivoAnt = {};
  c.naoEnc.forEach(l => { motivoAnt[l.bem_id] = l.observacao || ''; });
  const opcoes = sel => ['', ...INV_MOTIVOS].map(m => `<option value="${m}" ${m === sel ? 'selected' : ''}>${m || '— sem motivo (pendente) —'}</option>`).join('');

  document.getElementById('tela-inventario').innerHTML = `
    <div class="pagina-cabecalho">
      <button onclick="_invRender()" class="btn-icone">←</button>
      <h2>Encerrar inventário</h2>
    </div>
    <p style="font-size:calc(14px * var(--ft, 1));margin-bottom:12px">${escHTML(inv.nome)}</p>
    ${_invHtmlResumo({
      esperados: c.contam.length, conferidos: c.conferidos.length, fora_do_lugar: c.foraLugar.length,
      nao_cadastrados: c.naoCad.length, nao_encontrados: c.faltam.length, fora_hospital: c.foraHospital.length,
    })}
    <h3 class="secao-titulo" style="margin-top:16px">Não encontrados (${c.faltam.length})</h3>
    <p class="texto-suave" style="font-size:calc(13px * var(--ft, 1));margin-bottom:8px">Sem motivo, o bem fica como <b>pendente de investigação</b>.</p>
    ${c.faltam.map(b => {
      const ant = motivoAnt[b.id] || '';
      const sel = INV_MOTIVOS.includes(ant) ? ant : (ant && ant !== 'pendente de investigação' ? 'outro' : '');
      return `<div class="item-pendencia" style="flex-wrap:wrap">
        <div class="item-pendencia-info" style="min-width:60%">
          <div class="item-pendencia-tipo">${escHTML(b.patrimonio)} · ${escHTML(b.descricao || '—')}</div>
          <div class="item-pendencia-hora">${escHTML(nomes.local(b.local_id))}</div>
        </div>
        <select class="campo-input inv-motivo" data-bem="${b.id}" style="margin-top:6px"
          onchange="this.nextElementSibling.style.display=this.value==='outro'?'':'none'">${opcoes(sel)}</select>
        <input type="text" class="campo-input inv-motivo-txt" placeholder="Descreva o motivo" style="margin-top:6px;${sel === 'outro' ? '' : 'display:none'}"
          value="${sel === 'outro' && !INV_MOTIVOS.includes(ant) ? escHTML(ant) : ''}">
      </div>`;
    }).join('') || '<p class="texto-suave">Todos os esperados foram conferidos. 👏</p>'}
    <p class="texto-suave" style="font-size:calc(13px * var(--ft, 1));margin:14px 0">Concluir <b>não apaga nem dá baixa</b> em nenhum bem. Depois de concluído, não aceita novas leituras, mas pode ser reaberto.</p>
    <button class="btn-primario w100" onclick="_invConcluir()">✅ Concluir inventário</button>
    <div style="height:20px"></div>
  `;
}

function _invHtmlResumo(t) {
  const item = (n, rot, cor) => `<div class="card-resumo"><span class="card-numero" ${cor ? `style="color:${cor}"` : ''}>${n ?? 0}</span><span class="card-label">${rot}</span></div>`;
  return `<div class="cards-resumo" style="flex-wrap:wrap">
    ${item(t.esperados, 'esperados')}${item(t.conferidos, 'conferidos', '#1e8c46')}
    ${item(t.fora_do_lugar, 'fora do lugar', '#d9822b')}${item(t.nao_cadastrados, 'não cadastrados', '#d9483b')}
    ${item(t.nao_encontrados, 'não encontrados', '#d9483b')}${item(t.fora_hospital, 'fora do hospital')}
  </div>`;
}

async function _invConcluir() {
  const inv = await _invObter(_inv.id);
  const [esperados, leituras] = await Promise.all([_invEsperados(inv), _invLeituras(inv.id)]);
  const c = _invCalcular(esperados, leituras);
  const motivos = {};
  document.querySelectorAll('.inv-motivo').forEach(s => {
    const txt = s.nextElementSibling?.value.trim();
    motivos[s.dataset.bem] = s.value === 'outro' ? (txt || 'outro') : s.value;
  });
  if (!confirm(`Concluir o inventário com ${c.faltam.length} bem(ns) não encontrado(s)?`)) return;

  // Não encontrados (id fixo por bem: concluir de novo só atualiza)
  for (const b of c.faltam) {
    await _invGravarLeitura(inv, {
      id: `${inv.id}_ne_${b.id}`, bem_id: b.id, patrimonio_lido: numPat(b.patrimonio), resultado: 'NAO_ENCONTRADO',
      local_esperado_id: b.local_id || '', observacao: motivos[b.id] || 'pendente de investigação',
    });
  }
  // Achados depois de uma reabertura: o "não encontrado" antigo deixa de valer
  for (const l of c.naoEnc) {
    if (c.achado[l.bem_id]) await _invGravarLeitura(inv, { ...l, resultado: 'ENCONTRADO_DEPOIS' });
  }
  const totais = {
    esperados: c.contam.length, conferidos: c.conferidos.length, fora_do_lugar: c.foraLugar.length,
    nao_cadastrados: c.naoCad.length, nao_encontrados: c.faltam.length, fora_hospital: c.foraHospital.length,
  };
  await _invSalvar({ ...inv, status: 'CONCLUÍDO', fim: new Date().toISOString(), totais: JSON.stringify(totais) });
  mostrarToast('Inventário concluído ✓', 'ok');
  _invRender();
}

async function _invRenderConcluido(inv) {
  const [leituras, nomes] = await Promise.all([_invLeituras(inv.id), _invNomes()]);
  const bens = {};
  ((await cacheLer('bens')) || []).forEach(b => { bens[b.id] = b; });
  const grupo = (titulo, lista, linha) => `<h3 class="secao-titulo" style="margin-top:16px">${titulo} (${lista.length})</h3>` +
    (lista.map(linha).join('') || '<p class="texto-suave">Nenhum.</p>');
  const linha = extra => l => `<div class="item-pendencia"><div class="item-pendencia-info">
    <div class="item-pendencia-tipo">${escHTML(l.patrimonio_lido)} · ${escHTML(bens[l.bem_id]?.descricao || '')}</div>
    <div class="item-pendencia-hora">${extra(l)}</div></div></div>`;

  document.getElementById('tela-inventario').innerHTML = `
    <div class="pagina-cabecalho">
      <button onclick="iniciarInventario()" class="btn-icone">←</button>
      <div style="min-width:0"><h2 style="font-size:calc(17px * var(--ft, 1))">${escHTML(inv.nome)}</h2>
        <p style="font-size:calc(12px * var(--ft, 1));opacity:.6">Concluído em ${_invData(inv.fim)}</p></div>
    </div>
    ${_invHtmlResumo(_invTotais(inv))}
    ${grupo('Não encontrados', leituras.filter(l => l.resultado === 'NAO_ENCONTRADO'),
      linha(l => `${escHTML(nomes.local(l.local_esperado_id))} · <b>${escHTML(l.observacao || 'pendente de investigação')}</b>`))}
    ${grupo('Fora do lugar', leituras.filter(l => l.resultado === 'FORA_DO_LUGAR'),
      linha(l => `${escHTML(nomes.local(l.local_esperado_id))} → ${escHTML(nomes.local(l.local_encontrado_id))}${l.observacao ? ' · ' + escHTML(l.observacao) : ''}`))}
    ${grupo('Não cadastrados', leituras.filter(l => l.resultado === 'NAO_CADASTRADO'),
      linha(l => `Lido em ${escHTML(nomes.local(l.local_encontrado_id))}${l.observacao ? ' · ' + escHTML(l.observacao) : ''}`))}
    ${grupo('Conferidos', leituras.filter(l => l.resultado === 'CONFERIDO'),
      linha(l => escHTML(nomes.local(l.local_encontrado_id))))}
    <button class="btn-secundario w100" style="margin-top:18px" onclick="_invReabrir()">↺ Reabrir inventário</button>
    <div style="height:20px"></div>
  `;
}

async function _invReabrir() {
  if (!confirm('Reabrir este inventário para novas leituras?')) return;
  const inv = await _invObter(_inv.id);
  await _invSalvar({ ...inv, status: 'EM ANDAMENTO', fim: '' });
  mostrarToast('Inventário reaberto', 'ok');
  _invRender();
}
