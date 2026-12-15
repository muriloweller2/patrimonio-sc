// patrimonio-sc — Tela de Cadastros (Etapa 3 / spec 5.2)

let _cadTab = 'pessoas';
const _cadChaves = {
  setores: 'setores', locais: 'locais', grupos: 'grupos', subgrupos: 'subgrupos',
  empresas: 'empresas', transportadoras: 'transportadoras', responsaveisFinanceiro: 'responsaveisFinanceiro',
  pessoas: 'pessoas', pessoasEmpresas: 'pessoas',
};
const _cadTipos = {
  setores: 'setor', locais: 'local', grupos: 'grupo', subgrupos: 'subgrupo',
  empresas: 'empresa', transportadoras: 'transportadora', responsaveisFinanceiro: 'responsavelFinanceiro',
  pessoas: 'pessoa', pessoasEmpresas: 'pessoa',
};
const _cadNomes = {
  pessoas: 'Pessoas do hospital', empresas: 'Empresas', pessoasEmpresas: 'Pessoas das empresas', transportadoras: 'Transportadoras',
  setores: 'Setores', locais: 'Locais', grupos: 'Grupos', subgrupos: 'Subgrupos', responsaveisFinanceiro: 'Responsáveis',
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
  const tab = _cadTab;
  const pessoas = (await cacheLer('pessoas')) || [];
  const onde = await cadVinculos();
  const chave = _cadChaves[tab];
  const itens = (await cacheLer(chave)) || [];
  if (tab !== _cadTab) return; // trocou de aba enquanto lia
  const busca = normalizar(document.getElementById('cad-busca')?.value || '');
  const filtrados = itens
    .filter(i => i.ativo !== false && String(i.ativo).toUpperCase() !== 'FALSE' &&
      (!busca || normalizar(`${i.nome} ${i.cargo || ''} ${_cadTipos[tab] === 'pessoa' ? onde.nome(i.empresa_id) : ''} ${_cadGente(pessoas, i.id, tab).map(p => p.nome).join(' ')}`).includes(busca)))
    .sort((a, b) => normalizar(a.nome).localeCompare(normalizar(b.nome)));

  if (_cadTipos[tab] === 'pessoa') { lista.innerHTML = _cadPessoasHTML(filtrados, tab, onde); return; }

  if (filtrados.length === 0) {
    lista.innerHTML = `<div class="form-vazio">Nenhum item encontrado</div>`;
    return;
  }

  const icTab = { setores: 'hospital', locais: 'local', grupos: 'pastas', subgrupos: 'pasta', empresas: 'caixa', transportadoras: 'caminhao', responsaveisFinanceiro: 'usuario' }[_cadTab] || 'pasta';
  const cartao = (titulo, icone, cor, itens, botao = '') => `<section class="form-card cad-card"><div class="form-card-tit"><span class="form-card-ic c-${cor}">${ic(icone)}</span><span>${escHTML(titulo)}</span><span class="form-card-sub">${itens.length}</span>${botao}</div>${itens.map(linha).join('')}</section>`;
  const linha = item => {
    let extra = '';
    const comGente = tab === 'empresas' || tab === 'transportadoras';
    if (comGente) {
      const gente = _cadGente(pessoas, item.id, tab);
      extra = `<div class="cad-sub">${gente.length ? `${gente.length} pessoa${gente.length > 1 ? 's' : ''}: ${escHTML(gente.map(p => p.nome).join(', '))}` : 'Nenhuma pessoa ligada'}</div>`;
    }
    return `
      <div class="cad-item">
        <div class="cad-item-txt">
          <div class="cad-nome">${escHTML(item.nome)}</div>
          ${extra}
        </div>
        ${comGente ? `<button onclick="_pessoaForm('', '${item.id}')" class="btn-icone" title="Adicionar pessoa">${ic('usuario')}${ic('mais')}</button>` : ''}
        <button onclick="_cadRenomear('${item.id}','${escHTML(item.nome).replace(/'/g,"\\'")}')" class="btn-icone" title="Editar">${ic('lapis')}</button>
        <button onclick="_cadDesativar('${item.id}','${escHTML(item.nome).replace(/'/g,"\\'")}')" class="btn-icone cad-desativar" title="Desativar">${ic('lixeira')}</button>
      </div>
    `;
  };
  const tipo = _cadTipos[tab], pai = _CAD_PAI[tipo];
  if (!pai) { lista.innerHTML = cartao(_cadNomes[tab] || '', icTab, 'azul', filtrados); return; }

  // Subgrupos dentro do seu grupo, locais dentro do seu setor; os soltos primeiro, para vincular
  const pais = await _cadPais(tipo);
  if (tab !== _cadTab) return;
  const soltos = filtrados.filter(i => _cadSemPai(tipo, i, pais));
  let html = '';
  if (soltos.length) {
    const ops = await _cadOpcoesPai(tipo, '');
    html = `<section class="form-card cad-card"><div class="form-card-tit"><span class="form-card-ic c-laranja">${ic('alerta')}</span><span>Sem ${pai.tipo}: escolha</span><span class="form-card-sub">${soltos.length}</span></div>
      <p class="form-dica" style="margin:0 0 6px">Enquanto não tiver ${pai.tipo}, não aparece nas buscas dos formulários.</p>
      ${soltos.map(i => `<div class="cad-item" style="flex-wrap:wrap"><div class="cad-item-txt"><div class="cad-nome">${escHTML(i.nome)}</div></div>
        <button onclick="_cadDesativar('${i.id}')" class="btn-icone cad-desativar" title="Desativar">${ic('lixeira')}</button>
        <select class="campo-input" style="width:100%" onchange="_cadVincular('${i.id}', this)">${ops}</select></div>`).join('')}</section>`;
  }
  const porPai = {};
  filtrados.forEach(i => { if (!_cadSemPai(tipo, i, pais)) (porPai[i[pai.campo]] = porPai[i[pai.campo]] || []).push(i); });
  html += Object.keys(porPai).sort((a, b) => normalizar(pais[a].nome).localeCompare(normalizar(pais[b].nome)))
    .map(id => cartao(pais[id].nome, icTab, 'azul', porPai[id], `<button class="btn-icone" style="margin-left:8px" title="Novo em ${escHTML(pais[id].nome)}" onclick="_cadNovo('${id}')">${ic('mais')}</button>`)).join('');
  lista.innerHTML = html;
}

