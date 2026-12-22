// patrimonio-sc — Ajustes (preferências guardadas no celular)

const AJUSTES_PADRAO = {
  nome: '', setor_id: '', setor_nome: '', local_id: '', local_nome: '',
  lente: '', lente_nome: '', lembrar_lente: true, qualidade: 'alta', recorte: true,
  lanterna_scanner: false, vibrar: true, som: false, confirmar_ocr: true,
  so_wifi: false, tema: '', fonte: 'normal', termo_patrimonio: true,
};

const QUALIDADES_FOTO = {
  alta:       { lado: 2560, q: 0.85, nome: 'Alta' },
  media:      { lado: 1920, q: 0.80, nome: 'Média' },
  economica:  { lado: 1280, q: 0.72, nome: 'Econômica' },
};

function _ajustesLer() {
  try { return JSON.parse(localStorage.getItem('ajustes') || '{}') || {}; } catch { return {}; }
}

function ajuste(chave) {
  const a = _ajustesLer();
  if (chave === 'tema') return a.tema || localStorage.getItem('tema') || APP_CONFIG.TEMA_PADRAO;
  return chave in a ? a[chave] : AJUSTES_PADRAO[chave];
}

function salvarAjuste(chave, valor) {
  const a = _ajustesLer();
  a[chave] = valor;
  localStorage.setItem('ajustes', JSON.stringify(a));
  if (chave === 'tema') { localStorage.setItem('tema', valor); aplicarTema(); }
  if (chave === 'fonte') aplicarFonte();
  if (chave === 'nome') _aplicarNomeUsuario();
}

function qualidadeFoto() { return QUALIDADES_FOTO[ajuste('qualidade')] || QUALIDADES_FOTO.alta; }

function aplicarFonte() {
  const f = ajuste('fonte');
  // Texto muda bastante; ícones, botões e espaços mudam pouco (continuam fáceis de tocar)
  const texto = { muito_pequeno: 0.65, pequeno: 0.8, normal: 1, grande: 1.12, muito_grande: 1.25 }[f] || 1;
  const ui = { muito_pequeno: 0.92, pequeno: 0.96, normal: 1, grande: 1.04, muito_grande: 1.08 }[f] || 1;
  const r = document.documentElement.style;
  r.setProperty('--escala-fonte', ui);
  r.setProperty('--ft', (texto / ui).toFixed(4));
}

function nomeUsuario() {
  const u = typeof usuarioAtual === 'function' ? usuarioAtual() : null;
  return (ajuste('nome') || u?.nome || u?.email || '').trim();
}

function _aplicarNomeUsuario() {
  const n = nomeUsuario();
  if (!n) return;
  _setText('nome-usuario-lateral', n);
  _setText('saudacao', `Olá, ${n.split(' ')[0]}!`);
}

// Vibração e som ao ler uma plaqueta
function avisoLeitura(padrao = 100) {
  if (ajuste('vibrar') && navigator.vibrate) navigator.vibrate(padrao);
  if (ajuste('som')) _bip();
}

let _bipCtx = null;
function _bip() {
  try {
    _bipCtx = _bipCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = _bipCtx.createOscillator(), g = _bipCtx.createGain();
    o.type = 'sine'; o.frequency.value = 1400;
    g.gain.setValueAtTime(0.25, _bipCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, _bipCtx.currentTime + 0.15);
    o.connect(g); g.connect(_bipCtx.destination);
    o.start(); o.stop(_bipCtx.currentTime + 0.15);
  } catch {}
}

// ── Conexão ──────────────────────────────────────────────────────

function tipoConexao() {
  if (!navigator.onLine) return { tipo: 'off', nome: 'Sem internet' };
  const t = navigator.connection?.type;
  if (t === 'wifi' || t === 'ethernet') return { tipo: 'wifi', nome: t === 'wifi' ? 'Wi-Fi' : 'Cabo' };
  if (t === 'cellular') return { tipo: 'movel', nome: `Dados móveis${navigator.connection.effectiveType ? ' (' + navigator.connection.effectiveType.toUpperCase() + ')' : ''}` };
  return { tipo: '?', nome: 'Conectado (tipo não informado pelo celular)' };
}

// false quando a opção "só no Wi-Fi" está ligada e o celular está nos dados móveis
function podeEnviarAgora() {
  if (ajuste('so_wifi') && tipoConexao().tipo === 'movel') {
    mostrarToast('Envio só no Wi-Fi (Ajustes). Conecte no Wi-Fi ou mude a opção.', 'erro');
    return false;
  }
  return true;
}

// ── Tela ─────────────────────────────────────────────────────────

function iniciarAjustes() { navegar('ajustes'); }

