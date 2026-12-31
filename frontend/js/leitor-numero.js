// patrimonio-sc — Leitor do número impresso na plaqueta
// 1) acha na imagem a fileira de dígitos (tamanho e espaçamento parecidos)
// 2) recorta e endireita só essa fileira  3) lê várias versões e fica com o número mais votado

// ── Tesseract (um pedido por vez) ────────────────────────────────

let _lnWorker = null, _lnFila = Promise.resolve(), _lnModo = null;

async function _lnGetWorker() {
  if (!_lnWorker) {
    _lnWorker = (async () => {
      if (typeof Tesseract === 'undefined') await window._carregarTesseract();
      const w = await Tesseract.createWorker('eng');
      await w.setParameters({ tessedit_char_whitelist: '0123456789' });
      _lnModo = null;
      return w;
    })();
    _lnWorker.catch(() => { _lnWorker = null; }); // sem internet agora: tenta de novo na próxima
  }
  return _lnWorker;
}

// modo '7' = uma linha só; '11' = números espalhados. Devolve [{num, conf}] só com 6 dígitos
function _lnReconhecer(canvas, modo) {
  const p = _lnFila.then(async () => {
    const w = await _lnGetWorker();
    if (_lnModo !== modo) { await w.setParameters({ tessedit_pageseg_mode: modo }); _lnModo = modo; }
    const { data } = await w.recognize(canvas);
    const achados = [];
    for (const l of (data.lines || [])) {
      const palavras = (l.words || []).map(x => ({ t: (x.text || '').replace(/\D/g, ''), c: x.confidence })).filter(x => x.t);
      const inteira = palavras.find(x => x.t.length === 6);
      if (inteira) achados.push({ num: inteira.t, conf: inteira.c });
      else if (palavras.map(x => x.t).join('').length === 6) // dígitos separados por espaço
        achados.push({ num: palavras.map(x => x.t).join(''), conf: Math.min(...palavras.map(x => x.c)) * 0.9 });
    }
    return achados;
  });
  _lnFila = p.catch(() => {});
  return p;
}

// ── Imagem ───────────────────────────────────────────────────────

// Recorta a região r da fonte, girada (0/90), com o maior lado perto de `lado` px
function _lnCanvas(fonte, r, graus, lado) {
  const esc = Math.min(3, lado / Math.max(r.w, r.h));
  const w = Math.max(1, Math.round(r.w * esc)), h = Math.max(1, Math.round(r.h * esc));
  const c = document.createElement('canvas');
  const vira = graus % 180 !== 0;
  c.width = vira ? h : w; c.height = vira ? w : h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate(graus * Math.PI / 180);
  ctx.drawImage(fonte, r.x, r.y, r.w, r.h, -w / 2, -h / 2, w, h);
  return c;
}

function _lnCinza(c) {
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;
  const g = new Uint8Array(c.width * c.height);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  return g;
}

// Marca o que é mais escuro que a vizinhança (aguenta sombra e reflexo). raio = tamanho da vizinhança
function _lnBinario(g, w, h, raio, corte, claro) {
  const W = w + 1, soma = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = 0; x < w; x++) { s += g[y * w + x]; soma[(y + 1) * W + x + 1] = soma[y * W + x + 1] + s; }
  }
  const b = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - raio), y1 = Math.min(h, y + raio + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - raio), x1 = Math.min(w, x + raio + 1);
      const m = (soma[y1 * W + x1] - soma[y0 * W + x1] - soma[y1 * W + x0] + soma[y0 * W + x0]) / ((y1 - y0) * (x1 - x0));
      const v = g[y * w + x];
      b[y * w + x] = (claro ? v > m + corte : v < m - corte) ? 1 : 0;
    }
  }
  return b;
}

