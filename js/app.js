// patrimonio-sc — App principal

// ── INICIALIZAÇÃO ─────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  aplicarTema();
  aplicarFonte();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', aplicarTema);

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
  if (u) _aplicarNomeUsuario();

  // Data de hoje
  const hoje = new Date();
  document.getElementById('data-hoje').textContent =
    hoje.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

  await rascConferirAparelho().catch(() => {});
  // Carregar dados (do cache primeiro, depois sincronizar)
  await carregarCacheBusca();
  _atualizarContadoresTela();
  await _atualizarBadgePendencias();

  // Sincronizar em background se tiver conexão
  if (navigator.onLine && APP_CONFIG.BACKEND_URL) {
    sincronizar(true);
  } else _avisoVazio('erro');

  navegar('inicio');
  _instalarBotaoVoltar();
  iniciarAvisosTermos();
  setTimeout(() => retomarEnvios().catch(() => {}).then(retomarOrganizacao), 1500);
  saidaProcessar(); // termos e assinaturas que ficaram por enviar
}

// ── GIRO DA TELA ──────────────────────────────────────────────
// O app instalado antes da v85 foi gravado no celular como "só em pé"; isto libera o giro sem reinstalar.
function liberarGiro() {
  if (!matchMedia('(display-mode: standalone)').matches || !screen.orientation?.lock) return;
  try { screen.orientation.lock('any').catch(() => {}); } catch (e) {}
}
liberarGiro();

// ── BOTÃO VOLTAR DO CELULAR ───────────────────────────────────
// Mantém uma "entrada extra" no histórico: o voltar do Android fecha o que
// estiver aberto (editor, scanner, câmera, janela) ou volta uma tela,
// em vez de sair do app para a tela de login do Google.
let _voltarAvisado = 0;
function _instalarBotaoVoltar() {
  if (window._voltarInstalado) return;
  window._voltarInstalado = true;
  history.pushState({ app: 1 }, '');
  window.addEventListener('popstate', () => {
    try { _tratarVoltar(); } catch (e) { console.warn(e); }
    history.pushState({ app: 1 }, '');
  });
}

function _clicarVoltarDe(raiz) {
  const b = [...(raiz?.querySelectorAll('button') || [])].find(x => x.offsetParent !== null && (x.textContent.trim() === '←' || (!x.textContent.trim() && x.querySelector('svg.icn-voltar'))));
  if (b) { b.click(); return true; }
  return false;
}

function _tratarVoltar() {
  // 0) Assinatura: primeiro o quadro deitado, depois a tela do campo
  if (document.getElementById('qa')) return fecharQuadroAssinatura();
  const ass = document.getElementById('tr-assinatura');
  if (ass) { if (!document.getElementById('tr-ass-ok')?.disabled) ass.remove(); return; }
  // 1) Editor de imagem
  if (document.getElementById('ed-wrap')) {
    if (document.getElementById('ed-texto-box')?.style.display !== 'none') return _edTextoCancelar();
    if (_ed.crop && !_ed.opcoes.iniciarRecorte) return _edCropFechar();
    return _edCancelar();
  }
  // 2) Scanner de documentos (sub-telas têm seu próprio ←)
  const sc = document.getElementById('sc-wrap');
  if (sc) { if (!_clicarVoltarDe(sc)) _scSair(); return; }
  // 3) Câmera de plaqueta
  if (document.getElementById('cam-wrap')) return fecharCamera();
  // 4) Janela (modal)
  if (!document.getElementById('modal')?.classList.contains('oculto')) return fecharModal();
  // 5) Tela atual: usa o botão ← dela; senão volta à tela anterior
  const tela = document.querySelector('.tela-app.ativa');
  if (tela && tela.id !== 'tela-inicio') {
    if (!_clicarVoltarDe(tela)) voltarTela('inicio');
    return;
  }
  // 6) Já no início: não sai para o login
  if (Date.now() - _voltarAvisado < 2500) return;
  _voltarAvisado = Date.now();
  mostrarToast('Você está no início. Para sair, use o botão Início do celular.', 'info');
}

function _atualizarStatusConexao(estado) {
  const bar = document.getElementById('status-conexao');
  if (!bar) return;
  bar.className = `status-conexao ${estado}`; // só a linha colorida no alto: o texto ficava por cima do título
  bar.setAttribute('aria-label', { erro: 'Erro de conexão', enviando: 'Sincronizando' }[estado] || '');
  bar.style.display = estado === 'ok' ? 'none' : 'block';
}

function mostrarTelaLogin() {
  document.getElementById('tela-login')?.classList.remove('oculto');
  document.getElementById('app')?.classList.add('oculto');
}

// ── NAVEGAÇÃO ─────────────────────────────────────────────────

// Histórico de telas: o voltar (do celular ou o ← da tela) refaz o caminho.
// Blocos visuais dos formulários (cartão com título e ícone colorido)
// ── Origem do bem: Compra / Doação / Comodato (opcional) e a empresa de quem veio ──
const AQUISICAO_NOMES = { COMPRA: 'Compra', DOACAO: 'Doação', COMODATO: 'Comodato' };
const _AQ_ROT_EMP = { COMPRA: 'Fornecedor', DOACAO: 'Quem doou', COMODATO: 'Empresa dona do bem (comodante)' };
function _aqRotulo(aq) { return `${_AQ_ROT_EMP[aq] || 'Empresa'} <span class="form-opc">opcional</span>`; }
function htmlCampoAquisicao(px, aq = '', empId = '', empNome = '') {
  return `<div class="campo-grupo">
    <div class="form-chips">${Object.entries(AQUISICAO_NOMES).map(([k, n]) =>
      `<button type="button" class="btn-chip btn-aq ${aq === k ? 'ativo' : ''}" onclick="selecionarAquisicao('${px}','${k}',this)">${n}</button>`).join('')}</div>
    <input type="hidden" id="${px}-aquisicao" value="${escHTML(aq)}">
    <p class="form-dica">Toque de novo para desmarcar.</p>
  </div>
  <div class="campo-grupo" id="${px}-aq-emp-box" style="${aq ? '' : 'display:none'}">
    <label class="campo-label" id="${px}-aq-emp-rot">${_aqRotulo(aq)}</label>
    <input type="text" id="${px}-aq-emp" class="campo-input" placeholder="Buscar empresa..." autocomplete="off" value="${escHTML(empNome)}"
      oninput="document.getElementById('${px}-aq-emp-id').value='';buscaCadastroGenerico('empresa',this.value,'${px}-aq-emp-lista',(id,nome)=>{document.getElementById('${px}-aq-emp-id').value=id;document.getElementById('${px}-aq-emp').value=nome;document.getElementById('${px}-aq-emp-lista').innerHTML=''})">
    <input type="hidden" id="${px}-aq-emp-id" value="${escHTML(empId)}">
    <div id="${px}-aq-emp-lista" class="lista-sugestoes"></div>
  </div>`;
}
function selecionarAquisicao(px, k, btn) {
  const h = document.getElementById(px + '-aquisicao');
  const novo = h.value === k ? '' : k; // tocar de novo desmarca
  h.value = novo;
  btn.closest('.form-chips').querySelectorAll('.btn-aq').forEach(b => b.classList.toggle('ativo', b === btn && !!novo));
  document.getElementById(px + '-aq-emp-box').style.display = novo ? '' : 'none';
  document.getElementById(px + '-aq-emp-rot').innerHTML = _aqRotulo(novo);
}
// Devolve { aquisicao, aquisicao_empresa_id } ou { erro } se a empresa foi digitada e não escolhida
function lerAquisicao(px) {
  const aq = document.getElementById(px + '-aquisicao')?.value || '';
  if (!aq) return { aquisicao: '', aquisicao_empresa_id: '' };
  const id = document.getElementById(px + '-aq-emp-id')?.value || '';
  const txt = document.getElementById(px + '-aq-emp')?.value.trim() || '';
  if (document.getElementById(px + '-aq-emp-lista')?.dataset.salvando) return { erro: 'Aguarde: a empresa ainda está sendo salva' };
  if (!id && txt) return { erro: `Empresa "${txt}": escolha na lista ou toque em Adicionar` };
  return { aquisicao: aq, aquisicao_empresa_id: id };
}
async function nomeEmpresa(id) {
  if (!id) return '';
  return (((await cacheLer('empresas')) || []).find(e => e.id === id) || {}).nome || '';
}

