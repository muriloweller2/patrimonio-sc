// patrimonio-sc — App principal

// ── INICIALIZAÇÃO ─────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  aplicarTema();

  // Verificar redirect de login (fragment #id_token=...)
  if (window.location.hash.includes('id_token')) {
    const ok = await processarRedirectLogin();
    if (!ok) { mostrarTelaLogin(); return; }
  }

  // Tentar restaurar sessão
  const logado = await iniciarAuth();
  if (!logado) { mostrarTelaLogin(); return; }

  await iniciarApp();
});

async function iniciarApp() {
  document.getElementById('tela-login')?.classList.add('oculto');
  document.getElementById('app')?.classList.remove('oculto');

  const u = usuarioAtual();
  if (u) {
    document.getElementById('nome-usuario-lateral').textContent = u.nome || u.email;
    document.getElementById('saudacao').textContent = `Olá, ${(u.nome || u.email).split(' ')[0]}!`;
  }

  // Data de hoje
  const hoje = new Date();
  document.getElementById('data-hoje').textContent =
    hoje.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

  // Carregar dados (do cache primeiro, depois sincronizar)
  await carregarCacheBusca();
  _atualizarContadoresTela();
  await _atualizarBadgePendencias();

  // Sincronizar em background se tiver conexão
  if (navigator.onLine && APP_CONFIG.BACKEND_URL) {
    sincronizar(true);
  }

  navegar('inicio');
}

function _atualizarStatusConexao(estado) {
  const bar = document.getElementById('status-conexao');
  if (!bar) return;
  bar.className = `status-conexao status-${estado}`;
  const textos = { ok: '', erro: 'Erro de conexão', enviando: 'Sincronizando...' };
  bar.textContent = textos[estado] || '';
  bar.style.display = estado === 'ok' ? 'none' : 'block';
}

function mostrarTelaLogin() {
  document.getElementById('tela-login')?.classList.remove('oculto');
  document.getElementById('app')?.classList.add('oculto');
}

// ── NAVEGAÇÃO ─────────────────────────────────────────────────

function navegar(nomeTela) {
  // Esconder todas as telas
  document.querySelectorAll('.tela-app').forEach(t => t.classList.remove('ativa'));

  // Mostrar a tela pedida
  const tela = document.getElementById(`tela-${nomeTela}`);
  if (tela) tela.classList.add('ativa');

  // Atualizar nav inferior
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('ativo'));
  const btnAtivo = document.querySelector(`.nav-btn[data-tela="${nomeTela}"]`);
  if (btnAtivo) btnAtivo.classList.add('ativo');

  // Atualizar menu lateral
  document.querySelectorAll('.menu-item').forEach(b => b.classList.remove('ativo'));
  const menuAtivo = document.querySelector(`.menu-item[data-tela="${nomeTela}"]`);
  if (menuAtivo) menuAtivo.classList.add('ativo');

  // Ações específicas por tela
  if (nomeTela === 'busca') carregarCacheBusca();
  if (nomeTela === 'pendencias') renderizarPendencias();
}

// ── SINCRONIZAÇÃO ─────────────────────────────────────────────

async function sincronizar(silencioso = false) {
  if (!APP_CONFIG.BACKEND_URL) {
    if (!silencioso) mostrarToast('Backend não configurado — veja as instruções', 'info');
    return;
  }
  try {
    if (!silencioso) _atualizarStatusConexao('enviando');
    await carregarTudo();
    await carregarCacheBusca();
    _atualizarContadoresTela();
    if (!silencioso) { mostrarToast('Sincronizado', 'ok'); _atualizarStatusConexao('ok'); }
  } catch (err) {
    if (!silencioso) { mostrarToast('Erro ao sincronizar: ' + err.message, 'erro'); _atualizarStatusConexao('erro'); }
  }
}

// ── CONTADORES DA TELA INICIAL ────────────────────────────────