// Manchas ligadas com formato possível de dígito
function _lnManchas(b, w, h, miudo) {
  const pilha = new Int32Array(w * h), out = [];
  const hMin = miudo ? 9 : Math.max(9, h * 0.02), hMax = h * 0.6;
  for (let i = 0; i < b.length; i++) {
    if (b[i] !== 1) continue;
    let n = 0, area = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    pilha[n++] = i; b[i] = 2;
    while (n) {
      const p = pilha[--n], x = p % w, y = (p / w) | 0;
      area++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (b[q] === 1) { b[q] = 2; pilha[n++] = q; }
      }
    }
    const mw = x1 - x0 + 1, mh = y1 - y0 + 1, prop = mw / mh, cheio = area / (mw * mh);
    if (mh < hMin || mh > hMax || prop < 0.13 || prop > 6.5 || cheio < 0.15) continue;
    // foto borrada gruda os dígitos numa mancha só: divide em pedaços da largura de um dígito
    const k = prop > 1.15 ? Math.max(2, Math.round(prop / 0.68)) : 1;
    for (let i2 = 0; i2 < k; i2++) out.push({ cx: x0 + mw * (i2 + 0.5) / k, cy: (y0 + y1) / 2, w: mw / k, h: mh, grudada: k > 1 });
  }
  return out;
}

// Junta manchas vizinhas em fileiras e dá nota: 6 dígitos iguais e bem espaçados = melhor
function _lnFileiras(manchas, maximo = 1500) {
  const ms = manchas.sort((a, b) => a.cx - b.cx).slice(0, maximo);
  const usadas = new Set(), out = [];
  for (let i = 0; i < ms.length; i++) {
    if (usadas.has(i)) continue;
    const f = [ms[i]], idx = [i];
    let ult = ms[i], incl = null;
    for (;;) {
      let melhor = -1, custo = Infinity;
      for (let j = idx[idx.length - 1] + 1; j < ms.length; j++) {
        const m = ms[j], dx = m.cx - ult.cx;
        if (dx > ult.h * 2) break;
        if (dx < ult.h * 0.25) continue;
        const rh = m.h / ult.h, dy = m.cy - ult.cy;
        if (rh < 0.72 || rh > 1.39 || Math.abs(dy) > dx * 0.45 + 2) continue;
        const desvio = incl === null ? 0 : Math.abs(dy - incl * dx);
        if (desvio > ult.h * 0.3) continue;
        const k = dx + Math.abs(dy) + desvio * 2 + Math.abs(1 - rh) * ult.h;
        if (k < custo) { custo = k; melhor = j; }
      }
      if (melhor < 0) break;
      f.push(ms[melhor]); idx.push(melhor); ult = ms[melhor];
      incl = (ult.cy - f[0].cy) / (ult.cx - f[0].cx);
    }
    if (f.length < 3 || f.length > 14) continue;
    idx.forEach(k => usadas.add(k));
    const hs = f.map(m => m.h).sort((a, b) => a - b), alt = hs[hs.length >> 1];
    const passos = f.slice(1).map((m, k) => m.cx - f[k].cx);
    const pm = passos.reduce((a, b) => a + b, 0) / passos.length;
    const irreg = Math.sqrt(passos.reduce((a, b) => a + (b - pm) ** 2, 0) / passos.length) / pm;
    const irregH = (hs[hs.length - 1] - hs[0]) / alt;
    out.push({
      ini: f[0], fim: f[f.length - 1], fino: f.map(m => m.w / m.h).sort((a, b) => a - b)[f.length >> 1], alt, passo: pm, n: f.length,
      ang: Math.atan2(f[f.length - 1].cy - f[0].cy, f[f.length - 1].cx - f[0].cx),
      nota: 10 - Math.abs(f.length - 6) * 1.6 - irreg * 5 - irregH * 3 - (f.some(m => m.grudada) ? 1 : 0),
    });
  }
  return out.sort((a, b) => b.nota - a.nota);
}

