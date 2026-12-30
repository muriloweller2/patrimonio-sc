// patrimonio-sc — X para apagar o campo com um toque
// O X é desenhado pelo CSS (classe com-x) e só aparece quando há algo escrito, também quando o app preenche.
// Ficam sem ele: observações, motivos e justificativas (texto longo), datas e campos bloqueados.

const _X_FORA = /motivo|justific|observ|leg$|^ed-texto/;
const _X_PARES = [['inc-setor', 'inc-local'], ['inc-grupo', 'inc-subgrupo'], ['alt-grupo', 'alt-subgrupo'], ['trf-setor-dest', 'trf-local-dest'],
  ['lev-setor', 'lev-local'], ['doa-setor', 'doa-local'], ['doi-setor', 'doi-local'], ['doi-grupo', 'doi-subgrupo']];

function _xMarcar(raiz) {
  raiz.querySelectorAll('input.campo-input:not(.com-x), input.campo-busca:not(.com-x), #campo-busca:not(.com-x)').forEach(c => {
    if (!['text', 'search', 'tel'].includes(c.type) || c.hasAttribute('onchange') || _X_FORA.test(c.id + ' ' + c.className)) return;
    if (!c.placeholder) c.placeholder = ' '; // o CSS sabe se está vazio pelo placeholder
    c.classList.add('com-x');
  });
}

const _xEscondidos = c => c.closest('.campo-grupo')?.querySelectorAll('input[type="hidden"]').forEach(h => { h.value = ''; });

function limparCampo(c) {
  c.value = '';
  if (/buscaCadastro|_trfBuscarBem/.test(c.getAttribute('oninput') || '')) _xEscondidos(c); // a escolha antiga deixa de valer
  const filho = document.getElementById(_X_PARES.find(p => p[0] === c.id)?.[1]);
  if (filho) { filho.value = ''; _xEscondidos(filho); } // o local é do setor; o subgrupo, do grupo
  // telas que guardam a escolha fora do campo
  if (c.id === 'aj-setor' || c.id === 'aj-local') {
    (c.id === 'aj-setor' ? ['setor_id', 'setor_nome', 'local_id', 'local_nome'] : ['local_id', 'local_nome']).forEach(k => salvarAjuste(k, ''));
    if (c.id === 'aj-setor') document.getElementById('aj-local').value = '';
  }
  if (c.id === 'inv-setor') _inv.novoSetor = null;
  if (c.id === 'inv-onde') localStorage.removeItem('inv_local_' + _inv.id);
  c.focus();
  c.dispatchEvent(new Event('input', { bubbles: true })); // refaz a lista ou a busca
}

document.addEventListener('click', e => {
  const c = e.target;
  if (!c.classList?.contains('com-x') || !c.value || c.readOnly || c.disabled) return;
  if (c.getBoundingClientRect().right - e.clientX > 40 * (c.currentCSSZoom || 1)) return;
  limparCampo(c);
});

_xMarcar(document);
new MutationObserver(ms => { if (ms.some(m => m.addedNodes.length)) _xMarcar(document); }).observe(document.body, { childList: true, subtree: true });
