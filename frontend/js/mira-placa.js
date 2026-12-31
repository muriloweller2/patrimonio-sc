// patrimonio-sc — Contorno da plaqueta na mira da câmera
// Acha o retângulo da plaqueta pelas bordas (serve para placa clara ou escura, reta ou inclinada)
// e desenha o contorno dentro da mira: amarelo procurando, verde quando o número foi lido.

const _MP_LARG = 480; // largura da imagem analisada
const _MP_EMENDA = 2; // px que emendam letras e barras vizinhas

// Devolve os 4 cantos da plaqueta em px da `fonte`, ou null. `antes` = cantos do quadro anterior;
// `numero` = onde o leitor achou uma fileira de 6 dígitos (aceita placa quase da cor do fundo)
function mpDetectar(fonte, r, antes, numero) {
  const W = _MP_LARG, H = Math.round(r.h * W / r.w), esc = W / r.w;
  const c = mpDetectar._c || (mpDetectar._c = document.createElement('canvas'));
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.filter = 'blur(1px)';
  ctx.drawImage(fonte, r.x, r.y, r.w, r.h, 0, 0, W, H);
  ctx.filter = 'none';
  const g = _lnCinza(c), N = W * H, borda = new Uint8Array(N), hist = new Uint32Array(256);
  for (let y = 4; y < H - 4; y++) for (let x = 4; x < W - 4; x++) { // a beirada fica de fora: o desfoque a escurece
    const p = y * W + x, v = Math.max(Math.abs(g[p + 1] - g[p - 1]), Math.abs(g[p + W] - g[p - W]));
    borda[p] = v; hist[v]++;
  }
  let meio = 0; for (let s = 0; s < N / 2 && meio < 255; meio++) s += hist[meio]; // chiado da imagem

  let melhor = null;
  const fila = new Int32Array(N);
  const num = numero && { x: (numero.cx - r.x) * esc, y: (numero.cy - r.y) * esc, larg: numero.larg * esc };
  const avaliar = (mapa, silhueta, emenda = 0) => { // emenda > 0: só o que estiver em volta do número
    const lab = new Int32Array(N), lista = [];
    let id = 0;
    for (let s = W + 1; s < N - W - 1; s++) {
      if (lab[s] || !mapa[s]) continue;
      id++;
      let ini = 0, fim = 0, x0 = W, x1 = 0, y0 = H, y1 = 0;
      fila[fim++] = s; lab[s] = id;
      while (ini < fim) {
        const p = fila[ini++], x = p % W, y = (p / W) | 0;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && !lab[p - 1] && mapa[p - 1]) { lab[p - 1] = id; fila[fim++] = p - 1; }
        if (x < W - 1 && !lab[p + 1] && mapa[p + 1]) { lab[p + 1] = id; fila[fim++] = p + 1; }
        if (y > 0 && !lab[p - W] && mapa[p - W]) { lab[p - W] = id; fila[fim++] = p - W; }
        if (y < H - 1 && !lab[p + W] && mapa[p + W]) { lab[p + W] = id; fila[fim++] = p + W; }
      }
      // pequena demais, ou encosta na beirada (é o fundo)
      if (fim < 150 || Math.max(x1 - x0, y1 - y0) < 28 || x0 <= 1 || y0 <= 1 || x1 >= W - 2 || y1 >= H - 2) continue;
      // o número achado ajuda, mas pode ser engano (veio da madeira, por exemplo)
      const maior = Math.max(x1 - x0, y1 - y0);
      const temNumero = !!num && num.x > x0 && num.x < x1 && num.y > y0 && num.y < y1;
      if (num && maior < num.larg * 1.2) continue; // pedaço do código de barras
      if (num && silhueta && !temNumero) continue; // palavra solta de um texto
      if (emenda && (!temNumero || maior > num.larg * 4.5)) continue;
      const q = _mpRetangulo(fila, fim, lab, id, W, H, silhueta, emenda);
      if (!q) continue;
      if (num && !temNumero) q.nota -= 0.8;
      q.silhueta = silhueta;
      if (antes) { // continua na mesma plaqueta em vez de pular para outra coisa
        const cx = q.cantos.reduce((a, p) => a + p.x, 0) / 4, cy = q.cantos.reduce((a, p) => a + p.y, 0) / 4;
        const ax = antes.reduce((a, p) => a + p.x, 0) / 4, ay = antes.reduce((a, p) => a + p.y, 0) / 4;
        if (Math.hypot(cx - (ax - r.x) * esc, cy - (ay - r.y) * esc) < 30) q.nota += 0.4;
      }
      lista.push(q);
    }
    if (silhueta && !emenda && lista.length >= 3) return; // várias iguais: são palavras de um texto
    for (const q of lista) {
      // entre silhuetas em volta do mesmo número, a maior: a menor deixou o logotipo de fora
      const emVolta = emenda && melhor?.silhueta && _mpArea(q.cantos) > _mpArea(melhor.cantos) * 1.15;
      if (!melhor || emVolta || q.nota > melhor.nota) melhor = emVolta ? { ...q, nota: Math.max(q.nota, melhor.nota) } : q;
    }
  };
  const mapa = new Uint8Array(N);
  for (const extra of [3, 9, 20]) {
    const lim = meio * 1.8 + extra;
    // 1) a parte lisa da placa, cercada pela borda dela
    for (let p = 0; p < N; p++) mapa[p] = borda[p] < lim ? 1 : 0;
    avaliar(mapa, false);
    // 2) a silhueta: borda, letras e barras emendadas (placa miúda)
    _mpEmendar(borda, lim, mapa, W, H, _MP_EMENDA);
    avaliar(mapa, true);
    // 3) placa quase da cor do fundo: tudo que está impresso em volta do número
    if (num && (!melhor || melhor.silhueta || melhor.nota < 1.8)) {
      const D = Math.max(2, Math.min(14, Math.round(num.larg * 0.14)));
      _mpEmendar(borda, lim, mapa, W, H, D);
      avaliar(mapa, true, D);
    }
  }
  return melhor && melhor.cantos.map(p => ({ x: r.x + p.x / esc, y: r.y + p.y / esc }));
}

