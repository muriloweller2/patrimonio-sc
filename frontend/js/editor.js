// patrimonio-sc — Editor de marcações em imagem (5.11)
// As marcações são OBJETOS editáveis (não são "queimadas" na imagem até o fim).
// Concluir devolve: canvas final + estado { w, h, ops, objs } para reabrir e continuar editando.
// A imagem original nunca é alterada.

const _ed = {
  orig: null, base: null, ops: [], objs: [], pilha: [],
  ferr: 'retangulo', cor: '#e53935', espN: 2, // espessura: 1 fino, 2 médio, 3 grosso
  marcaTexto: false, opcoes: {}, esc: 1,
  zoom: 1, panX: 0, panY: 0, ptrs: new Map(), pinca: null,
  sel: null, acao: null, novo: null, crop: null, cropProp: 0, textoEditando: null,
};
const _ED_CORES = ['#e53935', '#fdd835', '#43a047', '#1e88e5', '#ffffff', '#000000'];
const _ED_MAX = 3200;
const _ED_ESP = { 1: 1, 2: 2.5, 3: 5 };      // multiplicador do traço
const _ED_FONTE = { 1: 0.028, 2: 0.045, 3: 0.075 }; // fração da largura

// fonte: Blob | URL | canvas | ImageBitmap
// opcoes: { titulo, marcaTexto, estado, maxLado, onConcluir(canvas, estado), onCancelar() }
async function abrirEditorImagem(fonte, opcoes = {}) {
  Object.assign(_ed, {
    opcoes, objs: [], ops: [], pilha: [], crop: null, sel: null, acao: null, novo: null,
    zoom: 1, panX: 0, panY: 0, ptrs: new Map(), pinca: null,
  });
  _ed.marcaTexto = !!opcoes.marcaTexto;
  _ed.ferr = _ed.marcaTexto ? 'marca' : 'retangulo';
  _ed.orig = await _edCarregar(fonte);
  if (opcoes.estado) {
    const e = _edEscalarEstado(opcoes.estado, _ed.orig.width / (opcoes.estado.w || _ed.orig.width));
    _ed.ops = e.ops; _ed.objs = e.objs;
  }
  _ed.base = _edAplicarOps(_ed.orig, _ed.ops);
  _edCriarUI();
  _edAjustarTela();
  if (opcoes.iniciarRecorte) _edCropIniciar(0);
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

// ── Operações de recorte/rotação (aplicadas sobre a original) ────

function _edAplicarOps(orig, ops) {
  let c = orig;
  for (const op of ops) {
    const n = document.createElement('canvas');
    if (op.t === 'rot') {
      n.width = c.height; n.height = c.width;
      const ctx = n.getContext('2d');
      ctx.translate(n.width, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(c, 0, 0);
    } else if (op.t === 'crop') {
      n.width = Math.max(1, Math.round(op.w)); n.height = Math.max(1, Math.round(op.h));
      n.getContext('2d').drawImage(c, op.x, op.y, op.w, op.h, 0, 0, n.width, n.height);
    }
    c = n;
  }
  return c;
}

function _edEscalarEstado(est, f) {
  const ops = JSON.parse(JSON.stringify(est.ops || []));
  const objs = JSON.parse(JSON.stringify(est.objs || []));
  if (Math.abs(f - 1) > 0.001) {
    ops.forEach(o => { if (o.t === 'crop') { o.x *= f; o.y *= f; o.w *= f; o.h *= f; } });
    objs.forEach(o => { o.x1 *= f; o.y1 *= f; o.x2 *= f; o.y2 *= f; if (o.tam) o.tam *= f; if (o.esp) o.esp *= f; });
  }
  return { ops, objs };
}

// Desenha um estado salvo sobre uma imagem, sem abrir o editor (usado pelo scanner)
function aplicarEstadoEdicao(fonteCanvas, estado) {
  if (!estado) return fonteCanvas;
  const f = fonteCanvas.width / (estado.w || fonteCanvas.width);
  const e = _edEscalarEstado(estado, f);
  const base = _edAplicarOps(fonteCanvas, e.ops);
  const c = document.createElement('canvas');
  c.width = base.width; c.height = base.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(base, 0, 0);
  for (const o of e.objs) _edDesenharObj(ctx, o);
  return c;
}

// ── Interface ────────────────────────────────────────────────────

function _edCriarUI() {
  document.getElementById('ed-wrap')?.remove();
  const ferrs = [
    ...(_ed.marcaTexto ? [['marca', '🖍️', 'Marca-texto']] : []),
    ['retangulo', '▭', 'Retângulo'], ['circulo', '◯', 'Círculo'], ['seta', '↗', 'Seta'],
    ['linha', '╱', 'Linha'], ['texto', 'T', 'Texto'], ['mover', '✋', 'Selecionar / mover'],
  ];
  const wrap = document.createElement('div');
  wrap.id = 'ed-wrap';
  wrap.className = 'editor-view';
  wrap.innerHTML = `
    <div class="editor-topo">
      <button class="editor-btn" onclick="_edCancelar()">✕</button>
      <span style="flex:1;text-align:center;font-weight:600;font-size:calc(14px * var(--ft, 1));overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHTML(_ed.opcoes.titulo || 'Editar imagem')}</span>
      <button class="editor-btn" onclick="_edZoomBotao(1/1.5)" title="Afastar">－</button>
      <button class="editor-btn" onclick="_edZoomBotao(0)" title="Ajustar à tela">⤢</button>
      <button class="editor-btn" onclick="_edZoomBotao(1.5)" title="Aproximar">＋</button>
      <button class="editor-btn" onclick="_edDesfazer()" title="Desfazer">↶</button>
      <button class="editor-btn editor-btn-ok" onclick="_edConcluir()">Concluir</button>
    </div>
    <div class="editor-area" id="ed-area">
      <canvas id="ed-canvas"></canvas>
      <div id="ed-crop" class="editor-crop" style="display:none">
        <div class="editor-crop-grade"></div>
        ${['0', '1', '2', '3', 'n', 'e', 's', 'w'].map(c => `<div class="editor-crop-canto" data-c="${c}"></div>`).join('')}
      </div>
    </div>
    <div class="editor-barra" id="ed-barra-crop" style="display:none">
      ${[['Livre', 0], ['1:1', 1], ['4:3', 4 / 3], ['3:4', 3 / 4]].map(([n, p]) =>
        `<button class="editor-chip" data-p="${p}" onclick="_edCropProp(${p})">${n}</button>`).join('')}
      <button class="editor-chip" onclick="_edCropFechar()">Cancelar</button>
      <button class="editor-chip editor-btn-ok" onclick="_edCropAplicar()">✓ Recortar</button>
    </div>
    <div id="ed-barra-sel" class="editor-barra" style="display:none;background:rgba(0,229,255,.12)">
      <span style="font-size:calc(13px * var(--ft, 1));opacity:.85">Selecionado:</span>
      <button class="editor-chip" id="ed-btn-txt" onclick="_edEditarTextoSel()">✎ Editar texto</button>
      <button class="editor-chip" onclick="_edDuplicarSel()">⧉ Duplicar</button>
      <button class="editor-chip" style="background:#d9483b;border-color:#d9483b" onclick="_edApagarSel()">🗑 Apagar</button>
      <button class="editor-chip" onclick="_edSelecionar(null)">✓ Pronto</button>
    </div>
    <div id="ed-barra-main">
      <div class="editor-barra">
        ${ferrs.map(([f, i, t]) => `<button class="editor-ferr" data-f="${f}" title="${t}" onclick="_edFerr('${f}')">${i}</button>`).join('')}
        <button class="editor-ferr" title="Recortar" onclick="_edCropIniciar()">⛶</button>
        <button class="editor-ferr" title="Girar 90°" onclick="_edGirar()">⟳</button>
      </div>
      <div class="editor-barra">
        ${_ED_CORES.map(c => `<button class="editor-cor" data-cor="${c}" style="background:${c}" onclick="_edCor('${c}')"></button>`).join('')}
        <span style="width:8px"></span>
        ${[[1, 'Fino'], [2, 'Médio'], [3, 'Grosso']].map(([n, t]) =>
          `<button class="editor-esp" data-esp="${n}" onclick="_edEsp(${n})" title="${t}"><span style="height:${n === 1 ? 2 : n === 2 ? 5 : 9}px"></span>${t}</button>`).join('')}
      </div>
      <div id="ed-dica" class="editor-dica">Toque numa marcação para ajustar · bolinhas mudam o tamanho · dois dedos: zoom</div>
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
  const area = document.getElementById('ed-area');
  if (!area || !_ed.base) return;
  const r = area.getBoundingClientRect();
  _ed.esc = Math.min(r.width / _ed.base.width, r.height / _ed.base.height);
  _edAplicarVista();
}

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
  const q = s => document.querySelectorAll(`#ed-wrap ${s}`);
  q('.editor-ferr[data-f]').forEach(b => b.classList.toggle('ativo', b.dataset.f === _ed.ferr));
  q('.editor-cor').forEach(b => b.classList.toggle('ativo', b.dataset.cor === _ed.cor));
  q('.editor-esp').forEach(b => b.classList.toggle('ativo', +b.dataset.esp === _ed.espN));
  const barraSel = document.getElementById('ed-barra-sel');
  if (barraSel) barraSel.style.display = _ed.sel ? 'flex' : 'none';
  const bt = document.getElementById('ed-btn-txt');
  if (bt) bt.style.display = _ed.sel?.t === 'texto' ? '' : 'none';
}

function _edFerr(f) { _ed.ferr = f; if (f !== 'mover') _edSelecionar(null); _edAtualizarBotoes(); }

function _edCor(c) {
  _ed.cor = c;
  if (_ed.sel) { _edSalvarEstado(); _ed.sel.cor = c; }
  _edAtualizarBotoes(); _edDesenhar();
}

function _edEsp(n) {
  _ed.espN = n;
  if (_ed.sel) {
    _edSalvarEstado();
    if (_ed.sel.t === 'texto') _edRedimTexto(_ed.sel, _edTamFonte(n));
    else if (_ed.sel.t !== 'marca') { _ed.sel.esp = _edTraco(n); _ed.sel.espN = n; }
  }
  _edAtualizarBotoes(); _edDesenhar();
}

function _edTraco(n) { return Math.max(2, _ED_ESP[n] * _ed.base.width / 450); }
function _edTamFonte(n) { return Math.max(14, _ED_FONTE[n] * _ed.base.width); }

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
  if (_ed.sel && _ed.objs.includes(_ed.sel)) _edDesenharSelecao(ctx, _ed.sel);
}

function _edDesenharObj(ctx, o) {
  ctx.save();
  ctx.strokeStyle = o.cor; ctx.fillStyle = o.cor;
  ctx.lineWidth = o.esp || 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const x = Math.min(o.x1, o.x2), y = Math.min(o.y1, o.y2);
  const w = Math.abs(o.x2 - o.x1), h = Math.abs(o.y2 - o.y1);
  switch (o.t) {
    case 'retangulo': ctx.strokeRect(x, y, w, h); break;
    case 'circulo':
      ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w / 2 || 1, h / 2 || 1, 0, 0, Math.PI * 2); ctx.stroke(); break;
    case 'linha':
      ctx.beginPath(); ctx.moveTo(o.x1, o.y1); ctx.lineTo(o.x2, o.y2); ctx.stroke(); break;
    case 'seta': {
      const ang = Math.atan2(o.y2 - o.y1, o.x2 - o.x1), cab = Math.max(o.esp * 4, 18);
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

function _edLarguraTexto(o) {
  const ctx = _edLarguraTexto._c || (_edLarguraTexto._c = document.createElement('canvas').getContext('2d'));
  ctx.font = `bold ${o.tam}px Inter, Arial, sans-serif`;
  return ctx.measureText(o.txt).width;
}

// Mantém x2,y2 do texto = canto inferior direito (para as alças)
function _edAtualizarCaixaTexto(o) { o.x2 = o.x1 + _edLarguraTexto(o); o.y2 = o.y1 + o.tam * 1.15; }

function _edRedimTexto(o, tam) { o.tam = Math.max(10, tam); _edAtualizarCaixaTexto(o); }

function _edCaixa(o) {
  const m = o.t === 'texto' ? 0 : (o.esp || 2) / 2;
  return { x: Math.min(o.x1, o.x2) - m, y: Math.min(o.y1, o.y2) - m, w: Math.abs(o.x2 - o.x1) + 2 * m, h: Math.abs(o.y2 - o.y1) + 2 * m };
}

// Alças: linha/seta = 2 pontas; texto = 4 cantos; formas = 4 cantos + 4 lados
function _edAlcas(o) {
  if (o.t === 'linha' || o.t === 'seta') return [{ id: 'p1', x: o.x1, y: o.y1 }, { id: 'p2', x: o.x2, y: o.y2 }];
  const x1 = Math.min(o.x1, o.x2), x2 = Math.max(o.x1, o.x2), y1 = Math.min(o.y1, o.y2), y2 = Math.max(o.y1, o.y2);
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const cantos = [{ id: 'nw', x: x1, y: y1 }, { id: 'ne', x: x2, y: y1 }, { id: 'se', x: x2, y: y2 }, { id: 'sw', x: x1, y: y2 }];
  if (o.t === 'texto') return cantos;
  return [...cantos, { id: 'n', x: mx, y: y1 }, { id: 'e', x: x2, y: my }, { id: 's', x: mx, y: y2 }, { id: 'w', x: x1, y: my }];
}

function _edRaioAlca() { return 14 / (_ed.esc * _ed.zoom); } // ~14 px na tela

function _edDesenharSelecao(ctx, o) {
  const u = 1 / (_ed.esc * _ed.zoom); // 1 px de tela
  ctx.save();
  if (o.t !== 'linha' && o.t !== 'seta') {
    const b = _edCaixa(o);
    ctx.setLineDash([8 * u, 5 * u]); ctx.lineWidth = 2 * u; ctx.strokeStyle = '#00e5ff';
    ctx.strokeRect(b.x, b.y, b.w, b.h); ctx.setLineDash([]);
  }
  for (const a of _edAlcas(o)) {
    ctx.beginPath(); ctx.arc(a.x, a.y, 9 * u, 0, Math.PI * 2);
    ctx.fillStyle = '#fff'; ctx.fill();
    ctx.lineWidth = 3 * u; ctx.strokeStyle = '#0091ea'; ctx.stroke();
  }
  ctx.restore();
}

// ── Toque ────────────────────────────────────────────────────────

function _edPonto(e) {
  const r = document.getElementById('ed-canvas').getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * _ed.base.width, y: (e.clientY - r.top) / r.height * _ed.base.height };
}

function _edPincaDados() {
  const [a, b] = [..._ed.ptrs.values()];
  return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
}

function _edSnapshot() { return { ops: JSON.stringify(_ed.ops), objs: JSON.stringify(_ed.objs) }; }
function _edSalvarEstado() {
  _ed.pilha.push(_edSnapshot());
  if (_ed.pilha.length > 50) _ed.pilha.shift();
}

// objeto sob o ponto (de cima para baixo); linhas usam distância ao segmento
function _edAcharObj(p) {
  const tol = 12 / (_ed.esc * _ed.zoom);
  for (let i = _ed.objs.length - 1; i >= 0; i--) {
    const o = _ed.objs[i];
    if (o.t === 'linha' || o.t === 'seta') {
      if (_edDistSeg(p, o) <= tol + (o.esp || 2) / 2) return o;
    } else if (o.t === 'retangulo' || o.t === 'circulo') {
      // forma vazada: aceita borda e interior (facilita tocar)
      const b = _edCaixa(o);
      if (p.x >= b.x - tol && p.x <= b.x + b.w + tol && p.y >= b.y - tol && p.y <= b.y + b.h + tol) return o;
    } else {
      const b = _edCaixa(o);
      if (p.x >= b.x - tol && p.x <= b.x + b.w + tol && p.y >= b.y - tol && p.y <= b.y + b.h + tol) return o;
    }
  }
  return null;
}

function _edDistSeg(p, o) {
  const dx = o.x2 - o.x1, dy = o.y2 - o.y1, L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - o.x1) * dx + (p.y - o.y1) * dy) / L));
  return Math.hypot(p.x - (o.x1 + t * dx), p.y - (o.y1 + t * dy));
}

