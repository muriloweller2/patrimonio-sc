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

  // Carregar dados (do cache primeiro, depois sincronizar)
  await carregarCacheBusca();
  _atualizarContadoresTela();
  await _atualizarBadgePendencias();

  // Sincronizar em background se tiver conexão
  if (navigator.onLine && APP_CONFIG.BACKEND_URL) {
    sincronizar(true);
  }

  navegar('inicio');
  _instalarBotaoVoltar();
  iniciarAvisosTermos();
}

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
  const b = [...(raiz?.querySelectorAll('button') || [])].find(x => x.textContent.trim() === '←' && x.offsetParent !== null);
  if (b) { b.click(); return true; }
  return false;
}

function _tratarVoltar() {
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
  // 5) Tela atual: usa o botão ← dela; senão volta ao início
  const tela = document.querySelector('.tela-app.ativa');
  if (tela && tela.id !== 'tela-inicio') {
    if (!_clicarVoltarDe(tela)) navegar('inicio');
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
  if (nomeTela === 'ajustes' && !_renderandoAjustes) { _renderandoAjustes = true; _renderAjustes().finally(() => _renderandoAjustes = false); }
}
let _renderandoAjustes = false;

// ── SINCRONIZAÇÃO ─────────────────────────────────────────────

async function sincronizar(silencioso = false) {
  if (!APP_CONFIG.BACKEND_URL) {
    if (!silencioso) mostrarToast('Backend não configurado — veja as instruções', 'info');
    return;
  }
  const btnSinc = document.getElementById('btn-sinc');
  btnSinc?.classList.add('girando');
  try {
    if (!silencioso) _atualizarStatusConexao('enviando');
    await carregarTudo();
    await carregarCacheBusca();
    _atualizarContadoresTela();
    if (!silencioso) { mostrarToast('Sincronizado', 'ok'); _atualizarStatusConexao('ok'); }
  } catch (err) {
    if (!silencioso) { mostrarToast('Erro ao sincronizar: ' + err.message, 'erro'); _atualizarStatusConexao('erro'); }
  } finally {
    btnSinc?.classList.remove('girando');
  }
}

// ── CONTADORES DA TELA INICIAL ────────────────────────────────

function _pillMais(id, n) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = n;
  el.classList.toggle('oculto', !n);
}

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
  _pillMais('mais-cont-fora', fora); _pillMais('mais-cont-lanc', wareline); _pillMais('mais-cont-rasc', rascunhos);

  document.getElementById('card-fora')?.classList.toggle('card-destaque', fora > 0);

  // Desincorporações do mês
  const des = (await cacheLer('desincorporacoes')) || [];
  const mesAtual = new Date().toISOString().slice(0, 7);
  const doMes = des.filter(d => String(d.data || d.criado_em || '').slice(0, 7) === mesAtual).length;
  const aguardando = des.filter(d => d.termo_status && d.termo_status !== 'COMPLETO' && !String(d.termo_status).startsWith('RECUSADO')).length;
  _setText('total-desinc-mes', doMes);
  _setText('desinc-sub', `${doMes} este mês` + (aguardando ? ` · ${aguardando} aguardando termo` : ''));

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
  };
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
    <span class="chip-status-${(bem.status||'').replace(/ /g,'-')}" style="font-size:calc(12px * var(--ft, 1));padding:4px 10px;border-radius:12px">${bem.status||'—'}</span>
  </div>

  ${bem.status === 'BAIXADO' ? (() => {
    const it = ctxMov.desincItens.find(i => i.bem_id === bem.id);
    const d = it ? ctxMov.desincorporacoes.find(x => x.id === it.desincorporacao_id) : null;
    const mb = mov.find(m => m.tipo === 'BAIXA');
    return `<div class="aviso-desinc">
      <b>⛔ BEM DESINCORPORADO</b>
      <div>${d ? `${escHTML(d.codigo)} · ${_dataMov(d.data || d.criado_em)}` : mb ? _dataMov(mb.data_hora) : ''}${d?.motivo ? ' · ' + escHTML(d.motivo) : ''}</div>
      <div style="font-size:calc(12px * var(--ft, 1));margin-top:4px">Só consulta. O número ${escHTML(bem.patrimonio)} nunca poderá ser usado em outro bem nem em transferência, retirada ou inventário.</div>
    </div>`; })() : ''}

  <div class="fotos-slider" style="display:flex;gap:8px;overflow-x:auto;margin-bottom:16px;padding-bottom:4px">
    ${fotos.map(f => { const l = f.link_editada || f.link_original; return `<figure style="margin:0;flex-shrink:0;text-align:center"><img src="${escHTML(linkImagemDrive(l, 1000))}" style="height:260px;max-width:88vw;object-fit:cover;border-radius:10px;cursor:pointer" alt="${escHTML(f.legenda||'')}" onclick="abrirFotoBem('${f.id}')">${f.legenda ? `<figcaption style="font-size:calc(11px * var(--ft, 1));opacity:.7">${escHTML(f.legenda)}</figcaption>` : ''}</figure>`; }).join('')}
    ${fotos.length === 0 ? '<div style="height:180px;width:100%;border-radius:10px;background:var(--cor-fundo-alt);display:flex;align-items:center;justify-content:center;font-size:40px">📦</div>' : ''}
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
      <a href="${escHTML(d.link)}" target="_blank" rel="noopener" style="flex:1;text-decoration:none;color:inherit;font-size:calc(14px * var(--ft, 1))">📄 ${escHTML(_NOMES_TIPO_DOC[d.tipo] || 'Documento')} · ${d.paginas || 1} pág. <span class="texto-suave" style="font-size:calc(12px * var(--ft, 1))">${(d.criado_em || '').slice(0, 10)}</span></a>
      ${d.projeto_id ? `<button class="btn-icone" title="Editar / adicionar páginas" onclick="editarDocBem('${d.id}')">✏️</button>` : ''}
    </div>`).join('')}
  </div>` : ''}

  <div style="display:flex;gap:8px;margin-bottom:16px">
    <button class="btn-secundario" style="flex:1" onclick="anexarFotoBem('${bem.id}')">📷 Adicionar foto</button>
    <button class="btn-secundario" style="flex:1" onclick="anexarDocumentoBem('${bem.id}')">📄 Digitalizar documento</button>
  </div>

  <h3 class="secao-titulo">Ações</h3>
  <div class="acoes-rapidas" style="margin-bottom:16px">
    ${bem.status === 'RASCUNHO' ? `<button class="btn-acao btn-incorporar" onclick="completarRascunhoServidor('${bem.id}')"><span class="btn-acao-icone">✓</span>Completar cadastro</button>` : ''}
    ${bem.status !== 'BAIXADO' && bem.status !== 'RASCUNHO' ? `<button class="btn-acao btn-levantamento" onclick="editarBem('${bem.id}')"><span class="btn-acao-icone">✏️</span>Alterar</button>` : ''}
    ${bem.status === 'ATIVO' ? `<button class="btn-acao btn-transferir" onclick="iniciarTransferencia('${bem.id}')"><span class="btn-acao-icone">⇄</span>Transferir</button>` : ''}
    ${bem.status === 'ATIVO' ? `<button class="btn-acao btn-retirar" onclick="iniciarRetirada('${bem.id}')"><span class="btn-acao-icone">🚚</span>Retirar</button>` : ''}
    ${bem.status === 'FORA DO HOSPITAL' ? `<button class="btn-acao btn-retirar" onclick="registrarRetorno('${bem.id}')"><span class="btn-acao-icone">↩️</span>Retorno</button>` : ''}
    ${bem.status !== 'BAIXADO' && bem.status !== 'RASCUNHO' ? `<button class="btn-acao btn-baixa" onclick="iniciarDesincorporacao('${bem.id}')"><span class="btn-acao-icone">🗑️</span>Desincorporar</button>` : ''}
    ${bem.status === 'BAIXADO' ? `<button class="btn-acao btn-baixa" onclick="termoDaBaixa('${bem.id}')"><span class="btn-acao-icone">📄</span>Termo da baixa</button>` : ''}
    ${bem.status === 'BAIXADO' ? `<button class="btn-acao btn-levantamento" onclick="estornarDesincorporacao('${bem.id}')"><span class="btn-acao-icone">↩️</span>Estornar baixa</button>` : ''}
  </div>

  <h3 class="secao-titulo">Histórico</h3>
  <div style="display:flex;flex-direction:column;gap:6px">
    ${mov.length === 0 ? '<p class="texto-suave">Sem histórico</p>' :
      mov.map(m => `
      <div style="font-size:calc(13px * var(--ft, 1));padding:8px 12px;border-radius:8px;background:var(--cor-fundo-alt)">
        <strong>${_TIPO_MOV[m.tipo] || m.tipo}</strong> · ${_dataMov(m.data_hora)}
        ${(() => { const d = _textoMov(m, ctxMov); return d ? `<div class="texto-suave" style="font-size:calc(12px * var(--ft, 1));margin-top:2px">${escHTML(d)}</div>` : ''; })()}
      </div>`).join('')
    }
  </div>`;
}

// ── Histórico legível ─────────────────────────────────────────
const _TIPO_MOV = {
  INCORPORACAO: 'Incorporação', ALTERACAO: 'Alteração', TRANSFERENCIA: 'Transferência',
  RETIRADA: 'Retirada', RETORNO: 'Retorno', BAIXA: 'Desincorporação', INVENTARIO: 'Inventário',
  ESTORNO_BAIXA: 'Estorno da desincorporação',
};
const _CAMPO_MOV = {
  descricao: 'Descrição', grupo_id: 'Grupo', subgrupo_id: 'Subgrupo', estado_conservacao: 'Estado',
  marca: 'Marca', modelo: 'Modelo', numero_serie: 'Nº série', valor: 'Valor',
  observacoes: 'Observações', lancado_wareline: 'Lançado', patrimonio: 'Patrimônio',
  patrimonio_alternativo: 'Alternativo',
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
          return (x === '' || x == null) ? '—' : String(x);
        };
        partes.push(`${_CAMPO_MOV[campo] || campo}: ${fmt(v.antes)} → ${fmt(v.depois)}`);
      }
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

function iniciarIncorporacao(dadosIniciais, filaItem, bemServidor) {
  _incFila = filaItem || null;
  _incServ = bemServidor || null;
  navegar('incorporacao');
  document.getElementById('tela-incorporacao').innerHTML = _htmlFormIncorporacao();
  fotosInit('inc-fotos-lista');
  docsInit('inc-docs-lista');
  if (filaItem) { fotosCarregar(filaItem.fotos); docsCarregar(filaItem.docs); }
  if (dadosIniciais) _preencherFormInc(dadosIniciais);
}

// Rascunho que já foi enviado: completa a partir da ficha do bem
async function completarRascunhoServidor(bemId) {
  const bem = ((await cacheLer('bens')) || []).find(b => b.id === bemId);
  if (!bem) { mostrarToast('Bem não encontrado', 'erro'); return; }
  const fila = (await filaListar()) || [];
  if (fila.some(i => i.bem_id === bemId)) { mostrarToast('Este bem tem envio pendente: envie as Pendências antes', 'erro'); return; }
  iniciarIncorporacao({ ...bem, data: String(bem.criado_em || '').slice(0, 10) }, null, bem);
}

// Abre um item da fila (Enviar / Rascunhos) para completar ou corrigir com calma
async function abrirItemFila(filaId) {
  const item = ((await filaListar()) || []).find(i => i.id === filaId);
  if (!item) { mostrarToast('Item não encontrado', 'erro'); return; }
  if (!['RASCUNHO', 'INCORPORACAO'].includes(item.action)) return;
  iniciarIncorporacao(item.data || {}, item);
}

async function _preencherFormInc(d) {
  if (d.patrimonio) { const el = document.getElementById('inc-patrimonio'); if (el) el.value = d.patrimonio; }
  if (d.descricao)  { const el = document.getElementById('inc-descricao'); if (el) el.value = d.descricao; }
  const campos = { 'inc-patrimonio-alt': d.patrimonio_alternativo, 'inc-marca': d.marca, 'inc-modelo': d.modelo,
    'inc-serie': d.numero_serie, 'inc-observacoes': d.observacoes, 'inc-data': d.data };
  for (const [idc, v] of Object.entries(campos)) { const el = document.getElementById(idc); if (el && v) el.value = v; }
  if (d.estado_conservacao) {
    const btn = [...document.querySelectorAll('#tela-incorporacao .btn-estado')].find(b => b.textContent.trim() === d.estado_conservacao);
    if (btn) selecionarEstado(d.estado_conservacao, btn);
  }
  if (d.data && d.data !== new Date().toISOString().slice(0, 10)) {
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
  const titulo = rasc ? 'Completar cadastro' : _incFila ? 'Corrigir (ainda não enviado)' : 'Incorporar bem';
  const voltar = _incServ ? `abrirBem('${_incServ.id}')` : _incFila ? "navegar('pendencias')" : "navegar('inicio')";
  return `
  <div class="pagina-cabecalho">
    <button onclick="${voltar}" class="btn-icone">←</button>
    <h2>${titulo}</h2>
  </div>
  ${rasc ? `<p class="texto-suave" style="font-size:calc(13px * var(--ft, 1));margin:-6px 0 12px">Rascunho do levantamento. Preencha o que faltar e toque em <b>Finalizar cadastro</b>, ou salve para continuar depois.</p>` : ''}

  <div class="campo-grupo">
    <label>Patrimônio *</label>
    <div style="display:flex;gap:8px">
      <input type="text" id="inc-patrimonio" class="campo-input campo-numero"
        placeholder="000000" maxlength="6" inputmode="numeric"
        oninput="validarPatrimonioInput(this)" style="flex:1">
      <button class="btn-icone" onclick="abrirCameraIncorporacao('patrimonio')" title="Escanear" style="font-size:22px">📷</button>
    </div>
    <span id="inc-patrimonio-erro" class="campo-erro oculto"></span>
    <div id="inc-patrimonio-sugestao" style="font-size:calc(13px * var(--ft, 1));margin-top:4px"></div>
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
    <div id="inc-fotos-lista" style="margin-bottom:8px"></div>
    <button class="btn-secundario" onclick="tirarFotoIncorporacao()">📷 Adicionar foto</button>
    <p class="texto-suave" style="font-size:calc(12px * var(--ft, 1));margin-top:4px">Toque numa foto para legenda, marcações, ordem ou apagar.</p>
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

  ${rasc ? `<button class="btn-secundario w100" style="margin-top:8px" onclick="salvarRascunhoForm()">💾 Salvar rascunho (completar depois)</button>` : ''}
  <button id="btn-salvar-inc" class="btn-primario btn-incorporar w100" style="margin-top:8px" onclick="salvarIncorporacao()">
    ${rasc ? '✓ Finalizar cadastro' : _incFila ? 'Salvar correção' : 'Salvar bem'}
  </button>
  <div style="height:20px"></div>`;
}

function _lerFormInc() {
  const v = id => document.getElementById(id)?.value.trim() || '';
  return {
    id: _incServ?.id || _incFila?.data?.id || _incFila?.bem_id || crypto.randomUUID(),
    patrimonio: v('inc-patrimonio'),
    patrimonio_alternativo: v('inc-patrimonio-alt'),
    descricao: v('inc-descricao'),
    grupo_id: v('inc-grupo-id'), subgrupo_id: v('inc-subgrupo-id'),
    setor_id: v('inc-setor-id'), local_id: v('inc-local-id'),
    estado_conservacao: v('inc-estado'),
    marca: v('inc-marca'), modelo: v('inc-modelo'), numero_serie: v('inc-serie'),
    observacoes: v('inc-observacoes'),
    data: v('inc-data') || new Date().toISOString().slice(0, 10),
  };
}

// Grava de volta no próprio item da fila (não cria outro)
async function _gravarItemFila(action, dados) {
  await filaAtualizar(_incFila.id, {
    action, bem_id: dados.id, data: dados, estado: 'pendente', erro: '',
    fotos: obterFotosForm(), docs: obterDocsForm(),
  });
  _incFila = null;
  fotosInit('inc-fotos-lista'); docsInit('inc-docs-lista');
  await _atualizarBadgePendencias();
  navegar('pendencias');
}

async function salvarRascunhoForm() {
  const dados = { ..._lerFormInc(), status: 'RASCUNHO' };
  if (dados.patrimonio && !/^\d{6}$/.test(dados.patrimonio)) { mostrarToast('Patrimônio deve ter 6 dígitos', 'erro'); return; }
  if (!dados.patrimonio && obterFotosForm().length === 0 && !_incServ) { mostrarToast('Rascunho precisa de número ou foto', 'erro'); return; }
  if (_incServ) {
    await enfileirar('RASCUNHO', dados, { fotos: obterFotosForm(), docs: obterDocsForm() });
    const id = _incServ.id; _incServ = null; abrirBem(id); return;
  }
  await _gravarItemFila('RASCUNHO', dados);
  mostrarToast('Rascunho atualizado ✓', 'ok');
}

async function salvarIncorporacao() {
  const d = _lerFormInc();
  if (!/^\d{6}$/.test(d.patrimonio)) { mostrarToast('Patrimônio deve ter 6 dígitos numéricos', 'erro'); return; }
  if (d.patrimonio_alternativo && !/^\d{6}$/.test(d.patrimonio_alternativo)) { mostrarToast('Patrimônio alternativo deve ter 6 dígitos', 'erro'); return; }
  if (d.patrimonio_alternativo && d.patrimonio_alternativo === d.patrimonio) { mostrarToast('O alternativo não pode ser igual ao patrimônio', 'erro'); return; }
  if (!d.descricao)          { mostrarToast('Informe a descrição', 'erro'); return; }
  if (!d.grupo_id)           { mostrarToast('Selecione o grupo', 'erro'); return; }
  if (!d.subgrupo_id)        { mostrarToast('Selecione o subgrupo', 'erro'); return; }
  if (!d.setor_id)           { mostrarToast('Selecione o setor', 'erro'); return; }
  if (!d.local_id)           { mostrarToast('Selecione o local', 'erro'); return; }
  if (!d.estado_conservacao) { mostrarToast('Selecione o estado de conservação', 'erro'); return; }
  const fotos = obterFotosForm();
  const fotosServ = _incServ ? ((await cacheLer('fotos')) || []).filter(f => f.bem_id === _incServ.id).length : 0;
  if (fotos.length === 0 && !fotosServ) { mostrarToast('Adicione pelo menos uma foto', 'erro'); return; }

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
    mostrarToast('Cadastro finalizado ✓ · aguardando envio', 'ok');
    return;
  }
  await enfileirar('INCORPORACAO', d, { fotos, docs: obterDocsForm() });
  fotosInit('inc-fotos-lista');
  docsInit('inc-docs-lista');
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
    // escolheu subgrupo/local com pai → preenche grupo/setor se vazio
    if (tipo === 'subgrupo' && item?.grupo_id && !document.getElementById('inc-grupo-id')?.value) {
      const g = (_gruposCached || []).find(x => x.id === item.grupo_id);
      if (g) selecionarCadastro('grupo', g.id, g.nome);
    }
    if (tipo === 'local' && item?.setor_id && !document.getElementById('inc-setor-id')?.value) {
      const st = (_setoresCached || []).find(x => x.id === item.setor_id);
      if (st) selecionarCadastro('setor', st.id, st.nome);
    }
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

async function criarCadastro(tipo, nome) {
  const item = await salvarNovoCadastro(tipo, nome);
  if (item) selecionarCadastro(tipo, item.id, item.nome);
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
// Enquanto o app está aberto, pergunta ao servidor a cada 1,5 min (e ao voltar para o app)
// se alguém deu "de acordo" ou "não concordo" pelo link. Mostra aviso na tela e,
// se permitido em Ajustes, uma notificação do celular.
let _novTimer = null;
function iniciarAvisosTermos() {
  if (_novTimer) return;
  _atualizarSino();
  setTimeout(() => { _checarMudancasTermos(); _checarAtrasos(); }, 6000);
  _novTimer = setInterval(checarNovidadesTermos, 90000);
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
        : `❌ ${n.nome} NÃO concordou com o termo ${n.codigo}${n.observacao ? ': ' + n.observacao : ''}`;
      mostrarToast(txt, n.resposta === 'APROVADO' ? 'ok' : 'erro');
      _notificarCelular(txt, n.termo_id);
      registrarNotificacao(txt, n.resposta === 'APROVADO' ? 'ok' : 'erro', { termo: n.termo_id });
    }
    carregarTudo().then(() => carregarCacheBusca()).then(_checarMudancasTermos).catch(() => {});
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
    const docs = [...((await cacheLer('retiradas')) || []), ...((await cacheLer('desincorporacoes')) || [])];
    const agora = {};
    docs.forEach(d => { if (d.termo_status) agora[d.id] = String(d.termo_status); });
    if (antes) {
      docs.forEach(d => {
        const st = agora[d.id];
        if (st === 'COMPLETO' && antes[d.id] && antes[d.id] !== 'COMPLETO') {
          const tipo = String(d.codigo || '').startsWith('DES-') ? 'desincorporação' : 'retirada';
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
    const hoje = new Date().toISOString().slice(0, 10);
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
      registrarNotificacao(`⏰ Retorno atrasado: ${b.patrimonio} ${b.descricao || ''} (previsto ${new Date(prev + 'T00:00:00').toLocaleDateString('pt-BR')}, ${r.codigo})`, 'aviso', { bem: b.id });
    }
    localStorage.setItem('atrasos_avisados', JSON.stringify(ja));
  } catch (e) {}
}