async function _cadVincular(id, sel) {
  const tipo = _cadTipos[_cadTab], paiId = sel.value;
  const item = ((await cacheLer(_cadChaves[_cadTab])) || []).find(i => i.id === id);
  if (!item || !paiId) return;
  const dup = await cadastroDuplicado(tipo, item.nome, id, undefined, paiId);
  if (dup && dup[_CAD_PAI[tipo].campo] === paiId) { sel.value = ''; mostrarToast(`Já existe "${dup.nome}" nesse ${_CAD_PAI[tipo].tipo}`, 'erro'); return; }
  sel.disabled = true;
  try { await _cadGravarPai(tipo, item, item.nome, paiId); }
  catch (e) { sel.disabled = false; sel.value = ''; mostrarToast('Erro ao salvar: ' + e.message, 'erro'); return; }
  mostrarToast(`"${item.nome}" vinculado ✓`, 'ok');
  _renderCadTab();
}

async function _cadNovo(paiId = '') {
  if (_cadTipos[_cadTab] === 'pessoa') { _pessoaForm('', _cadTab === 'pessoas' ? VINC_HOSPITAL : ''); return; }
  const nomeTipo = _cadTipos[_cadTab] || 'item';
  const nomeLabel = _cadNomes[_cadTab] || 'Item';
  const extraHtml = _CAD_PAI[nomeTipo] ? `
    <div class="campo-grupo">
      <label class="campo-label">${_cadPaiRot(nomeTipo)} *</label>
      <select id="cad-novo-pai" class="campo-input">${await _cadOpcoesPai(nomeTipo, paiId)}</select>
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
  const pai = document.getElementById('cad-novo-pai')?.value || '';
  const item = await salvarNovoCadastro(tipo, nome, pai);
  if (!item || item._existente) return;
  fecharModal();
  _renderCadTab();
}

async function _cadRenomear(id, nomeAtual) {
  const tipo = _cadTipos[_cadTab], pai = _CAD_PAI[tipo];
  const item = ((await cacheLer(_cadChaves[_cadTab])) || []).find(i => i.id === id) || {};
  const campoPai = pai ? `<div class="campo-grupo"><label class="campo-label">${_cadPaiRot(tipo)} *</label>
      <select id="cad-ren-pai" class="campo-input">${await _cadOpcoesPai(tipo, item[pai.campo])}</select>
      <p class="form-dica">Se mudar, os bens deste ${_CAD_ROTULO[tipo]} acompanham.</p></div>` : '';
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
      <h3>${pai ? 'Editar ' + _CAD_ROTULO[tipo] : 'Renomear'}</h3>
      <button onclick="fecharModal()" class="btn-icone">${ic('fechar')}</button>
    </div>
    <div class="campo-grupo">
      <input id="cad-ren-nome" type="text" class="campo-input" value="${escHTML(nomeAtual)}"
        onkeydown="if(event.key==='Enter')_cadSalvarRenome('${id}')">
    </div>
    ${campoPai}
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
  const tipo = _cadTipos[_cadTab], pai = _CAD_PAI[tipo];
  const paiId = document.getElementById('cad-ren-pai')?.value || '';
  if (pai && !paiId) { mostrarToast(`Escolha o ${pai.tipo}`, 'erro'); return; }
  const dup = await cadastroDuplicado(tipo, nome, id, undefined, paiId);
  if (dup) { mostrarToast(`Já existe "${dup.nome}"`, 'erro'); return; }
  if (pai) {
    try { await _cadGravarPai(tipo, item, nome, paiId); }
    catch (e) { mostrarToast('Erro ao salvar: ' + e.message, 'erro'); return; }
    fecharModal(); mostrarToast(`"${nome}" salvo ✓`, 'ok'); _renderCadTab();
    return;
  }
  try { await salvarCadastro(_cadTipos[_cadTab], { ...item, nome }); }
  catch (e) { mostrarToast('Erro ao salvar: ' + e.message, 'erro'); return; }
  item.nome = nome;
  await cacheSalvar(chave, itens);
  fecharModal();
  mostrarToast(`Renomeado para "${nome}"`, 'ok');
  _renderCadTab();
}

async function _cadDesativar(id, nome) {
  const chave = _cadChaves[_cadTab];
  const itens = (await cacheLer(chave)) || [];
  const item = itens.find(i => i.id === id);
  if (!item) return;
  nome = item.nome;
  const tipoFilho = { setores: 'local', grupos: 'subgrupo' }[_cadTab];
  if (tipoFilho) {
    const n = ((await cacheLer(_CAD_CHAVE[tipoFilho])) || []).filter(x => _cadAtivo(x) && x[_CAD_PAI[tipoFilho].campo] === id).length;
    if (n) { mostrarToast(`"${nome}" tem ${n} ${tipoFilho === 'local' ? (n > 1 ? 'locais' : 'local') : 'subgrupo' + (n > 1 ? 's' : '')}: mude ou desative antes`, 'erro'); return; }
  }
  if (!confirm(`Desativar "${nome}"? O item não aparecerá mais nas buscas.`)) return;
  try { await salvarCadastro(_cadTipos[_cadTab], { ...item, ativo: false }); }
  catch (e) { mostrarToast('Erro ao salvar: ' + e.message, 'erro'); return; }
  item.ativo = false;
  await cacheSalvar(chave, itens);
  mostrarToast(`"${nome}" desativado`, 'ok');
  _renderCadTab();
}

// ── Pessoas: nome, cargo, WhatsApp e documento ──────────────────

// Onde a pessoa trabalha (empresa_id): 'HOSPITAL', o id da empresa/transportadora, ou vazio (ainda não informado)
const VINC_HOSPITAL = 'HOSPITAL';
const _cadAtivo = x => x.ativo !== false && String(x.ativo).toUpperCase() !== 'FALSE';

async function cadVinculos() {
  const emp = (await cacheLer('empresas')) || [], tra = (await cacheLer('transportadoras')) || [];
  const mapa = {};
  [...emp, ...tra].forEach(e => { mapa[e.id] = e.nome; });
  const ordem = l => l.filter(_cadAtivo).sort((a, b) => normalizar(a.nome).localeCompare(normalizar(b.nome)));
  return {
    empresas: ordem(emp), transportadoras: ordem(tra),
    nome: id => !id ? '' : id === VINC_HOSPITAL ? 'Hospital' : mapa[id] || 'Empresa excluída',
  };
}

// Pessoas ligadas a uma empresa ou transportadora
function _cadGente(pessoas, id, tab) {
  if (tab !== 'empresas' && tab !== 'transportadoras') return [];
  return pessoas.filter(p => p.empresa_id === id && _cadAtivo(p)).sort((a, b) => normalizar(a.nome).localeCompare(normalizar(b.nome)));
}

function _cadPessoasHTML(pessoas, tab, onde) {
  const linha = p => {
    const partes = [p.cargo, p.whatsapp ? _trTelVisivel(p.whatsapp) : '', p.documento ? 'Doc. ' + p.documento : ''].filter(Boolean);
    const semVinc = !p.empresa_id;
    return `<div class="cad-item" ${semVinc ? 'style="flex-wrap:wrap"' : ''}>
      <div class="cad-item-txt"><div class="cad-nome">${escHTML(p.nome)}</div>${partes.length ? `<div class="cad-sub">${escHTML(partes.join(' · '))}</div>` : ''}</div>
      <button onclick="_pessoaForm('${p.id}')" class="btn-icone" title="Editar">${ic('lapis')}</button>
      <button onclick="_cadDesativar('${p.id}')" class="btn-icone cad-desativar" title="Desativar">${ic('lixeira')}</button>
      ${semVinc ? `<div style="display:flex;gap:8px;width:100%">
        <button class="btn-secundario" style="flex:1" onclick="_pessoaVincular('${p.id}', this)">${ic('hospital')} Do hospital</button>
        <button class="btn-secundario" style="flex:1" onclick="_pessoaForm('${p.id}', '', true)">${ic('caixa')} De empresa</button></div>` : ''}
    </div>`;
  };
  const cartao = (titulo, icone, cor, ps) => `<section class="form-card cad-card"><div class="form-card-tit"><span class="form-card-ic c-${cor}">${ic(icone)}</span><span>${escHTML(titulo)}</span><span class="form-card-sub">${ps.length}</span></div>${ps.map(linha).join('')}</section>`;

  let html = '';
  if (tab === 'pessoas') {
    const doHosp = pessoas.filter(p => p.empresa_id === VINC_HOSPITAL);
    if (doHosp.length) html += cartao('Pessoas do hospital', 'hospital', 'azul', doHosp);
  } else {
    const ids = [...new Set(pessoas.map(p => p.empresa_id).filter(id => id && id !== VINC_HOSPITAL))]
      .sort((a, b) => normalizar(onde.nome(a)).localeCompare(normalizar(onde.nome(b))));
    ids.forEach(id => {
      const transp = onde.transportadoras.some(t => t.id === id);
      html += cartao(onde.nome(id), transp ? 'caminhao' : 'caixa', transp ? 'laranja' : 'azul', pessoas.filter(p => p.empresa_id === id));
    });
  }
  const sem = pessoas.filter(p => !p.empresa_id);
  if (sem.length) html = cartao('Diga onde trabalham', 'alerta', 'laranja', sem) + html;
  return html || '<div class="form-vazio">Nenhuma pessoa encontrada</div>';
}

// O vínculo só existe no Codigo.gs novo; com o antigo ele se perderia sem avisar
function _vinculoPronto() {
  if (_servidorTem('2026-12-10e')) return true;
  mostrarToast('Para separar as pessoas, atualize o Codigo.gs e toque em Sincronizar', 'erro');
  return false;
}

async function _pessoaGuardar(dados) {
  await salvarCadastro('pessoa', dados);
  const itens = (await cacheLer('pessoas')) || [];
  const i = itens.findIndex(x => x.id === dados.id);
  if (i >= 0) itens[i] = { ...itens[i], ...dados }; else itens.push(dados);
  await cacheSalvar('pessoas', itens);
}

async function _pessoaVincular(id, btn) {
  if (!_vinculoPronto()) return;
  const p = ((await cacheLer('pessoas')) || []).find(x => x.id === id);
  if (!p) return;
  btn.disabled = true;
  try { await _pessoaGuardar({ id: p.id, nome: p.nome, ativo: true, empresa_id: VINC_HOSPITAL }); }
  catch (e) { btn.disabled = false; mostrarToast('Erro ao salvar: ' + e.message, 'erro'); return; }
  mostrarToast(`${p.nome}: hospital ✓`, 'ok');
  _renderCadTab();
}

function _pessoaOndeMudou() {
  const nova = document.getElementById('pes-onde')?.value === 'NOVA';
  const g = document.getElementById('pes-nova-grupo');
  if (g) g.style.display = nova ? 'block' : 'none';
  if (nova) document.getElementById('pes-nova-emp')?.focus();
}

// vinculo: o que já vem escolhido ao cadastrar; soEmpresa: foco na escolha da empresa
async function _pessoaForm(id, vinculo = '', soEmpresa = false) {
  const p = id ? ((await cacheLer('pessoas')) || []).find(x => x.id === id) || {} : {};
  const onde = await cadVinculos();
  const atual = p.empresa_id || vinculo;
  const op = (v, n) => `<option value="${escHTML(v)}" ${v === atual ? 'selected' : ''}>${escHTML(n)}</option>`;
  const conhecido = !atual || atual === VINC_HOSPITAL || [...onde.empresas, ...onde.transportadoras].some(e => e.id === atual);
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
      <h3>${id ? 'Editar pessoa' : 'Nova pessoa'}</h3>
      <button onclick="fecharModal()" class="btn-icone">${ic('fechar')}</button>
    </div>
    <div class="campo-grupo"><label class="campo-label">Nome *</label>
      <input id="pes-nome" type="text" class="campo-input" value="${escHTML(p.nome || '')}"></div>
    <div class="campo-grupo"><label class="campo-label">Onde trabalha *</label>
      <select id="pes-onde" class="campo-input" onchange="_pessoaOndeMudou()">
        <option value="">Escolha...</option>
        ${soEmpresa ? '' : op(VINC_HOSPITAL, 'Hospital')}
        ${conhecido ? '' : op(atual, onde.nome(atual) + ' (desativada)')}
        ${onde.empresas.length ? `<optgroup label="Empresas">${onde.empresas.map(e => op(e.id, e.nome)).join('')}</optgroup>` : ''}
        ${onde.transportadoras.length ? `<optgroup label="Transportadoras">${onde.transportadoras.map(e => op(e.id, e.nome)).join('')}</optgroup>` : ''}
        <option value="NOVA">＋ Nova empresa...</option>
      </select>
      <div id="pes-nova-grupo" style="display:none;margin-top:8px"><input id="pes-nova-emp" type="text" class="campo-input" placeholder="Nome da nova empresa"></div></div>
    <div class="campo-grupo"><label class="campo-label">Cargo / função</label>
      <input id="pes-cargo" type="text" class="campo-input" placeholder="Ex.: Enfermeira chefe, Financeiro, Técnico" value="${escHTML(p.cargo || '')}"></div>
    <div class="campo-grupo"><label class="campo-label">WhatsApp</label>
      <input id="pes-tel" type="tel" class="campo-input" placeholder="Com DDD (ex.: 18 99999-9999)" value="${escHTML(p.whatsapp ? _trTelVisivel(p.whatsapp) : '')}"></div>
    <div class="campo-grupo"><label class="campo-label">Documento (opcional)</label>
      <input id="pes-doc" type="text" class="campo-input" placeholder="RG, CPF ou crachá" value="${escHTML(p.documento || '')}"></div>
    <div style="display:flex;gap:8px">
      <button class="btn-secundario" style="flex:1" onclick="fecharModal()">Cancelar</button>
      <button class="btn-primario btn-incorporar" style="flex:1" id="pes-salvar" onclick="_pessoaSalvar('${id || ''}')">Salvar</button>
    </div>`);
  if (!id) setTimeout(() => document.getElementById('pes-nome')?.focus(), 80);
}