function _ajToggle(chave, titulo, desc = '') {
  return `<label class="aj-linha">
    <span class="aj-texto"><span>${titulo}</span>${desc ? `<small>${desc}</small>` : ''}</span>
    <input type="checkbox" class="aj-switch" ${ajuste(chave) ? 'checked' : ''}
      onchange="salvarAjuste('${chave}', this.checked)">
  </label>`;
}

function _ajOpcoes(chave, titulo, opcoes, depois = '') {
  const atual = ajuste(chave);
  return `<div class="aj-linha aj-col">
    <span class="aj-texto"><span>${titulo}</span></span>
    <div class="aj-segmentos">
      ${opcoes.map(([v, n]) => `<button class="${atual === v ? 'ativo' : ''}"
        onclick="salvarAjuste('${chave}','${v}');${depois}_renderAjustes()">${n}</button>`).join('')}
    </div>
  </div>`;
}

async function _renderAjustes() {
  const backup = await cacheLer('backup');
  const tela = document.getElementById('tela-ajustes');
  if (!tela) return;
  const fila = await filaListar();
  const aEnviar = (await filaPendentes()).length;
  const comErro = fila.filter(i => i.estado === 'erro').length;
  const ultima = await cacheLer('ultimaSincronizacao');
  const con = tipoConexao();
  const u = usuarioAtual() || {};
  const meta = JSON.parse(localStorage.getItem('backend_meta') || '{}');
  const lenteNome = ajuste('lente') ? (ajuste('lente_nome') || 'Lente escolhida') : 'Automática (traseira principal)';

  tela.innerHTML = `
    ${cabForm("voltarTela('mais')", 'Ajustes', 'Preferências deste celular')}

    <div class="aj-secao">
      <div class="form-card-tit aj-tit"><span class="form-card-ic c-azul">${ic('usuario')}</span><span>Usuário</span></div>
      <div class="aj-linha aj-col">
        <span class="aj-texto"><span>Seu nome</span><small>Vai nos registros enviados (junto com o e-mail ${escHTML(u.email || '')})</small></span>
        <input type="text" class="campo-input" maxlength="60" value="${escHTML(ajuste('nome'))}"
          placeholder="${escHTML(u.nome || 'Seu nome')}" onchange="salvarAjuste('nome', this.value.trim())">
      </div>
      ${_perfilHtmlAjustes()}
      <div class="aj-linha aj-col">
        <span class="aj-texto"><span>Local padrão do levantamento rápido</span><small>Já vem preenchido ao começar</small></span>
        <input type="text" id="aj-setor" class="campo-input" placeholder="Setor..." autocomplete="off"
          value="${escHTML(ajuste('setor_nome'))}"
          oninput="buscaCadastroGenerico('setor',this.value,'aj-setor-lista',_ajSetor)">
        <div id="aj-setor-lista" class="lista-sugestoes"></div>
        <input type="text" id="aj-local" class="campo-input" placeholder="Local..." autocomplete="off"
          value="${escHTML(ajuste('local_nome'))}"
          oninput="buscaCadastroGenerico('local',this.value,'aj-local-lista',_ajLocal)">
        <div id="aj-local-lista" class="lista-sugestoes"></div>
        ${ajuste('local_id') ? `<button class="btn-link" onclick="_ajLimparLocal()">Limpar local padrão</button>` : ''}
      </div>
    </div>

    <div class="aj-secao">
      <div class="form-card-tit aj-tit"><span class="form-card-ic c-roxo">${ic('camera')}</span><span>Câmera e fotos</span></div>
      <div class="aj-linha aj-col">
        <span class="aj-texto"><span>Lente padrão</span><small>${escHTML(lenteNome)}</small></span>
        <div id="aj-lentes" style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn-secundario" onclick="_ajDetectarLentes()">${ic('camera')} Escolher lente</button>
          ${ajuste('lente') ? `<button class="btn-secundario" onclick="salvarAjuste('lente','');_renderAjustes()">Voltar à automática</button>` : ''}
        </div>
      </div>
      ${_ajToggle('lembrar_lente', 'Lembrar a lente trocada na câmera', 'Ao tocar em trocar lente, ela vira a padrão')}
      ${_ajOpcoes('qualidade', 'Qualidade das fotos', [['alta', 'Alta'], ['media', 'Média'], ['economica', 'Econômica']])}
      <small class="aj-nota">Menor qualidade = envio mais rápido e menos espaço no Drive.</small>
      ${_ajToggle('recorte', 'Abrir o recorte depois de tirar a foto')}
      ${_ajToggle('lanterna_scanner', 'Lanterna ligada ao ler plaquetas')}
    </div>

    <div class="aj-secao">
      <div class="form-card-tit aj-tit"><span class="form-card-ic c-verde">${ic('busca')}</span><span>Leitura de plaquetas</span></div>
      ${_ajToggle('vibrar', 'Vibrar ao ler')}
      ${_ajToggle('som', 'Apitar ao ler', '<a href="#" onclick="event.preventDefault();_bip()">Ouvir o apito</a>')}
      ${_ajToggle('confirmar_ocr', 'Confirmar número lido pela imagem', 'Desligado: aceita direto (mais rápido, mais risco de erro)')}
    </div>

    <div class="aj-secao">
      <div class="form-card-tit aj-tit"><span class="form-card-ic c-amarelo">${ic('sino')}</span><span>Avisos</span></div>
      <label class="aj-linha">
        <span class="aj-texto"><span>Notificar quando alguém responder um termo</span><small>Com o app aberto ou em segundo plano. Na tela sempre aparece o aviso.</small></span>
        <input type="checkbox" class="aj-switch" ${ajuste('avisos_termo') && window.Notification?.permission === 'granted' ? 'checked' : ''}
          onchange="ativarAvisosTermos(this.checked)">
      </label>
    </div>

    <div class="aj-secao">
      <div class="form-card-tit aj-tit"><span class="form-card-ic c-azul">${ic('sincronizar')}</span><span>Sincronização</span></div>
      <div class="aj-linha"><span class="aj-texto"><span>Conexão agora</span></span><b>${con.nome}</b></div>
      <div class="aj-linha"><span class="aj-texto"><span>Última sincronização</span></span>
        <b>${ultima ? new Date(ultima).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'Nunca'}</b></div>
      <button class="btn-primario w100" onclick="_ajSincronizar(this)">${ic('sincronizar')} Sincronizar agora</button>
      ${_ajToggle('so_wifi', 'Enviar só no Wi-Fi', 'Nos dados móveis, guarda no celular e espera o Wi-Fi')}
      <div class="aj-linha"><span class="aj-texto"><span>Aguardando envio</span></span>
        <b>${aEnviar}${comErro ? ` · <span class="aj-erro">${comErro} com erro</span>` : ''}</b></div>
      <div style="display:flex;gap:8px">
        <button class="btn-secundario" style="flex:1" onclick="navegar('pendencias')">Ver fila</button>
        ${comErro ? `<button class="btn-secundario" style="flex:1" onclick="_ajReenviarErros()">Reenviar ${comErro} com erro</button>` : ''}
      </div>
    </div>

    ${ehAdmin() ? `<div class="aj-secao">
      <div class="form-card-tit aj-tit"><span class="form-card-ic c-verde">${ic('salvar')}</span><span>Cópia de segurança da planilha</span></div>
      ${_ajBackupHtml(backup)}
    </div>` : ''}

    <div class="aj-secao">
      <div class="form-card-tit aj-tit"><span class="form-card-ic c-laranja">${ic('salvar')}</span><span>Dados do aparelho</span></div>
      <div class="aj-linha"><span class="aj-texto"><span>Espaço usado pelo app</span></span><b id="aj-espaco">calculando…</b></div>
      <button class="btn-secundario w100" onclick="_ajExportarBackup()">${ic('baixar')} Exportar backup da fila e dos rascunhos (${fila.length})</button>
      <button class="btn-secundario w100" onclick="_ajImportarBackup()">${ic('enviar')} Importar backup</button>
      <button class="btn-secundario w100" onclick="_ajLimparCache()">${ic('borracha')} Limpar dados baixados</button>
      <small class="aj-nota">Limpar apaga só a cópia da planilha guardada no celular (baixa de novo). A fila de envio e os rascunhos não são apagados.</small>
    </div>

    <div class="aj-secao">
      <div class="form-card-tit aj-tit"><span class="form-card-ic c-roxo">${ic('paleta')}</span><span>Aparência</span></div>
      ${_ajOpcoes('tema', 'Tema', [['escuro', 'Escuro'], ['claro', 'Claro'], ['auto', 'Automático']])}
      ${_ajOpcoes('fonte', 'Tamanho da letra', [['muito_pequeno', 'Muito pequeno'], ['pequeno', 'Pequeno'], ['normal', 'Normal'], ['grande', 'Grande'], ['muito_grande', 'Muito grande']])}
    </div>

    <div class="aj-secao">
      <div class="form-card-tit aj-tit"><span class="form-card-ic c-azul">${ic('alerta')}</span><span>Sobre</span></div>
      <div class="aj-linha"><span class="aj-texto"><span>Versão do app</span></span><b id="aj-versao">${APP_CONFIG.VERSAO}</b></div>
      <div class="aj-linha"><span class="aj-texto"><span>Versão do servidor</span></span><b>${escHTML(meta.versao_backend || '—')}</b></div>
      <button class="btn-secundario w100" onclick="forcarAtualizacao()">${ic('sincronizar')} Forçar atualização do app</button>
      ${meta.planilha_url ? `<a class="btn-secundario w100" style="display:block;text-align:center;text-decoration:none" href="${escHTML(meta.planilha_url)}" target="_blank" rel="noopener">${ic('grafico')} Abrir a planilha</a>`
        : `<small class="aj-nota">O link da planilha aparece depois de sincronizar.</small>`}
    </div>
  `;
  _ajMostrarEspaco();
  _ajMostrarVersaoCache();
}