// Recorte endireitado da fileira, com margem branca. `nitido` (0 a 2) realça bordas de foto borrada
function _lnTira(c, f, meiaVolta, nitido, alvo = 44) {
  const esc = alvo / f.alt, borda = 14;
  // faltou dígito na fileira? abre mais para os lados
  const folga = f.alt * 0.45 + Math.max(0, 6 - f.n) * f.passo;
  const larg = Math.hypot(f.fim.cx - f.ini.cx, f.fim.cy - f.ini.cy) + Math.max(f.ini.w, f.fim.w) + folga * 2;
  const alt = f.alt * 1.36;
  const t = document.createElement('canvas');
  t.width = Math.min(1400, Math.round(larg * esc)) + borda * 2; t.height = Math.round(alt * esc) + borda * 2;
  const ctx = t.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(t.width / 2, t.height / 2);
  ctx.rotate((meiaVolta ? Math.PI : 0) - f.ang);
  ctx.scale(esc, esc);
  ctx.drawImage(c, -(f.ini.cx + f.fim.cx) / 2, -(f.ini.cy + f.fim.cy) / 2);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  const w = t.width, h = t.height, g = _lnCinza(t);
  let v = Float32Array.from(g);
  if (nitido) {
    const r = nitido * 4, forca = nitido * 1.4;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let dy = -r; dy <= r; dy += nitido * 2) for (let dx = -r; dx <= r; dx += nitido * 2) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h) { s += g[ny * w + nx]; n++; }
      }
      v[y * w + x] = g[y * w + x] + forca * (g[y * w + x] - s / n);
    }
  }
  // contraste pelos 3% mais escuros e pelos 40% mais claros (ignora brilho e sujeira isolados)
  const dentro = [];
  for (let y = borda; y < h - borda; y++) for (let x = borda; x < w - borda; x++) dentro.push(v[y * w + x]);
  dentro.sort((a, b) => a - b);
  let lo = dentro[(dentro.length * 0.03) | 0] ?? 0, hi = dentro[(dentro.length * 0.6) | 0] ?? 255;
  if (f.claro) { lo = dentro[(dentro.length * 0.97) | 0]; hi = dentro[(dentro.length * 0.4) | 0]; } // número claro em fundo escuro
  const amp = Math.abs(hi - lo) < 8 ? 8 * Math.sign(hi - lo || 1) : hi - lo;
  const img = ctx.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const fora = x < borda || y < borda || x >= w - borda || y >= h - borda;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = fora ? 255 : (v[y * w + x] - lo) * 255 / amp;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return t;
}

// ── Leitura ──────────────────────────────────────────────────────

function _lnAcharFileiras(c, claro, rapido, maximo = rapido ? 2 : 6, miudo = false) {
  const w = c.width, h = c.height, g = _lnCinza(c), lado = Math.max(w, h);
  const todas = [];
  const ajustes = rapido ? [[0.03, 12]] : [[0.03, 12], [0.015, 7], [0.06, 18]];
  for (const [raio, corte] of ajustes) {
    const fs = _lnFileiras(_lnManchas(_lnBinario(g, w, h, Math.max(6, Math.round(lado * raio)), corte, claro), w, h, miudo), miudo ? 6000 : 1500);
    for (const f of fs.slice(0, 5)) {
      if (f.nota < 2) continue;
      const mx = (f.ini.cx + f.fim.cx) / 2, my = (f.ini.cy + f.fim.cy) / 2;
      const igual = todas.find(o => Math.abs((o.ini.cx + o.fim.cx) / 2 - mx) < f.alt * 0.7 &&
        Math.abs((o.ini.cy + o.fim.cy) / 2 - my) < f.alt * 0.4 && o.n === f.n);
      if (!igual) todas.push({ ...f, claro });
    }
  }
  return todas.sort((a, b) => b.nota - a.nota).slice(0, maximo);
}

