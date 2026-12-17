// patrimonio-sc — Quadro de assinatura deitado (usado pelo app e pela página do link, termo.html)
// Ocupa a tela toda na horizontal. No Android gira a tela de verdade; onde o aparelho não deixa
// (iPhone, giro travado), o próprio quadro é desenhado deitado e a pessoa só vira o celular.

const _qa = { tracos: [], atual: null, aoPronto: null, aoFechar: null, telaCheia: false };

function abrirQuadroAssinatura({ nome, titulo, aoPronto, aoFechar }) {
  if (document.getElementById('qa')) return;
  Object.assign(_qa, { tracos: [], atual: null, aoPronto, aoFechar, telaCheia: false });
  if (!document.getElementById('qa-css')) {
    const st = document.createElement('style');
    st.id = 'qa-css';
    st.textContent = `
      #qa { position: fixed; left: 0; top: 0; z-index: 700; background: #fff; color: #111; display: flex; flex-direction: column; gap: 8px; padding: 10px 14px;
        transform-origin: 0 0; box-sizing: border-box; touch-action: none; user-select: none; -webkit-user-select: none; font-family: inherit; }
      #qa .qa-topo { display: flex; align-items: center; gap: 8px; }
      #qa .qa-tit { flex: 1; min-width: 0; font-size: 14px; color: #4b5563; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      #qa button { width: auto; margin: 0; min-height: 44px; padding: 0 18px; border-radius: 12px; border: 1.5px solid #d1d5db; background: #fff; color: #111; font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; white-space: nowrap; }
      #qa button.qa-ok { background: #0F6E56; border-color: #0F6E56; color: #fff; }
      #qa .qa-area { position: relative; flex: 1; min-height: 0; border: 1.5px solid #d1d5db; border-radius: 14px; background: #fafaf9; overflow: hidden; }
      #qa canvas { position: absolute; left: 0; top: 0; width: 100%; height: 100%; touch-action: none; }
      #qa .qa-linha { position: absolute; left: 6%; right: 6%; bottom: 22%; border-top: 1.5px solid #6b7280; pointer-events: none; }
      #qa .qa-nome { position: absolute; left: 0; right: 0; bottom: calc(22% - 26px); text-align: center; font-size: 14px; font-weight: 600; color: #4b5563; pointer-events: none; }
      #qa .qa-dica { position: absolute; left: 0; right: 0; top: 38%; text-align: center; font-size: 16px; color: #9ca3af; pointer-events: none; }`;
    document.head.appendChild(st);
  }
  const div = document.createElement('div');
  div.id = 'qa';
  div.innerHTML = `<div class="qa-topo"><button type="button" id="qa-cancelar">Cancelar</button><span class="qa-tit"></span>
      <button type="button" id="qa-limpar">Limpar</button><button type="button" id="qa-pronto" class="qa-ok">Pronto</button></div>
    <div class="qa-area"><canvas></canvas><div class="qa-linha"></div><div class="qa-nome"></div><div class="qa-dica">Assine aqui com o dedo</div></div>`;
  div.querySelector('.qa-tit').textContent = titulo || 'Assinatura';
  div.querySelector('.qa-nome').textContent = nome || '';
  document.body.appendChild(div);
  div.querySelector('#qa-cancelar').onclick = fecharQuadroAssinatura;
  div.querySelector('#qa-limpar').onclick = () => { _qa.tracos = []; _qa.atual = null; _qaDesenhar(); };
  div.querySelector('#qa-pronto').onclick = _qaPronto;

  const cv = div.querySelector('canvas');
  cv.onpointerdown = e => {
    if (_qa.atual) return; // segundo dedo ou palma da mão: ignora
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    _qa.atual = { id: e.pointerId, pts: [_qaPonto(e)] };
    _qa.tracos.push(_qa.atual.pts);
    _qaDesenhar();
  };
  cv.onpointermove = e => {
    if (!_qa.atual || _qa.atual.id !== e.pointerId) return;
    const lista = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    const pts = _qa.atual.pts, de = pts.length - 1;
    (lista.length ? lista : [e]).forEach(x => pts.push(_qaPonto(x)));
    _qaRiscar(cv.getContext('2d'), pts.slice(de));
  };
  cv.onpointerup = cv.onpointercancel = e => { if (_qa.atual && _qa.atual.id === e.pointerId) _qa.atual = null; };

  addEventListener('resize', _qaPosicionar);
  _qaPosicionar();
  _qaDeitar();
}

// Só em tela de toque: no computador a janela já é larga
const _qaToque = () => matchMedia('(pointer: coarse)').matches;

