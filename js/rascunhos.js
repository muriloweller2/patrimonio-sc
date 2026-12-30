// patrimonio-sc — Cópia dos rascunhos no Google (aba oculta RascunhosCopia + arquivo no Drive)
// O rascunho continua fora da aba Bens e das buscas até Finalizar. A cópia serve para ele voltar
// se os dados do navegador forem apagados, e aparecer nos outros aparelhos da mesma conta.

const _VERSAO_RASC = '2026-12-30a';
let _rascTimer = null, _rascRodando = null, _rascDeNovo = false, _rascCompleto = false;

// O que este aparelho já combinou com o servidor: { id: versão }, separado por conta
const _rascChave = () => 'rasc_copia_' + String(usuarioAtual()?.email || '').toLowerCase();
function _rascLer() { try { return JSON.parse(localStorage.getItem(_rascChave()) || '{}') || {}; } catch { return {}; } }
const _rascGravar = k => localStorage.setItem(_rascChave(), JSON.stringify(k));
const _rascVersao = i => i.alterado || 1; // rascunho de antes da v92 não tem a hora da alteração
const _rascPode = () => navigator.onLine && _servidorTem(_VERSAO_RASC) && meuPerfil() !== 'CONSULTA' && !!usuarioAtual();

// Banco do aparelho vazio (navegador limpo): esquece o combinado, senão a falta dos rascunhos pareceria "apaguei todos"
async function rascConferirAparelho() {
  if (!(await cacheLer('ultimaSincronizacao')) && !(await filaListar()).length) localStorage.removeItem(_rascChave());
}

function rascAgendar(ms = 3000) {
  clearTimeout(_rascTimer);
  _rascTimer = setTimeout(() => rascSincronizar().catch(() => {}), ms);
}
window.addEventListener('online', () => rascAgendar(4000));

// completo: confere também o que mudou em outro aparelho. Sem ele, só conversa com o servidor se algo mudou aqui.
function rascSincronizar(completo = false) {
  _rascCompleto = _rascCompleto || completo;
  if (_rascRodando) { _rascDeNovo = true; return _rascRodando; }
  _rascRodando = (async () => {
    try {
      do {
        _rascDeNovo = false;
        const c = _rascCompleto; _rascCompleto = false;
        if (navigator.locks) await navigator.locks.request('rascunhos', () => _rascRodar(c)); else await _rascRodar(c);
      } while (_rascDeNovo);
    } finally { _rascRodando = null; await rascAvisar().catch(() => {}); }
  })();
  return _rascRodando;
}

async function _rascRodar(completo) {
  if (!_rascPode() || _soWifiAgora() || !(await cacheLer('ultimaSincronizacao'))) return;
  const k = _rascLer(), fila = await filaListar();
  const mudou = fila.some(i => rascunhoGuardado(i) && k[i.id] !== _rascVersao(i)) || Object.keys(k).some(id => !fila.some(i => i.id === id));
  if (!completo && !mudou) return;

  const serv = {};
  (await chamarBackend('listarRascunhosCopia')).itens.forEach(s => { serv[s.id] = s; });
  const marcar = (id, v) => { if (v) k[id] = v; else delete k[id]; _rascGravar(k); };
  const naPlanilha = new Set(((await cacheLer('bens')) || []).filter(b => !b._soFila && b.status !== 'RASCUNHO').map(b => b.id));
  let trouxe = 0, falhou = null;

  for (const id of new Set([...fila.map(i => i.id), ...Object.keys(serv), ...Object.keys(k)])) {
    const i = (await filaListar()).find(x => x.id === id), s = serv[id];
    try {
      if (i && !rascunhoGuardado(i)) continue; // finalizado e ainda subindo: a cópia espera ele chegar à planilha
      if (i) {
        const v = _rascVersao(i);
        if (s && v === s.versao && !s.apagado) { marcar(id, v); continue; }
        if (s && s.versao >= v) { // mais novo em outro aparelho
          if (i.parado === 'editando' && _incFila?.id === id) continue;
          if (s.apagado) { if (k[id] === v) { await filaRemover(id); marcar(id, 0); trouxe++; continue; } }
          else { if (await _rascTrazer(id, s.versao)) { marcar(id, s.versao); trouxe++; } continue; }
        }
        const nova = s && s.apagado && s.versao >= v ? s.versao + 1 : v;
        if (nova !== v) { i.alterado = nova; await filaAtualizar(id, { alterado: nova }); }
        await chamarBackend('guardarRascunhoCopia', { id, versao: nova, conteudo: _rascTexto(i) }, { tempo: 180000 });
        marcar(id, nova);
      } else if (!s || s.apagado) marcar(id, 0);
      else if (k[id] >= s.versao || (await _rascJaCadastrado(id, s, naPlanilha))) { // apagado ou finalizado aqui
        await chamarBackend('apagarRascunhoCopia', { id, versao: s.versao });
        marcar(id, 0);
      } else if (await _rascTrazer(id, s.versao)) { marcar(id, s.versao); trouxe++; }
    } catch (e) {
      if (/^Não aut/.test(e.message)) throw e;
      falhou = e; console.warn('Cópia do rascunho:', e.message); // um com problema não segura os outros
    }
  }
  if (trouxe) {
    await carregarCacheBusca(); _atualizarContadoresTela();
    if (_telaAtual() === 'rascunhos') await iniciarRascunhos();
  }
  if (falhou) rascAgendar(60000);
}