// Lê o número impresso. `alvos` = [{fonte, r}] do mais provável ao menos provável.
// Devolve {num, conf, graus, seguro} ou null. seguro = leituras diferentes concordaram.
async function lerNumeroImpresso(alvos, { rapido = false, lado = rapido ? 1000 : 1500, limite = 12000, continuar = () => true } = {}) {
  await _lnGetWorker();
  const fim = Date.now() + limite, votos = {};
  // Plaqueta suja: o Tesseract acerta mas diz confiança 0. Por isso a repetição também conta.
  const votar = (l, graus, peso) => {
    // de cabeça para baixo, 000909 vira 606000: os patrimônios começam com 00
    const p = (Math.max(30, l.conf) / 100) * peso * (l.num.startsWith('00') ? 1.35 : 0.4) * (graus === 0 ? 1.1 : 1);
    const v = votos[l.num] || (votos[l.num] = { num: l.num, pontos: 0, vezes: 0, conf: 0, graus });
    v.pontos += p; v.vezes++;
    if (l.conf > v.conf) { v.conf = l.conf; v.graus = graus; }
  };
  const lista = () => Object.values(votos).sort((a, b) => b.pontos - a.pontos);
  const decidido = () => {
    const [a, b] = lista();
    return !!a && a.vezes >= 2 && a.pontos >= 1.6 && a.conf >= 60 && (!b || a.pontos >= b.pontos * 1.8);
  };
  const repetido = () => { // 3 versões da imagem deram o mesmo número
    const [a, b] = lista();
    return !!a && a.vezes >= 3 && a.num.startsWith('00') && (!b || a.pontos >= b.pontos * 1.8);
  };
  const parar = () => decidido() || repetido() || !continuar() || Date.now() > fim;

  // Acha as fileiras em todas as áreas primeiro (rápido) e lê da melhor para a pior
  const fileiras = [], areas = [];
  const procurar = async (giro, claro) => {
    for (let i = 0; i < alvos.length; i++) {
      if (parar()) return;
      const c = _lnCanvas(alvos[i].fonte, alvos[i].r, giro, lado);
      if (!claro) areas.push({ c, giro });
      for (const f of _lnAcharFileiras(c, claro, rapido)) fileiras.push({ c, f, giro, nota: f.nota - i * 0.1 - (giro ? 0.3 : 0) +
        // o número é o texto maior da plaqueta; letra miúda e textura do fundo ficam para depois
        Math.max(-1, Math.min(2, Math.log2(f.alt / (Math.max(c.width, c.height) * 0.02)))) });
      await new Promise(ok => setTimeout(ok)); // deixa a tela respirar
    }
  };
  // [realce, altura do dígito]: cada versão ajuda num defeito diferente da foto
  const versoes = rapido ? [[0, 44], [1, 44]] : [[0, 44], [1, 44], [0, 32], [2, 44]];
  const ler = async () => {
    for (const { c, f, giro } of fileiras.splice(0).sort((a, b) => b.nota - a.nota).slice(0, rapido ? 2 : 14)) {
      // ao vivo, primeiro na posição normal: duas versões iguais já bastam
      const passos = rapido ? [false, true].flatMap(v => versoes.map(x => [x, [v]])) : versoes.map(x => [x, [false, true]]);
      for (const [[nitido, alt], voltas] of passos) {
        for (const volta of voltas) {
          if (parar()) return;
          for (const l of await _lnReconhecer(_lnTira(c, f, volta, nitido, alt), '7')) votar(l, (giro + (volta ? 180 : 0)) % 360, 1);
        }
        if (!rapido && nitido === 1 && !lista().length && f.nota < 5) break; // não parece número: próxima fileira
      }
    }
  };

  await procurar(0, false);
  if (!rapido) await procurar(90, false);
  await ler();
  if (!rapido && !lista().length) { await procurar(0, true); await ler(); } // número claro em fundo escuro
  if (!rapido && !lista().length) { // nenhuma fileira: tenta a área inteira
    for (const { c, giro } of areas) {
      if (parar()) break;
      for (const l of await _lnReconhecer(c, '11')) votar(l, giro, 0.8);
    }
  }
  if (!continuar()) return null;
  const melhor = lista()[0];
  if (!melhor || (melhor.conf < 35 && melhor.vezes < 2)) return null;
  return { num: melhor.num, conf: melhor.conf, graus: melhor.graus, seguro: decidido() };
}

// ── Leitura de longe ─────────────────────────────────────────────