function _edSelecionar(o) {
  _ed.sel = o;
  if (o) {
    _ed.cor = o.cor;
    if (o.espN) _ed.espN = o.espN;
  }
  _edAtualizarBotoes(); _edDesenhar();
}

function _edDown(e) {
  if (_ed.crop) return;
  e.currentTarget.setPointerCapture(e.pointerId);
  _ed.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (_ed.ptrs.size === 2) {
    // segundo dedo: cancela a ação e começa zoom/mover
    if (_ed.novo) _ed.novo = null;
    if (_ed.acao?.mudou) _edDesfazer();
    _ed.acao = null;
    const p = _edPincaDados(), ar = document.getElementById('ed-area').getBoundingClientRect();
    _ed.pinca = { ...p, z: _ed.zoom, px: _ed.panX, py: _ed.panY, cx: ar.left + ar.width / 2, cy: ar.top + ar.height / 2 };
    _edDesenhar();
    return;
  }
  if (_ed.ptrs.size > 2 || _ed.pinca) return;
  const p = _edPonto(e);
  const ini = { p, antes: _edSnapshot(), mudou: false, cx: e.clientX, cy: e.clientY };

  // 1) alça do objeto selecionado → redimensionar
  if (_ed.sel) {
    const r = _edRaioAlca() * 1.6;
    const a = _edAlcas(_ed.sel).find(h => Math.hypot(h.x - p.x, h.y - p.y) <= r);
    if (a) { _ed.acao = { ...ini, tipo: 'redim', alca: a.id, o: _ed.sel, orig: { ..._ed.sel } }; return; }
  }
  // 2) toque numa marcação existente → seleciona e move
  const alvo = _edAcharObj(p);
  if (alvo) {
    const jaSel = _ed.sel === alvo; // 2º toque num texto selecionado → editar o texto
    _edSelecionar(alvo);
    _ed.acao = { ...ini, tipo: 'mover', o: alvo, ux: p.x, uy: p.y, jaSel };
    return;
  }
  _edSelecionar(null);
  // 3) área vazia
  if (_ed.ferr === 'mover') { _ed.acao = { ...ini, tipo: 'pan', px: _ed.panX, py: _ed.panY }; return; }
  if (_ed.ferr === 'texto') { _ed.acao = { ...ini, tipo: 'texto' }; return; }
  _ed.novo = { t: _ed.ferr, x1: p.x, y1: p.y, x2: p.x, y2: p.y, cor: _ed.cor,
    esp: _ed.ferr === 'marca' ? 0 : _edTraco(_ed.espN), espN: _ed.espN };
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
  const a = _ed.acao;
  if (a?.tipo === 'pan') {
    _ed.panX = a.px + e.clientX - a.cx; _ed.panY = a.py + e.clientY - a.cy;
    _edAplicarVista(); return;
  }
  if (!_ed.novo && !a) return;
  const p = _edPonto(e);
  if (_ed.novo) { _ed.novo.x2 = p.x; _ed.novo.y2 = p.y; _edDesenhar(); return; }
  if (a.tipo === 'texto') return;
  if (Math.hypot(e.clientX - a.cx, e.clientY - a.cy) < 4 && !a.mudou) return; // tremida do dedo
  if (!a.mudou) { _ed.pilha.push(a.antes); a.mudou = true; }
  if (a.tipo === 'mover') {
    const dx = p.x - a.ux, dy = p.y - a.uy;
    a.o.x1 += dx; a.o.x2 += dx; a.o.y1 += dy; a.o.y2 += dy;
    a.ux = p.x; a.uy = p.y;
  } else if (a.tipo === 'redim') _edRedimensionar(a, p);
  _edDesenhar();
}

