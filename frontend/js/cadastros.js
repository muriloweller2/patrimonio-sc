// patrimonio-sc — Tela de Cadastros (Etapa 3 / spec 5.2)

let _cadTab = 'setores';
const _cadChaves = {
  setores: 'setores', locais: 'locais', grupos: 'grupos', subgrupos: 'subgrupos',
  empresas: 'empresas', transportadoras: 'transportadoras', responsaveisFinanceiro: 'responsaveisFinanceiro',
};
const _cadTipos = {
  setores: 'setor', locais: 'local', grupos: 'grupo', subgrupos: 'subgrupo',
  empresas: 'empresa', transportadoras: 'transportadora', responsaveisFinanceiro: 'responsavelFinanceiro',
};
const _cadNomes = {
  setores: 'Setores', locais: 'Locais', grupos: 'Grupos', subgrupos: 'Subgrupos',
  empresas: 'Empresas', transportadoras: 'Transportadoras', responsaveisFinanceiro: 'Responsáveis',
};

async function iniciarCadastros() {
  navegar('cadastros');
  document.getElementById('tela-cadastros').innerHTML = _htmlCadastros();
  _renderCadTab();
}

function _htmlCadastros() {
  return `
    <div class="pagina-cabecalho">
      <button onclick="navegar('mais')" class="btn-icone">←</button>
      <h2>Cadastros</h2>
    </div>
    <div class="cad-tabs" id="cad-tabs-row">
      ${Object.entries(_cadNomes).map(([id, label]) =>
        `<button id="tab-${id}" class="tab-btn ${_cadTab === id ? 'tab-ativo' : ''}" onclick="_mudarCadTab('${id}')">${label}</button>`
      ).join('')}
    </div>
    <div style="display:flex;gap:8px;margin:12px 0">
      <input type="text" id="cad-busca" class="campo-busca" style="flex:1" placeholder="Buscar..."
        oninput="_renderCadTab()">
      <button class="btn-primario btn-incorporar" onclick="_cadNovo()">+ Novo</button>
    </div>
    <div id="cad-lista"></div>
  `;
}

function _mudarCadTab(tab) {
  _cadTab = tab;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('tab-ativo'));
  document.getElementById(`tab-${tab}`)?.classList.add('tab-ativo');
  const busca = document.getElementById('cad-busca');
  if (busca) busca.value = '';
  _renderCadTab();
}

async function _renderCadTab() {
  const lista = document.getElementById('cad-lista');
  if (!lista) return;
  const chave = _cadChaves[_cadTab];
  const itens = (await cacheLer(chave)) || [];
  const busca = normalizar(document.getElementById('cad-busca')?.value || '');
  const filtrados = itens
    .filter(i => i.ativo !== false && (!busca || normalizar(i.nome).includes(busca)))
    .sort((a, b) => normalizar(a.nome).localeCompare(normalizar(b.nome)));

  if (filtrados.length === 0) {
    lista.innerHTML = `<p class="texto-suave texto-centro" style="padding:24px">Nenhum item encontrado</p>`;
    return;
  }

  // Para subgrupos e locais, buscar o pai
  const grupos = _cadTab === 'subgrupos' ? (await cacheLer('grupos')) || [] : [];
  const setores = _cadTab === 'locais' ? (await cacheLer('setores')) || [] : [];

  lista.innerHTML = filtrados.map(item => {
    let extra = '';
    if (_cadTab === 'subgrupos' && item.grupo_id) {
      const g = grupos.find(g => g.id === item.grupo_id);
      if (g) extra = `<div style="font-size:12px;opacity:.5">${escHTML(g.nome)}</div>`;
    }
    if (_cadTab === 'locais' && item.setor_id) {
      const s = setores.find(s => s.id === item.setor_id);
      if (s) extra = `<div style="font-size:12px;opacity:.5">${escHTML(s.nome)}</div>`;
    }
    return `
      <div style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:10px;border:1px solid var(--cor-borda);margin-bottom:6px">
        <div style="flex:1;min-width:0">
          <div style="font-weight:600">${escHTML(item.nome)}</div>
          ${extra}
        </div>
        <button onclick="_cadRenomear('${item.id}','${escHTML(item.nome).replace(/'/g,"&#39;")}')" class="btn-icone" title="Renomear">✏️</button>
        <button onclick="_cadDesativar('${item.id}','${escHTML(item.nome).replace(/'/g,"&#39;")}')" class="btn-icone" title="Desativar" style="opacity:.5">🗑</button>
      </div>
    `;
  }).join('');
}