// Procura a fileira mais parecida com um número, sem ler (rápido). Medidas em px da `fonte`.
// `miudo`: número pequeno perdido numa foto grande
function lnLocalizar(fonte, r, lado, miudo = false) {
  const c = _lnCanvas(fonte, r, 0, lado), esc = c.width / r.w;
  // o número é o texto maior da plaqueta: não mirar na palavra PATRIMÔNIO nem no nome do hospital.
  // peças muito finas são as barras do código
  const peso = x => x.nota + 3 * Math.log2(x.alt);
  const f = _lnAcharFileiras(c, false, true, miudo ? 12 : 5, miudo).filter(x => x.n >= 5 && x.n <= 8 && x.nota >= 6.5 && x.fino > 0.33).sort((a, b) => peso(b) - peso(a))[0];
  if (!f) return null;
  return { cx: r.x + (f.ini.cx + f.fim.cx) / 2 / esc, cy: r.y + (f.ini.cy + f.fim.cy) / 2 / esc,
    larg: (Math.hypot(f.fim.cx - f.ini.cx, f.fim.cy - f.ini.cy) + f.alt) / esc, alt: f.alt / esc, nota: f.nota };
}

// Junta vários quadros do mesmo lugar numa imagem só, com o dobro do tamanho e menos chiado.
// O tremor da mão desloca cada quadro um pouquinho; alinhados, eles somam detalhe (como o zoom dos celulares novos).
function lnEmpilhar(quadros, esc = 2) {
  const base = quadros[0], w = base.width, h = base.height;
  const ref = _lnCinza(base), W = Math.round(w * esc), H = Math.round(h * esc);
  const erro = (g, dx, dy, p, mx, my) => {
    let s = 0, n = 0;
    for (let y = my; y < h - my; y += p) for (let x = mx; x < w - mx; x += p) {
      const d = ref[y * w + x] - g[(y + dy) * w + x + dx]; s += d * d; n++;
    }
    return s / n;
  };
  const mx = Math.min(24, Math.floor(w * 0.2)), my = Math.min(24, Math.floor(h * 0.2));
  const soma = new Float32Array(W * H);
  let usados = 0;
  const t = document.createElement('canvas'); t.width = W; t.height = H;
  const ctx = t.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  for (const q of quadros) {
    let ox = 0, oy = 0;
    if (q !== base) {
      const g = _lnCinza(q);
      let best = Infinity, bx = 0, by = 0;
      for (let dy = -my + 1; dy < my; dy += 2) for (let dx = -mx + 1; dx < mx; dx += 2) {
        const e = erro(g, dx, dy, 4, mx, my);
        if (e < best) { best = e; bx = dx; by = dy; }
      }
      best = Infinity;
      let cx = bx, cy = by;
      for (let dy = Math.max(-my, by - 2); dy <= Math.min(my, by + 2); dy++) for (let dx = Math.max(-mx, bx - 2); dx <= Math.min(mx, bx + 2); dx++) {
        const e = erro(g, dx, dy, 1, mx, my);
        if (e < best) { best = e; cx = dx; cy = dy; }
      }
      if (Math.abs(cx) >= mx || Math.abs(cy) >= my) continue; // saiu do lugar: não dá para alinhar
      // fração de pixel, pela curva do erro em volta do melhor ponto
      const frac = (a, b, c) => { const d = a - 2 * b + c; return d > 0 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * d))) : 0; };
      ox = cx + frac(erro(g, cx - 1, cy, 1, mx, my), best, erro(g, cx + 1, cy, 1, mx, my));
      oy = cy + frac(erro(g, cx, cy - 1, 1, mx, my), best, erro(g, cx, cy + 1, 1, mx, my));
    }
    ctx.fillStyle = '#888'; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(q, -ox * esc, -oy * esc, W, H);
    const g2 = _lnCinza(t);
    for (let i = 0; i < soma.length; i++) soma[i] += g2[i];
    usados++;
  }
  const img = ctx.createImageData(W, H);
  for (let i = 0, j = 0; i < soma.length; i++, j += 4) { img.data[j] = img.data[j + 1] = img.data[j + 2] = soma[i] / usados; img.data[j + 3] = 255; }
  ctx.putImageData(img, 0, 0);
  t.usados = usados;
  return t;
}