function _edRedimensionar(a, p) {
  const o = a.o, O = a.orig;
  if (a.alca === 'p1') { o.x1 = p.x; o.y1 = p.y; return; }
  if (a.alca === 'p2') { o.x2 = p.x; o.y2 = p.y; return; }
  const x1 = Math.min(O.x1, O.x2), x2 = Math.max(O.x1, O.x2), y1 = Math.min(O.y1, O.y2), y2 = Math.max(O.y1, O.y2);
  if (o.t === 'texto') {
    // canto oposto fica fixo; a altura define o tamanho da letra
    const fixoY = a.alca.includes('n') ? y2 : y1, fixoX = a.alca.includes('w') ? x2 : x1;
    const h = Math.max(12, Math.abs(p.y - fixoY));
    _edRedimTexto(o, h / 1.15);
    const w = o.x2 - o.x1;
    o.x1 = a.alca.includes('w') ? fixoX - w : fixoX;
    o.y1 = a.alca.includes('n') ? fixoY - o.tam * 1.15 : fixoY;
    _edAtualizarCaixaTexto(o);
    return;
  }
  let nx1 = x1, nx2 = x2, ny1 = y1, ny2 = y2;
  if (a.alca.includes('w')) nx1 = p.x;
  if (a.alca.includes('e')) nx2 = p.x;
  if (a.alca.includes('n')) ny1 = p.y;
  if (a.alca.includes('s')) ny2 = p.y;
  o.x1 = nx1; o.x2 = nx2; o.y1 = ny1; o.y2 = ny2;
}