function _ajBackupHtml(b) {
  if (!b) return '<small class="aj-nota">Aparece depois de atualizar o servidor (nova versão da implantação) e sincronizar.</small>';
  const ult = b.ultimo ? new Date(b.ultimo).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Nunca';
  return `
    <div class="aj-linha"><span class="aj-texto"><span>Todo dia, de madrugada</span><small>Guarda os últimos 30 dias e uma cópia de cada mês</small></span>
      <input type="checkbox" class="aj-switch" ${b.ativo ? 'checked' : ''} onchange="_ajBackup('configurarBackup',{ativo:this.checked},this)"></div>
    <div class="aj-linha"><span class="aj-texto"><span>Última cópia</span></span><b>${ult}</b></div>
    ${b.erro ? `<small class="aj-nota aj-erro">${escHTML(b.erro)}</small>` : ''}
    <button class="btn-secundario w100" onclick="_ajBackup('fazerBackup',{},this)">${ic('salvar')} Fazer uma cópia agora</button>
    ${b.pasta_url ? `<a class="btn-secundario w100" style="display:block;text-align:center;text-decoration:none" href="${escHTML(b.pasta_url)}" target="_blank" rel="noopener">${ic('pasta')} Abrir a pasta das cópias</a>` : ''}
    <small class="aj-nota">Copia a planilha inteira. As fotos e documentos ficam no Drive e não são copiados.</small>`;
}

