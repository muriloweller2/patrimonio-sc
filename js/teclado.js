// patrimonio-sc — Lista de sugestões sempre à vista
// Ao tocar num campo com lista (setor, local, grupo, empresa...), a tela rola o tamanho necessário
// para a lista inteira aparecer acima do teclado, sem esconder o próprio campo.

let _tecCampo = null, _tecLista = null, _tecObs = null, _tecCaixa = null, _tecT = null;

function _tecListaDe(campo) {
  for (let el = campo.nextElementSibling; el; el = el.nextElementSibling) if (el.classList.contains('lista-sugestoes')) return el;
  return campo.closest('.campo-grupo')?.querySelector('.lista-sugestoes') || null;
}

// Quem rola: a janela aberta por cima (modal, tela cheia) ou a página
function _tecRolagem(el) {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).position === 'fixed') return p;
  return null;
}

function _tecAjustar() {
  const campo = _tecCampo, lista = _tecLista;
  if (!campo?.isConnected || !lista?.isConnected || document.activeElement !== campo || !lista.innerHTML) return;
  const vv = window.visualViewport, alto = document.documentElement.clientHeight;
  const teclado = vv ? Math.max(0, alto - vv.height) : 0, aberto = teclado > 100;
  const zoom = campo.currentCSSZoom || 1, janela = _tecRolagem(campo);

  // Espaço no fim, para o último campo da tela também poder subir
  const caixa = janela || document.querySelector('.conteudo-principal');
  if (aberto && caixa && !_tecCaixa) {
    _tecCaixa = caixa;
    caixa.style.paddingBottom = parseFloat(getComputedStyle(caixa).paddingBottom) + teclado / zoom + 'px';
  }

  const nav = document.querySelector('.nav-inferior');
  const topo = (aberto ? vv.offsetTop : 0) + 8;
  const fim = (aberto ? vv.offsetTop + vv.height : alto - (janela ? 0 : nav?.offsetHeight || 0)) - 8;
  const rotulo = campo.closest('.campo-grupo')?.querySelector('label');
  const c = campo.getBoundingClientRect(), r = rotulo?.getBoundingClientRect();
  const cima = r?.height && r.top < c.top && c.top - r.top < 60 ? r.top : c.top;

  // Tela pequena: a lista encolhe para caber (ela tem rolagem própria)
  lista.style.maxHeight = '';
  const cabe = fim - topo - (lista.getBoundingClientRect().top - cima);
  if (lista.getBoundingClientRect().height > cabe) lista.style.maxHeight = Math.max(110, cabe / zoom) + 'px';

  let mover = lista.getBoundingClientRect().bottom - fim;
  if (cima - Math.max(0, mover) < topo) mover = cima - topo; // o campo não pode sumir por cima
  if (Math.abs(mover) < 2 || (mover < 0 && cima >= topo)) return;
  if (janela) janela.scrollBy({ top: mover / zoom, behavior: 'smooth' });
  else window.scrollBy({ top: mover, behavior: 'smooth' });
}

function _tecAgendar(ms = 60) {
  clearTimeout(_tecT);
  _tecT = setTimeout(() => requestAnimationFrame(_tecAjustar), ms);
}

function _tecSoltar() {
  _tecObs?.disconnect();
  if (_tecLista) _tecLista.style.maxHeight = '';
  if (_tecCaixa) _tecCaixa.style.paddingBottom = '';
  _tecObs = _tecCampo = _tecLista = _tecCaixa = null;
}

document.addEventListener('focusin', e => {
  const lista = e.target.tagName === 'INPUT' && !e.target.readOnly ? _tecListaDe(e.target) : null;
  if (!lista) return;
  // "Próximo" do teclado deixava a lista anterior aberta: ela fechava só no toque e o item fugia do dedo
  document.querySelectorAll('.lista-sugestoes').forEach(l => {
    if (l !== lista && l.innerHTML && !l.dataset.salvando && !l.querySelector('.sugestao-novo-form')) l.innerHTML = '';
  });
  const caixa = _tecCaixa; // de um campo para outro o teclado continua aberto: mantém o espaço, sem pulo
  _tecCaixa = null; _tecSoltar();
  if (caixa && caixa === (_tecRolagem(e.target) || document.querySelector('.conteudo-principal'))) _tecCaixa = caixa;
  else if (caixa) caixa.style.paddingBottom = '';
  _tecCampo = e.target; _tecLista = lista;
  _tecObs = new MutationObserver(() => _tecAgendar());
  _tecObs.observe(lista, { childList: true });
  _tecAgendar();
});
document.addEventListener('focusout', () => setTimeout(() => {
  if (_tecCampo && document.activeElement !== _tecCampo) _tecSoltar(); // espera o toque no item terminar
}, 400));
// O teclado leva um instante para subir, e o Chrome ainda rola a página por conta própria depois
window.visualViewport?.addEventListener('resize', () => {
  if (!_tecCampo) return;
  _tecAgendar(80);
  setTimeout(_tecAjustar, 450);
});