function _edUp(e) {
  _ed.ptrs.delete(e.pointerId);
  if (_ed.pinca) { if (_ed.ptrs.size === 0) _ed.pinca = null; return; }
  const a = _ed.acao; _ed.acao = null;
  if (_ed.novo) {
    const n = _ed.novo; _ed.novo = null;
    if (Math.hypot(n.x2 - n.x1, n.y2 - n.y1) > 10 / (_ed.esc * _ed.zoom)) {
      _ed.pilha.push(_edSnapshot()); _ed.objs.push(n);
      _edSelecionar(n); // já fica com as bolinhas para ajustar
    }
  } else if (a?.tipo === 'texto') {
    _edPedirTexto(a.p, null);
  } else if (a?.tipo === 'mover' && !a.mudou && a.o.t === 'texto' && a.jaSel) {
    _edEditarTextoSel();
  }
  if (a?.o) {
    // normaliza retângulos (x1<x2, y1<y2) depois de redimensionar
    const o = a.o;
    if (o.t !== 'linha' && o.t !== 'seta' && o.t !== 'texto') {
      [o.x1, o.x2] = [Math.min(o.x1, o.x2), Math.max(o.x1, o.x2)];
      [o.y1, o.y2] = [Math.min(o.y1, o.y2), Math.max(o.y1, o.y2)];
    }
  }
  _edDesenhar();
}