const _mpArea = q => Math.abs(q.reduce((a, p, i) => { const z = q[(i + 1) % 4]; return a + p.x * z.y - z.x * p.y; }, 0)) / 2;

// Junta o que é borda e está a até 2×D px
function _mpEmendar(borda, lim, mapa, W, H, D) {
  const N = W * H, linha = new Uint8Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (borda[y * W + x] >= lim) linha.fill(1, y * W + Math.max(0, x - D), y * W + Math.min(W, x + D + 1));
  }
  for (let x = 0; x < W; x++) { // na vertical, contando quantos passos faltam desde a última borda
    let falta = 0;
    for (let y = 0; y < H; y++) { falta = linha[y * W + x] ? D + 1 : falta - 1; mapa[y * W + x] = falta > 0 ? 1 : 0; }
    falta = 0;
    for (let y = H - 1; y >= 0; y--) { falta = linha[y * W + x] ? D + 1 : falta - 1; if (falta > 0) mapa[y * W + x] = 1; }
  }
}

// A mancha tem formato de plaqueta? Retângulo de proporção parecida com 45×20 mm e com algo impresso dentro
function _mpRetangulo(fila, n, lab, id, W, H, silhueta, emenda) {
  const bx = [], by = [];
  for (let i = 0; i < n; i++) {
    const p = fila[i];
    if (lab[p - 1] !== id || lab[p + 1] !== id || lab[p - W] !== id || lab[p + W] !== id) { bx.push(p % W); by.push((p / W) | 0); }
  }
  // menor retângulo que cobre a mancha, em qualquer inclinação
  let m = null;
  const medir = gr => {
    const a = gr * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (let i = 0; i < bx.length; i++) {
      const u = bx[i] * cs + by[i] * sn, v = by[i] * cs - bx[i] * sn;
      if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!m || area < m.area) m = { area, gr, cs, sn, u0, u1, v0, v1 };
  };
  for (let gr = -45; gr < 45; gr += 6) medir(gr);
  const b = m.gr; for (const d of [-4, -2, 2, 4]) medir(b + d);
  const lu = m.u1 - m.u0, lv = m.v1 - m.v0, prop = Math.max(lu, lv) / Math.max(1, Math.min(lu, lv));
  if (prop < 1.45 || prop > 3.6 || Math.min(lu, lv) < (silhueta ? 16 : 10)) return null;
  if (emenda) { // sem borda visível, vale o retângulo em volta do que está impresso
    const f = -emenda + 1, u0 = m.u0 - f, u1 = m.u1 + f, v0 = m.v0 - f, v1 = m.v1 + f;
    if (n / m.area < 0.45) return null;
    return { cantos: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => ({ x: u * m.cs - v * m.sn, y: u * m.sn + v * m.cs })), nota: 1.2 - Math.abs(Math.log(prop / 2.25)) };
  }

  // cantos de verdade (a placa vista de lado não é um retângulo perfeito)
  const alvo = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) => {
    let best = -1e9, k = 0;
    for (let i = 0; i < bx.length; i++) {
      const u = bx[i] * m.cs + by[i] * m.sn, v = by[i] * m.cs - bx[i] * m.sn;
      const s = su * (u - (m.u0 + m.u1) / 2) / lu + sv * (v - (m.v0 + m.v1) / 2) / lv;
      if (s > best) { best = s; k = i; }
    }
    return { x: bx[k], y: by[k], best };
  });
  if (alvo.some(p => p.best < 0.72)) return null; // falta canto: redondo, rasgado demais ou outra forma

  const lado4 = alvo.map((p, i) => Math.hypot(p.x - alvo[(i + 1) % 4].x, p.y - alvo[(i + 1) % 4].y));
  if (Math.min(lado4[0], lado4[2]) < 0.65 * Math.max(lado4[0], lado4[2]) || Math.min(lado4[1], lado4[3]) < 0.65 * Math.max(lado4[1], lado4[3])) return null;

  // a mancha acompanha os quatro lados?
  let cobre = 0, total = 0;
  const mx = alvo.reduce((a, p) => a + p.x, 0) / 4, my = alvo.reduce((a, p) => a + p.y, 0) / 4;
  for (let l = 0; l < 4; l++) {
    const a = alvo[l], z = alvo[(l + 1) % 4];
    let lado = 0;
    for (let i = 1; i < 20; i++) {
      const x = a.x + (z.x - a.x) * i / 20, y = a.y + (z.y - a.y) * i / 20, d = Math.hypot(mx - x, my - y) || 1;
      for (let k = 0; k <= 4; k++) {
        if (lab[Math.round(y + (my - y) / d * k) * W + Math.round(x + (mx - x) / d * k)] === id) { lado++; break; }
      }
    }
    if (lado < (silhueta ? 15 : 11)) return null;
    cobre += lado; total += 19;
  }
  cobre /= total;
  if (cobre < (silhueta ? 0.92 : 0.8)) return null;

  // o que não é mancha lá dentro são letras, barras e logotipo
  const area = _mpArea(alvo);
  const impresso = silhueta ? 0.3 : 1 - n / area;
  if (silhueta ? n / area < 0.5 : impresso < 0.12 || impresso > 0.85) return null;
  const ajuste = silhueta ? -_MP_EMENDA : 2;
  const cantos = alvo.map(p => { const d = Math.hypot(p.x - mx, p.y - my) || 1; return { x: p.x + (p.x - mx) / d * ajuste, y: p.y + (p.y - my) / d * ajuste }; });
  return { cantos, nota: (silhueta ? -0.3 : 0) + cobre * 2 - Math.abs(Math.log(prop / 2.25)) * 1.2 + Math.min(impresso, 0.5) + Math.min(0.5, area / (W * H)) };
}

