// patrimonio-sc — Perfis de acesso
// Quem manda é o servidor (Codigo.gs). Aqui o app só esconde o que o perfil não pode usar.

const PERFIS = {
  ADMIN:    { nome: 'Administrador', desc: 'Tudo, inclusive cadastros, desincorporação e usuários' },
  OPERADOR: { nome: 'Operador', desc: 'Incorpora, altera, transfere, retira e faz inventário' },
  CONSULTA: { nome: 'Consulta', desc: 'Só vê os bens e tira relatórios' },
};
const _CAD_SO_ADMIN = ['grupo', 'subgrupo', 'setor', 'local'];

// Servidor antigo não informa o perfil: segue sem restrição, como era
const meuPerfil = () => { const p = localStorage.getItem('perfil'); return PERFIS[p] ? p : 'ADMIN'; };
const ehAdmin = () => meuPerfil() === 'ADMIN';
const podeCriarCadastro = tipo => ehAdmin() || (meuPerfil() === 'OPERADOR' && !_CAD_SO_ADMIN.includes(tipo));

// Funções que só cada perfil usa: o botão some e a função não abre
const _SO_ADMIN = ['iniciarCadastros', 'iniciarDesincorporacao', 'estornarDesincorporacao', 'abrirMenuNovoBusca', '_ajBackup'];
const _SO_QUEM_GRAVA = ['iniciarIncorporacao', 'iniciarDoacao', 'doacaoCorrigir', 'iniciarLevantamento', 'iniciarTransferencia', 'iniciarRetirada', 'iniciarRascunhos',
  'abrirMenuAcao', 'completarRascunhoServidor', 'editarBem', 'copiarBem', 'registrarRetorno', 'iniciarEtiquetas', 'anexarFotoBem', 'anexarDocumentoBem',
  'editarFotoBem', 'editarDocBem', 'cienciaPedirDepois', '_trAssinar', '_trNovoLink', '_trWhatsApp', '_trEnviarFinal', '_trGerarPdf', '_lancMarcar', '_lancMarcarTodos',
  '_invNovo', '_invAbrirCamera', '_invDigitar', '_invConcluir', '_invEncerrar', '_invReabrir', '_invTransferir', '_invCriarRascunho', '_invConferirSemNum'];

function _protegerFuncao(nome, pode) {
  const original = window[nome];
  if (typeof original !== 'function') { console.warn('Perfis: função não encontrada', nome); return; }
  window[nome] = function (...args) {
    if (!pode()) { mostrarToast(`O perfil ${PERFIS[meuPerfil()].nome} não pode fazer isso`, 'erro'); return undefined; }
    return original.apply(this, args);
  };
}
_SO_ADMIN.forEach(n => _protegerFuncao(n, ehAdmin));
_SO_QUEM_GRAVA.forEach(n => _protegerFuncao(n, () => meuPerfil() !== 'CONSULTA'));

(() => {
  const css = (perfil, nomes) => nomes.map(n => `body[data-perfil="${perfil}"] [onclick*="${n}("]`).join(',') + '{display:none!important}';
  const st = document.createElement('style');
  st.textContent = css('OPERADOR', _SO_ADMIN) + css('CONSULTA', _SO_ADMIN.concat(_SO_QUEM_GRAVA)) + 'body[data-perfil="CONSULTA"] #tit-acoes-rapidas{display:none}';
  document.head.appendChild(st);
})();

function aplicarPerfil() { document.body.dataset.perfil = meuPerfil(); }
aplicarPerfil();

// ── Ajustes: usuários e registro de ações (administrador) ──
function _perfilHtmlAjustes() {
  const p = PERFIS[meuPerfil()];
  if (!localStorage.getItem('perfil')) return '';
  return `<div class="aj-linha"><span class="aj-texto"><span>Seu perfil</span><small>${p.desc}</small></span><b>${p.nome}</b></div>
    ${ehAdmin() ? `<div style="display:flex;gap:8px">
      <button class="btn-secundario" style="flex:1" onclick="abrirUsuarios()">${ic('usuario')} Usuários</button>
      <button class="btn-secundario" style="flex:1" onclick="abrirRegistro()">${ic('relogio')} Registro de ações</button></div>` : ''}`;
}

const _cabModal = t => `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
  <h3>${t}</h3><button onclick="fecharModal()" class="btn-icone">${ic('fechar')}</button></div>`;