const _rascTexto = i => JSON.stringify({ id: i.id, action: i.action, bem_id: i.bem_id, quando: i.quando, data: i.data,
  fotos: (i.fotos || []).map(({ url_local, url_editada, ...f }) => f), docs: (i.docs || []).map(({ url_local, ...d }) => d) });

// Finalizado, mas a cópia não chegou a ser apagada: não pode voltar como rascunho
const _rascJaCadastrado = async (id, s, naPlanilha) => !!s.bem_id && naPlanilha.has(s.bem_id);

async function _rascTrazer(id, versao) {
  const { conteudo } = await chamarBackend('lerRascunhoCopia', { id }, { tempo: 180000 });
  const r = JSON.parse(conteudo);
  if (r.id !== id || !rascunhoGuardado(r)) return false;
  const agora = (await filaListar()).find(x => x.id === id); // pode ter mudado enquanto baixava
  if (agora && (!rascunhoGuardado(agora) || (agora.parado === 'editando' && _incFila?.id === id) || _rascVersao(agora) >= versao)) return false;
  await filaAdicionar({ ...r, alterado: versao });
  return true;
}

// ── AVISO: o que existe só neste aparelho ─────────────────────
// Conta o que está parado aqui há mais de 1 min e meio (o envio normal leva segundos e não precisa de aviso)
let _rascVez = 0;
async function rascAvisar() {
  const vez = ++_rascVez; // duas contagens ao mesmo tempo: só vale a mais nova
  const velho = q => Date.now() - q > 90000, k = _rascLer(), itens = await filaListar();
  const rasc = itens.filter(i => rascunhoGuardado(i) && k[i.id] !== _rascVersao(i));
  const bens = itens.filter(i => !rascunhoGuardado(i) && velho(Math.max(new Date(i.quando).getTime(), i.apos || 0)));
  const saida = (await saidaListar()).filter(o => o.erro || velho(Math.abs(o.seq) > 5e12 ? o.seq - Math.sign(o.seq) * 1e13 : o.seq));
  const falta = bens.length + saida.length + rasc.filter(i => !navigator.onLine || velho(_rascVersao(i))).length;
  if (vez !== _rascVez) return;
  document.getElementById('alerta-so-aqui')?.remove();
  clearTimeout(rascAvisar._t);
  if (itens.length) rascAvisar._t = setTimeout(() => rascAvisar().catch(() => {}), 95000);
  if (!falta) return;
  const tela = bens.length ? "navegar('pendencias')" : rasc.length ? 'iniciarRascunhos()' : 'sincronizar(false)';
  document.getElementById('alertas-inicio')?.insertAdjacentHTML('beforeend',
    `<div id="alerta-so-aqui" class="alerta-banner alerta-banner-aviso" onclick="${tela}"><span class="alerta-banner-ic">${ic('alerta')}</span>
      <span class="alerta-banner-txt">${falta === 1 ? '1 registro está só neste aparelho' : falta + ' registros estão só neste aparelho'}<br><small>Não limpe os dados do navegador até este aviso sumir</small></span></div>`);
}