// ── Desenho ──────────────────────────────────────────────────────

const _mp = { alvo: null, tela: null, visto: 0, ultima: 0, desde: 0, verde: false };

function mpIniciar() {
  Object.assign(_mp, { alvo: null, tela: null, visto: 0, ultima: 0, desde: 0, verde: false });
  const cv = document.getElementById('cam-contorno');
  if (cv) requestAnimationFrame(() => _mpQuadro(cv));
}

function _mpQuadro(cv) {
  if (!_cam.ativa || !cv.isConnected) return;
  const vid = document.getElementById('cam-vid'), agora = Date.now();
  if (vid?.readyState >= 2 && vid.videoWidth && !_cam.congelada) {
    const area = _camAreaMoldura(vid);
    if (!_cam.confirmandoOCR && agora - _mp.ultima > 110) {
      _mpProcurar(vid, area);
      // celular lento: espera mais entre as buscas, para não atrapalhar a leitura
      const custo = Date.now() - agora;
      _mp.ultima = Date.now() + Math.min(500, custo * 4);
    }
    _mpDesenhar(cv, vid);
  } else cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
  requestAnimationFrame(() => _mpQuadro(cv));
}

function _mpProcurar(vid, area) {
  const agora = Date.now();
  let q = null;
  // olha um pouco além da mira: de perto, a borda da plaqueta passa dela
  // e alterna com o miolo ampliado, para a plaqueta distante
  if (!_mp.alvo) _mp.miolo = !_mp.miolo;
  const num = _cam.alvo && agora - _cam.alvo.quando < 1500 ? _cam.alvo : null;
  const olhar = f => mpDetectar(vid, _camAmpliar(area, f, vid.videoWidth, vid.videoHeight), _mp.alvo, num);
  try { q = olhar(_mp.miolo ? 0.6 : 1.4); } catch {}
  if (!q && _mp.alvo) _mp.miolo = !_mp.miolo; // perdeu: tenta na outra escala da próxima vez
  if (q) {
    const cx = q.reduce((a, p) => a + p.x, 0) / 4, cy = q.reduce((a, p) => a + p.y, 0) / 4;
    if (cx < area.x || cx > area.x + area.w || cy < area.y || cy > area.y + area.h) q = null; // fora da mira
  }
  if (q) {
    if (!_mp.desde) _mp.desde = agora;
    _mp.visto = agora; _mp.alvo = q;
  } else if (agora - _mp.visto > 500) { _mp.alvo = null; _mp.tela = null; _mp.desde = 0; }
  const achou = !!_mp.alvo && agora - _mp.desde > 150;
  if (achou !== _mp.avisou && !Object.keys(_cam.leituras).length) {
    const t = document.getElementById('cam-txt')?.textContent;
    if (achou && t === 'Aponte para a plaqueta') _camSetTxt('Plaqueta encontrada, lendo...');
    if (!achou && t === 'Plaqueta encontrada, lendo...') _camSetTxt('Aponte para a plaqueta');
  }
  _mp.avisou = achou;
}