async function _atualizarContadoresTela() {
  const bens = (await cacheLer('bens')) || [];
  const ativos    = bens.filter(b => b.status === 'ATIVO').length;
  const fora      = bens.filter(b => b.status === 'FORA DO HOSPITAL').length;
  const rascunhos = bens.filter(b => b.status === 'RASCUNHO').length;
  const wareline  = bens.filter(b => b.status === 'ATIVO' && !b.lancado_wareline).length;

  _setText('total-bens',      ativos);
  _setText('total-fora',      fora);
  _setText('total-rascunhos', rascunhos);
  _setText('total-wareline',  wareline);

  // Ocultar card de fora se zero
  document.getElementById('card-fora')?.classList.toggle('oculto', fora === 0);

  // Verificar retiradas atrasadas
  const retiradas  = (await cacheLer('retiradas'))    || [];
  const retItens   = (await cacheLer('retiradaItens')) || [];
  const hoje = new Date();
  const atrasadas = retiradas.filter(r => {
    if (r.status !== 'FORA') return false;
    if (!r.previsao_retorno) return false;
    const previsao = new Date(r.previsao_retorno);
    return previsao < hoje;
  });

  const alertas = document.getElementById('alertas-inicio');
  const alertaRet = document.getElementById('alerta-retiradas');
  if (alertas && atrasadas.length > 0 && !alertaRet) {
    alertas.insertAdjacentHTML('afterbegin',
      `<div id="alerta-retiradas" class="alerta-erro" onclick="navegar('fora-hospital')">
        🔴 ${atrasadas.length} retirada(s) em atraso — ver detalhes
      </div>`);
  } else if (alertaRet && atrasadas.length === 0) {
    alertaRet.remove();
  }
}

// ── TELA: ABERTURA DE BEM ─────────────────────────────────────

async function abrirBem(bemId) {
  const bens = (await cacheLer('bens')) || [];
  const bem  = bens.find(b => b.id === bemId);
  if (!bem) { mostrarToast('Bem não encontrado', 'erro'); return; }
  navegar('bem-detalhe');
  document.getElementById('tela-bem-detalhe').innerHTML = await _htmlFichaBem(bem);
}

