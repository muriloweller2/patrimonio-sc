// patrimonio-sc — Tela de Cadastros (Etapa 3 / spec 5.2)

let _cadTab = 'setores';
const _cadChaves = {
  setores: 'setores', locais: 'locais', grupos: 'grupos', subgrupos: 'subgrupos',
  empresas: 'empresas', transportadoras: 'transportadoras', responsaveisFinanceiro: 'responsaveisFinanceiro',
  pessoas: 'pessoas',
};
const _cadTipos = {
  setores: 'setor', locais: 'local', grupos: 'grupo', subgrupos: 'subgrupo',
  empresas: 'empresa', transportadoras: 'transportadora', responsaveisFinanceiro: 'responsavelFinanceiro',
  pessoas: 'pessoa',
};
const _cadNomes = {
  setores: 'Setores', locais: 'Locais', grupos: 'Grupos', subgrupos: 'Subgrupos',
  pessoas: 'Pessoas',
  empresas: 'Empresas', transportadoras: 'Transportadoras', responsaveisFinanceiro: 'Responsáveis',
};

async function iniciarCadastros() {
  navegar('cadastros');
  document.getElementById('tela-cadastros').innerHTML = _htmlCadastros();
  _renderCadTab();
}

function _htmlCadastros() {
  return `
    ${cabForm("voltarTela('mais')", 'Cadastros', 'Listas usadas nos formulários')}
    <div class="cad-tabs" id="cad-tabs-row">
      ${Object.entries(_cadNomes).map(([id, label]) =>
        `<button id="tab-${id}" class="tab-btn ${_cadTab === id ? 'tab-ativo' : ''}" onclick="_mudarCadTab('${id}')">${label}</button>`
      ).join('')}
    </div>
    <div class="cad-barra">
      <div class="cad-busca-caixa">${ic('busca')}<input type="text" id="cad-busca" class="campo-busca" placeholder="Buscar..."
        oninput="_renderCadTab()"></div>
      <button class="btn-quadrado btn-quadrado-primario" onclick="_cadNovo()" title="Novo">${ic('mais')}</button>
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
    .filter(i => i.ativo !== false && String(i.ativo).toUpperCase() !== 'FALSE' &&
      (!busca || normalizar(`${i.nome} ${i.cargo || ''}`).includes(busca)))
    .sort((a, b) => normalizar(a.nome).localeCompare(normalizar(b.nome)));

  if (filtrados.length === 0) {
    lista.innerHTML = `<div class="form-vazio">Nenhum item encontrado</div>`;
    return;
  }

  // Para subgrupos e locais, buscar o pai
  const grupos = _cadTab === 'subgrupos' ? (await cacheLer('grupos')) || [] : [];
  const setores = _cadTab === 'locais' ? (await cacheLer('setores')) || [] : [];

  const icTab = { setores: 'hospital', locais: 'local', grupos: 'pastas', subgrupos: 'pasta', empresas: 'caixa', transportadoras: 'caminhao', responsaveisFinanceiro: 'usuario', pessoas: 'usuario' }[_cadTab] || 'pasta';
  lista.innerHTML = `<section class="form-card cad-card"><div class="form-card-tit"><span class="form-card-ic c-azul">${ic(icTab)}</span><span>${_cadNomes[_cadTab] || ''}</span><span class="form-card-sub">${filtrados.length}</span></div>` + filtrados.map(item => {
    let extra = '';
    if (_cadTab === 'subgrupos' && item.grupo_id) {
      const g = grupos.find(g => g.id === item.grupo_id);
      if (g) extra = `<div class="cad-sub">${escHTML(g.nome)}</div>`;
    }
    if (_cadTab === 'locais' && item.setor_id) {
      const s = setores.find(s => s.id === item.setor_id);
      if (s) extra = `<div class="cad-sub">${escHTML(s.nome)}</div>`;
    }
    if (_cadTab === 'pessoas') {
      const partes = [item.cargo, item.whatsapp ? _trTelVisivel(item.whatsapp) : '', item.documento ? 'Doc. ' + item.documento : ''].filter(Boolean);
      if (partes.length) extra = `<div class="cad-sub">${escHTML(partes.join(' · '))}</div>`;
    }
    return `
      <div class="cad-item">
        <div class="cad-item-txt">
          <div class="cad-nome">${escHTML(item.nome)}</div>
          ${extra}
        </div>
        <button onclick="_cadRenomear('${item.id}','${escHTML(item.nome).replace(/'/g,"\\'")}')" class="btn-icone" title="Editar">${ic('lapis')}</button>
        <button onclick="_cadDesativar('${item.id}','${escHTML(item.nome).replace(/'/g,"\\'")}')" class="btn-icone cad-desativar" title="Desativar">${ic('lixeira')}</button>
      </div>
    `;
  }).join('') + '</section>';
}

function _cadNovo() {
  if (_cadTab === 'pessoas') { _pessoaForm(); return; }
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
      <button onclick="fecharModal()" class="btn-icone">${ic('fechar')}</button>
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
  const tipo = _cadTipos[_cadTab];
  const nome = document.getElementById('cad-novo-nome')?.value;
  const pai = document.getElementById('cad-novo-setor-id')?.value || document.getElementById('cad-novo-grupo-id')?.value || '';
  const item = await salvarNovoCadastro(tipo, nome, pai);
  if (!item || item._existente) return;
  fecharModal();
  _renderCadTab();
}

function _cadRenomear(id, nomeAtual) {
  if (_cadTab === 'pessoas') { _pessoaForm(id); return; }
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
      <h3>Renomear</h3>
      <button onclick="fecharModal()" class="btn-icone">${ic('fechar')}</button>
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
  const dup = await cadastroDuplicado(_cadTipos[_cadTab], nome, id);
  if (dup) { mostrarToast(`Já existe "${dup.nome}"`, 'erro'); return; }
  try { await salvarCadastro(_cadTipos[_cadTab], { ...item, nome }); }
  catch (e) { mostrarToast('Erro ao salvar: ' + e.message, 'erro'); return; }
  item.nome = nome;
  await cacheSalvar(chave, itens);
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
  try { await salvarCadastro(_cadTipos[_cadTab], { ...item, ativo: false }); }
  catch (e) { mostrarToast('Erro ao salvar: ' + e.message, 'erro'); return; }
  item.ativo = false;
  await cacheSalvar(chave, itens);
  mostrarToast(`"${nome}" desativado`, 'ok');
  _renderCadTab();
}

// ── Pessoas: nome, cargo, WhatsApp e documento ──────────────────

async function _pessoaForm(id) {
  const p = id ? ((await cacheLer('pessoas')) || []).find(x => x.id === id) || {} : {};
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
      <h3>${id ? 'Editar pessoa' : 'Nova pessoa'}</h3>
      <button onclick="fecharModal()" class="btn-icone">${ic('fechar')}</button>
    </div>
    <div class="campo-grupo"><label class="campo-label">Nome *</label>
      <input id="pes-nome" type="text" class="campo-input" value="${escHTML(p.nome || '')}"></div>
    <div class="campo-grupo"><label class="campo-label">Cargo / função</label>
      <input id="pes-cargo" type="text" class="campo-input" placeholder="Ex.: Enfermeira chefe, Financeiro, Técnico" value="${escHTML(p.cargo || '')}"></div>
    <div class="campo-grupo"><label class="campo-label">WhatsApp</label>
      <input id="pes-tel" type="tel" class="campo-input" placeholder="Com DDD (ex.: 18 99999-9999)" value="${escHTML(p.whatsapp ? _trTelVisivel(p.whatsapp) : '')}"></div>
    <div class="campo-grupo"><label class="campo-label">Documento (opcional)</label>
      <input id="pes-doc" type="text" class="campo-input" placeholder="RG, CPF ou crachá" value="${escHTML(p.documento || '')}"></div>
    <div style="display:flex;gap:8px">
      <button class="btn-secundario" style="flex:1" onclick="fecharModal()">Cancelar</button>
      <button class="btn-primario btn-incorporar" style="flex:1" onclick="_pessoaSalvar('${id || ''}')">Salvar</button>
    </div>`);
  setTimeout(() => document.getElementById('pes-nome')?.focus(), 80);
}

