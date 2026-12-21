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
    return `<button class="rasc-item" onclick="abrirInventario('${i.id}')">
      <span class="bem-mini-txt">
        <span class="bem-mini-num">${escHTML(i.nome || 'Inventário')}</span>
        <span class="bem-mini-desc">${escHTML(resumo)}</span>
      </span>
      ${ic('seguir')}
    </button>`;
  };
  const abertos = lista.filter(i => i.status !== 'CONCLUÍDO');
  const concluidos = lista.filter(i => i.status === 'CONCLUÍDO');
  document.getElementById('tela-inventario').innerHTML = `
    ${cabForm("voltarTela('inicio')", 'Inventário', 'Conferir bens')}
    <button class="btn-primario w100 inv-btn" style="margin-bottom:14px" onclick="_invNovo()">${ic('mais')} Novo inventário</button>
    ${formCard('Em andamento', 'prancheta', 'laranja', abertos.map(card).join('') || '<div class="form-vazio" style="margin:0">Nenhum inventário em andamento</div>', `${abertos.length}`)}
    ${formCard('Concluídos', 'check', 'verde', concluidos.map(card).join('') || '<div class="form-vazio" style="margin:0">Nenhum concluído ainda</div>', `${concluidos.length}`)}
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
    campo = '<p class="form-dica" style="margin:0">Todos os bens do hospital (menos os baixados).</p>';
  }
  document.getElementById('tela-inventario').innerHTML = `
    ${cabForm('iniciarInventario()', 'Novo inventário', 'Inventário')}
    ${formCard('O que conferir?', 'filtro', 'azul', `
      <div class="cad-tabs" style="margin-bottom:12px">${btn('setor', 'Setor inteiro')}${btn('locais', 'Locais')}${btn('hospital', 'Todo o hospital')}</div>
      ${campo}`)}
    <button class="btn-primario w100 inv-btn" onclick="_invCriar()">Criar e começar ${ic('seguir')}</button>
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
    ['forahosp', `Retirados (${c.foraHospital.length})`],
    ['rasc', `Rascunhos (${c.rascunhos.length})`],
  ];

  tela.innerHTML = `
    ${cabForm('iniciarInventario()', escHTML(inv.nome), 'Em andamento · pode pausar')}

    ${_invProgresso(c.contam.length, c.conferidos.length, c.faltam.length)}

    ${formCard('Onde você está agora', 'local', 'azul', seletor)}

    ${formCard('Ler plaquetas', 'camera', 'verde', `
      <button class="btn-primario w100 inv-btn" style="margin-bottom:8px" onclick="_invAbrirCamera()">${ic('camera')} Escanear plaquetas</button>
      <div style="display:flex;gap:8px">
        <input type="text" id="inv-dig" class="campo-input" placeholder="Ou digite o número" maxlength="6" inputmode="numeric" autocomplete="off"
          oninput="this.value=this.value.replace(/\\D/g,'').slice(0,6)" onkeydown="if(event.key==='Enter')_invDigitar()">
        <button class="btn-quadrado btn-quadrado-primario" onclick="_invDigitar()" title="Conferir">${ic('check')}</button>
      </div>`)}

    <div class="cad-tabs inv-abas">
      ${abas.map(([k, n]) => `<button class="tab-btn ${_inv.aba === k ? 'tab-ativo' : ''}" style="white-space:nowrap" onclick="_inv.aba='${k}';_invRender()">${n}</button>`).join('')}
    </div>
    <div id="inv-lista">${_invHtmlAba(c, nomes)}</div>

    <button class="btn-secundario w100 inv-btn" style="margin-top:18px" onclick="_invComp.id='';_invExportar('${inv.id}','pdf')">${ic('documento')} PDF do que já foi conferido</button>
    <button class="btn-secundario w100 inv-btn" style="margin-top:8px" onclick="_invEncerrar()">${ic('bandeira')} Encerrar inventário</button>
    <div style="height:20px"></div>
  `;
}

function _invProgresso(esp, conf, falt) {
  const pct = esp ? Math.round(conf / esp * 100) : 0;
  return `<section class="form-card inv-prog">
    <div class="inv-prog-nums">
      <div><span class="inv-prog-n">${esp}</span><span class="inv-prog-r">esperados</span></div>
      <div class="inv-ok"><span class="inv-prog-n">${conf}</span><span class="inv-prog-r">conferidos</span></div>
      <div class="inv-alerta"><span class="inv-prog-n">${falt}</span><span class="inv-prog-r">faltam</span></div>
    </div>
    <div class="inv-barra"><span style="width:${pct}%"></span></div>
    <div class="inv-prog-pct">${pct}% conferido</div>
  </section>`;
}