function formCard(titulo, icone, cor, corpo, sub = '') {
  return `<section class="form-card">
    <div class="form-card-tit"><span class="form-card-ic c-${cor}">${ic(icone)}</span><span>${titulo}</span>${sub ? `<span class="form-card-sub">${sub}</span>` : ''}</div>
    ${corpo}
  </section>`;
}
function cabForm(voltarJs, titulo, sub = '') {
  return `<div class="pagina-cabecalho form-cabecalho">
    <button onclick="${voltarJs}" class="btn-quadrado" title="Voltar">${ic('voltar')}</button>
    <div class="ficha-cab-txt">${sub ? `<span class="texto-suave">${sub}</span>` : ''}<h2>${titulo}</h2></div>
  </div>`;
}

let _pilhaTelas = [];
let _navVoltando = false;
function _telaAtual() {
  return document.querySelector('.tela-app.ativa')?.id?.replace(/^tela-/, '') || '';
}
function voltarTela(padrao) {
  const atual = _telaAtual();
  while (_pilhaTelas.length && _pilhaTelas[_pilhaTelas.length - 1] === atual) _pilhaTelas.pop();
  const anterior = _pilhaTelas.pop() || padrao || 'inicio';
  _navVoltando = true;
  try { navegar(anterior); } finally { _navVoltando = false; }
}

function navegar(nomeTela) {
  // Guardar o caminho
  const atual = _telaAtual();
  if (nomeTela === 'inicio') _pilhaTelas = [];
  else if (!_navVoltando && atual && atual !== nomeTela) {
    const i = _pilhaTelas.indexOf(nomeTela);
    if (i >= 0) _pilhaTelas = _pilhaTelas.slice(0, i);   // voltou a uma tela do caminho
    else { _pilhaTelas.push(atual); if (_pilhaTelas.length > 30) _pilhaTelas.shift(); }
  }

  // Saiu da correção sem salvar: o item volta a subir (a não ser que tenha sido desfeito de propósito)
  if (atual === 'incorporacao' && nomeTela !== 'incorporacao' && _incFila) { _soltarItemFila(_incFila.id); _incFila = null; }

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
  if (nomeTela === 'wareline') renderLancamentos();
  if (nomeTela === 'relatorios') renderRelatorios();
  if (nomeTela === 'ajustes' && !_renderandoAjustes) { _renderandoAjustes = true; _renderAjustes().finally(() => _renderandoAjustes = false); }
}
let _renderandoAjustes = false;

// ── SINCRONIZAÇÃO ─────────────────────────────────────────────

async function sincronizar(silencioso = false) {
  if (!APP_CONFIG.BACKEND_URL) {
    if (!silencioso) mostrarToast('Backend não configurado — veja as instruções', 'info');
    return;
  }
  if (!silencioso) return sincronizarCompleto();
  const btnSinc = document.getElementById('btn-sinc');
  btnSinc?.classList.add('girando');
  try {
    await _avisoVazio('baixando');
    await lancEnviar(); // marcas de "lançado" feitas sem internet
    await carregarTudo();
    await _avisoVazio('fim');
    await carregarCacheBusca();
    _atualizarContadoresTela();
    rascSincronizar(true).catch(e => console.warn('Rascunhos:', e.message));
  } catch (err) {
    console.warn('Sincronizar:', err.message);
    if (!_loginRecusado) await _avisoVazio('erro');
  } finally {
    btnSinc?.classList.remove('girando');
  }
}

// Botão Sincronizar: sobe o que falta, confere os registros da planilha entre si, baixa tudo e mostra o que não bate
const _VERSAO_CONFERE = '2026-12-21a';
let _sincCompleta = false;
async function sincronizarCompleto() {
  if (_sincCompleta) return;
  if (!navigator.onLine) { mostrarToast('Sem internet: está tudo guardado e sobe quando a conexão voltar', 'erro'); return; }
  _sincCompleta = true;
  const btnSinc = document.getElementById('btn-sinc');
  btnSinc?.classList.add('girando');
  _atualizarStatusConexao('enviando');
  try {
    mostrarToast('Enviando o que falta e conferindo…', 'info');
    await enviarTudo();
    saidaProcessar(); // cadastros, termos e assinaturas
    const indo = async () => (await saidaListar()).some(o => !o.erro);
    for (let i = 0; i < 90 && !_saidaAvisouLogin && await indo(); i++) await new Promise(ok => setTimeout(ok, 1000));
    await lancEnviar();
    if (!_servidorTem(_VERSAO_CONFERE)) await carregarTudo(); // o Codigo.gs pode ter acabado de ser atualizado
    const consulta = meuPerfil() === 'CONSULTA';
    const conf = _servidorTem(_VERSAO_CONFERE) && !consulta ? await chamarBackend('conferirDados', {}, { tempo: 180000, organiza: true }) : null;
    await carregarTudo();
    await carregarCacheBusca();
    _atualizarContadoresTela();
    await _avisoVazio('fim');
    await rascSincronizar(true).catch(e => console.warn('Rascunhos:', e.message));
    if (!consulta) organizarPlanilha(); // nomes, ordem e links, em segundo plano
    const falta = (await filaPendentes()).length + (await saidaListar()).length;
    _atualizarStatusConexao('ok');
    if (!falta && !conf?.divergencias.length && !conf?.corrigidos.length)
      mostrarToast(conf ? 'App e planilha iguais ✓' : consulta ? 'Sincronizado ✓' : 'Sincronizado. Para conferir os registros, atualize o Codigo.gs', 'ok');
    else _modalConferencia(conf || { divergencias: [], corrigidos: [], total: 0 }, falta);
  } catch (err) {
    if (_loginRecusado) modalLogin(); else mostrarToast('Erro ao sincronizar: ' + err.message, 'erro');
    _atualizarStatusConexao('erro');
  } finally {
    _sincCompleta = false;
    btnSinc?.classList.remove('girando');
    _atualizarBadgePendencias();
  }
}

let _divs = [];
function _modalConferencia(conf, faltaSubir) {
  _divs = conf.divergencias;
  const resta = conf.total - _divs.length;
  abrirModal(`${_cabModal(_divs.length || faltaSubir ? 'Conferência' : 'App e planilha iguais ✓')}
    ${faltaSubir ? `<div class="alerta-banner alerta-banner-aviso" onclick="fecharModal();navegar('pendencias')"><span class="alerta-banner-ic">${ic('nuvem')}</span>
      <span class="alerta-banner-txt">${faltaSubir === 1 ? '1 registro ainda não subiu' : faltaSubir + ' registros ainda não subiram'} para a planilha</span></div>` : ''}
    ${conf.corrigidos.length ? `<h4 class="conf-tit">Acertado agora</h4>${conf.corrigidos.map(t => `<div class="conf-item conf-ok">${ic('check')}<span>${escHTML(t)}</span></div>`).join('')}` : ''}
    ${_divs.length ? `<h4 class="conf-tit">Precisa de você (${conf.total})</h4>${_divs.map((d, i) => `<div class="conf-item">${ic('alerta')}<div><span>${escHTML(d.texto)}</span><br>
      ${d.bem_id ? `<button class="btn-secundario" onclick="fecharModal();abrirBem('${escHTML(d.bem_id)}')">Ver o bem</button>` : ''}
      ${ehAdmin() ? (d.opcoes || []).map((o, j) => `<button class="btn-secundario" onclick="_resolverDiv(${i},${j},this)">${escHTML(o.rotulo)}</button>`).join('') : ''}</div></div>`).join('')}
      ${resta > 0 ? `<p class="texto-suave">E mais ${resta}. Resolva estas e sincronize de novo.</p>` : ''}` : ''}`);
}

async function _resolverDiv(i, j, btn) {
  const d = _divs[i], o = d.opcoes[j];
  if (!confirm(`${d.texto}\n\n${o.rotulo}?`)) return;
  const botoes = [...btn.parentElement.querySelectorAll('button')];
  botoes.forEach(b => b.disabled = true);
  try {
    await chamarBackend('resolverDivergencia', { tipo: d.tipo, acao: o.acao, bem_id: d.bem_id || '', aba: d.aba || '', itens: d.itens || [] });
    btn.closest('.conf-item').innerHTML = `${ic('check')}<span>Resolvido ✓</span>`;
    sincronizarDepois();
  } catch (e) { botoes.forEach(b => b.disabled = false); mostrarToast(e.message, 'erro'); }
}

// ── CONTADORES DA TELA INICIAL ────────────────────────────────

function _pillMais(id, n) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = n;
  el.classList.toggle('oculto', !n);
}

// Situação do termo: 'aguarda' (falta assinar ou dar ciência), 'nao' (alguém não concordou) ou ''
function termoPendente(d) {
  const st = String(d?.termo_status || '');
  return d?.status === 'ESTORNADA' ? '' : st.startsWith('AGUARDANDO') ? 'aguarda' : st.startsWith('RECUSADO') ? 'nao' : '';
}