async function _qaDeitar() {
  if (!_qaToque() || !screen.orientation || !screen.orientation.lock) return;
  const raiz = document.documentElement;
  try {
    if (!document.fullscreenElement && raiz.requestFullscreen) {
      await raiz.requestFullscreen({ navigationUI: 'hide' });
      _qa.telaCheia = true;
    }
  } catch (e) {}
  try { if (document.getElementById('qa')) await screen.orientation.lock('landscape'); } catch (e) {}
  if (!document.getElementById('qa')) _qaSoltarTela(); // fechou enquanto a tela girava
}

async function _qaSoltarTela() {
  const sair = _qa.telaCheia && document.fullscreenElement;
  _qa.telaCheia = false;
  try { screen.orientation.unlock(); } catch (e) {}
  if (sair) try { await document.exitFullscreen(); } catch (e) {}
  if (typeof liberarGiro === 'function' && !document.getElementById('qa')) liberarGiro();
}

// Tela em pé: o quadro é girado 90°. Os traços já feitos acompanham a mudança de tamanho.
function _qaPosicionar() {
  const div = document.getElementById('qa');
  if (!div) return;
  const w = _qaToque() ? innerWidth : document.documentElement.clientWidth, h = innerHeight; // no computador, desconta a barra de rolagem
  _qa.girado = h > w && _qaToque();
  div.style.width = (_qa.girado ? h : w) + 'px';
  div.style.height = (_qa.girado ? w : h) + 'px';
  div.style.transform = _qa.girado ? `translateX(${w}px) rotate(90deg)` : 'none';
  const cv = div.querySelector('canvas'), k = devicePixelRatio || 1;
  const lw = cv.clientWidth, lh = cv.clientHeight;
  if (_qa.lw && _qa.tracos.length && (lw !== _qa.lw || lh !== _qa.lh)) {
    const e = Math.min(lw / _qa.lw, lh / _qa.lh), dx = (lw - _qa.lw * e) / 2, dy = (lh - _qa.lh * e) / 2;
    _qa.tracos.forEach(t => t.forEach(p => { p.x = p.x * e + dx; p.y = p.y * e + dy; }));
  }
  _qa.lw = lw; _qa.lh = lh;
  cv.width = Math.round(lw * k); cv.height = Math.round(lh * k);
  cv.getContext('2d').scale(k, k);
  _qaDesenhar();
}

function _qaPonto(e) {
  const b = document.querySelector('#qa canvas').getBoundingClientRect();
  return _qa.girado ? { x: e.clientY - b.top, y: b.right - e.clientX } : { x: e.clientX - b.left, y: e.clientY - b.top };
}

function _qaRiscar(ctx, pts, largura = 3.2) {
  ctx.lineWidth = largura; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = ctx.fillStyle = '#0b1f5c';
  ctx.beginPath();
  if (pts.length === 1) { ctx.arc(pts[0].x, pts[0].y, largura / 2, 0, 7); ctx.fill(); return; }
  pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.stroke();
}

function _qaDesenhar() {
  const cv = document.querySelector('#qa canvas');
  cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
  _qa.tracos.forEach(t => _qaRiscar(cv.getContext('2d'), t));
  document.querySelector('#qa .qa-dica').style.display = _qa.tracos.length ? 'none' : '';
}

// Só o traço, em tamanho pequeno. A proporção fica em no máximo 3:1: mais larga que isso, o termo a espremeria.
function _qaImagem() {
  const pts = _qa.tracos.flat();
  if (!pts.length) return '';
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  if (w + h < 25) return ''; // só um toque, não é assinatura
  const m = 8, k = Math.min(2, (600 - 2 * m) / Math.max(w, 1), (220 - 2 * m) / Math.max(h, 1));
  const out = document.createElement('canvas');
  out.width = Math.ceil(w * k + 2 * m);
  const alt = Math.ceil(h * k + 2 * m);
  out.height = Math.max(alt, Math.ceil(out.width / 3));
  const dy = (out.height - alt) / 2 + m, ctx = out.getContext('2d');
  _qa.tracos.forEach(t => _qaRiscar(ctx, t.map(p => ({ x: (p.x - x0) * k + m, y: (p.y - y0) * k + dy })), Math.max(2.6, 3.2 * k)));
  return out.toDataURL('image/png');
}

function _qaPronto() {
  const img = _qaImagem();
  if (!img) {
    const d = document.querySelector('#qa .qa-dica');
    _qa.tracos = []; _qaDesenhar();
    d.textContent = 'Faça a assinatura primeiro'; d.style.color = '#b42318';
    return;
  }
  const f = _qa.aoPronto;
  fecharQuadroAssinatura();
  if (f) f(img);
}

function fecharQuadroAssinatura() {
  const div = document.getElementById('qa');
  if (!div) return;
  div.remove();
  removeEventListener('resize', _qaPosicionar);
  _qa.lw = _qa.lh = 0;
  _qaSoltarTela();
  if (_qa.aoFechar) _qa.aoFechar();
}