// ── Texto ────────────────────────────────────────────────────────

function _edPedirTexto(p, objExistente) {
  _ed.textoPos = p; _ed.textoEditando = objExistente;
  document.getElementById('ed-texto-box').style.display = 'block';
  const inp = document.getElementById('ed-texto-inp');
  inp.value = objExistente ? objExistente.txt : '';
  setTimeout(() => { inp.focus(); inp.select(); }, 50);
}
function _edTextoCancelar() { document.getElementById('ed-texto-box').style.display = 'none'; _ed.textoEditando = null; }
function _edTextoOk() {
  const txt = document.getElementById('ed-texto-inp').value.trim();
  const editando = _ed.textoEditando;
  _edTextoCancelar();
  if (editando) {
    _edSalvarEstado();
    if (!txt) { _ed.objs = _ed.objs.filter(o => o !== editando); _edSelecionar(null); return; }
    editando.txt = txt; _edAtualizarCaixaTexto(editando); _edSelecionar(editando); return;
  }
  if (!txt) return;
  _edSalvarEstado();
  const tam = _edTamFonte(_ed.espN), p = _ed.textoPos;
  const o = { t: 'texto', txt, tam, cor: _ed.cor, espN: _ed.espN, x1: p.x, y1: p.y - tam / 2 };
  _edAtualizarCaixaTexto(o);
  _ed.objs.push(o);
  _edSelecionar(o);
}
function _edEditarTextoSel() { if (_ed.sel?.t === 'texto') _edPedirTexto(null, _ed.sel); }