async function _htmlFichaBem(bem) {
  const fotos = ((await cacheLer('fotos')) || []).filter(f => f.bem_id === bem.id)
    .sort((a, b) => (+a.ordem || 0) - (+b.ordem || 0));
  const docs  = ((await cacheLer('documentos')) || []).filter(d => d.bem_id === bem.id && !d.substituido_por);
  const mov   = ((await cacheLer('movimentacoes')) || [])
    .filter(m => m.bem_id === bem.id)
    .sort((a, b) => b.data_hora.localeCompare(a.data_hora));

  const local  = ((await cacheLer('locais'))   || []).find(l => l.id === bem.local_id);
  const setor  = ((await cacheLer('setores'))  || []).find(s => s.id === bem.setor_id);
  const grupo  = ((await cacheLer('grupos'))   || []).find(g => g.id === bem.grupo_id);
  const sub    = ((await cacheLer('subgrupos'))|| []).find(s => s.id === bem.subgrupo_id);

  const nomLocal  = local  ? (setor ? `${setor.nome} · ${local.nome}` : local.nome) : '—';
  const nomGrupo  = grupo  ? (sub ? `${grupo.nome} · ${sub.nome}` : grupo.nome) : '—';

  return `
  <div class="pagina-cabecalho">
    <button onclick="navegar('busca')" class="btn-icone" title="Voltar">←</button>
    <h2 style="font-variant-numeric:tabular-nums">${escHTML(bem.patrimonio)}</h2>
    <span class="chip-status-${(bem.status||'').replace(/ /g,'-')}" style="font-size:12px;padding:4px 10px;border-radius:12px">${bem.status||'—'}</span>
  </div>

  <div class="fotos-slider" style="display:flex;gap:8px;overflow-x:auto;margin-bottom:16px;padding-bottom:4px">
    ${fotos.map(f => { const l = f.link_editada || f.link_original; return `<figure style="margin:0;flex-shrink:0;text-align:center"><img src="${escHTML(linkImagemDrive(l, 400))}" style="height:120px;border-radius:8px;cursor:pointer" alt="${escHTML(f.legenda||'')}" onclick="abrirFotoBem('${f.id}')">${f.legenda ? `<figcaption style="font-size:11px;opacity:.7">${escHTML(f.legenda)}</figcaption>` : ''}</figure>`; }).join('')}
    ${fotos.length === 0 ? '<div style="height:120px;width:100%;border-radius:8px;background:var(--cor-fundo-alt);display:flex;align-items:center;justify-content:center;font-size:32px">📦</div>' : ''}
  </div>

  <div class="card-resumo" style="align-items:flex-start;padding:16px;gap:8px;margin-bottom:16px">
    <div><strong>Descrição</strong><br>${escHTML(bem.descricao||'—')}</div>
    <div><strong>Local</strong><br>${escHTML(nomLocal)}</div>
    <div><strong>Grupo</strong><br>${escHTML(nomGrupo)}</div>
    <div style="display:flex;gap:12px;flex-wrap:wrap">
      <div><strong>Estado</strong><br><span class="chip-estado chip-${bem.estado_conservacao}">${escHTML(bem.estado_conservacao||'—')}</span></div>
      ${bem.marca ? `<div><strong>Marca</strong><br>${escHTML(bem.marca)}</div>` : ''}
      ${bem.modelo ? `<div><strong>Modelo</strong><br>${escHTML(bem.modelo)}</div>` : ''}
      ${bem.numero_serie ? `<div><strong>Nº Série</strong><br>${escHTML(bem.numero_serie)}</div>` : ''}
      ${bem.patrimonio_alternativo ? `<div><strong>Alternativo</strong><br>${escHTML(bem.patrimonio_alternativo)}</div>` : ''}
    </div>
  </div>

  ${docs.length ? `<h3 class="secao-titulo">Documentos</h3>
  <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:16px">
    ${docs.map(d => `<div style="display:flex;align-items:center;gap:6px;padding:6px 8px 6px 12px;border-radius:8px;background:var(--cor-fundo-alt)">
      <a href="${escHTML(d.link)}" target="_blank" rel="noopener" style="flex:1;text-decoration:none;color:inherit;font-size:14px">📄 ${escHTML(_NOMES_TIPO_DOC[d.tipo] || 'Documento')} · ${d.paginas || 1} pág. <span class="texto-suave" style="font-size:12px">${(d.criado_em || '').slice(0, 10)}</span></a>
      ${d.projeto_id ? `<button class="btn-icone" title="Editar / adicionar páginas" onclick="editarDocBem('${d.id}')">✏️</button>` : ''}
    </div>`).join('')}
  </div>` : ''}

  <div style="display:flex;gap:8px;margin-bottom:16px">
    <button class="btn-secundario" style="flex:1" onclick="anexarFotoBem('${bem.id}')">📷 Adicionar foto</button>
    <button class="btn-secundario" style="flex:1" onclick="anexarDocumentoBem('${bem.id}')">📄 Digitalizar documento</button>
  </div>

  <h3 class="secao-titulo">Ações</h3>
  <div class="acoes-rapidas" style="margin-bottom:16px">
    ${bem.status !== 'BAIXADO' ? `<button class="btn-acao btn-levantamento" onclick="editarBem('${bem.id}')"><span class="btn-acao-icone">✏️</span>Alterar</button>` : ''}
    ${bem.status === 'ATIVO' ? `<button class="btn-acao btn-transferir" onclick="iniciarTransferencia('${bem.id}')"><span class="btn-acao-icone">🔄</span>Transferir</button>` : ''}
    ${bem.status === 'ATIVO' ? `<button class="btn-acao btn-retirar" onclick="iniciarRetirada('${bem.id}')"><span class="btn-acao-icone">🚚</span>Retirar</button>` : ''}
    ${bem.status === 'FORA DO HOSPITAL' ? `<button class="btn-acao btn-retirar" onclick="registrarRetorno('${bem.id}')"><span class="btn-acao-icone">↩️</span>Retorno</button>` : ''}
    ${bem.status !== 'BAIXADO' ? `<button class="btn-acao btn-baixa" onclick="confirmarBaixa('${bem.id}')"><span class="btn-acao-icone">🗑️</span>Dar baixa</button>` : ''}
  </div>

  <h3 class="secao-titulo">Histórico</h3>
  <div style="display:flex;flex-direction:column;gap:6px">
    ${mov.length === 0 ? '<p class="texto-suave">Sem histórico</p>' :
      mov.map(m => `
      <div style="font-size:13px;padding:8px 12px;border-radius:8px;background:var(--cor-fundo-alt)">
        <strong>${m.tipo}</strong> · ${escHTML(m.usuario||'?')} · ${m.data_hora ? m.data_hora.slice(0,16).replace('T',' ') : ''}
        ${m.detalhes ? `<div class="texto-suave" style="font-size:11px;margin-top:2px">${escHTML(m.detalhes)}</div>` : ''}
      </div>`).join('')
    }
  </div>`;
}