const _usAtivo = u => u.ativo === true || String(u.ativo).toUpperCase() === 'TRUE';

async function abrirUsuarios() {
  const us = ((await cacheLer('usuarios')) || []).filter(u => u.email);
  window._usLista = us;
  abrirModal(`${_cabModal('Usuários')}
    ${us.map((u, i) => `<button class="menu-linha" style="width:100%;${_usAtivo(u) ? '' : 'opacity:.5'}" onclick="_usuarioForm(${i})">
      <span class="menu-linha-txt" style="text-align:left;min-width:0;overflow-wrap:anywhere">${escHTML(u.nome || u.email)}<br><small style="opacity:.7">${escHTML(u.email)}</small></span>
      <b style="font-size:calc(12px * var(--ft, 1))">${_usAtivo(u) ? PERFIS[u.perfil]?.nome || '—' : 'Desativado'}</b></button>`).join('')}
    <button class="btn-primario w100" style="margin-top:14px" onclick="_usuarioForm(-1)">${ic('mais')} Novo usuário</button>`);
}

function _usuarioForm(i) {
  const u = window._usLista[i] || { perfil: 'OPERADOR', ativo: true };
  abrirModal(`${_cabModal(i < 0 ? 'Novo usuário' : 'Editar usuário')}
    <div class="campo-grupo"><label class="campo-label">E-mail do Google *</label>
      <input id="us-email" type="email" class="campo-input" autocapitalize="none" value="${escHTML(u.email || '')}" ${i < 0 ? '' : 'readonly'}></div>
    <div class="campo-grupo"><label class="campo-label">Nome *</label>
      <input id="us-nome" type="text" maxlength="60" class="campo-input" value="${escHTML(u.nome || '')}"></div>
    <div class="campo-grupo"><label class="campo-label">Perfil *</label>
      <select id="us-perfil" class="campo-input">${Object.entries(PERFIS).map(([k, p]) => `<option value="${k}" ${k === u.perfil ? 'selected' : ''}>${p.nome}: ${p.desc}</option>`).join('')}</select></div>
    <label class="aj-linha"><span class="aj-texto"><span>Pode entrar no app</span></span><input id="us-ativo" type="checkbox" class="aj-switch" ${_usAtivo(u) ? 'checked' : ''}></label>
    <button class="btn-primario w100" style="margin-top:14px" onclick="_usuarioSalvar(this)">Salvar</button>`);
}

async function _usuarioSalvar(btn) {
  const v = id => document.getElementById(id).value.trim();
  const dados = { email: v('us-email').toLowerCase(), nome: v('us-nome'), perfil: v('us-perfil'), ativo: document.getElementById('us-ativo').checked };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email)) { mostrarToast('E-mail inválido', 'erro'); return; }
  if (!dados.nome) { mostrarToast('Informe o nome', 'erro'); return; }
  btn.disabled = true; btn.textContent = 'Salvando…';
  try {
    const r = await chamarBackend('salvarUsuario', dados);
    await cacheSalvar('usuarios', r.usuarios);
    mostrarToast('Usuário salvo ✓', 'ok');
    abrirUsuarios();
  } catch (e) { btn.disabled = false; btn.textContent = 'Salvar'; mostrarToast(e.message, 'erro'); }
}

async function abrirRegistro() {
  abrirModal(`${_cabModal('Registro de ações')}<div id="reg-lista"><p class="aj-nota">Carregando…</p></div>`);
  let html;
  try {
    const { linhas } = await chamarBackend('lerRegistro');
    html = linhas.map(l => `<div style="padding:10px 0;border-bottom:1px solid var(--cor-borda);overflow-wrap:anywhere">
      <b>${escHTML(l.acao)}</b> ${escHTML(l.item)}${l.resultado ? `<br><span class="aj-erro">${escHTML(l.resultado)}</span>` : ''}
      <br><small style="opacity:.7">${new Date(l.quando).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })} · ${escHTML(l.quem)}</small></div>`).join('')
      || '<p class="aj-nota">Nada registrado ainda.</p>';
  } catch (e) { html = `<p class="aj-nota aj-erro">${escHTML(e.message)}</p>`; }
  const el = document.getElementById('reg-lista');
  if (el) el.innerHTML = html;
}