async function _pessoaSalvar(id) {
  const v = k => document.getElementById(k)?.value.trim() || '';
  const nome = v('pes-nome').replace(/\s+/g, ' ');
  if (!nome) { mostrarToast('Informe o nome', 'erro'); return; }
  const dup = await cadastroDuplicado('pessoa', nome, id || undefined);
  if (dup) { mostrarToast(`Já existe "${dup.nome}"`, 'erro'); return; }
  const dados = { id: id || crypto.randomUUID(), nome, cargo: v('pes-cargo'), whatsapp: _trTelCompleto(v('pes-tel')), documento: v('pes-doc'), ativo: true };
  try { await salvarCadastro('pessoa', dados); }
  catch (e) { mostrarToast('Erro ao salvar: ' + e.message, 'erro'); return; }
  const itens = (await cacheLer('pessoas')) || [];
  const i = itens.findIndex(x => x.id === dados.id);
  if (i >= 0) itens[i] = { ...itens[i], ...dados }; else itens.push(dados);
  await cacheSalvar('pessoas', itens);
  fecharModal();
  mostrarToast(`${nome} salvo ✓`, 'ok');
  _renderCadTab();
}

// ── Helpers globais de cadastros ────────────────────────────────

const _CAD_CHAVE = {
  grupo: 'grupos', subgrupo: 'subgrupos', setor: 'setores', local: 'locais',
  empresa: 'empresas', transportadora: 'transportadoras', responsavelFinanceiro: 'responsaveisFinanceiro', pessoa: 'pessoas',
};
const _CAD_ROTULO = { grupo: 'grupo', subgrupo: 'subgrupo', setor: 'setor', local: 'local', empresa: 'empresa', transportadora: 'transportadora', responsavelFinanceiro: 'responsável', pessoa: 'pessoa' };
const _CAD_FEM = new Set(['empresa', 'transportadora', 'pessoa']);
const _cadNovoRot = (tipo, maiusc) => `${maiusc ? 'N' : 'n'}ov${_CAD_FEM.has(tipo) ? 'a' : 'o'} ${_CAD_ROTULO[tipo] || tipo}`;
// cadastro "pai": subgrupo pertence a um grupo, local pertence a um setor
const _CAD_PAI = { subgrupo: { tipo: 'grupo', campo: 'grupo_id' }, local: { tipo: 'setor', campo: 'setor_id' } };