function _edApagarSel() {
  if (!_ed.sel) return;
  _edSalvarEstado();
  _ed.objs = _ed.objs.filter(o => o !== _ed.sel);
  _edSelecionar(null);
}

function _edDuplicarSel() {
  if (!_ed.sel) return;
  _edSalvarEstado();
  const d = 20 / (_ed.esc * _ed.zoom);
  const n = { ...JSON.parse(JSON.stringify(_ed.sel)) };
  n.x1 += d; n.x2 += d; n.y1 += d; n.y2 += d;
  _ed.objs.push(n); _edSelecionar(n);
}

// ── Desfazer, girar, recortar (as marcações acompanham) ──────────

function _edDesfazer() {
  const s = _ed.pilha.pop();
  if (!s) { mostrarToast('Nada para desfazer', 'info'); return; }
  const mudouOps = s.ops !== JSON.stringify(_ed.ops);
  _ed.ops = JSON.parse(s.ops); _ed.objs = JSON.parse(s.objs);
  _ed.sel = null; _edAtualizarBotoes();
  if (mudouOps) { _ed.base = _edAplicarOps(_ed.orig, _ed.ops); _edAjustarTela(); } else _edDesenhar();
}

function _edGirar() {
  _edSelecionar(null); _ed.zoom = 1; _ed.panX = _ed.panY = 0;
  _edSalvarEstado();
  const H = _ed.base.height;
  // rotação 90° horária: (x, y) → (H − y, x)
  for (const o of _ed.objs) {
    if (o.t === 'texto') {
      const nx = H - o.y1 - o.tam * 1.15, ny = o.x1;
      o.x1 = nx; o.y1 = ny; _edAtualizarCaixaTexto(o);
    } else {
      [o.x1, o.y1] = [H - o.y1, o.x1];
      [o.x2, o.y2] = [H - o.y2, o.x2];
      if (o.t !== 'linha' && o.t !== 'seta') {
        [o.x1, o.x2] = [Math.min(o.x1, o.x2), Math.max(o.x1, o.x2)];
        [o.y1, o.y2] = [Math.min(o.y1, o.y2), Math.max(o.y1, o.y2)];
      }
    }
  }
  _ed.ops.push({ t: 'rot' });
  _ed.base = _edAplicarOps(_ed.orig, _ed.ops);
  _edAjustarTela();
}