function _invLinhaBem(b, nomes, extra = '') {
  return `<button class="rasc-item" onclick="abrirBem('${b.id}')">
    <span class="bem-mini-txt">
      <span class="bem-mini-num">${escHTML(numOuSem(b.patrimonio))}</span>
      <span class="bem-mini-desc">${escHTML(b.descricao || '—')}</span>
      <span class="inv-sub">${escHTML(nomes.local(b.local_id))}${extra}</span>
    </span>
    ${ic('seguir')}
  </button>`;
}

function _invHtmlAba(c, nomes) {
  const bens = {};
  c.contam.concat(c.foraHospital, c.rascunhos).forEach(b => { bens[b.id] = b; });
  const vazio = t => `<div class="form-vazio">${t}</div>`;
  const hora = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };

  switch (_inv.aba) {
    case 'faltam': {
      const f = normalizar(_inv.filtro || '');
      const lista = c.faltam.filter(b => !f || normalizar(`${numOuSem(b.patrimonio)} ${b.descricao} ${nomes.local(b.local_id)}`).includes(f));
      return `<input type="text" class="campo-input" style="margin-bottom:10px" placeholder="Filtrar os que faltam..."
          value="${escHTML(_inv.filtro || '')}" oninput="_inv.filtro=this.value;_invFiltrar()">
        <div id="inv-faltam">${_invHtmlFaltam(lista, nomes)}</div>`;
    }
    case 'lidos':
      return c.lidos.map(l => {
        const ok = l.resultado === 'CONFERIDO';
        return `<div class="inv-linha"><span class="inv-linha-ic ${ok ? 'c-verde' : 'c-laranja'}">${ic(ok ? 'check' : 'alerta')}</span>
          <span class="bem-mini-txt">
            <span class="bem-mini-num">${escHTML(numOuSem(l.patrimonio_lido))} <span class="inv-tag ${ok ? 'inv-ok' : 'inv-alerta'}">${INV_ROTULO[l.resultado] || l.resultado}</span></span>
            <span class="bem-mini-desc">${escHTML(bens[l.bem_id]?.descricao || '')}</span>
            <span class="inv-sub">${hora(l.data_hora)} · lido em ${escHTML(nomes.local(l.local_encontrado_id))}</span>
          </span></div>`;
      }).join('') || vazio('Nenhuma leitura ainda.');
    case 'fora':
      return c.foraLugar.map(l => {
        const transferido = /transferido/.test(l.observacao || '');
        const foraHosp = /fora do hospital/.test(l.observacao || '');
        const acao = transferido ? `<span class="inv-tag inv-ok">${ic('check')} Transferido</span>`
          : foraHosp ? '<span class="inv-sub">Consta fora do hospital: registre o retorno</span>'
          : `<button class="btn-secundario inv-acao" onclick="_invTransferir('${l.id}')">${ic('transferir')} Transferir</button>`;
        return `<div class="inv-linha inv-linha-acao"><span class="inv-linha-ic c-laranja">${ic('mover')}</span>
          <span class="bem-mini-txt">
            <span class="bem-mini-num">${escHTML(numOuSem(l.patrimonio_lido))}</span>
            <span class="bem-mini-desc">${escHTML(bens[l.bem_id]?.descricao || '')}</span>
            <span class="inv-sub">${escHTML(nomes.local(l.local_esperado_id))} → achado em ${escHTML(nomes.local(l.local_encontrado_id))}</span>
          </span>${acao}</div>`;
      }).join('') || vazio('Nenhum bem fora do lugar.');
    case 'naocad':
      return c.naoCad.map(l => {
        const feito = /rascunho/.test(l.observacao || '');
        return `<div class="inv-linha inv-linha-acao"><span class="inv-linha-ic c-vermelho">${ic('alerta')}</span>
          <span class="bem-mini-txt">
            <span class="bem-mini-num">${escHTML(numOuSem(l.patrimonio_lido))}</span>
            <span class="inv-sub">Lido em ${escHTML(nomes.local(l.local_encontrado_id))} · ${hora(l.data_hora)}</span>
          </span>${feito ? `<span class="inv-tag inv-ok">${ic('check')} Rascunho criado</span>`
          : `<button class="btn-secundario inv-acao" onclick="_invCriarRascunho('${l.id}')">${ic('lapis')} Criar rascunho</button>`}</div>`;
      }).join('') || vazio('Nenhuma plaqueta sem cadastro.');
    case 'forahosp':
      return c.foraHospital.map(b => _invLinhaBem(b, nomes, ' · não conta como faltando')).join('') || vazio('Nenhum bem retirado.');
    case 'rasc':
      return c.rascunhos.map(b => _invLinhaBem(b, nomes, c.achado[b.id] ? ' · ✓ lido' : ' · a completar')).join('') || vazio('Nenhum rascunho neste escopo.');
  }
  return '';
}