// Já existe item ativo com o mesmo nome (ignora maiúsculas e acentos)?
async function cadastroDuplicado(tipo, nome, ignorarId) {
  const itens = (await cacheLer(_CAD_CHAVE[tipo])) || [];
  const n = normalizar(nome).replace(/\s+/g, ' ').trim();
  return itens.find(i => i.ativo !== false && i.ativo !== 'FALSE' && i.id !== ignorarId &&
    normalizar(i.nome).replace(/\s+/g, ' ').trim() === n) || null;
}

let _cadUltimoErro = '';
// Cria um cadastro (bloqueia nome repetido). Devolve o item criado, o existente ou null.
async function salvarNovoCadastro(tipo, nome, paiId) {
  nome = String(nome || '').trim().replace(/\s+/g, ' ');
  if (!nome) { mostrarToast('Informe o nome', 'erro'); return null; }
  const dup = await cadastroDuplicado(tipo, nome);
  if (dup) { mostrarToast(`Já existe ${_CAD_ROTULO[tipo]} "${dup.nome}"`, 'erro'); return { ...dup, _existente: true }; }
  const dados = { id: crypto.randomUUID(), nome, ativo: true };
  if (_CAD_PAI[tipo] && paiId) dados[_CAD_PAI[tipo].campo] = paiId;
  try {
    await salvarCadastro(tipo, dados);
  } catch (e) {
    // a planilha já tinha (salvo em outro aparelho, ou a resposta anterior se perdeu): usa o que está lá
    if (/^Já existe/.test(e.message)) {
      await carregarTudo().catch(() => {});
      const la = await cadastroDuplicado(tipo, nome);
      if (la) { mostrarToast(`"${la.nome}" já estava cadastrado ✓`, 'ok'); return la; }
    }
    mostrarToast('Erro ao salvar: ' + e.message, 'erro');
    _cadUltimoErro = e.message;
    return null;
  }
  const chave = _CAD_CHAVE[tipo];
  const itens = (await cacheLer(chave)) || [];
  if (!itens.some(i => i.id === dados.id)) itens.push(dados);
  await cacheSalvar(chave, itens);
  if (typeof carregarCacheBusca === 'function') carregarCacheBusca();
  mostrarToast(`${_CAD_ROTULO[tipo][0].toUpperCase() + _CAD_ROTULO[tipo].slice(1)} "${nome}" criado ✓`, 'ok');
  return dados;
}