async function _atualizarContadoresTela() {
  const bens = (await cacheLer('bens')) || [];
  const ativos    = bens.filter(b => b.status === 'ATIVO').length;
  const fora      = bens.filter(b => b.status === 'FORA DO HOSPITAL').length;
  const rascunhos = bens.filter(b => b.status === 'RASCUNHO').length;
  const wareline  = (await lancPendentes()).length;

  _setText('total-bens',      ativos);
  _setText('total-fora',      fora);
  _setText('total-rascunhos', rascunhos);
  document.getElementById('total-rascunhos')?.classList.toggle('ondas', rascunhos > 0);
  _setText('total-wareline',  wareline);
  _pillMais('mais-cont-fora', fora); _pillMais('mais-cont-lanc', wareline); _pillMais('mais-cont-rasc', rascunhos);

  document.getElementById('card-fora')?.classList.toggle('card-destaque', fora > 0);

  // Desincorporações e retiradas do mês, com o que falta assinar ou dar ciência
  const des = (await cacheLer('desincorporacoes')) || [];
  const mesAtual = diaLocal().slice(0, 7);
  const cartao = (lista, idTotal, idSub) => {
    const doMes = lista.filter(d => String(d.data || d.criado_em || '').slice(0, 7) === mesAtual).length;
    const espera = lista.filter(d => termoPendente(d) === 'aguarda').length;
    const recusa = lista.filter(d => termoPendente(d) === 'nao').length;
    _setText(idTotal, doMes);
    const el = document.getElementById(idSub);
    if (el) el.innerHTML = `${doMes} este mês · ` + ([
      espera ? `<b style="color:#d4a017">${espera} com assinatura ou acordo pendente</b>` : '',
      recusa ? `<b style="color:#ef4444">${recusa} não ${recusa > 1 ? 'concordaram' : 'concordou'}</b>` : '',
    ].filter(Boolean).join(' · ') || 'sem pendências');
  };
  cartao(des, 'total-desinc-mes', 'desinc-sub');
  cartao((await cacheLer('retiradas')) || [], 'total-ret-mes', 'ret-sub');
  cartao((await cacheLer('doacoes')) || [], 'total-doa-mes', 'doa-sub');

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
      `<div id="alerta-retiradas" class="alerta-banner alerta-banner-erro" onclick="iniciarForaHospital()">
        <span class="alerta-banner-ic">${ic('alerta')}</span><span class="alerta-banner-txt">${atrasadas.length === 1 ? '1 retirada com retorno atrasado' : atrasadas.length + ' retiradas com retorno atrasado'}</span>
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

  const ctxMov = {
    locais: (await cacheLer('locais')) || [], setores: (await cacheLer('setores')) || [],
    grupos: (await cacheLer('grupos')) || [], subgrupos: (await cacheLer('subgrupos')) || [],
    retiradas: (await cacheLer('retiradas')) || [], empresas: (await cacheLer('empresas')) || [],
    desincorporacoes: (await cacheLer('desincorporacoes')) || [],
    desincItens: (await cacheLer('desincorporacaoItens')) || [],
    doacoes: (await cacheLer('doacoes')) || [],
  };
  const local  = ((await cacheLer('locais'))   || []).find(l => l.id === bem.local_id);
  const setor  = ((await cacheLer('setores'))  || []).find(s => s.id === bem.setor_id);
  const grupo  = ((await cacheLer('grupos'))   || []).find(g => g.id === bem.grupo_id);
  const sub    = ((await cacheLer('subgrupos'))|| []).find(s => s.id === bem.subgrupo_id);

  const nomLocal  = local  ? (setor ? `${setor.nome} · ${local.nome}` : local.nome) : '—';
  const nomGrupo  = grupo  ? (sub ? `${grupo.nome} · ${sub.nome}` : grupo.nome) : '—';

  const st = bem.status || '';
  const pillSt = { 'ATIVO': ['Ativo', 'pill-ok'], 'FORA DO HOSPITAL': ['Retirado', 'pill-aviso'], 'RASCUNHO': ['Rascunho', ''], 'BAIXADO': ['Baixado', 'pill-erro'] }[st] || [st || '—', ''];

  // Retirada em aberto (prazo)
  let avisoRet = '';
  if (st === 'FORA DO HOSPITAL') {
    const itRet = ((await cacheLer('retiradaItens')) || []).filter(i => i.bem_id === bem.id && !i.retornou_em);
    const r = itRet.length ? ctxMov.retiradas.find(x => x.id === itRet[itRet.length - 1].retirada_id) : null;
    if (r) {
      const emp = (ctxMov.empresas.find(e => e.id === r.destino_empresa_id) || {}).nome || '';
      let prazo = 'Sem previsão de retorno', cls = 'alerta-banner-aviso';
      const prev = String(r.previsao_retorno || '').slice(0, 10);
      if (prev) {
        const dias = Math.round((new Date(prev + 'T00:00:00') - new Date(new Date().toDateString())) / 864e5);
        if (dias < 0) { prazo = `Atrasado ${-dias} dia${dias === -1 ? '' : 's'}`; cls = 'alerta-banner-erro'; }
        else if (dias === 0) prazo = 'Retorno previsto para hoje';
        else prazo = `Retorno previsto em ${_dataMov(prev)}`;
      }
      avisoRet = `<div class="alerta-banner ${cls}" onclick="iniciarForaHospital()">
        <span class="alerta-banner-ic">${ic('caminhao')}</span>
        <span class="alerta-banner-txt">${escHTML([r.codigo, emp].filter(Boolean).join(' · '))}<br><small>${prazo}</small></span>
      </div>`;
    }
  }

  const linhaInfo = (icone, cor, rotulo, valor) => valor ? `
    <div class="ficha-linha">
      <span class="ficha-linha-ic ${cor}">${ic(icone)}</span>
      <div><div class="ficha-rotulo">${rotulo}</div><div class="ficha-valor">${valor}</div></div>
    </div>` : '';

  const acao = (icone, cor, rotulo, onclick) => `
    <button class="acao-rapida" onclick="${onclick}"><span class="acao-rapida-ic ${cor}">${ic(icone)}</span><span>${rotulo}</span></button>`;
  const acoes = [];
  if (bem._soFila) avisoRet = `<div class="alerta-banner alerta-banner-aviso" onclick="navegar('pendencias')"><span class="alerta-banner-ic">${ic('nuvem')}</span><span class="alerta-banner-txt">A caminho da planilha</span></div>`;
  if (st === 'RASCUNHO') acoes.push(acao('check', 'acao-principal', 'Completar', `completarRascunhoServidor('${bem.id}')`));
  if (st !== 'BAIXADO' && st !== 'RASCUNHO') acoes.push(acao('lapis', 'c-azul', 'Alterar', `editarBem('${bem.id}')`));
  if (st === 'ATIVO') acoes.push(acao('transferir', 'c-roxo', 'Transferir', `iniciarTransferencia('${bem.id}')`));
  if (st === 'ATIVO') acoes.push(acao('caminhao', 'c-laranja', 'Retirar', `iniciarRetirada('${bem.id}')`));
  if (st === 'FORA DO HOSPITAL') acoes.push(acao('desfazer', 'c-laranja', 'Retorno', `registrarRetorno('${bem.id}')`));
  if (st !== 'BAIXADO' && st !== 'RASCUNHO') acoes.push(acao('etiqueta', 'c-azul', 'Etiqueta', `iniciarEtiquetas('${bem.id}')`));
  if (st !== 'BAIXADO' && st !== 'RASCUNHO') acoes.push(acao('lixeira', 'c-vermelho', 'Baixa', `iniciarDesincorporacao('${bem.id}')`));
  if (st === 'BAIXADO') acoes.push(acao('documento', 'c-vermelho', 'Termo', `termoDaBaixa('${bem.id}')`));
  if (st === 'BAIXADO') acoes.push(acao('desfazer', 'c-azul', 'Estornar', `estornarDesincorporacao('${bem.id}')`));
  acoes.push(acao('camera', 'c-verde', 'Foto', `anexarFotoBem('${bem.id}')`));
  acoes.push(acao('documento', 'c-amarelo', 'Documento', `anexarDocumentoBem('${bem.id}')`));

  const corMov = { INCORPORACAO: 'c-verde', ALTERACAO: 'c-azul', TRANSFERENCIA: 'c-roxo', RETIRADA: 'c-laranja', RETORNO: 'c-laranja', BAIXA: 'c-vermelho', ESTORNO_BAIXA: 'c-azul', INVENTARIO: 'c-amarelo', ETIQUETA: 'c-azul', REIMPRESSAO: 'c-azul' };
  const icMov  = { INCORPORACAO: 'mais', ALTERACAO: 'lapis', TRANSFERENCIA: 'transferir', RETIRADA: 'caminhao', RETORNO: 'desfazer', BAIXA: 'lixeira', ESTORNO_BAIXA: 'desfazer', INVENTARIO: 'prancheta', ETIQUETA: 'etiqueta', REIMPRESSAO: 'etiqueta' };

  return `
  <div class="pagina-cabecalho ficha-cabecalho">
    <button onclick="voltarTela('busca')" class="btn-quadrado" title="Voltar">${ic('voltar')}</button>
    <div class="ficha-cab-txt">
      <span class="texto-suave">Patrimônio</span>
      <h2>${escHTML(numOuSem(bem.patrimonio))}</h2>
    </div>
    <span class="pill ${pillSt[1]}">${pillSt[0]}</span>
  </div>

  ${st === 'BAIXADO' ? (() => {
    const it = ctxMov.desincItens.find(i => i.bem_id === bem.id);
    const d = it ? ctxMov.desincorporacoes.find(x => x.id === it.desincorporacao_id) : null;
    const mb = mov.find(m => m.tipo === 'BAIXA');
    return `<div class="alerta-banner alerta-banner-erro ficha-aviso-baixa">
      <span class="alerta-banner-ic">${ic('proibido')}</span>
      <span class="alerta-banner-txt"><b>Bem desincorporado</b><br>
      <small>${d ? `${escHTML(d.codigo)} · ${_dataMov(d.data || d.criado_em)}` : mb ? _dataMov(mb.data_hora) : ''}${d?.motivo ? ' · ' + escHTML(d.motivo) : ''}</small><br>
      <small>Só consulta. ${bem.patrimonio ? `O número ${escHTML(bem.patrimonio)} nunca poderá ser usado em outro bem.` : ''}</small></span>
    </div>`; })() : ''}
  ${avisoRet}
  ${!bem.patrimonio && st !== 'BAIXADO' && st !== 'RASCUNHO' ? `<button class="btn-secundario w100" style="margin-bottom:12px" onclick="editarBem('${bem.id}')">${ic('lapis')} Colocar o Nº de Patrimônio</button>` : ''}

  <div class="ficha-fotos">
    ${fotos.map(f => { const l = f.link_editada || f.link_original; return `<figure class="ficha-foto"><img src="${escHTML(linkImagemDrive(l, 1000))}" alt="${escHTML(f.legenda||'')}" onclick="abrirFotoBem('${f.id}')">${f.legenda ? `<figcaption>${escHTML(f.legenda)}</figcaption>` : ''}</figure>`; }).join('')}
    ${fotos.length === 0 ? `<button class="ficha-sem-foto" onclick="anexarFotoBem('${bem.id}')">${ic('camera')}<span>Adicionar foto</span></button>` : ''}
  </div>
  ${fotos.length > 1 ? `<p class="ficha-fotos-conta texto-suave">${fotos.length} fotos · deslize para ver</p>` : ''}

  <h3 class="ficha-titulo">${escHTML(bem.descricao || 'Sem descrição')}</h3>
  ${bem.patrimonio_alternativo ? `<p class="texto-suave ficha-alt">Placa antiga: <b>${escHTML(bem.patrimonio_alternativo)}</b></p>` : ''}

  <div class="acoes-rapidas ficha-acoes">${acoes.join('')}</div>

  <div class="ficha-card">
    ${linhaInfo('local', 'c-verde', 'Local', escHTML(nomLocal))}
    ${linhaInfo('pastas', 'c-azul', 'Grupo', escHTML(nomGrupo))}
    ${linhaInfo('estrela', 'c-amarelo', 'Estado de conservação', bem.estado_conservacao ? `<span class="ponto-estado chip-${bem.estado_conservacao}"></span> ${escHTML(bem.estado_conservacao)}` : '')}
    ${linhaInfo('caixa', 'c-roxo', 'Marca · Modelo', escHTML([bem.marca, bem.modelo].filter(Boolean).join(' · ')))}
    ${linhaInfo('ponto', 'c-laranja', 'Nº de série', escHTML(bem.numero_serie || ''))}
    ${bem.aquisicao ? linhaInfo('caixa', bem.aquisicao === 'COMODATO' ? 'c-laranja' : 'c-verde', 'Origem',
      escHTML([AQUISICAO_NOMES[bem.aquisicao] || bem.aquisicao, (ctxMov.empresas.find(e => e.id === bem.aquisicao_empresa_id) || {}).nome].filter(Boolean).join(' · '))) : ''}
    ${bem.observacoes ? linhaInfo('termo', 'c-azul', 'Observações', escHTML(bem.observacoes)) : ''}
  </div>

  ${docs.length ? `<h3 class="secao-titulo">Documentos</h3>
  <div class="ficha-card ficha-docs">
    ${docs.map(d => `<div class="ficha-doc">
      <a href="${escHTML(d.link)}" target="_blank" rel="noopener">
        <span class="ficha-linha-ic c-amarelo">${ic('documento')}</span>
        <span><span class="ficha-valor">${escHTML(_NOMES_TIPO_DOC[d.tipo] || 'Documento')}</span><span class="ficha-rotulo">${d.paginas || 1} pág. · ${_dataMov((d.criado_em || '').slice(0, 10))}</span></span>
      </a>
      ${d.projeto_id ? `<button class="btn-quadrado" title="Editar / adicionar páginas" onclick="editarDocBem('${d.id}')">${ic('lapis')}</button>` : ''}
    </div>`).join('')}
  </div>` : ''}

  <h3 class="secao-titulo">Histórico</h3>
  <div class="ficha-historico">
    ${mov.length === 0 ? '<p class="texto-suave">Sem histórico</p>' :
      mov.map(m => `
      <div class="hist-item">
        <span class="hist-ic ${corMov[m.tipo] || 'c-azul'}">${ic(icMov[m.tipo] || 'ponto')}</span>
        <div class="hist-txt">
          <div><b>${_TIPO_MOV[m.tipo] || m.tipo}</b> <span class="texto-suave">· ${_dataMov(m.data_hora)}</span></div>
          ${(() => { const d = _textoMov(m, ctxMov); return d ? `<div class="texto-suave hist-det">${escHTML(d)}</div>` : ''; })()}
        </div>
      </div>`).join('')
    }
  </div>`;
}

// ── Histórico legível ─────────────────────────────────────────
const _TIPO_MOV = {
  INCORPORACAO: 'Incorporação', ALTERACAO: 'Alteração', TRANSFERENCIA: 'Transferência',
  RETIRADA: 'Retirada', RETORNO: 'Retorno', BAIXA: 'Desincorporação', INVENTARIO: 'Inventário',
  ESTORNO_BAIXA: 'Estorno da desincorporação', ETIQUETA: 'Etiqueta impressa', REIMPRESSAO: 'Etiqueta reimpressa',
};
const _CAMPO_MOV = {
  descricao: 'Descrição', grupo_id: 'Grupo', subgrupo_id: 'Subgrupo', estado_conservacao: 'Estado',
  marca: 'Marca', modelo: 'Modelo', numero_serie: 'Nº série', valor: 'Valor',
  observacoes: 'Observações', lancado_wareline: 'Lançado', patrimonio: 'Patrimônio',
  patrimonio_alternativo: 'Alternativo', aquisicao: 'Origem', aquisicao_empresa_id: 'Empresa de origem',
};

function _dataMov(v) {
  if (!v) return '';
  const s = String(v);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(s);
  return isNaN(d) ? s.slice(0, 10) : d.toLocaleDateString('pt-BR');
}

function _textoMov(m, c) {
  let d;
  try { d = JSON.parse(m.detalhes || '{}'); } catch (e) { return m.detalhes || ''; }
  if (!d || typeof d !== 'object') return '';
  const nome = (lista, id) => (lista.find(x => x.id === id) || {}).nome || '';
  const lugar = (setorId, localId) => [nome(c.setores, setorId), nome(c.locais, localId)].filter(Boolean).join(' · ');
  const partes = [];
  switch (m.tipo) {
    case 'INCORPORACAO':
      if (d.doacao_id) partes.push(['Recebido em doação ' + (d.codigo || ''), (c.doacoes.find(x => x.id === d.doacao_id) || {}).empresa_nome].filter(Boolean).join(' · '));
      if (d.origem === 'rascunho') partes.push('Cadastro finalizado a partir do rascunho');
      else if (d.local_id) partes.push('Local: ' + lugar((c.locais.find(l => l.id === d.local_id) || {}).setor_id, d.local_id));
      break;
    case 'TRANSFERENCIA': {
      const de = lugar(d.setor_origem_id, d.local_origem_id), para = lugar(d.setor_destino_id || (c.locais.find(l => l.id === d.local_destino_id) || {}).setor_id, d.local_destino_id);
      if (de || para) partes.push(`${de || '?'} → ${para || '?'}`);
      if (d.motivo) partes.push('Motivo: ' + d.motivo);
      if (d.inventario_id) partes.push('Feita no inventário');
      break;
    }
    case 'RETIRADA': case 'RETORNO': {
      const r = c.retiradas.find(x => x.id === d.retirada_id);
      if (r) {
        const emp = nome(c.empresas, r.destino_empresa_id);
        partes.push([r.codigo, emp].filter(Boolean).join(' · '));
        if (m.tipo === 'RETIRADA' && r.motivo) partes.push('Motivo: ' + r.motivo);
      }
      if (d.observacoes) partes.push(d.observacoes);
      break;
    }
    case 'ESTORNO_BAIXA':
      if (d.codigo) partes.push(d.codigo);
      if (d.justificativa) partes.push('Justificativa: ' + d.justificativa);
      break;
    case 'BAIXA': {
      const des = c.desincorporacoes.find(x => x.id === d.desincorporacao_id);
      if (d.codigo || des) partes.push(d.codigo || des.codigo);
      if (d.motivo) partes.push('Motivo: ' + d.motivo);
      if (d.destino) partes.push('Destino: ' + d.destino);
      break;
    }
    case 'ALTERACAO':
      for (const [campo, v] of Object.entries(d)) {
        if (!v || typeof v !== 'object') continue;
        const fmt = x => {
          if (campo === 'grupo_id') return nome(c.grupos, x) || '—';
          if (campo === 'subgrupo_id') return nome(c.subgrupos, x) || '—';
          if (campo === 'aquisicao') return AQUISICAO_NOMES[x] || '—';
          if (campo === 'aquisicao_empresa_id') return nome(c.empresas, x) || '—';
          return (x === '' || x == null) ? '—' : String(x);
        };
        partes.push(`${_CAMPO_MOV[campo] || campo}: ${fmt(v.antes)} → ${fmt(v.depois)}`);
      }
      break;
    case 'ETIQUETA': case 'REIMPRESSAO':
      (d.itens || []).forEach(i => partes.push(`${i.componente || 'Etiqueta do bem'}: ${i.copias} cópia${i.copias > 1 ? 's' : ''}`));
      break;
    default:
      if (d.motivo) partes.push('Motivo: ' + d.motivo);
      if (d.observacao) partes.push(d.observacao);
  }
  return partes.join(' · ');
}

// ── TELA: INCORPORAÇÃO ────────────────────────────────────────

// _incFila: item da fila sendo completado/corrigido (rascunho do levantamento ou incorporação ainda não enviada)
let _incFila = null;
let _incServ = null; // rascunho que já está na planilha (completar pela ficha)
let _incCopia = null; // { patrimonio, serie, feitos }: cadastro aberto como cópia de outro bem

// Cópia de um bem: abre o cadastro preenchido, sem número, placa antiga, série, data e fotos
async function copiarBem(bemId) {
  const bem = ((await cacheLer('bens')) || []).find(b => b.id === bemId);
  if (!bem) { mostrarToast('Bem não encontrado', 'erro'); return; }
  _abrirCopia(bem, { patrimonio: bem.patrimonio, serie: String(bem.numero_serie || ''), feitos: 0 });
}

function _abrirCopia(d, copia) {
  const campos = ['descricao', 'grupo_id', 'subgrupo_id', 'setor_id', 'local_id', 'estado_conservacao', 'marca', 'modelo', 'observacoes'];
  iniciarIncorporacao(Object.fromEntries(campos.map(c => [c, d[c]])), null, null, copia);
  for (let el = document.getElementById('tela-incorporacao'); el; el = el.parentElement) el.scrollTop = 0;
}

function copiaUsarSerie() {
  const el = document.getElementById('inc-serie');
  if (el && _incCopia) el.value = _incCopia.serie;
}

// Bem que não tem placa: o número deixa de ser exigido e a foto passa a ser
function marcarSemNumero(sim) {
  const chk = document.getElementById('inc-sem-num');
  if (!chk) return;
  chk.checked = sim;
  document.getElementById('inc-sem-num-dica')?.classList.toggle('oculto', !sim);
  const inp = document.getElementById('inc-patrimonio');
  if (sim && inp) { inp.value = ''; verificarNumeroInc(); }
}

// Aviso na hora: o número digitado ou lido já existe (inclusive em bem desincorporado)
async function verificarNumeroInc() {
  if (document.getElementById('inc-patrimonio')?.value) marcarSemNumero(false);
  for (const alvo of ['inc-patrimonio', 'inc-patrimonio-alt']) {
    const inp = document.getElementById(alvo), aviso = document.getElementById(alvo + '-erro');
    if (!inp || !aviso) continue;
    const num = inp.value;
    let rep = null;
    if (/^\d{6}$/.test(num)) {
      rep = await procurarPatrimonioRepetido(num, _incFila?.id);
      if (inp.value !== num) continue; // mudou enquanto procurava
      if (rep?.onde === 'bem' && rep.bem?.id === (_incServ?.id || _incFila?.data?.id || _incFila?.bem_id)) rep = null;
    }
    aviso.textContent = rep ? `${num}: ${[rep.texto, rep.descricao].filter(Boolean).join(' · ')}` : '';
    aviso.classList.toggle('oculto', !rep);
  }
}

function iniciarIncorporacao(dadosIniciais, filaItem, bemServidor, copia) {
  _incFila = filaItem || null;
  _incServ = bemServidor || null;
  _incCopia = copia || null;
  navegar('incorporacao');
  document.getElementById('tela-incorporacao').innerHTML = _htmlFormIncorporacao();
  fotosInit('inc-fotos-lista');
  docsInit('inc-docs-lista');
  if (filaItem) { fotosCarregar(filaItem.fotos); docsCarregar(filaItem.docs); }
  if (dadosIniciais) _preencherFormInc(dadosIniciais);
  const noDrive = bemServidor?.id || filaItem?.data?.id;
  if (noDrive) _fotosServidorForm(noDrive);
}

// Fotos que o rascunho já enviou (estão no Drive): aparecem no formulário e continuam no bem
async function _fotosServidorForm(bemId) {
  const c = document.getElementById('inc-fotos-serv');
  if (!c) return;
  const fotos = ((await cacheLer('fotos')) || []).filter(f => f.bem_id === bemId)
    .sort((a, b) => (Number(a.ordem) || 0) - (Number(b.ordem) || 0));
  if (!fotos.length) { c.innerHTML = ''; return; }
  c.innerHTML = `<div class="ficha-fotos">${fotos.map(f => { const l = f.link_editada || f.link_original;
    return `<figure class="ficha-foto"><img src="${escHTML(linkImagemDrive(l, 800))}" alt="${escHTML(f.legenda||'')}" onclick="abrirFotoBem('${f.id}')">${f.legenda ? `<figcaption>${escHTML(f.legenda)}</figcaption>` : ''}</figure>`; }).join('')}</div>
    <p class="form-dica">${fotos.length === 1 ? 'Foto do rascunho já salva' : fotos.length + ' fotos do rascunho já salvas'}: continuam no bem. Pode adicionar mais se quiser.</p>`;
}

// Rascunho que já foi enviado: completa a partir da ficha do bem
async function completarRascunhoServidor(bemId) {
  const bem = ((await cacheLer('bens')) || []).find(b => b.id === bemId);
  if (!bem) { mostrarToast('Bem não encontrado', 'erro'); return; }
  const fila = (await filaListar()) || [];
  const naFila = fila.find(i => i.bem_id === bemId && ['RASCUNHO', 'INCORPORACAO'].includes(i.action));
  if (naFila) return abrirItemFila(naFila.id);
  if (fila.some(i => i.bem_id === bemId)) { mostrarToast('Este bem está sendo enviado: espere alguns segundos', 'info'); return; }
  iniciarIncorporacao({ ...bem, data: diaLocal(bem.criado_em || '') }, null, bem);
}

async function _soltarItemFila(id) {
  const i = (await filaListar()).find(x => x.id === id);
  if (i?.parado === 'editando') { await filaAtualizar(id, { parado: '' }); _autoAgendar(1000); }
}

// Abre um item da fila (Pendências / Rascunhos) para completar ou corrigir com calma
async function abrirItemFila(filaId) {
  const item = ((await filaListar()) || []).find(i => i.id === filaId);
  if (!item) { mostrarToast('Item não encontrado', 'erro'); return; }
  if (!['RASCUNHO', 'INCORPORACAO'].includes(item.action)) return;
  // Enquanto corrige, não sobe
  if (item.parado !== 'desfeito' && !(await filaMudarSeParado(filaId, { parado: 'editando' }))) { mostrarToast('Está indo para a planilha: espere alguns segundos', 'info'); return; }
  if (_incFila && _incFila.id !== filaId) _soltarItemFila(_incFila.id);
  iniciarIncorporacao(item.data || {}, item);
}

async function _preencherFormInc(d) {
  if (d.patrimonio) { const el = document.getElementById('inc-patrimonio'); if (el) el.value = d.patrimonio; }
  if (d.sem_numero && !d.patrimonio) marcarSemNumero(true);
  if (d.descricao)  { const el = document.getElementById('inc-descricao'); if (el) el.value = d.descricao; }
  const campos = { 'inc-patrimonio-alt': d.patrimonio_alternativo, 'inc-marca': d.marca, 'inc-modelo': d.modelo,
    'inc-serie': d.numero_serie, 'inc-observacoes': d.observacoes, 'inc-data': d.data };
  for (const [idc, v] of Object.entries(campos)) { const el = document.getElementById(idc); if (el && v) el.value = v; }
  if (d.aquisicao) {
    const w = document.getElementById('inc-aq-wrap');
    if (w) w.innerHTML = htmlCampoAquisicao('inc', d.aquisicao, d.aquisicao_empresa_id || '', await nomeEmpresa(d.aquisicao_empresa_id));
  }
  if (d.estado_conservacao) {
    const btn = [...document.querySelectorAll('#tela-incorporacao .btn-estado')].find(b => b.textContent.trim() === d.estado_conservacao);
    if (btn) selecionarEstado(d.estado_conservacao, btn);
  }
  if (d.data && d.data !== diaLocal()) {
    const el = document.getElementById('inc-data'); if (el) verificarDataRetroativa(el, 'btn-salvar-inc');
  }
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
  const rasc = _incFila?.action === 'RASCUNHO' || !!_incServ;
  const titulo = _incCopia ? 'Cópia de bem' : rasc ? 'Completar cadastro' : _incFila ? 'Corrigir (ainda não enviado)' : 'Incorporar bem';
  const voltar = _incServ ? `abrirBem('${_incServ.id}')` : _incFila ? "voltarTela('inicio')" : _incCopia ? "voltarTela('busca')" : "voltarTela('inicio')";
  const cam = (q) => `<button class="btn-quadrado form-btn-cam" onclick="abrirCameraIncorporacao('${q}')" title="Escanear">${ic('camera')}</button>`;
  return `
  ${cabForm(voltar, titulo, rasc ? 'Rascunho do levantamento' : 'Novo cadastro')}
  ${rasc ? `<p class="form-intro">Preencha o que faltar e toque em <b>Finalizar cadastro</b>, ou salve para continuar depois.</p>` : ''}
  ${_incCopia ? `<p class="form-intro">${_incCopia.feitos ? `<b>${_incCopia.feitos} ${_incCopia.feitos === 1 ? 'cópia salva' : 'cópias salvas'}.</b> ` : ''}Copiado do bem <b>${escHTML(numOuSem(_incCopia.patrimonio))}</b>. Informe o novo número.</p>` : ''}

  ${formCard('Identificação', 'caixa', 'verde', `
  <div class="campo-grupo">
    <label>Patrimônio *</label>
    <div class="form-campo-linha">
      <input type="text" id="inc-patrimonio" class="campo-input campo-numero"
        placeholder="000000" maxlength="6" inputmode="numeric"
        oninput="validarPatrimonioInput(this);verificarNumeroInc()">
      ${cam('patrimonio')}
    </div>
    <span id="inc-patrimonio-erro" class="campo-erro oculto"></span>
    <div id="inc-patrimonio-sugestao" style="font-size:calc(13px * var(--ft, 1));margin-top:4px"></div>
    <label class="filtro-check" style="margin-top:8px">
      <input type="checkbox" id="inc-sem-num" onchange="marcarSemNumero(this.checked)"> Sem Nº de Patrimônio
    </label>
    <p id="inc-sem-num-dica" class="form-dica oculto">Uma foto é obrigatória. Informe também o nº de série, se o bem tiver. O número pode ser colocado depois.</p>
  </div>
  <div class="campo-grupo">
    <label>Patrimônio alternativo <span class="form-opc">placa antiga</span></label>
    <div class="form-campo-linha">
      <input type="text" id="inc-patrimonio-alt" class="campo-input campo-numero"
        placeholder="Opcional" maxlength="6" inputmode="numeric"
        oninput="validarPatrimonioInput(this);verificarNumeroInc()">
      ${cam('alternativo')}
    </div>
    <span id="inc-patrimonio-alt-erro" class="campo-erro oculto"></span>
  </div>
  <div class="campo-grupo">
    <label>Descrição *</label>
    <input type="text" id="inc-descricao" class="campo-input" placeholder="Ex.: Ar-condicionado split 12.000 BTU">
  </div>`)}

  ${formCard('Classificação', 'pastas', 'azul', `
  <div class="form-grade2">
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
  </div>`)}

  ${formCard('Localização', 'local', 'roxo', `
  <div class="form-grade2">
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
  </div>`)}

  ${formCard('Estado de conservação *', 'estrela', 'amarelo', `
  <div class="campo-grupo">
    <div class="botoes-estado">
      ${['ÓTIMO','BOM','REGULAR','RUIM','PÉSSIMO'].map(e =>
        `<button class="btn-estado chip-${e}" onclick="selecionarEstado('${e}', this)">${e}</button>`
      ).join('')}
    </div>
    <input type="hidden" id="inc-estado">
  </div>`)}

  ${cardFotos('inc-fotos-lista', 'Toque numa foto para legenda, marcações, ordem ou apagar.', 'Fotos', '<div id="inc-fotos-serv" class="inc-fotos-serv"></div>')}

  ${cardDocs('inc-docs-lista', 'Nota fiscal, termo de doação...')}

  ${formCard('Origem', 'caixa', 'roxo', `<div id="inc-aq-wrap">${htmlCampoAquisicao('inc')}</div>`, 'opcional')}

  ${formCard('Mais detalhes', 'lapis', 'verde', `
  <div class="campo-grupo">
    <label>Marca</label>
    <input type="text" id="inc-marca" class="campo-input" placeholder="Opcional">
  </div>
  <div class="form-grade2">
    <div class="campo-grupo">
      <label>Modelo</label>
      <input type="text" id="inc-modelo" class="campo-input" placeholder="Opcional">
    </div>
    <div class="campo-grupo">
      <label>Nº de série</label>
      <input type="text" id="inc-serie" class="campo-input" placeholder="Opcional">
      ${_incCopia?.serie ? `<button class="btn-secundario" style="margin-top:6px" onclick="copiaUsarSerie()">Usar o mesmo do original</button>` : ''}
    </div>
  </div>
  <div class="campo-grupo">
    <label>Data do registro</label>
    <input type="date" id="inc-data" class="campo-input" value="${diaLocal()}"
      onchange="verificarDataRetroativa(this, 'btn-salvar-inc')">
  </div>
  <div class="campo-grupo">
    <label>Observações</label>
    <textarea id="inc-observacoes" class="campo-input" rows="3" placeholder="Opcional"></textarea>
  </div>`)}

  ${rasc ? `<button class="btn-secundario w100" style="margin-top:4px" onclick="salvarRascunhoForm()">💾 Salvar rascunho (completar depois)</button>` : ''}
  <button id="btn-salvar-inc" class="btn-primario btn-incorporar w100" style="margin-top:8px" onclick="salvarIncorporacao()">
    ${rasc ? '✓ Finalizar cadastro' : _incFila ? 'Salvar correção' : 'Salvar bem'}
  </button>
  ${_incCopia ? `<button id="btn-salvar-outra" class="btn-secundario w100" style="margin-top:8px" onclick="salvarIncorporacao(true)">Salvar e fazer outra</button>` : ''}
  <div style="height:20px"></div>`;
}

function _lerFormInc() {
  const v = id => document.getElementById(id)?.value.trim() || '';
  return {
    id: _incServ?.id || _incFila?.data?.id || _incFila?.bem_id || crypto.randomUUID(),
    patrimonio: v('inc-patrimonio'),
    sem_numero: !v('inc-patrimonio') && !!document.getElementById('inc-sem-num')?.checked,
    patrimonio_alternativo: v('inc-patrimonio-alt'),
    descricao: v('inc-descricao'),
    grupo_id: v('inc-grupo-id'), subgrupo_id: v('inc-subgrupo-id'),
    setor_id: v('inc-setor-id'), local_id: v('inc-local-id'),
    estado_conservacao: v('inc-estado'),
    marca: v('inc-marca'), modelo: v('inc-modelo'), numero_serie: v('inc-serie'),
    observacoes: v('inc-observacoes'),
    ...lerAquisicao('inc'),
    data: v('inc-data') || diaLocal(),
  };
}

// Grava de volta no próprio item da fila (não cria outro)
async function _gravarItemFila(action, dados) {
  const id = _incFila.id;
  await filaAtualizar(id, {
    action, bem_id: dados.id, data: dados, estado: 'pendente', erro: '', parado: '', tent: 0, proxima: 0, apos: Date.now() + ESPERA_ENVIO,
    fotos: obterFotosForm(), docs: obterDocsForm(),
  });
  _incFila = null;
  fotosInit('inc-fotos-lista'); docsInit('inc-docs-lista');
  await _atualizarBadgePendencias();
  _filaRedesenhar();
  if (rascunhoGuardado({ action, data: dados })) { iniciarRascunhos(); return; }
  navegar('inicio');
  _mostrarDesfazer(id);
  _autoAgendar(ESPERA_ENVIO + 50);
}

async function salvarRascunhoForm() {
  const dados = { ..._lerFormInc(), status: 'RASCUNHO' };
  if (dados.erro) { mostrarToast(dados.erro, 'erro'); return; }
  if (dados.patrimonio && !/^\d{6}$/.test(dados.patrimonio)) { mostrarToast('Patrimônio deve ter 6 dígitos', 'erro'); return; }
  if (!dados.patrimonio && !dados.descricao && !dados.subgrupo_id && obterFotosForm().length === 0 && !_incServ) { mostrarToast('Informe o número, uma foto, o subgrupo ou a descrição', 'erro'); return; }
  if (_incServ) {
    await enfileirar('RASCUNHO', dados, { fotos: obterFotosForm(), docs: obterDocsForm() });
    _incServ = null; iniciarRascunhos(); mostrarToast('Rascunho atualizado ✓', 'ok'); return;
  }
  await _gravarItemFila('RASCUNHO', dados);
  mostrarToast('Rascunho atualizado ✓', 'ok');
}

let _salvandoInc = false;
async function salvarIncorporacao(fazerOutra) {
  if (_salvandoInc) return; // toque duplo
  _salvandoInc = true;
  try { await _salvarIncorporacao(fazerOutra); } finally { _salvandoInc = false; }
}

async function _salvarIncorporacao(fazerOutra) {
  const d = _lerFormInc();
  if (d.erro) { mostrarToast(d.erro, 'erro'); return; }
  if (!d.patrimonio && !d.sem_numero) { mostrarToast('Informe o patrimônio ou marque "Sem Nº de Patrimônio"', 'erro'); return; }
  if (d.patrimonio && !/^\d{6}$/.test(d.patrimonio)) { mostrarToast('Patrimônio deve ter 6 dígitos numéricos', 'erro'); return; }
  if (d.patrimonio_alternativo && !/^\d{6}$/.test(d.patrimonio_alternativo)) { mostrarToast('Patrimônio alternativo deve ter 6 dígitos', 'erro'); return; }
  if (d.patrimonio_alternativo && d.patrimonio_alternativo === d.patrimonio) { mostrarToast('O alternativo não pode ser igual ao patrimônio', 'erro'); return; }
  if (!d.descricao)          { mostrarToast('Informe a descrição', 'erro'); return; }
  if (!d.grupo_id)           { mostrarToast('Selecione o grupo', 'erro'); return; }
  if (!d.subgrupo_id)        { mostrarToast('Selecione o subgrupo', 'erro'); return; }
  if (!d.setor_id)           { mostrarToast('Selecione o setor', 'erro'); return; }
  if (!d.local_id)           { mostrarToast('Selecione o local', 'erro'); return; }
  if (!d.estado_conservacao) { mostrarToast('Selecione o estado de conservação', 'erro'); return; }
  for (const [tipo, id, paiId] of [['subgrupo', d.subgrupo_id, d.grupo_id], ['local', d.local_id, d.setor_id]]) {
    const x = ((await cacheLer(_CAD_CHAVE[tipo])) || []).find(i => i.id === id);
    if (x && x[_CAD_PAI[tipo].campo] !== paiId) { mostrarToast(`O ${tipo} "${x.nome}" não é deste ${_CAD_PAI[tipo].tipo}: escolha de novo`, 'erro'); return; }
  }
  const fotos = obterFotosForm();
  if (d.sem_numero && !fotos.length) {
    // rascunho já enviado: vale a foto que está no Drive
    const noDrive = ((await cacheLer('fotos')) || []).some(x => x.bem_id === d.id);
    if (!noDrive) { mostrarToast('Adicione ao menos uma foto do bem', 'erro'); return; }
  }

  // Número repetido (ignora o próprio item da fila que está sendo completado)
  for (const num of [d.patrimonio, d.patrimonio_alternativo].filter(Boolean)) {
    const rep = await procurarPatrimonioRepetido(num, _incFila?.id);
    if (rep && !(rep.onde === 'bem' && rep.bem?.id === d.id)) {
      mostrarToast(`${num} já existe: ${rep.texto}`, 'erro'); return;
    }
  }

  if (_incServ) {
    // rascunho já na planilha: finaliza pela fila (o servidor confere os campos obrigatórios)
    await enfileirar('RASCUNHO', { ...d, status: 'ATIVO' }, { fotos, docs: obterDocsForm() });
    const id = _incServ.id; _incServ = null; abrirBem(id); return;
  }
  if (_incFila) {
    await _gravarItemFila('INCORPORACAO', { ...d, status: 'ATIVO' });
    mostrarToast('Cadastro finalizado ✓', 'ok');
    return;
  }
  await enfileirar('INCORPORACAO', d, { fotos, docs: obterDocsForm() });
  fotosInit('inc-fotos-lista');
  docsInit('inc-docs-lista');
  if (_incCopia && fazerOutra) { _abrirCopia(d, { ..._incCopia, feitos: _incCopia.feitos + 1 }); return; }
  if (_incCopia) { _incCopia = null; navegar('busca'); return; }
  navegar('inicio');
}

// ── HELPERS DE FORMULÁRIO ─────────────────────────────────────

// selecionarEstado e verificarDataRetroativa definidos em operacoes.js (com suporte a hiddenId)

function validarPatrimonioInput(input) {
  input.value = input.value.replace(/\D/g, '').slice(0, 6);
}

// Campos da incorporação usam a busca genérica (lista ao tocar + botão ＋ Novo)
function buscaCadastro(tipo, texto, listaId) {
  return buscaCadastroGenerico(tipo, texto, listaId, (id, nome, item) => {
    selecionarCadastro(tipo, id, nome);
    // o grupo/setor acompanha o subgrupo/local escolhido (o servidor recusa se não combinarem)
    if (tipo === 'subgrupo' && item?.grupo_id) {
      const g = (_gruposCached || []).find(x => x.id === item.grupo_id);
      if (g) selecionarCadastro('grupo', g.id, g.nome);
    }
    if (tipo === 'local' && item?.setor_id) {
      const st = (_setoresCached || []).find(x => x.id === item.setor_id);
      if (st) selecionarCadastro('setor', st.id, st.nome);
    }
    // trocou o grupo/setor: limpa o subgrupo/local que era de outro
    const limpar = (filho, lista, pai) => {
      const atual = (lista || []).find(x => x.id === document.getElementById(`inc-${filho}-id`)?.value);
      if (atual?.[pai] && atual[pai] !== id) selecionarCadastro(filho, '', '');
    };
    if (tipo === 'grupo') limpar('subgrupo', _subgruposCached, 'grupo_id');
    if (tipo === 'setor') limpar('local', _locaisCached, 'setor_id');
  });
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
      <button class="btn-acao btn-incorporar w100" onclick="fecharModal();iniciarDoacao()"><span>📦</span> Receber doação</button>
      <button class="btn-acao btn-levantamento w100" onclick="fecharModal();iniciarLevantamento()"><span>📋</span> Levantamento rápido</button>
      <button class="btn-acao btn-transferir w100" onclick="fecharModal();iniciarTransferencia()"><span>⇄</span> Transferir</button>
      <button class="btn-acao btn-retirar w100" onclick="fecharModal();iniciarRetirada()"><span>🚚</span> Retirar para manutenção</button>
      <button class="btn-acao btn-baixa w100" onclick="fecharModal();iniciarDesincorporacao()"><span>🗑️</span> Desincorporar</button>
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
  const preferencia = ajuste('tema');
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

// ── AVISO: ALGUÉM RESPONDEU UM TERMO ──────────────────────────
// Enquanto o app está aberto, pergunta ao servidor a cada 60 s (e ao voltar para o app)
// se alguém deu "de acordo" ou "não concordo" pelo link. Mostra aviso na tela e,
// se permitido em Ajustes, uma notificação do celular.
let _novTimer = null;
function iniciarAvisosTermos() {
  if (_novTimer) return;
  _atualizarSino();
  setTimeout(() => { _checarMudancasTermos(); _checarAtrasos(); }, 6000);
  _novTimer = setInterval(() => { if (document.visibilityState === 'visible') checarNovidadesTermos(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checarNovidadesTermos(); });
  setTimeout(checarNovidadesTermos, 4000);
}

async function checarNovidadesTermos() {
  if (!navigator.onLine || !APP_CONFIG.BACKEND_URL || window._novOcupado) return;
  window._novOcupado = true;
  try {
    const desde = localStorage.getItem('novidades_desde') || '';
    const res = await chamarBackend('novidadesTermos', { desde });
    if (res.agora) localStorage.setItem('novidades_desde', res.agora);
    const itens = res.itens || [];
    if (!itens.length) return;
    for (const n of itens) {
      const txt = n.resposta === 'APROVADO'
        ? `✅ ${n.nome} deu de acordo no termo ${n.codigo}`
        : n.resposta === 'ASSINADO' ? `✍️ ${n.nome} assinou o termo ${n.codigo}`
        : `❌ ${n.nome} NÃO concordou com o termo ${n.codigo}${n.observacao ? ': ' + n.observacao : ''}`;
      const tom = n.resposta === 'RECUSADO' ? 'erro' : 'ok';
      mostrarToast(txt, tom);
      _notificarCelular(txt, n.termo_id);
      registrarNotificacao(txt, tom, { termo: n.termo_id });
      if (_termoNaTela(n.termo_id)) _termoAtualizar(n.termo_id).catch(() => {});
    }
    carregarTudo().then(() => carregarCacheBusca()).then(_atualizarContadoresTela).then(_checarMudancasTermos).catch(() => {});
  } catch (e) { /* sem aviso: tenta de novo depois */ }
  finally { window._novOcupado = false; }
}

async function _notificarCelular(texto, termoId) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted' || !ajuste('avisos_termo')) return;
    const reg = await navigator.serviceWorker?.getRegistration();
    const op = { body: texto, icon: 'icons/icon-192.png', tag: 'termo-' + termoId, data: { termo: termoId } };
    if (reg) reg.showNotification('Patrimônio SC', op); else new Notification('Patrimônio SC', op);
  } catch (e) {}
}

async function ativarAvisosTermos(ligar) {
  if (!ligar) { salvarAjuste('avisos_termo', false); return; }
  if (!('Notification' in window)) { mostrarToast('Este navegador não mostra notificações', 'erro'); salvarAjuste('avisos_termo', false); _renderAjustes(); return; }
  const p = await Notification.requestPermission();
  salvarAjuste('avisos_termo', p === 'granted');
  mostrarToast(p === 'granted' ? 'Notificações ligadas ✓' : 'O celular não deu permissão para notificar', p === 'granted' ? 'ok' : 'erro');
  _renderAjustes();
}


// ── CENTRAL DE NOTIFICAÇÕES (sininho) ─────────────────────────
// Fica guardada no aparelho. Qualquer parte do app registra com registrarNotificacao().
// acao: { termo: id } abre o termo; { bem: id } abre a ficha; { tela: 'pendencias' } navega.
const _NOT_MAX = 150;
function _notLer() { try { return JSON.parse(localStorage.getItem('notificacoes') || '[]'); } catch (e) { return []; } }
function _notGravar(l) { localStorage.setItem('notificacoes', JSON.stringify(l.slice(0, _NOT_MAX))); _atualizarSino(); }

function registrarNotificacao(texto, tipo = 'info', acao = null) {
  const l = _notLer();
  l.unshift({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 6), texto, tipo, acao, quando: new Date().toISOString(), lida: false });
  _notGravar(l);
}

function _atualizarSino() {
  const b = document.getElementById('sino-badge');
  if (!b) return;
  const n = _notLer().filter(x => !x.lida).length;
  b.textContent = n > 99 ? '99+' : n;
  b.classList.toggle('oculto', !n);
}

function abrirNotificacoes() {
  const l = _notLer();
  const cor = { ok: '#16a34a', erro: '#dc2626', aviso: '#d4a017', info: 'var(--cor-texto-suave)' };
  const quando = iso => { const d = new Date(iso); const hoje = new Date().toDateString() === d.toDateString();
    return hoje ? 'hoje ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <h3>🔔 Notificações</h3>
      <button onclick="fecharModal()" class="btn-icone">✕</button>
    </div>
    ${!l.length ? '<p class="texto-suave texto-centro" style="padding:30px 0">Nenhuma notificação</p>' : `
    <div style="max-height:60vh;overflow-y:auto;margin:0 -4px">
      ${l.map(n => `<div onclick="_notAbrir('${n.id}')" style="display:flex;gap:10px;padding:10px 8px;border-bottom:1px solid var(--cor-borda);cursor:${n.acao ? 'pointer' : 'default'};${n.lida ? 'opacity:.65' : ''}">
        <span style="width:8px;height:8px;border-radius:50%;margin-top:7px;flex-shrink:0;background:${n.lida ? 'transparent' : cor[n.tipo] || cor.info}"></span>
        <div style="flex:1;min-width:0">
          <div style="font-size:calc(14px * var(--ft, 1));${n.lida ? '' : 'font-weight:600'}">${escHTML(n.texto)}</div>
          <div class="texto-suave" style="font-size:calc(12px * var(--ft, 1));margin-top:2px">${quando(n.quando)}${n.acao ? ' · toque para abrir' : ''}</div>
        </div>
      </div>`).join('')}
    </div>
    <button class="btn-secundario w100" style="margin-top:12px;color:#d9483b" onclick="_notLimpar()">🗑️ Limpar notificações</button>`}
  `);
  // abriu a lista: todas passam a lidas
  _notGravar(l.map(n => ({ ...n, lida: true })));
}

