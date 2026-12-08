// patrimonio-sc — Editor de marcações em imagem (5.11)
// Texto, círculo, retângulo, linha, seta, marca-texto, recortar, girar 90°, desfazer.
// A imagem original nunca é alterada: "Concluir" devolve um canvas novo.

const _ed = {
  base: null, objs: [], pilha: [], ferr: 'seta', cor: '#e53935', tam: 4,
  marcaTexto: false, opcoes: {}, esc: 1, arrastando: null, novo: null,
  crop: null, cropProp: 0,
  zoom: 1, panX: 0, panY: 0, ptrs: new Map(), pinca: null, sel: null, selUndo: false, panArr: null,
};
const _ED_CORES = ['#e53935', '#fdd835', '#43a047', '#1e88e5', '#ffffff', '#000000'];
const _ED_MAX = 3200;

// fonte: Blob | URL | HTMLCanvasElement | ImageBitmap
async function abrirEditorImagem(fonte, opcoes = {}) {
  _ed.opcoes = opcoes; _ed.objs = []; _ed.pilha = []; _ed.crop = null;
  _ed.zoom = 1; _ed.panX = 0; _ed.panY = 0; _ed.ptrs = new Map(); _ed.pinca = null; _ed.sel = null;
  _ed.marcaTexto = !!opcoes.marcaTexto;
  _ed.ferr = _ed.marcaTexto ? 'marca' : 'seta';
  _ed.base = await _edCarregar(fonte);
  _edCriarUI();
  _edAjustarTela();
  _edDesenhar();
}

async function _edCarregar(fonte) {
  let img = fonte;
  if (fonte instanceof Blob) img = await createImageBitmap(fonte);
  else if (typeof fonte === 'string') {
    img = await new Promise((ok, erro) => {
      const i = new Image(); i.crossOrigin = 'anonymous';
      i.onload = () => ok(i); i.onerror = () => erro(new Error('Imagem não carregou')); i.src = fonte;
    });
  }
  const w0 = img.width || img.naturalWidth, h0 = img.height || img.naturalHeight;
  const e = Math.min(1, _ED_MAX / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * e); c.height = Math.round(h0 * e);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c;
}