// ── TELA: INCORPORAÇÃO ────────────────────────────────────────

function iniciarIncorporacao(dadosIniciais, filaIdRascunho) {
  navegar('incorporacao');
  document.getElementById('tela-incorporacao').innerHTML = _htmlFormIncorporacao(dadosIniciais, filaIdRascunho);
  fotosInit('inc-fotos-lista');
  docsInit('inc-docs-lista');
  if (dadosIniciais) _preencherFormInc(dadosIniciais);
}

async function _preencherFormInc(d) {
  if (d.patrimonio) { const el = document.getElementById('inc-patrimonio'); if (el) el.value = d.patrimonio; }
  if (d.descricao)  { const el = document.getElementById('inc-descricao'); if (el) el.value = d.descricao; }
  if (d.grupo_id) {
    document.getElementById('inc-grupo-id').value = d.grupo_id;
    const grupos = (await cacheLer('grupos')) || [];
    const g = grupos.find(x => x.id === d.grupo_id);
    if (g) document.getElementById('inc-grupo').value = g.nome;
  }
  if (d.subgrupo_id) {
    document.getElementById('inc-subgrupo-id').value = d.subgrupo_id;
    const subs = (await cacheLer('subgrupos')) || [];
    const s = subs.find(x => x.id === d.subgrupo_id);
    if (s) document.getElementById('inc-subgrupo').value = s.nome;
  }
  if (d.setor_id) {
    document.getElementById('inc-setor-id').value = d.setor_id;
    const setores = (await cacheLer('setores')) || [];
    const s = setores.find(x => x.id === d.setor_id);
    if (s) document.getElementById('inc-setor').value = s.nome;
  }
  if (d.local_id) {
    document.getElementById('inc-local-id').value = d.local_id;
    const locais = (await cacheLer('locais')) || [];
    const l = locais.find(x => x.id === d.local_id);
    if (l) document.getElementById('inc-local').value = l.nome;
  }
}