async function _ajBackup(acao, dados, el) {
  if (!navigator.onLine) { mostrarToast('Precisa de internet', 'erro'); _renderAjustes(); return; }
  el.disabled = true;
  mostrarToast(acao === 'fazerBackup' ? 'Fazendo a cópia…' : 'Salvando…', 'info');
  try {
    const r = await chamarBackend(acao, dados);
    await cacheSalvar('backup', r.backup);
    mostrarToast(acao === 'fazerBackup' ? 'Cópia feita ✓' : dados.ativo ? 'Cópia diária ligada ✓' : 'Cópia diária desligada', 'ok');
  } catch (e) { mostrarToast('Erro: ' + e.message, 'erro'); }
  _renderAjustes();
}

function _ajSetor(id, nome) {
  salvarAjuste('setor_id', id); salvarAjuste('setor_nome', nome);
  document.getElementById('aj-setor').value = nome;
  document.getElementById('aj-setor-lista').innerHTML = '';
  // o local padrão era de outro setor: escolher de novo
  cacheLer('locais').then(ls => {
    if (!ajuste('local_id') || (ls || []).find(l => l.id === ajuste('local_id'))?.setor_id === id) return;
    salvarAjuste('local_id', ''); salvarAjuste('local_nome', '');
    const el = document.getElementById('aj-local'); if (el) el.value = '';
  });
}

function _ajLocal(id, nome, item) {
  if (item?.setor_id) { salvarAjuste('setor_id', item.setor_id); salvarAjuste('setor_nome', item._setorNome || ''); }
  salvarAjuste('local_id', id); salvarAjuste('local_nome', nome);
  document.getElementById('aj-local').value = nome;
  document.getElementById('aj-local-lista').innerHTML = '';
  mostrarToast('Local padrão salvo', 'ok');
  _renderAjustes();
}

function _ajLimparLocal() {
  ['setor_id', 'setor_nome', 'local_id', 'local_nome'].forEach(k => salvarAjuste(k, ''));
  _renderAjustes();
}