function _edCriarUI() {
  document.getElementById('ed-wrap')?.remove();
  const ferrs = [
    ...(_ed.marcaTexto ? [['marca', '🖍️', 'Marca-texto']] : []),
    ['seta', '↗', 'Seta'], ['circulo', '◯', 'Círculo'], ['retangulo', '▭', 'Retângulo'],
    ['linha', '╱', 'Linha'], ['texto', 'T', 'Texto'], ['mover', '✋', 'Mover'],
  ];
  const wrap = document.createElement('div');
  wrap.id = 'ed-wrap';
  wrap.className = 'editor-view';
  wrap.innerHTML = `
    <div class="editor-topo">
      <button class="editor-btn" onclick="_edCancelar()">✕</button>
      <span style="flex:1;text-align:center;font-weight:600">${escHTML(_ed.opcoes.titulo || 'Editar imagem')}</span>
      <button class="editor-btn" onclick="_edZoomBotao(1.5)" title="Aproximar">＋</button>
      <button class="editor-btn" onclick="_edZoomBotao(0)" title="Ajustar à tela">⤢</button>
      <button class="editor-btn" onclick="_edZoomBotao(1/1.5)" title="Afastar">－</button>
      <button class="editor-btn" onclick="_edDesfazer()" title="Desfazer">↶</button>
      <button class="editor-btn editor-btn-ok" onclick="_edConcluir()">Concluir</button>
    </div>
    <div class="editor-area" id="ed-area">
      <canvas id="ed-canvas"></canvas>
      <div id="ed-crop" class="editor-crop" style="display:none">
        <div class="editor-crop-canto" data-c="0"></div><div class="editor-crop-canto" data-c="1"></div>
        <div class="editor-crop-canto" data-c="2"></div><div class="editor-crop-canto" data-c="3"></div>
      </div>
    </div>
    <div class="editor-barra" id="ed-barra-crop" style="display:none">
      ${[['Livre', 0], ['1:1', 1], ['4:3', 4 / 3], ['3:4', 3 / 4]].map(([n, p]) =>
        `<button class="editor-chip" data-p="${p}" onclick="_edCropProp(${p})">${n}</button>`).join('')}
      <button class="editor-chip" onclick="_edCropCancelar()">Cancelar</button>
      <button class="editor-chip editor-btn-ok" onclick="_edCropAplicar()">✓ Recortar</button>
    </div>
    <div id="ed-barra-main">
      <div class="editor-barra">
        ${ferrs.map(([f, i, t]) => `<button class="editor-ferr" data-f="${f}" title="${t}" onclick="_edFerr('${f}')">${i}</button>`).join('')}
        <button class="editor-ferr" title="Recortar" onclick="_edCropIniciar()">⛶</button>
        <button class="editor-ferr" title="Girar 90°" onclick="_edGirar()">⟳</button>
        <button class="editor-ferr" id="ed-btn-apagar" title="Apagar marcação selecionada" onclick="_edApagarSel()" style="display:none;background:#d9483b">🗑</button>
      </div>
      <div id="ed-dica" style="text-align:center;font-size:12px;opacity:.7;padding:0 12px">Dois dedos: zoom e mover · ✋ toque numa marcação para mudar cor/tamanho</div>
      <div class="editor-barra">
        ${_ED_CORES.map(c => `<button class="editor-cor" data-cor="${c}" style="background:${c}" onclick="_edCor('${c}')"></button>`).join('')}
        <input type="range" id="ed-tam" min="1" max="10" value="${_ed.tam}" oninput="_edTam(this.value)" style="flex:1;min-width:80px">
      </div>
    </div>
    <div id="ed-texto-box" class="editor-texto-box" style="display:none">
      <input id="ed-texto-inp" type="text" class="campo-input" placeholder="Digite o texto" onkeydown="if(event.key==='Enter')_edTextoOk()">
      <div style="display:flex;gap:8px;margin-top:8px">
        <button class="btn-secundario" style="flex:1" onclick="_edTextoCancelar()">Cancelar</button>
        <button class="btn-primario" style="flex:1" onclick="_edTextoOk()">OK</button>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);
  const cv = wrap.querySelector('#ed-canvas');
  cv.addEventListener('pointerdown', _edDown);
  cv.addEventListener('pointermove', _edMove);
  cv.addEventListener('pointerup', _edUp);
  cv.addEventListener('pointercancel', _edUp);
  wrap.querySelectorAll('.editor-crop-canto').forEach(el => el.addEventListener('pointerdown', _edCropDown));
  wrap.querySelector('#ed-crop').addEventListener('pointerdown', _edCropDown);
  window.addEventListener('resize', _edAjustarTela);
  _edAtualizarBotoes();
}

function _edAjustarTela() {
  const area = document.getElementById('ed-area'), cv = document.getElementById('ed-canvas');
  if (!area || !cv || !_ed.base) return;
  const r = area.getBoundingClientRect();
  _ed.esc = Math.min(r.width / _ed.base.width, r.height / _ed.base.height);
  _edAplicarVista();
}

// Aplica zoom/deslocamento: o canvas cresce (nitidez) e é deslocado com translate
function _edAplicarVista() {
  const area = document.getElementById('ed-area'), cv = document.getElementById('ed-canvas');
  if (!area || !cv || !_ed.base) return;
  const r = area.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const cssW = _ed.base.width * _ed.esc * _ed.zoom, cssH = _ed.base.height * _ed.esc * _ed.zoom;
  const limX = Math.max(0, (cssW - r.width) / 2), limY = Math.max(0, (cssH - r.height) / 2);
  _ed.panX = Math.min(limX, Math.max(-limX, _ed.panX));
  _ed.panY = Math.min(limY, Math.max(-limY, _ed.panY));
  cv.style.width = `${cssW}px`; cv.style.height = `${cssH}px`;
  cv.style.flexShrink = '0';
  cv.style.transform = `translate(${_ed.panX}px, ${_ed.panY}px)`;
  const pw = Math.min(_ed.base.width, Math.round(cssW * dpr));
  if (cv.width !== pw) { cv.width = pw; cv.height = Math.round(pw * _ed.base.height / _ed.base.width); }
  _edDesenhar();
}

function _edZoomBotao(f) {
  if (_ed.crop) return;
  if (!f) { _ed.zoom = 1; _ed.panX = 0; _ed.panY = 0; }
  else { _ed.zoom = Math.min(6, Math.max(1, _ed.zoom * f)); _ed.panX *= f; _ed.panY *= f; }
  _edAplicarVista();
}

function _edAtualizarBotoes() {
  document.querySelectorAll('#ed-wrap .editor-ferr[data-f]').forEach(b => b.classList.toggle('ativo', b.dataset.f === _ed.ferr));
  document.querySelectorAll('#ed-wrap .editor-cor').forEach(b => b.classList.toggle('ativo', b.dataset.cor === _ed.cor));
}

function _edFerr(f) { _ed.ferr = f; if (f !== 'mover') _edSelecionar(null); _edAtualizarBotoes(); }
function _edCor(c) {
  _ed.cor = c; _edAtualizarBotoes();
  if (_ed.sel) { _edSalvarEstadoSel(); _ed.sel.cor = c; _edDesenhar(); }
}
function _edTam(v) {
  _ed.tam = +v;
  if (_ed.sel) {
    _edSalvarEstadoSel();
    if (_ed.sel.t === 'texto') _ed.sel.tam = _edFonte(_ed.tam);
    else if (_ed.sel.t !== 'marca') _ed.sel.esp = _edEsp(_ed.tam);
    _edDesenhar();
  }
}
// um único "desfazer" por seleção, mesmo arrastando o controle de tamanho
function _edSalvarEstadoSel() { if (!_ed.selUndo) { _edSalvarEstado(); _ed.selUndo = true; } }

function _edSelecionar(o) {
  _ed.sel = o; _ed.selUndo = false;
  const b = document.getElementById('ed-btn-apagar');
  if (b) b.style.display = o ? '' : 'none';
  if (o) {
    _ed.cor = o.cor;
    const inp = document.getElementById('ed-tam');
    if (o.t === 'texto') _ed.tam = Math.round(o.tam / (_ed.base.width / 55));
    else if (o.esp) _ed.tam = Math.round(o.esp / (_ed.base.width / 450));
    _ed.tam = Math.min(10, Math.max(1, _ed.tam));
    if (inp) inp.value = _ed.tam;
    _edAtualizarBotoes();
  }
  _edDesenhar();
}

function _edApagarSel() {
  if (!_ed.sel) return;
  _edSalvarEstado();
  _ed.objs = _ed.objs.filter(o => o !== _ed.sel);
  _edSelecionar(null);
}

// Tamanhos proporcionais à imagem
function _edEsp(tam) { return Math.max(2, tam * _ed.base.width / 450); }
function _edFonte(tam) { return Math.max(14, tam * _ed.base.width / 55); }

// ── Desenho ──────────────────────────────────────────────────────

function _edDesenhar() {
  const cv = document.getElementById('ed-canvas');
  if (!cv || !_ed.base) return;
  const ctx = cv.getContext('2d');
  const k = cv.width / _ed.base.width;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(_ed.base, 0, 0, cv.width, cv.height);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  for (const o of _ed.objs) _edDesenharObj(ctx, o);
  if (_ed.novo) _edDesenharObj(ctx, _ed.novo);
  if (_ed.sel && _ed.objs.includes(_ed.sel)) {
    const b = _edCaixa(_ed.sel);
    ctx.save(); ctx.setLineDash([10 / k, 6 / k]); ctx.lineWidth = 2 / k; ctx.strokeStyle = '#00e5ff';
    ctx.strokeRect(b.x, b.y, b.w, b.h); ctx.restore();
  }
}

function _edDesenharObj(ctx, o) {
  ctx.save();
  ctx.strokeStyle = o.cor; ctx.fillStyle = o.cor;
  ctx.lineWidth = o.esp; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const x = Math.min(o.x1, o.x2), y = Math.min(o.y1, o.y2);
  const w = Math.abs(o.x2 - o.x1), h = Math.abs(o.y2 - o.y1);
  switch (o.t) {
    case 'retangulo': ctx.strokeRect(x, y, w, h); break;
    case 'circulo':
      ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w / 2 || 1, h / 2 || 1, 0, 0, Math.PI * 2); ctx.stroke(); break;
    case 'linha':
      ctx.beginPath(); ctx.moveTo(o.x1, o.y1); ctx.lineTo(o.x2, o.y2); ctx.stroke(); break;
    case 'seta': {
      const ang = Math.atan2(o.y2 - o.y1, o.x2 - o.x1), cab = o.esp * 4;
      ctx.beginPath(); ctx.moveTo(o.x1, o.y1); ctx.lineTo(o.x2 - Math.cos(ang) * cab * 0.6, o.y2 - Math.sin(ang) * cab * 0.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(o.x2, o.y2);
      ctx.lineTo(o.x2 - cab * Math.cos(ang - 0.45), o.y2 - cab * Math.sin(ang - 0.45));
      ctx.lineTo(o.x2 - cab * Math.cos(ang + 0.45), o.y2 - cab * Math.sin(ang + 0.45));
      ctx.closePath(); ctx.fill(); break;
    }
    case 'marca':
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = o.cor === '#ffffff' || o.cor === '#000000' ? '#fdd835' : o.cor;
      ctx.globalAlpha = 0.45; ctx.fillRect(x, y, w, h); break;
    case 'texto':
      ctx.font = `bold ${o.tam}px Inter, Arial, sans-serif`;
      ctx.textBaseline = 'top';
      ctx.lineWidth = Math.max(2, o.tam / 7);
      ctx.strokeStyle = (o.cor === '#ffffff' || o.cor === '#fdd835') ? '#000' : '#fff';
      ctx.strokeText(o.txt, o.x1, o.y1); ctx.fillText(o.txt, o.x1, o.y1); break;
  }
  ctx.restore();
}

function _edCaixa(o) {
  if (o.t === 'texto') {
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `bold ${o.tam}px Inter, Arial, sans-serif`;
    return { x: o.x1, y: o.y1, w: ctx.measureText(o.txt).width, h: o.tam * 1.2 };
  }
  const m = o.esp * 2;
  return { x: Math.min(o.x1, o.x2) - m, y: Math.min(o.y1, o.y2) - m, w: Math.abs(o.x2 - o.x1) + 2 * m, h: Math.abs(o.y2 - o.y1) + 2 * m };
}

// ── Eventos de toque ─────────────────────────────────────────────

function _edPonto(e) {
  const r = document.getElementById('ed-canvas').getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * _ed.base.width, y: (e.clientY - r.top) / r.height * _ed.base.height };
}

function _edPincaDados() {
  const [a, b] = [..._ed.ptrs.values()];
  return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
}

function _edSalvarEstado() {
  _ed.pilha.push({ base: _ed.base, objs: JSON.stringify(_ed.objs) });
  if (_ed.pilha.length > 30) _ed.pilha.shift();
}

function _edDown(e) {
  if (_ed.crop) return;
  e.currentTarget.setPointerCapture(e.pointerId);
  _ed.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (_ed.ptrs.size === 2) {
    // segundo dedo: cancela o desenho e começa zoom/mover
    if (_ed.novo) _ed.novo = null;
    if (_ed.arrastando) { _edDesfazer(); _ed.arrastando = null; }
    _ed.panArr = null;
    const p = _edPincaDados(), ar = document.getElementById('ed-area').getBoundingClientRect();
    _ed.pinca = { ...p, z: _ed.zoom, px: _ed.panX, py: _ed.panY, cx: ar.left + ar.width / 2, cy: ar.top + ar.height / 2 };
    _edDesenhar();
    return;
  }
  if (_ed.ptrs.size > 2 || _ed.pinca) return;
  const p = _edPonto(e);
  if (_ed.ferr === 'texto') { _edPedirTexto(p); return; }
  if (_ed.ferr === 'mover') {
    for (let i = _ed.objs.length - 1; i >= 0; i--) {
      const c = _edCaixa(_ed.objs[i]);
      if (p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h) {
        _edSelecionar(_ed.objs[i]);
        _edSalvarEstado(); _ed.movido = false;
        _ed.arrastando = { o: _ed.objs[i], px: p.x, py: p.y };
        return;
      }
    }
    _edSelecionar(null);
    // área vazia: arrasta a imagem ampliada
    _ed.panArr = { x: e.clientX, y: e.clientY, px: _ed.panX, py: _ed.panY };
    return;
  }
  _edSelecionar(null);
  _ed.novo = { t: _ed.ferr, x1: p.x, y1: p.y, x2: p.x, y2: p.y, cor: _ed.cor,
    esp: _ed.ferr === 'marca' ? 0 : _edEsp(_ed.tam) };
}

function _edMove(e) {
  if (_ed.ptrs.has(e.pointerId)) _ed.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (_ed.pinca && _ed.ptrs.size >= 2) {
    const q = _ed.pinca, p = _edPincaDados();
    const z = Math.min(6, Math.max(1, q.z * p.d / q.d)), f = z / q.z;
    _ed.zoom = z;
    _ed.panX = p.mx - q.cx - (q.mx - q.cx - q.px) * f;
    _ed.panY = p.my - q.cy - (q.my - q.cy - q.py) * f;
    _edAplicarVista();
    return;
  }
  if (_ed.panArr) {
    _ed.panX = _ed.panArr.px + e.clientX - _ed.panArr.x;
    _ed.panY = _ed.panArr.py + e.clientY - _ed.panArr.y;
    _edAplicarVista();
    return;
  }
  if (!_ed.novo && !_ed.arrastando) return;
  const p = _edPonto(e);
  if (_ed.arrastando) {
    const a = _ed.arrastando, dx = p.x - a.px, dy = p.y - a.py;
    a.o.x1 += dx; a.o.x2 += dx; a.o.y1 += dy; a.o.y2 += dy;
    a.px = p.x; a.py = p.y; _ed.movido = true;
  } else { _ed.novo.x2 = p.x; _ed.novo.y2 = p.y; }
  _edDesenhar();
}

function _edUp(e) {
  _ed.ptrs.delete(e.pointerId);
  if (_ed.pinca) { if (_ed.ptrs.size === 0) _ed.pinca = null; return; }
  _ed.panArr = null;
  if (_ed.novo) {
    const n = _ed.novo; _ed.novo = null;
    if (Math.hypot(n.x2 - n.x1, n.y2 - n.y1) > 8 / (_ed.esc * _ed.zoom)) { _edSalvarEstado(); _ed.objs.push(n); }
  }
  if (_ed.arrastando && !_ed.movido) { _ed.pilha.pop(); } // só selecionou, não moveu
  else if (_ed.arrastando) _ed.selUndo = true;
  _ed.arrastando = null;
  _edDesenhar();
}

// ── Texto ────────────────────────────────────────────────────────

function _edPedirTexto(p) {
  _ed.textoPos = p;
  const box = document.getElementById('ed-texto-box');
  box.style.display = 'block';
  const inp = document.getElementById('ed-texto-inp');
  inp.value = ''; setTimeout(() => inp.focus(), 50);
}
function _edTextoCancelar() { document.getElementById('ed-texto-box').style.display = 'none'; }
function _edTextoOk() {
  const txt = document.getElementById('ed-texto-inp').value.trim();
  _edTextoCancelar();
  if (!txt) return;
  _edSalvarEstado();
  const tam = _edFonte(_ed.tam), p = _ed.textoPos;
  const o = { t: 'texto', txt, tam, cor: _ed.cor, x1: p.x, y1: p.y - tam / 2, x2: p.x, y2: p.y - tam / 2 };
  _ed.objs.push(o);
  _edFerr('mover'); // facilita arrastar o texto recém-criado
  _edSelecionar(o);
}

// ── Desfazer, achatar, girar ─────────────────────────────────────

function _edDesfazer() {
  const s = _ed.pilha.pop();
  if (!s) { mostrarToast('Nada para desfazer', 'info'); return; }
  _ed.sel = null; _ed.selUndo = false;
  const b = document.getElementById('ed-btn-apagar'); if (b) b.style.display = 'none';
  const mudouBase = s.base !== _ed.base;
  _ed.base = s.base; _ed.objs = JSON.parse(s.objs);
  if (mudouBase) _edAjustarTela(); else _edDesenhar();
}

function _edAchatar() {
  const c = document.createElement('canvas');
  c.width = _ed.base.width; c.height = _ed.base.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(_ed.base, 0, 0);
  for (const o of _ed.objs) _edDesenharObj(ctx, o);
  return c;
}

function _edGirar() {
  _edSelecionar(null); _ed.zoom = 1; _ed.panX = _ed.panY = 0;
  _edSalvarEstado();
  const src = _edAchatar();
  const c = document.createElement('canvas');
  c.width = src.height; c.height = src.width;
  const ctx = c.getContext('2d');
  ctx.translate(c.width, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(src, 0, 0);
  _ed.base = c; _ed.objs = [];
  _edAjustarTela();
}

// ── Recorte ──────────────────────────────────────────────────────

function _edCropIniciar() {
  _edSelecionar(null); _ed.zoom = 1; _ed.panX = _ed.panY = 0; _edAplicarVista();
  const W = _ed.base.width, H = _ed.base.height;
  _ed.crop = { x: W * 0.1, y: H * 0.1, w: W * 0.8, h: H * 0.8 };
  _ed.cropProp = 0;
  document.getElementById('ed-barra-main').style.display = 'none';
  document.getElementById('ed-barra-crop').style.display = 'flex';
  document.getElementById('ed-crop').style.display = 'block';
  _edCropRender();
}

function _edCropProp(p) {
  _ed.cropProp = p;
  document.querySelectorAll('#ed-barra-crop .editor-chip[data-p]').forEach(b => b.classList.toggle('ativo', +b.dataset.p === p));
  if (p) {
    const c = _ed.crop, cx = c.x + c.w / 2, cy = c.y + c.h / 2;
    let w = c.w, h = w / p;
    if (h > _ed.base.height) { h = _ed.base.height * 0.9; w = h * p; }
    if (w > _ed.base.width) { w = _ed.base.width * 0.9; h = w / p; }
    Object.assign(c, { w, h, x: cx - w / 2, y: cy - h / 2 });
    _edCropLimitar();
  }
  _edCropRender();
}

function _edCropLimitar() {
  const c = _ed.crop, W = _ed.base.width, H = _ed.base.height;
  c.w = Math.min(c.w, W); c.h = Math.min(c.h, H);
  c.x = Math.min(Math.max(0, c.x), W - c.w); c.y = Math.min(Math.max(0, c.y), H - c.h);
}

function _edCropRender() {
  const el = document.getElementById('ed-crop'), cv = document.getElementById('ed-canvas');
  if (!el || !cv || !_ed.crop) return;
  const c = _ed.crop, e = _ed.esc;
  el.style.left = `${cv.offsetLeft + c.x * e}px`; el.style.top = `${cv.offsetTop + c.y * e}px`;
  el.style.width = `${c.w * e}px`; el.style.height = `${c.h * e}px`;
}

function _edCropDown(e) {
  e.stopPropagation();
  const canto = e.target.dataset.c;
  const ini = { mx: e.clientX, my: e.clientY, ...(_ed.crop) };
  const min = 40 / _ed.esc;
  const mover = ev => {
    const dx = (ev.clientX - ini.mx) / _ed.esc, dy = (ev.clientY - ini.my) / _ed.esc;
    const c = _ed.crop;
    if (canto === undefined) { c.x = ini.x + dx; c.y = ini.y + dy; }
    else {
      let x1 = ini.x, y1 = ini.y, x2 = ini.x + ini.w, y2 = ini.y + ini.h;
      if (canto === '0' || canto === '3') x1 += dx; else x2 += dx;
      if (canto === '0' || canto === '1') y1 += dy; else y2 += dy;
      x1 = Math.max(0, x1); y1 = Math.max(0, y1);
      x2 = Math.min(_ed.base.width, x2); y2 = Math.min(_ed.base.height, y2);
      let w = Math.max(min, x2 - x1), h = Math.max(min, y2 - y1);
      if (_ed.cropProp) h = w / _ed.cropProp;
      c.w = w; c.h = h;
      c.x = (canto === '0' || canto === '3') ? x2 - w : x1;
      c.y = (canto === '0' || canto === '1') ? y2 - h : y1;
    }
    _edCropLimitar(); _edCropRender();
  };
  const soltar = () => { window.removeEventListener('pointermove', mover); window.removeEventListener('pointerup', soltar); };
  window.addEventListener('pointermove', mover);
  window.addEventListener('pointerup', soltar);
}

function _edCropFechar() {
  _ed.crop = null;
  document.getElementById('ed-barra-main').style.display = '';
  document.getElementById('ed-barra-crop').style.display = 'none';
  document.getElementById('ed-crop').style.display = 'none';
}
function _edCropCancelar() { _edCropFechar(); }

function _edCropAplicar() {
  const c = _ed.crop;
  _edSalvarEstado();
  const src = _edAchatar();
  const out = document.createElement('canvas');
  out.width = Math.round(c.w); out.height = Math.round(c.h);
  out.getContext('2d').drawImage(src, c.x, c.y, c.w, c.h, 0, 0, out.width, out.height);
  _ed.base = out; _ed.objs = [];
  _edCropFechar();
  _edAjustarTela();
}

// ── Concluir / cancelar ──────────────────────────────────────────

function _edFechar() {
  window.removeEventListener('resize', _edAjustarTela);
  document.getElementById('ed-wrap')?.remove();
}

function _edCancelar() {
  if ((_ed.objs.length || _ed.pilha.length) && !confirm('Descartar as marcações?')) return;
  _edFechar();
  _ed.opcoes.onCancelar?.();
}

async function _edConcluir() {
  const final = _edAchatar();
  const max = _ed.opcoes.maxLado || 2560;
  const e = Math.min(1, max / Math.max(final.width, final.height));
  let out = final;
  if (e < 1) {
    out = document.createElement('canvas');
    out.width = Math.round(final.width * e); out.height = Math.round(final.height * e);
    out.getContext('2d').drawImage(final, 0, 0, out.width, out.height);
  }
  _edFechar();
  await _ed.opcoes.onConcluir?.(out);
}

// ── Utilitários de imagem (usados por fotos e scanner) ───────────

function canvasParaBlob(canvas, qualidade = 0.85) {
  return new Promise(ok => canvas.toBlob(ok, 'image/jpeg', qualidade));
}

async function blobParaBase64(blob) {
  const url = await new Promise((ok, erro) => {
    const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = erro; r.readAsDataURL(blob);
  });
  return String(url).split(',')[1];
}

// Reduz imagem (Blob/File) para no máximo `max` px e devolve canvas
async function reduzirImagem(blob, max = 2560) {
  const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(blob));
  const e = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * e); c.height = Math.round(bmp.height * e);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}