function _htmlFormIncorporacao() {
  return `
  <div class="pagina-cabecalho">
    <button onclick="navegar('inicio')" class="btn-icone">←</button>
    <h2>Incorporar bem</h2>
  </div>

  <div class="campo-grupo">
    <label>Patrimônio *</label>
    <div style="display:flex;gap:8px">
      <input type="text" id="inc-patrimonio" class="campo-input campo-numero"
        placeholder="000000" maxlength="6" inputmode="numeric"
        oninput="validarPatrimonioInput(this)" style="flex:1">
      <button class="btn-icone" onclick="abrirCameraIncorporacao('patrimonio')" title="Escanear" style="font-size:22px">📷</button>
    </div>
    <span id="inc-patrimonio-erro" class="campo-erro oculto"></span>
    <div id="inc-patrimonio-sugestao" style="font-size:13px;margin-top:4px"></div>
  </div>

  <div class="campo-grupo">
    <label>Patrimônio alternativo (placa antiga)</label>
    <div style="display:flex;gap:8px">
      <input type="text" id="inc-patrimonio-alt" class="campo-input campo-numero"
        placeholder="Opcional" maxlength="6" inputmode="numeric" style="flex:1">
      <button class="btn-icone" onclick="abrirCameraIncorporacao('alternativo')" title="Escanear" style="font-size:22px">📷</button>
    </div>
  </div>

  <div class="campo-grupo">
    <label>Descrição *</label>
    <input type="text" id="inc-descricao" class="campo-input" placeholder="Ex.: Ar-condicionado split 12.000 BTU">
  </div>

  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
    <div class="campo-grupo">
      <label>Grupo *</label>
      <input type="text" id="inc-grupo" class="campo-input" placeholder="Buscar..." autocomplete="off" oninput="buscaCadastro('grupo', this.value, 'inc-grupo-lista')">
      <input type="hidden" id="inc-grupo-id">
      <div id="inc-grupo-lista" class="lista-sugestoes"></div>
    </div>
    <div class="campo-grupo">
      <label>Subgrupo *</label>
      <input type="text" id="inc-subgrupo" class="campo-input" placeholder="Buscar..." autocomplete="off" oninput="buscaCadastro('subgrupo', this.value, 'inc-subgrupo-lista')">
      <input type="hidden" id="inc-subgrupo-id">
      <div id="inc-subgrupo-lista" class="lista-sugestoes"></div>
    </div>
  </div>

  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
    <div class="campo-grupo">
      <label>Setor *</label>
      <input type="text" id="inc-setor" class="campo-input" placeholder="Buscar..." autocomplete="off" oninput="buscaCadastro('setor', this.value, 'inc-setor-lista')">
      <input type="hidden" id="inc-setor-id">
      <div id="inc-setor-lista" class="lista-sugestoes"></div>
    </div>
    <div class="campo-grupo">
      <label>Local *</label>
      <input type="text" id="inc-local" class="campo-input" placeholder="Buscar..." autocomplete="off" oninput="buscaCadastro('local', this.value, 'inc-local-lista')">
      <input type="hidden" id="inc-local-id">
      <div id="inc-local-lista" class="lista-sugestoes"></div>
    </div>
  </div>

  <div class="campo-grupo">
    <label>Estado de conservação *</label>
    <div class="botoes-estado">
      ${['ÓTIMO','BOM','REGULAR','RUIM','PÉSSIMO'].map(e =>
        `<button class="btn-estado chip-${e}" onclick="selecionarEstado('${e}', this)">${e}</button>`
      ).join('')}
    </div>
    <input type="hidden" id="inc-estado">
  </div>

  <div class="campo-grupo">
    <label>Fotos * (pelo menos 1)</label>
    <div id="inc-fotos-lista" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"></div>
    <button class="btn-secundario" onclick="tirarFotoIncorporacao()">📷 Adicionar foto</button>
    <p class="texto-suave" style="font-size:12px;margin-top:4px">Toque numa foto para legenda, marcações, ordem ou apagar.</p>
  </div>

  <div class="campo-grupo">
    <label>Documentos (nota fiscal, termo...)</label>
    <div id="inc-docs-lista" style="display:flex;flex-direction:column;gap:8px;margin-bottom:8px"></div>
    <button class="btn-secundario" onclick="adicionarDocumentoForm()">📄 Digitalizar documento</button>
  </div>

  <div class="campo-grupo">
    <label>Marca</label>
    <input type="text" id="inc-marca" class="campo-input" placeholder="Opcional">
  </div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
    <div class="campo-grupo">
      <label>Modelo</label>
      <input type="text" id="inc-modelo" class="campo-input" placeholder="Opcional">
    </div>
    <div class="campo-grupo">
      <label>Nº de série</label>
      <input type="text" id="inc-serie" class="campo-input" placeholder="Opcional">
    </div>
  </div>

  <div class="campo-grupo">
    <label>Data do registro</label>
    <input type="date" id="inc-data" class="campo-input" value="${new Date().toISOString().slice(0,10)}"
      onchange="verificarDataRetroativa(this, 'btn-salvar-inc')">
  </div>

  <div class="campo-grupo">
    <label>Observações</label>
    <textarea id="inc-observacoes" class="campo-input" rows="3" placeholder="Opcional"></textarea>
  </div>

  <button id="btn-salvar-inc" class="btn-primario btn-incorporar w100" style="margin-top:8px" onclick="salvarIncorporacao()">
    Salvar bem
  </button>
  <div style="height:20px"></div>`;
}