// Abre a câmera traseira só para descobrir as lentes (os nomes só aparecem com permissão)
async function _ajDetectarLentes() {
  const box = document.getElementById('aj-lentes');
  if (box) box.innerHTML = '<small class="aj-nota">Procurando lentes…</small>';
  let s;
  try {
    s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
    const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
    const traseiras = devs.filter(d => !/front|frontal|user|selfie/i.test(d.label));
    const atual = ajuste('lente');
    window._ajLentes = traseiras;
    box.innerHTML = traseiras.map((d, i) => `
      <button class="btn-secundario ${d.deviceId === atual ? 'aj-lente-ativa' : ''}" style="width:100%;text-align:left"
        onclick="_ajEscolherLente(${i})">Lente ${i + 1}${d.label ? ' · ' + escHTML(d.label) : ''}</button>`).join('')
      + `<small class="aj-nota">Não sabe qual é? Abra a câmera, use o botão de trocar lente e ela fica lembrada.</small>`;
  } catch {
    if (box) box.innerHTML = '<small class="aj-nota">Não foi possível acessar a câmera.</small>';
  } finally { s?.getTracks().forEach(t => t.stop()); }
}

function _ajEscolherLente(i) {
  const d = window._ajLentes?.[i];
  if (!d) return;
  salvarAjuste('lente', d.deviceId);
  salvarAjuste('lente_nome', `Lente ${i + 1}${d.label ? ' · ' + d.label : ''}`);
  if (typeof _cam !== 'undefined') _cam.deviceId = d.deviceId;
  mostrarToast('Lente padrão salva', 'ok');
  _renderAjustes();
}

async function _ajSincronizar(btn) {
  btn.disabled = true; btn.textContent = 'Sincronizando…';
  await sincronizar(false);
  _renderAjustes();
}

async function _ajReenviarErros() {
  const ids = (await filaListar()).filter(i => i.estado === 'erro').map(i => i.id);
  if (ids.length && podeEnviarAgora()) await _processarEnvio(ids);
  _renderAjustes();
}

async function _ajMostrarEspaco() {
  const el = document.getElementById('aj-espaco');
  if (!el) return;
  try {
    const { usage, quota } = await navigator.storage.estimate();
    const mb = b => (b / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB';
    el.textContent = `${mb(usage || 0)} de ${mb(quota || 0)}`;
  } catch { el.textContent = 'não informado'; }
}

async function _ajMostrarVersaoCache() {
  try {
    const k = (await caches.keys()).find(n => n.startsWith('patrimonio-sc-'));
    if (k) _setText('aj-versao', `${APP_CONFIG.VERSAO} · ${k.replace('patrimonio-sc-', '')}`);
  } catch {}
}

async function _ajExportarBackup() {
  const fila = await filaListar();
  if (!fila.length) { mostrarToast('A fila está vazia', 'info'); return; }
  const blob = new Blob([JSON.stringify({ app: 'patrimonio-sc', em: new Date().toISOString(), fila })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `patrimonio-backup-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  mostrarToast(`Backup com ${fila.length} item(s) salvo em Downloads`, 'ok');
}

function _ajImportarBackup() {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = '.json,application/json';
  input.onchange = async () => {
    try {
      const json = JSON.parse(await input.files[0].text());
      if (json.app !== 'patrimonio-sc' || !Array.isArray(json.fila)) throw new Error('arquivo não é um backup do app');
      const existentes = new Set((await filaListar()).map(i => i.id));
      const novos = json.fila.filter(i => i.id && !existentes.has(i.id));
      if (!confirm(`Importar ${novos.length} item(s) para a fila? (${json.fila.length - novos.length} já estão nela)`)) return;
      for (const i of novos) await filaAdicionar(i);
      await _atualizarBadgePendencias();
      _autoAgendar(500);
      mostrarToast(`${novos.length} item(s) importado(s)`, 'ok');
      _renderAjustes();
    } catch (e) { mostrarToast('Backup inválido: ' + e.message, 'erro'); }
  };
  input.click();
}

async function _ajLimparCache() {
  if (!navigator.onLine) { mostrarToast('Sem internet: não dá para baixar de novo agora', 'erro'); return; }
  if (!confirm('Apagar a cópia da planilha guardada no celular? Ela será baixada de novo. A fila de envio NÃO é apagada.')) return;
  await cacheLimpar();
  mostrarToast('Dados apagados · baixando de novo…', 'info');
  if (navigator.onLine) await sincronizar(true);
  _renderAjustes();
}

async function forcarAtualizacao() {
  if (!confirm('Baixar de novo a versão mais nova do app? Ele vai recarregar. A fila de envio é mantida.')) return;
  mostrarToast('Atualizando…', 'info');
  try {
    const regs = await navigator.serviceWorker?.getRegistrations?.() || [];
    await Promise.all(regs.map(r => r.unregister()));
    const keys = await caches.keys();
    await Promise.all(keys.map(k => caches.delete(k)));
  } catch {}
  location.replace(location.pathname + '?v=' + Date.now());
}