function _invHtmlFaltam(lista, nomes) {
  if (!lista.length) return '<div class="form-vazio">Nada faltando aqui 👏</div>';
  const max = 200;
  // Sem número não dá para escanear: confere pelo botão
  return lista.slice(0, max).map(b => numPat(b.patrimonio) ? _invLinhaBem(b, nomes)
    : `<div class="inv-sem-num">${_invLinhaBem(b, nomes)}
        <button class="btn-secundario inv-acao" onclick="_invConferirSemNum('${b.id}')">${ic('check')} Encontrei</button></div>`).join('') +
    (lista.length > max ? `<p class="form-dica" style="padding:6px 0">… e mais ${lista.length - max}. Use o filtro.</p>` : '');
}

let _invFiltroT = null;
function _invFiltrar() {
  clearTimeout(_invFiltroT);
  _invFiltroT = setTimeout(async () => {
    const inv = await _invObter(_inv.id);
    const [esperados, leituras, nomes] = await Promise.all([_invEsperados(inv), _invLeituras(inv.id), _invNomes()]);
    const c = _invCalcular(esperados, leituras);
    const f = normalizar(_inv.filtro || '');
    const lista = c.faltam.filter(b => !f || normalizar(`${numOuSem(b.patrimonio)} ${b.descricao} ${nomes.local(b.local_id)}`).includes(f));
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

// Bem Sem Nº de Patrimônio: confirmado no olho, no local onde o usuário está
async function _invConferirSemNum(bemId) {
  const inv = await _invObter(_inv.id);
  if (!inv || inv.status === 'CONCLUÍDO') return;
  const localId = _invLocalAtual();
  if (!localId) { mostrarToast('Escolha onde você está antes de conferir', 'erro'); return; }
  const bem = ((await cacheLer('bens')) || []).find(b => b.id === bemId);
  if (!bem || _invCalcular([bem], await _invLeituras(inv.id)).achado[bemId]) return;
  const noLugar = bem.local_id === localId;
  await _invGravarLeitura(inv, {
    bem_id: bem.id, resultado: noLugar ? 'CONFERIDO' : 'FORA_DO_LUGAR',
    local_esperado_id: bem.local_id || '', local_encontrado_id: localId, observacao: 'conferido sem número',
  });
  mostrarToast(noLugar ? 'Conferido ✓' : 'Encontrado FORA DO LUGAR', noLugar ? 'ok' : 'info');
  await _invRender();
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
  if (!confirm(`Transferir ${bem.patrimonio || bem.descricao || SEM_NUM} para ${dest.nome}?`)) return;

  await enfileirar('TRANSFERENCIA', {
    bem_id: bem.id, setor_destino_id: dest.setor_id || '', local_destino_id: dest.id,
    motivo: `Inventário: ${inv.nome}`, inventario_id: inv.id,
    data: diaLocal(),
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
    status: 'RASCUNHO', data: diaLocal(),
  }, { silencioso: true });
  await _invGravarLeitura(inv, { ...l, observacao: 'rascunho criado' });
  mostrarToast('Rascunho criado: complete em Mais → Rascunhos', 'ok');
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
    ${cabForm('_invRender()', 'Encerrar inventário', escHTML(inv.nome))}
    ${_invHtmlResumo({
      esperados: c.contam.length, conferidos: c.conferidos.length, fora_do_lugar: c.foraLugar.length,
      nao_cadastrados: c.naoCad.length, nao_encontrados: c.faltam.length, fora_hospital: c.foraHospital.length,
    })}
    ${formCard('Não encontrados', 'alerta', 'vermelho', `
    <p class="form-dica" style="margin:0 0 10px">Sem motivo, o bem fica como <b>pendente de investigação</b>.</p>
    ${c.faltam.map(b => {
      const ant = motivoAnt[b.id] || '';
      const sel = INV_MOTIVOS.includes(ant) ? ant : (ant && ant !== 'pendente de investigação' ? 'outro' : '');
      return `<div class="inv-motivo-item">
        <span class="bem-mini-txt">
          <span class="bem-mini-num">${escHTML(numOuSem(b.patrimonio))}</span>
          <span class="bem-mini-desc">${escHTML(b.descricao || '—')}</span>
          <span class="inv-sub">${escHTML(nomes.local(b.local_id))}</span>
        </span>
        <select class="campo-input inv-motivo" data-bem="${b.id}" style="margin-top:8px"
          onchange="this.nextElementSibling.style.display=this.value==='outro'?'':'none'">${opcoes(sel)}</select>
        <input type="text" class="campo-input inv-motivo-txt" placeholder="Descreva o motivo" style="margin-top:6px;${sel === 'outro' ? '' : 'display:none'}"
          value="${sel === 'outro' && !INV_MOTIVOS.includes(ant) ? escHTML(ant) : ''}">
      </div>`;
    }).join('') || '<div class="form-vazio" style="margin:0">Todos os esperados foram conferidos 👏</div>'}`, `${c.faltam.length}`)}
    <p class="form-intro" style="margin:0 0 14px">Concluir <b>não apaga nem dá baixa</b> em nenhum bem. Depois de concluído, não aceita novas leituras, mas pode ser reaberto.</p>
    <button class="btn-primario w100 inv-btn" onclick="_invConcluir()">${ic('check')} Concluir inventário</button>
    <div style="height:20px"></div>
  `;
}

function _invHtmlResumo(t) {
  const item = (n, rot, cls) => `<div class="inv-res ${cls || ''}"><span class="inv-prog-n">${n ?? 0}</span><span class="inv-prog-r">${rot}</span></div>`;
  return `<section class="form-card inv-resumo">
    ${item(t.esperados, 'esperados')}${item(t.conferidos, 'conferidos', 'inv-ok')}
    ${item(t.fora_do_lugar, 'fora do lugar', 'inv-alerta')}${item(t.nao_cadastrados, 'não cadastrados', 'inv-erro')}
    ${item(t.nao_encontrados, 'não encontrados', 'inv-erro')}${item(t.fora_hospital, 'retirados')}
  </section>`;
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
  const grupo = (titulo, icone, cor, lista, linha) => formCard(titulo, icone, cor,
    lista.map(linha).join('') || '<div class="form-vazio" style="margin:0">Nenhum</div>', `${lista.length}`);
  const linha = extra => l => `<div class="inv-linha">
    <span class="bem-mini-txt">
      <span class="bem-mini-num">${escHTML(numOuSem(l.patrimonio_lido))}</span>
      <span class="bem-mini-desc">${escHTML(bens[l.bem_id]?.descricao || '')}</span>
      <span class="inv-sub">${extra(l)}</span>
    </span></div>`;

  document.getElementById('tela-inventario').innerHTML = `
    ${cabForm('iniciarInventario()', escHTML(inv.nome), 'Concluído em ' + _invData(inv.fim))}
    ${_invHtmlResumo(_invTotais(inv))}
    ${await invBlocoRelatorio(inv)}
    ${grupo('Não encontrados', 'alerta', 'vermelho', leituras.filter(l => l.resultado === 'NAO_ENCONTRADO'),
      linha(l => `${escHTML(nomes.local(l.local_esperado_id))} · <b>${escHTML(l.observacao || 'pendente de investigação')}</b>`))}
    ${grupo('Fora do lugar', 'mover', 'laranja', leituras.filter(l => l.resultado === 'FORA_DO_LUGAR'),
      linha(l => `${escHTML(nomes.local(l.local_esperado_id))} → ${escHTML(nomes.local(l.local_encontrado_id))}${l.observacao ? ' · ' + escHTML(l.observacao) : ''}`))}
    ${grupo('Não cadastrados', 'documento', 'roxo', leituras.filter(l => l.resultado === 'NAO_CADASTRADO'),
      linha(l => `Lido em ${escHTML(nomes.local(l.local_encontrado_id))}${l.observacao ? ' · ' + escHTML(l.observacao) : ''}`))}
    ${grupo('Conferidos', 'check', 'verde', leituras.filter(l => l.resultado === 'CONFERIDO'),
      linha(l => escHTML(nomes.local(l.local_encontrado_id))))}
    <button class="btn-secundario w100 inv-btn" style="margin-top:4px" onclick="_invReabrir()">${ic('desfazer')} Reabrir inventário</button>
    <div style="height:20px"></div>
  `;
  _invMostrarComparacao(inv.id);
}

async function _invReabrir() {
  if (!confirm('Reabrir este inventário para novas leituras?')) return;
  const inv = await _invObter(_inv.id);
  await _invSalvar({ ...inv, status: 'EM ANDAMENTO', fim: '' });
  mostrarToast('Inventário reaberto', 'ok');
  _invRender();
}