async function salvarIncorporacao() {
  const patrimonio = document.getElementById('inc-patrimonio')?.value.trim();
  const descricao  = document.getElementById('inc-descricao')?.value.trim();
  const grupoId    = document.getElementById('inc-grupo-id')?.value;
  const subgrupoId = document.getElementById('inc-subgrupo-id')?.value;
  const setorId    = document.getElementById('inc-setor-id')?.value;
  const localId    = document.getElementById('inc-local-id')?.value;
  const estado     = document.getElementById('inc-estado')?.value;

  // Validações
  if (!patrimonio || !/^\d{6}$/.test(patrimonio)) {
    mostrarToast('Patrimônio deve ter 6 dígitos numéricos', 'erro'); return;
  }
  if (!descricao) { mostrarToast('Informe a descrição', 'erro'); return; }
  if (!grupoId)   { mostrarToast('Selecione o grupo', 'erro'); return; }
  if (!subgrupoId){ mostrarToast('Selecione o subgrupo', 'erro'); return; }
  if (!setorId)   { mostrarToast('Selecione o setor', 'erro'); return; }
  if (!localId)   { mostrarToast('Selecione o local', 'erro'); return; }
  if (!estado)    { mostrarToast('Selecione o estado de conservação', 'erro'); return; }

  const fotos = obterFotosForm();
  if (fotos.length === 0) { mostrarToast('Adicione pelo menos uma foto', 'erro'); return; }

  const dados = {
    id: crypto.randomUUID(),
    patrimonio,
    patrimonio_alternativo: document.getElementById('inc-patrimonio-alt')?.value.trim() || '',
    descricao,
    grupo_id:          grupoId,
    subgrupo_id:       subgrupoId,
    setor_id:          setorId,
    local_id:          localId,
    estado_conservacao: estado,
    marca:    document.getElementById('inc-marca')?.value.trim()  || '',
    modelo:   document.getElementById('inc-modelo')?.value.trim() || '',
    numero_serie: document.getElementById('inc-serie')?.value.trim() || '',
    observacoes:  document.getElementById('inc-observacoes')?.value.trim() || '',
    data: document.getElementById('inc-data')?.value || new Date().toISOString().slice(0,10),
  };

  await enfileirar('INCORPORACAO', dados, { fotos, docs: obterDocsForm() });
  fotosInit('inc-fotos-lista');
  docsInit('inc-docs-lista');
  navegar('inicio');
}

// ── HELPERS DE FORMULÁRIO ─────────────────────────────────────

// selecionarEstado e verificarDataRetroativa definidos em operacoes.js (com suporte a hiddenId)

function validarPatrimonioInput(input) {
  input.value = input.value.replace(/\D/g, '').slice(0, 6);
}

async function buscaCadastro(tipo, texto, listaId) {
  const lista = document.getElementById(listaId);
  if (!lista) return;
  if (!texto.trim()) { lista.innerHTML = ''; return; }

  const chaves = { grupo: 'grupos', subgrupo: 'subgrupos', setor: 'setores', local: 'locais' };
  const itens = (await cacheLer(chaves[tipo])) || [];
  const norm = normalizar(texto);
  const encontrados = itens.filter(i => i.ativo !== false && normalizar(i.nome).includes(norm));

  lista.innerHTML = encontrados.slice(0, 10).map(i =>
    `<div class="sugestao-item" onclick="selecionarCadastro('${tipo}', '${i.id}', '${escHTML(i.nome)}')">${escHTML(i.nome)}</div>`
  ).join('') +
  `<div class="sugestao-item sugestao-novo" onclick="criarCadastro('${tipo}', '${escHTML(texto)}')">
    + Adicionar "${escHTML(texto)}" como novo ${tipo}
  </div>`;
}

function selecionarCadastro(tipo, id, nome) {
  const mapaInput = { grupo: 'inc-grupo', subgrupo: 'inc-subgrupo', setor: 'inc-setor', local: 'inc-local' };
  const mapaHidden = { grupo: 'inc-grupo-id', subgrupo: 'inc-subgrupo-id', setor: 'inc-setor-id', local: 'inc-local-id' };
  const mapaLista  = { grupo: 'inc-grupo-lista', subgrupo: 'inc-subgrupo-lista', setor: 'inc-setor-lista', local: 'inc-local-lista' };

  const inp = document.getElementById(mapaInput[tipo]);
  const hid = document.getElementById(mapaHidden[tipo]);
  const lst = document.getElementById(mapaLista[tipo]);
  if (inp) inp.value = nome;
  if (hid) hid.value = id;
  if (lst) lst.innerHTML = '';
}