function _cadNovo() {
  const nomeTipo = _cadTipos[_cadTab] || 'item';
  const nomeLabel = _cadNomes[_cadTab] || 'Item';
  const extraHtml = _cadTab === 'locais' ? `
    <div class="campo-grupo">
      <label class="campo-label">Setor (opcional)</label>
      <input id="cad-novo-setor" type="text" class="campo-input" placeholder="Buscar setor..."
        oninput="buscaCadastroGenerico('setor',this.value,'cad-setor-lista',(id,nome)=>{document.getElementById('cad-novo-setor').value=nome;document.getElementById('cad-novo-setor-id').value=id;document.getElementById('cad-setor-lista').innerHTML=''})">
      <input type="hidden" id="cad-novo-setor-id">
      <div id="cad-setor-lista" class="lista-sugestoes"></div>
    </div>` : _cadTab === 'subgrupos' ? `
    <div class="campo-grupo">
      <label class="campo-label">Grupo (opcional)</label>
      <input id="cad-novo-grupo" type="text" class="campo-input" placeholder="Buscar grupo..."
        oninput="buscaCadastroGenerico('grupo',this.value,'cad-grupo-lista',(id,nome)=>{document.getElementById('cad-novo-grupo').value=nome;document.getElementById('cad-novo-grupo-id').value=id;document.getElementById('cad-grupo-lista').innerHTML=''})">
      <input type="hidden" id="cad-novo-grupo-id">
      <div id="cad-grupo-lista" class="lista-sugestoes"></div>
    </div>` : '';

  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
      <h3>Novo ${nomeTipo}</h3>
      <button onclick="fecharModal()" class="btn-icone">✕</button>
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Nome *</label>
      <input id="cad-novo-nome" type="text" class="campo-input" placeholder="Nome do ${nomeTipo}"
        onkeydown="if(event.key==='Enter')_cadSalvarNovo()">
    </div>
    ${extraHtml}
    <div style="display:flex;gap:8px">
      <button class="btn-secundario" style="flex:1" onclick="fecharModal()">Cancelar</button>
      <button class="btn-primario btn-incorporar" style="flex:1" onclick="_cadSalvarNovo()">Salvar</button>
    </div>
  `);
  setTimeout(() => document.getElementById('cad-novo-nome')?.focus(), 80);
}

async function _cadSalvarNovo() {
  const nome = document.getElementById('cad-novo-nome')?.value.trim();
  if (!nome) { mostrarToast('Informe o nome', 'erro'); return; }

  // Verificar parecido (spec 3.2)
  const chave = _cadChaves[_cadTab];
  const itens = (await cacheLer(chave)) || [];
  const normNome = normalizar(nome);
  const parecido = itens.find(i => i.ativo !== false && normalizar(i.nome) === normNome);
  if (parecido) {
    if (!confirm(`Já existe "${parecido.nome}". Deseja criar outro mesmo assim?`)) {
      fecharModal();
      return;
    }
  }

  const id = crypto.randomUUID();
  const dados = { id, nome, ativo: true };
  if (_cadTab === 'locais') dados.setor_id = document.getElementById('cad-novo-setor-id')?.value || '';
  if (_cadTab === 'subgrupos') dados.grupo_id = document.getElementById('cad-novo-grupo-id')?.value || '';

  try {
    await salvarCadastro(_cadTipos[_cadTab], dados);
    // Atualizar cache local imediatamente
    itens.push(dados);
    await cacheSalvar(chave, itens);
    fecharModal();
    mostrarToast(`"${nome}" criado`, 'ok');
    _renderCadTab();
  } catch (e) {
    mostrarToast('Erro: ' + e.message, 'erro');
  }
}

function _cadRenomear(id, nomeAtual) {
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
      <h3>Renomear</h3>
      <button onclick="fecharModal()" class="btn-icone">✕</button>
    </div>
    <div class="campo-grupo">
      <input id="cad-ren-nome" type="text" class="campo-input" value="${escHTML(nomeAtual)}"
        onkeydown="if(event.key==='Enter')_cadSalvarRenome('${id}')">
    </div>
    <div style="display:flex;gap:8px">
      <button class="btn-secundario" style="flex:1" onclick="fecharModal()">Cancelar</button>
      <button class="btn-primario btn-incorporar" style="flex:1" onclick="_cadSalvarRenome('${id}')">Salvar</button>
    </div>
  `);
  const inp = document.getElementById('cad-ren-nome');
  if (inp) setTimeout(() => { inp.focus(); inp.select(); }, 80);
}

