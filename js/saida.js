// patrimonio-sc — Caixa de saída dos termos
// O toque responde na hora: a ação fica guardada no celular e sobe sozinha em segundo plano,
// com novas tentativas. Só vale para termos e assinaturas; os bens continuam com envio manual (spec 3.3).
// Banco separado, para "apagar a cópia da planilha" nunca levar junto uma assinatura não enviada.

let _saidaDb = null;
function _saidaAbrir() {
  return new Promise((ok, erro) => {
    if (_saidaDb) return ok(_saidaDb);
    const req = indexedDB.open('patrimonio-sc-saida', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('ops', { keyPath: 'id' });
    req.onsuccess = () => ok(_saidaDb = req.result);
    req.onerror = () => erro(req.error);
  });
}
async function _saidaTx(modo, fn) {
  const db = await _saidaAbrir();
  return new Promise((ok, erro) => {
    const tx = db.transaction('ops', modo), req = fn(tx.objectStore('ops'));
    tx.oncomplete = () => ok(req.result);
    tx.onerror = tx.onabort = () => erro(tx.error);
  });
}
const _saidaGravar = op => _saidaTx('readwrite', s => s.put(op));
const _saidaRemover = id => _saidaTx('readwrite', s => s.delete(id));
async function saidaListar() { return (await _saidaTx('readonly', s => s.getAll())).sort((a, b) => a.seq - b.seq); }

// O servidor novo aceita reenvio sem repetir; com o antigo, o app segue do jeito anterior
function _servidorTem(versao) {
  try { return (JSON.parse(localStorage.getItem('backend_meta') || '{}').versao_backend || '') >= versao; } catch (e) { return false; }
}
const termoRapido = () => _servidorTem('2026-12-10c');

// Só devolve depois de gravado no celular: a partir daí pode fechar o app sem perder
let _saidaSeq = 0;
// Arquivo vai por último: um PDF pesado não segura a assinatura
async function saidaAdicionar(action, termo, dados) {
  _saidaSeq = Math.max(Date.now(), _saidaSeq + 1);
  await _saidaGravar({ id: crypto.randomUUID(), seq: _saidaSeq + (action === 'uploadArquivo' ? 1e13 : 0), action, termo, dados, tent: 0, proxima: 0, erro: '' });
  saidaProcessar();
}

let _saidaRodando = false, _saidaDeNovo = false, _saidaTimer = null, _saidaAvisouLogin = false;
async function saidaProcessar() {
  if (_saidaRodando) { _saidaDeNovo = true; return; }
  if (!navigator.onLine) return;
  _saidaRodando = true; _saidaDeNovo = false;
  try {
    // uma aba por vez
    if (navigator.locks) await navigator.locks.request('saida-termos', { ifAvailable: true }, l => l ? _saidaRodar() : _saidaAgendar(3000));
    else await _saidaRodar();
  } catch (e) { console.warn('Saída:', e); _saidaAgendar(10000); }
  finally { _saidaRodando = false; }
  if (_saidaDeNovo) _saidaAgendar(100); // chegou algo novo enquanto terminava
}
function _saidaAgendar(ms) { clearTimeout(_saidaTimer); _saidaTimer = setTimeout(saidaProcessar, ms); }

async function _saidaRodar() {
  for (;;) {
    const ops = await saidaListar();
    // na ordem, por termo: a assinatura espera o termo existir na planilha
    const travados = new Set();
    let op = null, espera = Infinity;
    for (const o of ops) {
      if (travados.has(o.termo)) continue;
      if (!o.erro && o.proxima <= Date.now()) { op = o; break; }
      travados.add(o.termo);
      if (!o.erro) espera = Math.min(espera, o.proxima - Date.now());
    }
    if (!op) { if (espera < Infinity) _saidaAgendar(Math.max(300, espera)); return; }

    op.tent++;
    await _saidaGravar(op);
    try {
      const res = await chamarBackend(op.action, { ...op.dados },
        { tempo: op.dados.fotos?.length || op.dados.base64 ? 180000 : 60000 });
      _saidaAvisouLogin = false;
      try { await _saidaDeuCerto(op, res); } catch (e) { console.warn(e); }
      await _saidaRemover(op.id);
    } catch (e) {
      if (/^Não aut(orizado|enticado)/.test(e.message)) {
        op.tent--; await _saidaGravar(op);
        if (!_saidaAvisouLogin) {
          _saidaAvisouLogin = true;
          mostrarToast('Sua sessão venceu. Está tudo guardado: saia e entre de novo para enviar.', 'erro');
          registrarNotificacao('🔑 Sessão vencida: há termos guardados esperando você entrar de novo', 'aviso');
        }
        _saidaAgendar(60000);
        return;
      }
      if (e.definitivo && _SAIDA_SILENCIOSA.includes(op.action)) { await _saidaRemover(op.id); continue; } // agenda de contatos: não é erro do termo
      if (e.definitivo) {
        op.erro = e.message;
        registrarNotificacao(`⚠️ ${_SAIDA_NOME[op.action] || 'Envio'} não foi aceito: ${e.message}`, 'erro', { termo: op.termo });
        mostrarToast('Não foi aceito: ' + e.message, 'erro');
      } else {
        op.proxima = Date.now() + Math.min(60000, 1500 * 2 ** Math.min(op.tent, 6));
        if (op.tent === 6) registrarNotificacao(`⏳ ${_SAIDA_NOME[op.action] || 'Um envio'} ainda não chegou à planilha (${e.message}). O app continua tentando.`, 'aviso', { termo: op.termo });
      }
      await _saidaGravar(op);
    }
    await _termoRedesenhar(op.termo);
    if (!(await saidaListar()).some(o => o.termo === op.termo)) _termoAtualizar(op.termo);
  }
}

const _SAIDA_SILENCIOSA = ['lembrarPessoas', 'novoLinkTermo'];
const _SAIDA_NOME = { uploadArquivo: 'O documento', criarTermoRetirada: 'O termo de retirada', criarTermoDesincorporacao: 'O termo de desincorporação', assinarTermo: 'A assinatura', pedirCiencia: 'A pessoa adicionada' };

async function _saidaDeuCerto(op, res) {
  if (op.action.startsWith('criarTermo')) {
    await cacheSalvar('termo:' + op.termo, res);
    mostrarToast(`Termo ${res.codigo} registrado na planilha ✓`, 'ok');
  } else if (op.action === 'assinarTermo') {
    const t = await cacheLer('termo:' + op.termo);
    if (t) { _termoMarcarAssinado(t, op.dados.assinatura_id); if (res.termo_status) t.termo_status = res.termo_status; await cacheSalvar('termo:' + op.termo, t); }
    if (res.termo_status === 'COMPLETO') mostrarToast('Termo completo ✓ O PDF vai para o Drive', 'ok');
  }
  if (op.action === 'pedirCiencia') { await cacheSalvar('termo:' + op.termo, res); await _trGuardarStatusLocal(res); }
  if (op.action === 'uploadArquivo') mostrarToast('Documento salvo na pasta da desincorporação ✓', 'ok');
  if (!_SAIDA_SILENCIOSA.includes(op.action)) sincronizarDepois();
}

// Várias ações seguidas geram uma sincronização só
let _sincDepois = null;
function sincronizarDepois() {
  clearTimeout(_sincDepois);
  _sincDepois = setTimeout(() => sincronizar(true), 2500);
}

async function saidaTentar(termo) {
  for (const o of await saidaListar()) if (o.termo === termo) { o.erro = ''; o.proxima = 0; await _saidaGravar(o); }
  await _termoRedesenhar(termo);
  saidaProcessar();
}

// Descarta o que o servidor recusou. Termo recusado leva junto as assinaturas dele.
async function saidaDescartar(termo) {
  const ops = (await saidaListar()).filter(o => o.termo === termo);
  const criar = ops.find(o => o.action.startsWith('criarTermo'));
  if (!confirm(criar ? 'Descartar este termo? Ele não foi gravado na planilha e as assinaturas feitas nele serão perdidas.' : 'Descartar o que não foi aceito? Não foi gravado na planilha.')) return;
  for (const o of ops) if (criar || o.erro) await _saidaRemover(o.id);
  sincronizarDepois(); // desfaz o que o app já tinha marcado na tela
  if (criar) { await cacheSalvar('termo:' + termo, null); voltarTela('inicio'); }
  else abrirTermo(termo);
}

window.addEventListener('online', () => _saidaAgendar(500));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') saidaProcessar(); });