async function criarCadastro(tipo, nome) {
  const id = crypto.randomUUID();
  const dados = { id, nome, ativo: true };
  try {
    await salvarCadastro(tipo, dados);
    // Atualizar cache local
    const chaves = { grupo: 'grupos', subgrupo: 'subgrupos', setor: 'setores', local: 'locais' };
    const itens = (await cacheLer(chaves[tipo])) || [];
    itens.push(dados);
    await cacheSalvar(chaves[tipo], itens);
    selecionarCadastro(tipo, id, nome);
    mostrarToast(`"${nome}" criado`, 'ok');
  } catch (e) {
    mostrarToast('Erro ao criar: ' + e.message, 'erro');
  }
}

// abrirCameraIncorporacao, abrirCamera, fecharCamera → camera.js
// tirarFotoIncorporacao → fotos.js
// editarBem, iniciarTransferencia, confirmarBaixa → operacoes.js
// iniciarRetirada, registrarRetorno, iniciarForaHospital → retirada.js
// iniciarLevantamento, iniciarRascunhos → levantamento.js
// iniciarCadastros → cadastros.js

function abrirMenuAcao() { abrirBotaoFlutuante(); }
function verFoto(url)                  { window.open(url, '_blank'); }

// Link do Drive (…/file/d/ID/view) → miniatura que funciona em <img>
function linkImagemDrive(link, largura = 1000) {
  const m = String(link || '').match(/\/d\/([\w-]+)|[?&]id=([\w-]+)/);
  return m ? `https://drive.google.com/thumbnail?id=${m[1] || m[2]}&sz=w${largura}` : link;
}
// carregarMaisResultados, toggleFiltrosAvancados, abrirCameraParaBusca → busca.js

function abrirBotaoFlutuante() {
  abrirModal(`
    <h3 style="margin-bottom:16px">O que fazer?</h3>
    <div style="display:flex;flex-direction:column;gap:10px">
      <button class="btn-acao btn-incorporar w100" onclick="fecharModal();iniciarIncorporacao()"><span>➕</span> Incorporar bem</button>
      <button class="btn-acao btn-levantamento w100" onclick="fecharModal();iniciarLevantamento()"><span>📋</span> Levantamento rápido</button>
      <button class="btn-acao btn-transferir w100" onclick="fecharModal();iniciarTransferencia()"><span>🔄</span> Transferir</button>
      <button class="btn-acao btn-retirar w100" onclick="fecharModal();iniciarRetirada()"><span>🚚</span> Retirar para manutenção</button>
    </div>
  `);
}

// ── TOAST ─────────────────────────────────────────────────────

let _toastTimeout = null;
function mostrarToast(msg, tipo = 'info') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.className = `toast ${tipo}`;
  el.classList.remove('oculto');
  clearTimeout(_toastTimeout);
  _toastTimeout = setTimeout(() => el.classList.add('oculto'), 3000);
}

// ── MODAL ─────────────────────────────────────────────────────

function abrirModal(html) {
  document.getElementById('overlay')?.classList.remove('oculto');
  const modal = document.getElementById('modal');
  if (modal) { modal.innerHTML = html; modal.classList.remove('oculto'); }
}
function fecharModal() {
  document.getElementById('overlay')?.classList.add('oculto');
  document.getElementById('modal')?.classList.add('oculto');
}
function fecharOverlay() { fecharModal(); }

// ── TEMA ──────────────────────────────────────────────────────

function aplicarTema() {
  const preferencia = localStorage.getItem('tema') || APP_CONFIG.TEMA_PADRAO;
  const escuro = preferencia === 'escuro' ||
    (preferencia === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.body.classList.toggle('tema-escuro', escuro);
  document.body.classList.toggle('tema-claro', !escuro);
}

// ── HELPER ────────────────────────────────────────────────────

function _setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}