function _mpDesenhar(cv, vid) {
  const rc = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(rc.width * dpr), h = Math.round(rc.height * dpr);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  if (!_mp.alvo || Date.now() - _mp.desde < 150) return; // um quadro só pode ser engano
  const rv = vid.getBoundingClientRect(), e = Math.max(rv.width / vid.videoWidth, rv.height / vid.videoHeight);
  const ox = rv.left + (rv.width - vid.videoWidth * e) / 2 - rc.left, oy = rv.top + (rv.height - vid.videoHeight * e) / 2 - rc.top;
  const f = 5 * dpr; // sempre dentro da mira
  const quer = _mpOrdenar(_mp.alvo).map(p => ({
    x: Math.min(w - f, Math.max(f, (ox + p.x * e) * dpr)), y: Math.min(h - f, Math.max(f, (oy + p.y * e) * dpr)) }));
  // desliza até a posição nova em vez de pular
  _mp.tela = _mp.tela ? _mp.tela.map((p, i) => ({ x: p.x + (quer[i].x - p.x) * 0.3, y: p.y + (quer[i].y - p.y) * 0.3 })) : quer;
  const verde = _cam.confirmandoOCR || Object.keys(_cam.leituras).length > 0;
  const pulso = verde ? 1 : 0.72 + 0.28 * Math.sin(Date.now() / 160);
  ctx.beginPath();
  _mp.tela.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.fillStyle = verde ? 'rgba(67,160,71,.25)' : `rgba(253,216,53,${0.2 * pulso})`; ctx.fill();
  ctx.lineWidth = 3.5 * dpr; ctx.strokeStyle = verde ? '#43a047' : `rgba(253,216,53,${pulso})`; ctx.stroke();
}

// Mesma ordem de cantos em todos os quadros (senão o contorno gira ao deslizar)
function _mpOrdenar(q) {
  const cx = q.reduce((a, p) => a + p.x, 0) / 4, cy = q.reduce((a, p) => a + p.y, 0) / 4;
  const o = [...q].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  if (!_mp.tela || !_mp.ordem) return (_mp.ordem = o);
  let melhor = o, custo = Infinity;
  for (let k = 0; k < 4; k++) {
    const t = o.map((_, i) => o[(i + k) % 4]);
    const d = t.reduce((a, p, i) => a + Math.hypot(p.x - _mp.ordem[i].x, p.y - _mp.ordem[i].y), 0);
    if (d < custo) { custo = d; melhor = t; }
  }
  return (_mp.ordem = melhor);
}