async function _pessoaSalvar(id) {
  const v = k => document.getElementById(k)?.value.trim() || '';
  const nome = v('pes-nome').replace(/\s+/g, ' ');
  if (!nome) { mostrarToast('Informe o nome', 'erro'); return; }
  let onde = v('pes-onde');
  if (!onde) { mostrarToast('Escolha onde a pessoa trabalha', 'erro'); return; }
  if (!_vinculoPronto()) return;
  const btn = document.getElementById('pes-salvar');
  if (btn) btn.disabled = true;
  try { await _pessoaSalvarCom(id, nome, onde, v); } finally { if (btn) btn.disabled = false; }
}

async function _pessoaSalvarCom(id, nome, onde, v) {
  if (onde === 'NOVA') {
    if (!v('pes-nova-emp')) { mostrarToast('Informe o nome da empresa', 'erro'); return; }
    const emp = await cadastroDuplicado('empresa', v('pes-nova-emp')) || await salvarNovoCadastro('empresa', v('pes-nova-emp'));
    if (!emp) return;
    onde = emp.id;
  }
  const dup = await cadastroDuplicado('pessoa', nome, id || undefined, onde);
  if (dup) { mostrarToast(`Já existe "${dup.nome}"`, 'erro'); return; }
  const dados = { id: id || crypto.randomUUID(), nome, cargo: v('pes-cargo'), whatsapp: _trTelCompleto(v('pes-tel')), documento: v('pes-doc'), empresa_id: onde, ativo: true };
  try { await _pessoaGuardar(dados); }
  catch (e) { mostrarToast('Erro ao salvar: ' + e.message, 'erro'); return; }
  fecharModal();
  mostrarToast(`${nome}: salvo ✓`, 'ok');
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

// Campo do formulário que guarda o pai já escolhido: a lista do filho só mostra o que é dele
const _valCampo = id => () => document.getElementById(id)?.value || '';
const _CAD_PAI_ESCOLHIDO = {
  'inc-subgrupo-lista': _valCampo('inc-grupo-id'), 'inc-local-lista': _valCampo('inc-setor-id'),
  'alt-subgrupo-lista': _valCampo('alt-grupo-id'), 'lev-local-lista': _valCampo('lev-setor-id'),
  'trf-local-lista': _valCampo('trf-setor-id'), 'aj-local-lista': () => ajuste('setor_id') || '',
};
// Pais ativos por id
async function _cadPais(tipo) {
  const m = {};
  if (_CAD_PAI[tipo]) ((await cacheLer(_CAD_CHAVE[_CAD_PAI[tipo].tipo])) || []).filter(_cadAtivo).forEach(p => { m[p.id] = p; });
  return m;
}
const _cadSemPai = (tipo, item, pais) => !!_CAD_PAI[tipo] && !pais[item[_CAD_PAI[tipo].campo]];
// Item com o nome do pai junto (os formulários preenchem os dois campos)
async function _cadComPai(tipo, item) {
  if (!_CAD_PAI[tipo]) return item;
  const nome = (await _cadPais(tipo))[item[_CAD_PAI[tipo].campo]]?.nome || '';
  return { ...item, [tipo === 'subgrupo' ? '_grupoNome' : '_setorNome']: nome };
}
async function _cadOpcoesPai(tipo, atual) {
  return '<option value="">Escolha...</option>' + Object.values(await _cadPais(tipo))
    .sort((a, b) => normalizar(a.nome).localeCompare(normalizar(b.nome)))
    .map(p => `<option value="${p.id}" ${p.id === atual ? 'selected' : ''}>${escHTML(p.nome)}</option>`).join('');
}
const _cadPaiRot = tipo => _CAD_PAI[tipo].tipo === 'grupo' ? 'Grupo' : 'Setor';

// Liga um subgrupo a um grupo, ou um local a um setor. Os bens dele acompanham (o servidor faz o mesmo).
async function _cadGravarPai(tipo, item, nome, paiId) {
  const campo = _CAD_PAI[tipo].campo, bens = (await cacheLer('bens')) || [];
  const dele = bens.filter(b => b[tipo + '_id'] === item.id && b[campo] !== paiId);
  if (item[campo] !== paiId && !_servidorTem('2026-12-15b')) throw new Error('atualize o Codigo.gs e toque em Sincronizar');
  await salvarCadastro(tipo, { ...item, nome, [campo]: paiId });
  const itens = (await cacheLer(_CAD_CHAVE[tipo])) || [];
  const i = itens.findIndex(x => x.id === item.id);
  if (i >= 0) itens[i] = { ...itens[i], nome, [campo]: paiId };
  await cacheSalvar(_CAD_CHAVE[tipo], itens);
  if (dele.length) { dele.forEach(b => { b[campo] = paiId; }); await cacheSalvar('bens', bens); }
  if (typeof carregarCacheBusca === 'function') carregarCacheBusca();
  return { ...item, nome, [campo]: paiId };
}

// Já existe item ativo com o mesmo nome (ignora maiúsculas e acentos)?
// Pessoas: o mesmo nome pode existir em empresas diferentes (João da Vivamed, João da ClinicalMed)
// Subgrupo e local: o nome só não pode repetir dentro do mesmo grupo/setor (RECEPÇÃO pode existir em vários setores)
async function cadastroDuplicado(tipo, nome, ignorarId, empresaId, paiId) {
  const itens = (await cacheLer(_CAD_CHAVE[tipo])) || [];
  const n = normalizar(nome).replace(/\s+/g, ' ').trim();
  const campo = _CAD_PAI[tipo]?.campo;
  return itens.find(i => i.ativo !== false && i.ativo !== 'FALSE' && i.id !== ignorarId &&
    !(campo && paiId && i[campo] && i[campo] !== paiId) &&
    !(tipo === 'pessoa' && empresaId && i.empresa_id && i.empresa_id !== empresaId) &&
    normalizar(i.nome).replace(/\s+/g, ' ').trim() === n) || null;
}

let _cadUltimoErro = '';
// Cria um cadastro (bloqueia nome repetido). Devolve o item criado, o existente ou null.
async function salvarNovoCadastro(tipo, nome, paiId) {
  nome = String(nome || '').trim().replace(/\s+/g, ' ');
  if (!nome) { mostrarToast('Informe o nome', 'erro'); return null; }
  if (_CAD_PAI[tipo] && !paiId) { mostrarToast(`Escolha o ${_CAD_PAI[tipo].tipo}`, 'erro'); return null; }
  const dup = await cadastroDuplicado(tipo, nome, undefined, undefined, paiId);
  if (dup) { mostrarToast(`Já existe ${_CAD_ROTULO[tipo]} "${dup.nome}"`, 'erro'); return { ...dup, _existente: true }; }
  const dados = { id: crypto.randomUUID(), nome, ativo: true };
  if (_CAD_PAI[tipo] && paiId) dados[_CAD_PAI[tipo].campo] = paiId;
  try {
    await salvarCadastro(tipo, dados);
  } catch (e) {
    // a planilha já tinha (salvo em outro aparelho, ou a resposta anterior se perdeu): usa o que está lá
    if (/^Já existe/.test(e.message)) {
      await carregarTudo().catch(() => {});
      const la = await cadastroDuplicado(tipo, nome, undefined, undefined, paiId);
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
    opcoesPai = `<div class="campo-grupo">
      <label class="campo-label">${_cadPaiRot(tipo)} *</label>
      <select id="novo-cad-pai" class="campo-input" onchange="_novoCadAviso('${tipo}')">${await _cadOpcoesPai(tipo, '')}</select></div>`;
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
  const dup = nome.trim() ? await cadastroDuplicado(tipo, nome, undefined, undefined, document.getElementById('novo-cad-pai')?.value) : null;
  el.textContent = dup ? `⚠️ Já existe "${dup.nome}" — não é possível repetir o nome${_CAD_PAI[tipo] ? ` no mesmo ${_CAD_PAI[tipo].tipo}` : ''}` : '';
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
  // Subgrupo e local: só os do grupo/setor escolhido; sem escolha, todos (o pai vem junto). Os soltos não aparecem.
  const pai = _CAD_PAI[tipo], pais = await _cadPais(tipo), paiId = pai ? (_CAD_PAI_ESCOLHIDO[listaId]?.() || '') : '';
  const norm = normalizar(texto.trim());
  const encontrados = itens
    .filter(i => _cadAtivo(i) && !_cadSemPai(tipo, i, pais) && (!paiId || i[pai.campo] === paiId) && (!norm || normalizar(i.nome).includes(norm)))
    .sort((a, b) => {
      // começa com o texto primeiro, depois alfabético
      const ia = normalizar(a.nome).startsWith(norm) ? 0 : 1, ib = normalizar(b.nome).startsWith(norm) ? 0 : 1;
      return ia - ib || normalizar(a.nome).localeCompare(normalizar(b.nome));
    })
    .slice(0, norm ? 30 : 100);

  _buscaItens[listaId] = encontrados.map(i => {
    return pai ? { ...i, [tipo === 'subgrupo' ? '_grupoNome' : '_setorNome']: pais[i[pai.campo]].nome } : i;
  });
  const exato = texto.trim() && encontrados.some(i => normalizar(i.nome).trim() === norm);
  const rot = _CAD_ROTULO[tipo] || tipo;
  const botaoNovo = `<div class="sugestao-item sugestao-novo" onclick="_buscaNovoInline('${listaId}')">＋ ${texto.trim() && !exato ? `Adicionar "${escHTML(texto.trim())}" como ${_cadNovoRot(tipo)}` : _cadNovoRot(tipo, true)}</div>`;

  lista.innerHTML = botaoNovo + _buscaItens[listaId].map((item, idx) => {
    let extra = '';
    if (item._grupoNome && !paiId) extra = ` · <span style="opacity:.5;font-size:calc(12px * var(--ft, 1))">${escHTML(item._grupoNome)}</span>`;
    if (item._setorNome && !paiId) extra = ` · <span style="opacity:.5;font-size:calc(12px * var(--ft, 1))">${escHTML(item._setorNome)}</span>`;
    return `<div class="sugestao-item" onclick="_buscaCbIdx('${listaId}',${idx})">${escHTML(item.nome)}${extra}</div>`;
  }).join('') + (encontrados.length === 0 ? `<div class="sugestao-item" style="opacity:.6;cursor:default">${_CAD_FEM.has(tipo) ? 'Nenhuma' : 'Nenhum'} ${rot} ${_CAD_FEM.has(tipo) ? 'encontrada' : 'encontrado'}${paiId && pais[paiId] ? ` em ${escHTML(pais[paiId].nome)}` : ''}</div>` : '');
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
    selPai = `<label class="campo-label" style="display:block;margin-top:8px">${_cadPaiRot(tipo)} *</label>
      <select id="${listaId}-novo-pai" class="campo-input" onchange="_buscaNovoAviso('${listaId}')">${await _cadOpcoesPai(tipo, _CAD_PAI_ESCOLHIDO[listaId]?.() || '')}</select>`;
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
  const dup = nome.trim() ? await cadastroDuplicado(_buscaTipos[listaId], nome, undefined, undefined, document.getElementById(`${listaId}-novo-pai`)?.value) : null;
  if (el) el.innerHTML = dup ? `⚠️ Já existe "${escHTML(dup.nome)}" — <a href="#" onclick="event.preventDefault();_buscaUsarExistente('${listaId}','${dup.id}')">usar este</a>` : '';
}

async function _buscaUsarExistente(listaId, id) {
  const tipo = _buscaTipos[listaId];
  let item = ((await cacheLer(_CAD_CHAVE[tipo])) || []).find(i => i.id === id);
  const lista = document.getElementById(listaId);
  // estava solto: passa a ser do grupo/setor escolhido
  if (item && _cadSemPai(tipo, item, await _cadPais(tipo))) {
    const paiId = document.getElementById(`${listaId}-novo-pai`)?.value || '';
    if (!paiId) { mostrarToast(`Escolha o ${_CAD_PAI[tipo].tipo}`, 'erro'); return; }
    try { item = await _cadGravarPai(tipo, item, item.nome, paiId); }
    catch (e) { mostrarToast('Erro ao salvar: ' + e.message, 'erro'); return; }
  }
  if (item) item = await _cadComPai(tipo, item);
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
  cb?.(item.id, item.nome, await _cadComPai(tipo, item));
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