function _notAbrir(id) {
  const n = _notLer().find(x => x.id === id);
  if (!n || !n.acao) return;
  fecharModal();
  if (n.acao.termo) abrirTermo(n.acao.termo);
  else if (n.acao.bem) abrirBem(n.acao.bem);
  else if (n.acao.tela) navegar(n.acao.tela);
}

function _notLimpar() {
  if (!confirm('Apagar todas as notificações?')) return;
  _notGravar([]);
  fecharModal();
  mostrarToast('Notificações apagadas', 'ok');
}

// Termo que ficou completo desde a última olhada (retirada ou desincorporação)
async function _checarMudancasTermos() {
  try {
    const antes = JSON.parse(localStorage.getItem('termos_status') || 'null');
    const docs = [...((await cacheLer('retiradas')) || []), ...((await cacheLer('desincorporacoes')) || []), ...((await cacheLer('doacoes')) || [])];
    const agora = {};
    docs.forEach(d => { if (d.termo_status) agora[d.id] = String(d.termo_status); });
    if (antes) {
      docs.forEach(d => {
        const st = agora[d.id];
        if (st === 'COMPLETO' && antes[d.id] && antes[d.id] !== 'COMPLETO') {
          const tipo = { DES: 'desincorporação', DOA: 'doação' }[String(d.codigo || '').slice(0, 3)] || 'retirada';
          const txt = `📄 Termo de ${tipo} ${d.codigo} completo: todos responderam e assinaram`;
          registrarNotificacao(txt, 'ok', { termo: d.id });
          _notificarCelular(txt, d.id);
        }
      });
    }
    localStorage.setItem('termos_status', JSON.stringify(agora));
  } catch (e) {}
}