async function _cadSalvarRenome(id) {
  const nome = document.getElementById('cad-ren-nome')?.value.trim();
  if (!nome) { mostrarToast('Informe o nome', 'erro'); return; }
  const chave = _cadChaves[_cadTab];
  const itens = (await cacheLer(chave)) || [];
  const item = itens.find(i => i.id === id);
  if (!item) { mostrarToast('Item não encontrado', 'erro'); return; }
  item.nome = nome;
  await cacheSalvar(chave, itens);
  try { await salvarCadastro(_cadTipos[_cadTab], item); } catch {}
  fecharModal();
  mostrarToast(`Renomeado para "${nome}"`, 'ok');
  _renderCadTab();
}

async function _cadDesativar(id, nome) {
  if (!confirm(`Desativar "${nome}"? O item não aparecerá mais nas buscas.`)) return;
  const chave = _cadChaves[_cadTab];
  const itens = (await cacheLer(chave)) || [];
  const item = itens.find(i => i.id === id);
  if (!item) return;
  item.ativo = false;
  await cacheSalvar(chave, itens);
  mostrarToast(`"${nome}" desativado`, 'ok');
  _renderCadTab();
}

// ── Helper global: busca genérica de cadastros ──────────────────

const _buscaCallbacks = {};
const _buscaItens = {};

async function buscaCadastroGenerico(tipo, texto, listaId, onSelect) {
  const lista = document.getElementById(listaId);
  if (!lista) return;
  _buscaCallbacks[listaId] = onSelect;
  if (!texto.trim()) { lista.innerHTML = ''; return; }

  const chaves = {
    grupo: 'grupos', subgrupo: 'subgrupos', setor: 'setores', local: 'locais',
    empresa: 'empresas', transportadora: 'transportadoras',
  };
  const itens = (await cacheLer(chaves[tipo])) || [];
  const grupos = tipo === 'subgrupo' ? (await cacheLer('grupos')) || [] : [];
  const setores = tipo === 'local' ? (await cacheLer('setores')) || [] : [];
  const norm = normalizar(texto);
  const encontrados = itens.filter(i => i.ativo !== false && normalizar(i.nome).includes(norm)).slice(0, 12);

  _buscaItens[listaId] = encontrados.map(i => {
    if (tipo === 'subgrupo' && i.grupo_id) {
      const g = grupos.find(g => g.id === i.grupo_id);
      return { ...i, _grupoNome: g?.nome || '' };
    }
    if (tipo === 'local' && i.setor_id) {
      const s = setores.find(s => s.id === i.setor_id);
      return { ...i, _setorNome: s?.nome || '' };
    }
    return i;
  });

  lista.innerHTML = _buscaItens[listaId].map((item, idx) => {
    let extra = '';
    if (tipo === 'subgrupo' && item._grupoNome) extra = ` · <span style="opacity:.5;font-size:12px">${escHTML(item._grupoNome)}</span>`;
    if (tipo === 'local' && item._setorNome) extra = ` · <span style="opacity:.5;font-size:12px">${escHTML(item._setorNome)}</span>`;
    return `<div class="sugestao-item" onclick="_buscaCbIdx('${listaId}',${idx})">${escHTML(item.nome)}${extra}</div>`;
  }).join('') + (encontrados.length === 0
    ? `<div class="sugestao-item sugestao-novo" onclick="criarCadastroGenerico('${tipo}','${escHTML(texto).replace(/'/g,"&#39;")}','${listaId}')">+ Adicionar "${escHTML(texto)}" como novo ${tipo}</div>`
    : '');
}

function _buscaCbIdx(listaId, idx) {
  const item = (_buscaItens[listaId] || [])[idx];
  const cb = _buscaCallbacks[listaId];
  const lista = document.getElementById(listaId);
  if (lista) lista.innerHTML = '';
  if (cb && item) cb(item.id, item.nome, item);
}

async function criarCadastroGenerico(tipo, nome, listaId) {
  const id = crypto.randomUUID();
  const dados = { id, nome, ativo: true };
  const chaves = {
    grupo: 'grupos', subgrupo: 'subgrupos', setor: 'setores', local: 'locais',
    empresa: 'empresas', transportadora: 'transportadoras',
  };
  const chave = chaves[tipo];
  if (!chave) return;
  const itens = (await cacheLer(chave)) || [];
  itens.push(dados);
  await cacheSalvar(chave, itens);
  try { await salvarCadastro(tipo, dados); } catch {}
  const cb = _buscaCallbacks[listaId];
  const lista = document.getElementById(listaId);
  if (lista) lista.innerHTML = '';
  if (cb) cb(id, nome, dados);
  mostrarToast(`"${nome}" criado`, 'ok');
}