function _edCropIniciar(margem = 0) {
  _edSelecionar(null); _ed.zoom = 1; _ed.panX = _ed.panY = 0; _edAplicarVista();
  const W = _ed.base.width, H = _ed.base.height;
  _ed.crop = { x: W * margem, y: H * margem, w: W * (1 - 2 * margem), h: H * (1 - 2 * margem) };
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
      // cantos 0..3 (sup-esq, sup-dir, inf-dir, inf-esq) e laterais n/e/s/w
      const esq = '03w'.includes(canto), dir = '12e'.includes(canto);
      const cima = '01n'.includes(canto), baixo = '23s'.includes(canto);
      if (esq) x1 += dx; if (dir) x2 += dx;
      if (cima) y1 += dy; if (baixo) y2 += dy;
      x1 = Math.max(0, x1); y1 = Math.max(0, y1);
      x2 = Math.min(_ed.base.width, x2); y2 = Math.min(_ed.base.height, y2);
      let w = Math.max(min, x2 - x1);
      let h = Math.max(min, y2 - y1);
      if (_ed.cropProp) { if (esq || dir) h = w / _ed.cropProp; else w = h * _ed.cropProp; }
      c.w = w; c.h = h;
      c.x = esq ? x2 - w : x1;
      c.y = cima ? y2 - h : y1;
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

function _edCropAplicar() {
  const c = { x: _ed.crop.x, y: _ed.crop.y, w: _ed.crop.w, h: _ed.crop.h };
  _edSalvarEstado();
  for (const o of _ed.objs) { o.x1 -= c.x; o.x2 -= c.x; o.y1 -= c.y; o.y2 -= c.y; }
  _ed.ops.push({ t: 'crop', ...c });
  _ed.base = _edAplicarOps(_ed.orig, _ed.ops);
  _edCropFechar();
  _edAjustarTela();
}

// ── Concluir / cancelar ──────────────────────────────────────────

function _edFechar() {
  window.removeEventListener('resize', _edAjustarTela);
  document.getElementById('ed-wrap')?.remove();
}

function _edCancelar() {
  if (_ed.pilha.length && !confirm('Descartar as alterações feitas agora?')) return;
  _edFechar();
  _ed.opcoes.onCancelar?.();
}

async function _edConcluir() {
  // recorte ajustado mas sem tocar em "✓ Recortar": aplica assim mesmo
  if (_ed.crop) _edCropAplicar();
  const final = document.createElement('canvas');
  final.width = _ed.base.width; final.height = _ed.base.height;
  const ctx = final.getContext('2d');
  ctx.drawImage(_ed.base, 0, 0);
  for (const o of _ed.objs) _edDesenharObj(ctx, o);
  const max = _ed.opcoes.maxLado || 2560;
  const e = Math.min(1, max / Math.max(final.width, final.height));
  let out = final;
  if (e < 1) {
    out = document.createElement('canvas');
    out.width = Math.round(final.width * e); out.height = Math.round(final.height * e);
    out.getContext('2d').drawImage(final, 0, 0, out.width, out.height);
  }
  const estado = { v: 1, w: _ed.orig.width, h: _ed.orig.height, ops: _ed.ops, objs: _ed.objs };
  const vazio = !_ed.ops.length && !_ed.objs.length;
  _edFechar();
  await _ed.opcoes.onConcluir?.(out, vazio ? null : estado);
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

function base64ParaBlob(b64, tipo) {
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], { type: tipo });
}

// Texto (UTF-8) ↔ base64
function textoParaBase64(t) { return blobParaBase64(new Blob([t], { type: 'application/json' })); }
async function base64ParaTexto(b64) { return base64ParaBlob(b64, 'application/json').text(); }

// Reduz imagem (Blob/File) para no máximo `max` px e devolve canvas
async function reduzirImagem(blob, max = 2560) {
  const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(blob));
  const e = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * e); c.height = Math.round(bmp.height * e);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}