// Retirada com previsão de retorno vencida: avisa uma vez por bem e por data
async function _checarAtrasos() {
  try {
    const hoje = diaLocal();
    const bens = ((await cacheLer('bens')) || []).filter(b => b.status === 'FORA DO HOSPITAL');
    const rets = (await cacheLer('retiradas')) || [];
    const itens = (await cacheLer('retiradaItens')) || [];
    const ja = JSON.parse(localStorage.getItem('atrasos_avisados') || '{}');
    for (const b of bens) {
      const r = itens.filter(i => i.bem_id === b.id && !i.retornou_em).map(i => rets.find(x => x.id === i.retirada_id)).filter(Boolean)[0];
      const prev = r && String(r.previsao_retorno || '').slice(0, 10);
      if (!prev || prev >= hoje) continue;
      const k = b.id + '|' + prev;
      if (ja[k]) continue;
      ja[k] = 1;
      registrarNotificacao(`⏰ Retorno atrasado: ${numOuSem(b.patrimonio)} ${b.descricao || ''} (previsto ${new Date(prev + 'T00:00:00').toLocaleDateString('pt-BR')}, ${r.codigo})`, 'aviso', { bem: b.id });
    }
    localStorage.setItem('atrasos_avisados', JSON.stringify(ja));
  } catch (e) {}
}