// Modal de novo cadastro (usado pela busca e pela tela de cadastros)
async function abrirNovoCadastro(tipo, nomeInicial = '', onCriado) {
  const pai = _CAD_PAI[tipo];
  let opcoesPai = '';
  if (pai) {
    const itens = ((await cacheLer(_CAD_CHAVE[pai.tipo])) || []).filter(i => i.ativo !== false)
      .sort((a, b) => normalizar(a.nome).localeCompare(normalizar(b.nome)));
    opcoesPai = `<div class="campo-grupo">
      <label class="campo-label">${pai.tipo === 'grupo' ? 'Grupo' : 'Setor'} (opcional)</label>
      <select id="novo-cad-pai" class="campo-input"><option value="">—</option>
        ${itens.map(i => `<option value="${i.id}">${escHTML(i.nome)}</option>`).join('')}
      </select></div>`;
  }
  window._novoCadCb = onCriado;
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
      <h3>${_cadNovoRot(tipo, true)}</h3>
      <button onclick="fecharModal()" class="btn-icone">${ic('fechar')}</button>
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Nome *</label>
      <input id="novo-cad-nome" type="text" class="campo-input" value="${escHTML(nomeInicial)}"
        oninput="_novoCadAviso('${tipo}')" onkeydown="if(event.key==='Enter')_novoCadSalvar('${tipo}')">
      <div id="novo-cad-aviso" style="font-size:calc(12px * var(--ft, 1));color:#d9483b;margin-top:4px"></div>
    </div>
    ${opcoesPai}
    <div style="display:flex;gap:8px">
      <button class="btn-secundario" style="flex:1" onclick="fecharModal()">Cancelar</button>
      <button class="btn-primario btn-incorporar" style="flex:1" onclick="_novoCadSalvar('${tipo}')">Salvar</button>
    </div>
  `);
  setTimeout(() => { document.getElementById('novo-cad-nome')?.focus(); _novoCadAviso(tipo); }, 80);
}

async function _novoCadAviso(tipo) {
  const nome = document.getElementById('novo-cad-nome')?.value || '';
  const el = document.getElementById('novo-cad-aviso');
  if (!el) return;
  const dup = nome.trim() ? await cadastroDuplicado(tipo, nome) : null;
  el.textContent = dup ? `⚠️ Já existe "${dup.nome}" — não é possível repetir o nome` : '';
}

async function _novoCadSalvar(tipo) {
  const nome = document.getElementById('novo-cad-nome')?.value;
  const pai = document.getElementById('novo-cad-pai')?.value || '';
  const item = await salvarNovoCadastro(tipo, nome, pai);
  if (!item || item._existente) return;
  fecharModal();
  window._novoCadCb?.(item);
}

// ── Busca genérica nos campos (setor, local, grupo, subgrupo...) ─
// Ao tocar no campo: mostra a lista toda + "＋ Novo". Ao digitar: filtra.

const _buscaCallbacks = {};
const _buscaItens = {};
const _buscaTipos = {};

async function buscaCadastroGenerico(tipo, texto, listaId, onSelect) {
  const lista = document.getElementById(listaId);
  if (!lista || lista.dataset.salvando) return; // cadastro novo sendo salvo: espera
  _buscaCallbacks[listaId] = onSelect;
  _buscaTipos[listaId] = tipo;

  const itens = (await cacheLer(_CAD_CHAVE[tipo])) || [];
  const grupos = tipo === 'subgrupo' ? (await cacheLer('grupos')) || [] : [];
  const setores = tipo === 'local' ? (await cacheLer('setores')) || [] : [];
  const norm = normalizar(texto.trim());
  const encontrados = itens
    .filter(i => i.ativo !== false && (!norm || normalizar(i.nome).includes(norm)))
    .sort((a, b) => {
      // começa com o texto primeiro, depois alfabético
      const ia = normalizar(a.nome).startsWith(norm) ? 0 : 1, ib = normalizar(b.nome).startsWith(norm) ? 0 : 1;
      return ia - ib || normalizar(a.nome).localeCompare(normalizar(b.nome));
    })
    .slice(0, norm ? 30 : 100);

  _buscaItens[listaId] = encontrados.map(i => {
    if (tipo === 'subgrupo' && i.grupo_id) return { ...i, _grupoNome: grupos.find(g => g.id === i.grupo_id)?.nome || '' };
    if (tipo === 'local' && i.setor_id) return { ...i, _setorNome: setores.find(s => s.id === i.setor_id)?.nome || '' };
    return i;
  });
  const exato = texto.trim() && encontrados.some(i => normalizar(i.nome).trim() === norm);
  const rot = _CAD_ROTULO[tipo] || tipo;
  const botaoNovo = `<div class="sugestao-item sugestao-novo" onclick="_buscaNovoInline('${listaId}')">＋ ${texto.trim() && !exato ? `Adicionar "${escHTML(texto.trim())}" como ${_cadNovoRot(tipo)}` : _cadNovoRot(tipo, true)}</div>`;

  lista.innerHTML = botaoNovo + _buscaItens[listaId].map((item, idx) => {
    let extra = '';
    if (item._grupoNome) extra = ` · <span style="opacity:.5;font-size:calc(12px * var(--ft, 1))">${escHTML(item._grupoNome)}</span>`;
    if (item._setorNome) extra = ` · <span style="opacity:.5;font-size:calc(12px * var(--ft, 1))">${escHTML(item._setorNome)}</span>`;
    return `<div class="sugestao-item" onclick="_buscaCbIdx('${listaId}',${idx})">${escHTML(item.nome)}${extra}</div>`;
  }).join('') + (encontrados.length === 0 ? `<div class="sugestao-item" style="opacity:.6;cursor:default">${_CAD_FEM.has(tipo) ? 'Nenhuma' : 'Nenhum'} ${rot} ${_CAD_FEM.has(tipo) ? 'encontrada' : 'encontrado'}</div>` : '');
}

function _buscaCbIdx(listaId, idx) {
  const item = (_buscaItens[listaId] || [])[idx];
  const cb = _buscaCallbacks[listaId];
  const lista = document.getElementById(listaId);
  if (lista) lista.innerHTML = '';
  if (cb && item) cb(item.id, item.nome, item);
}

// Formulário de novo cadastro DENTRO da lista (funciona até dentro de outro modal)
async function _buscaNovoInline(listaId) {
  const lista = document.getElementById(listaId);
  const tipo = _buscaTipos[listaId];
  if (!lista || !tipo) return;
  const campo = lista.parentElement?.querySelector('input[type="text"],input:not([type])');
  const texto = campo?.value.trim() || '';
  const pai = _CAD_PAI[tipo];
  let selPai = '';
  if (pai) {
    const itens = ((await cacheLer(_CAD_CHAVE[pai.tipo])) || []).filter(i => i.ativo !== false)
      .sort((a, b) => normalizar(a.nome).localeCompare(normalizar(b.nome)));
    selPai = `<select id="${listaId}-novo-pai" class="campo-input" style="margin-top:6px">
      <option value="">${pai.tipo === 'grupo' ? 'Grupo' : 'Setor'} (opcional)</option>
      ${itens.map(i => `<option value="${i.id}">${escHTML(i.nome)}</option>`).join('')}</select>`;
  }
  lista.innerHTML = `<div class="sugestao-novo-form" onclick="event.stopPropagation()">
    <div style="font-weight:600;margin-bottom:6px">${_cadNovoRot(tipo, true)}</div>
    <input id="${listaId}-novo-nome" type="text" class="campo-input" value="${escHTML(texto)}" placeholder="Nome"
      oninput="_buscaNovoAviso('${listaId}')" onkeydown="if(event.key==='Enter')_buscaNovoSalvar('${listaId}')">
    <div id="${listaId}-novo-aviso" style="font-size:calc(12px * var(--ft, 1));color:#d9483b;margin-top:4px"></div>
    ${selPai}
    <div style="display:flex;gap:8px;margin-top:8px">
      <button class="btn-secundario" style="flex:1" onclick="document.getElementById('${listaId}').innerHTML=''">Cancelar</button>
      <button class="btn-primario btn-incorporar" style="flex:1" onclick="_buscaNovoSalvar('${listaId}')">Salvar</button>
    </div></div>`;
  setTimeout(() => { document.getElementById(`${listaId}-novo-nome`)?.focus(); _buscaNovoAviso(listaId); }, 50);
}

async function _buscaNovoAviso(listaId) {
  const nome = document.getElementById(`${listaId}-novo-nome`)?.value || '';
  const el = document.getElementById(`${listaId}-novo-aviso`);
  const dup = nome.trim() ? await cadastroDuplicado(_buscaTipos[listaId], nome) : null;
  if (el) el.innerHTML = dup ? `⚠️ Já existe "${escHTML(dup.nome)}" — <a href="#" onclick="event.preventDefault();_buscaUsarExistente('${listaId}','${dup.id}')">usar este</a>` : '';
}

async function _buscaUsarExistente(listaId, id) {
  const item = ((await cacheLer(_CAD_CHAVE[_buscaTipos[listaId]])) || []).find(i => i.id === id);
  const lista = document.getElementById(listaId);
  if (lista) lista.innerHTML = '';
  if (item) _buscaCallbacks[listaId]?.(item.id, item.nome, item);
}

async function _buscaNovoSalvar(listaId) {
  const tipo = _buscaTipos[listaId];
  const nome = document.getElementById(`${listaId}-novo-nome`)?.value;
  const pai = document.getElementById(`${listaId}-novo-pai`)?.value || '';
  const lista = document.getElementById(listaId);
  if (!lista || lista.dataset.salvando) return;
  const cb = _buscaCallbacks[listaId];
  const btn = [...lista.querySelectorAll('button')].pop();
  lista.dataset.salvando = '1'; // não fecha nem redesenha até a planilha responder
  if (btn) { btn.disabled = true; btn.textContent = 'Salvando…'; }
  _cadUltimoErro = '';
  let item = null;
  try { item = await salvarNovoCadastro(tipo, nome, pai); } finally { delete lista.dataset.salvando; }
  if (!item || item._existente) {
    if (btn) { btn.disabled = false; btn.textContent = 'Salvar'; }
    await _buscaNovoAviso(listaId);
    const av = document.getElementById(`${listaId}-novo-aviso`);
    if (!item && av && _cadUltimoErro) av.textContent = `⚠️ Não foi salvo: ${_cadUltimoErro}`;
    return;
  }
  if (!lista.isConnected) return; // saiu da tela: o cadastro já está na lista
  lista.innerHTML = '';
  cb?.(item.id, item.nome, item);
  return;
  _buscaCallbacks[listaId]?.(item.id, item.nome, item);
}

// compatibilidade
async function criarCadastroGenerico(tipo, nome, listaId) {
  const item = await salvarNovoCadastro(tipo, nome);
  if (!item) return;
  const lista = document.getElementById(listaId);
  if (lista) lista.innerHTML = '';
  _buscaCallbacks[listaId]?.(item.id, item.nome, item);
}

// Mudou o texto à mão: a escolha anterior deixa de valer (senão salvava o item antigo sem avisar)
document.addEventListener('input', e => {
  if (e.isTrusted && e.target.tagName === 'INPUT' && /buscaCadastro/.test(e.target.getAttribute('oninput') || '')) {
    e.target.closest('.campo-grupo')?.querySelectorAll('input[type="hidden"]').forEach(h => { h.value = ''; });
  }
}, true);

// Digitou o nome inteiro e saiu do campo sem tocar na lista: escolhe o item, se só houver um com esse nome
document.addEventListener('focusout', e => {
  const t = e.target;
  if (t.tagName !== 'INPUT' || !/buscaCadastro/.test(t.getAttribute('oninput') || '')) return;
  const grupo = t.closest('.campo-grupo'), lista = grupo?.querySelector('.lista-sugestoes'), hid = grupo?.querySelector('input[type="hidden"]');
  if (!lista || !hid) return;
  setTimeout(() => {
    if (!t.isConnected || document.activeElement === t || hid.value || lista.dataset.salvando || lista.querySelector('.sugestao-novo-form')) return;
    const n = normalizar(t.value.trim());
    const iguais = n ? (_buscaItens[lista.id] || []).filter(i => normalizar(i.nome).trim() === n) : [];
    if (iguais.length === 1) _buscaCbIdx(lista.id, _buscaItens[lista.id].indexOf(iguais[0]));
  }, 400);
});

// Ao tocar num campo de busca de cadastro, já mostra a lista; tocar fora fecha.
document.addEventListener('focusin', e => {
  const t = e.target;
  if (t.tagName === 'INPUT' && /buscaCadastro/.test(t.getAttribute('oninput') || '')) {
    t.dispatchEvent(new Event('input', { bubbles: true }));
  }
});
document.addEventListener('pointerdown', e => {
  document.querySelectorAll('.lista-sugestoes').forEach(l => {
    if (!l.innerHTML || l.dataset.salvando) return;
    const grupo = l.closest('.campo-grupo') || l.parentElement;
    if (grupo && !grupo.contains(e.target)) l.innerHTML = '';
  });
});
