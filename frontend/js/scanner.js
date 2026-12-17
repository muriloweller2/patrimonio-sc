// patrimonio-sc — Scanner de documentos (5.12)
// Tela própria: detecção da folha, captura automática quando firme, perspectiva,
// ajuste de cantos com lupa, modos Documento/Cinza/Original, várias páginas → 1 PDF.

const _sc = {
  ativo: false, stream: null, track: null, opcoes: {}, tipo: 'outro',
  paginas: [], auto: true, lanterna: false, loopT: null, historico: [],
  aguardandoMudanca: null, capturando: false, quadAtual: null, pagAberta: -1,
};
const _SC_TIPOS = [['nota_fiscal', 'Nota fiscal'], ['laudo', 'Laudo técnico'], ['termo_doacao', 'Termo de doação'], ['contrato_comodato', 'Contrato de comodato'], ['termo_assinado', 'Termo assinado'], ['outro', 'Outro']];
const _SC_DET = 320;       // largura usada na detecção ao vivo
const _SC_PAG = 2480;      // lado menor da página final (~300 dpi em A4)

// opcoes: { onConcluir(doc) } — doc = { id, nome, base64, tipo, paginas, url_local }
// opcoes.projeto: documento salvo antes (para adicionar páginas e reeditar marcações)
async function abrirScanner(opcoes = {}) {
  _sc.opcoes = opcoes; _sc.paginas = []; _sc.tipo = 'outro';
  document.getElementById('sc-wrap')?.remove();
  const wrap = document.createElement('div');
  wrap.id = 'sc-wrap';
  wrap.className = 'scanner-view';
  document.body.appendChild(wrap);
  if (opcoes.projeto) {
    wrap.innerHTML = '<div style="margin:auto;text-align:center">⏳ Abrindo documento...</div>';
    try {
      await _scCarregarProjeto(opcoes.projeto);
      _scTelaPaginas();
    } catch (e) {
      _scFechar();
      mostrarToast('Não foi possível abrir o documento: ' + e.message, 'erro');
    }
    return;
  }
  _scTelaCamera(); // abre direto na câmera; o botão de enviar arquivo fica nela
}

// Projeto = páginas endireitadas (sem filtro e sem marcações) + modo, giro e marcações
async function _scCriarProjeto() {
  const paginas = [];
  for (const p of _sc.paginas) {
    paginas.push({
      recorte: p.recorte.toDataURL('image/jpeg', 0.88),
      modo: p.modo, rot: p.rot, estado: p.estado || null,
    });
  }
  return { versao: 1, tipo: _sc.tipo, paginas };
}

async function _scCarregarProjeto(prj) {
  if (typeof prj === 'string') prj = JSON.parse(prj);
  _sc.tipo = prj.tipo || 'outro';
  for (const pp of prj.paginas || []) {
    const img = await new Promise((ok, erro) => {
      const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error('página corrompida')); i.src = pp.recorte;
    });
    const recorte = document.createElement('canvas');
    recorte.width = img.naturalWidth; recorte.height = img.naturalHeight;
    recorte.getContext('2d').drawImage(img, 0, 0);
    const pag = { foto: null, cantos: null, recorte, modo: pp.modo || 'documento', rot: pp.rot || 0, estado: pp.estado || null };
    _scRenderPagina(pag);
    _sc.paginas.push(pag);
  }
}

function _scFechar() {
  _scPararCamera();
  document.getElementById('sc-wrap')?.remove();
  _sc.ativo = false;
}

function _scSair() {
  if (_sc.paginas.length && !confirm('Descartar as páginas digitalizadas?')) return;
  _scFechar();
}

// ── 2. Câmera com detecção ───────────────────────────────────────

async function _scTelaCamera() {
  const wrap = document.getElementById('sc-wrap');
  wrap.innerHTML = `
    <video id="sc-vid" class="camera-video" autoplay playsinline muted></video>
    <canvas id="sc-overlay" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none"></canvas>
    <div class="scanner-topo" style="position:absolute;top:0;left:0;right:0;background:rgba(0,0,0,.4)">
      <button class="editor-btn" onclick="_scSair()">✕</button>
      <span id="sc-txt">Procurando a folha...</span>
      <button class="editor-btn" id="sc-btn-auto" onclick="_scToggleAuto()">AUTO</button>
    </div>
    <div class="sc-envio">
      <button class="sc-arquivo" onclick="_scEscolherArquivo('galeria')">${ic('imagem')} Galeria</button>
      <button class="sc-arquivo" onclick="_scEscolherArquivo('pdf')">${ic('documento')} Arquivo PDF</button>
    </div>
    <div class="camera-controles">
      <button class="camera-btn" id="sc-btn-luz" onclick="_scToggleLuz()" style="opacity:.6">🔦</button>
      <button class="camera-btn camera-btn-foto" id="sc-btn-foto" onclick="_scCapturar(false)">📷</button>
      <button class="camera-zoom-btn" id="sc-btn-pags" onclick="_scTelaPaginas()" style="${_sc.paginas.length ? '' : 'visibility:hidden'}">${_sc.paginas.length} pág. ›</button>
    </div>`;
  _scAtualizarAuto();
  const vid = wrap.querySelector('#sc-vid');
  vid.addEventListener('click', _scToqueFoco);
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
    // saiu desta tela enquanto a câmera abria: não deixa a câmera ligada
    if (!vid.isConnected) { stream.getTracks().forEach(t => t.stop()); return; }
    _sc.stream = stream;
    _sc.track = _sc.stream.getVideoTracks()[0];
    vid.srcObject = _sc.stream;
    await vid.play().catch(() => {});
    try { await _sc.track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch {}
    if (_sc.lanterna) { _sc.lanterna = false; _scToggleLuz(); }
    _sc.ativo = true; _sc.capturando = false; _sc.quadroAnt = null; _sc.movMedio = null; _sc.paradoDesde = 0;
    _scLoop();
  } catch {
    mostrarToast('Câmera indisponível: use "Galeria" ou "Arquivo PDF"', 'info');
  }
}

function _scPararCamera() {
  _sc.ativo = false;
  clearTimeout(_sc.loopT);
  if (_sc.stream) _sc.stream.getTracks().forEach(t => t.stop());
  _sc.stream = null; _sc.track = null;
}

function _scToggleAuto() { _sc.auto = !_sc.auto; _scAtualizarAuto(); }
function _scAtualizarAuto() {
  const b = document.getElementById('sc-btn-auto');
  if (b) { b.style.background = _sc.auto ? '#43a047' : 'rgba(255,255,255,.15)'; b.textContent = _sc.auto ? 'AUTO' : 'MANUAL'; }
}

async function _scToggleLuz() {
  if (!_sc.track) return;
  const caps = _sc.track.getCapabilities?.() || {};
  if (!caps.torch) { mostrarToast('Lanterna indisponível nesta lente', 'info'); return; }
  _sc.lanterna = !_sc.lanterna;
  try { await _sc.track.applyConstraints({ advanced: [{ torch: _sc.lanterna }] }); }
  catch { _sc.lanterna = false; }
  const b = document.getElementById('sc-btn-luz');
  if (b) { b.style.opacity = _sc.lanterna ? '1' : '.6'; b.style.background = _sc.lanterna ? 'rgba(255,215,0,.6)' : ''; }
}

async function _scToqueFoco(e) {
  if (!_sc.track) return;
  const r = e.currentTarget.getBoundingClientRect();
  const p = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  try { await _sc.track.applyConstraints({ advanced: [{ focusMode: 'single-shot', pointsOfInterest: [p] }] }); } catch {}
  setTimeout(() => _sc.track?.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {}), 3000);
}

function _scSetTxt(t) { const el = document.getElementById('sc-txt'); if (el) el.textContent = t; }

function _scLoop() {
  if (!_sc.ativo) return;
  const vid = document.getElementById('sc-vid');
  if (vid && vid.readyState >= 2 && !_sc.capturando && !_sc.escolhendo) {
    const det = _scDetectar(vid, vid.videoWidth, vid.videoHeight, _SC_DET);
    _sc.quadAtual = det;
    const mov = _scMovimento(vid);
    const prog = _scAvaliarAuto(det, mov);
    _scDesenharOverlay(vid, det, prog);
  }
  _sc.loopT = setTimeout(_scLoop, 100);
}

// Movimento da câmera: diferença média entre quadros pequenos (0–255)
function _scMovimento(vid) {
  const W = 48, H = 36;
  const c = _scMovimento._c || (_scMovimento._c = document.createElement('canvas'));
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(vid, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const g = new Uint8Array(W * H);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] + d[i + 1] * 2 + d[i + 2]) >> 2;
  const ant = _sc.quadroAnt; _sc.quadroAnt = g;
  if (!ant) return 0;
  let soma = 0;
  for (let j = 0; j < g.length; j++) soma += Math.abs(g[j] - ant[j]);
  return soma / g.length;
}

// AUTO: câmera parada por ~1 s → captura sozinho.
// Com a folha bem detectada, pula o ajuste de cantos; senão abre o ajuste.
// Depois de capturar, espera a câmera/folha mudar antes da próxima página.
const _SC_PARADO = 3.5, _SC_MUDOU = 10, _SC_TEMPO = 1000;
function _scAvaliarAuto(det, mov) {
  const agora = Date.now();
  // média curta para não reagir a um quadro isolado
  _sc.movMedio = _sc.movMedio == null ? mov : _sc.movMedio * 0.5 + mov * 0.5;
  const parado = _sc.movMedio < _SC_PARADO;

  if (_sc.aguardandoMudanca) {
    if (_sc.movMedio > _SC_MUDOU || !det) _sc.aguardandoMudanca = null;
    else { _scSetTxt(`✓ ${_sc.paginas.length} pág. — troque a folha ou toque em ›`); _sc.paradoDesde = 0; return 0; }
  }
  if (!parado) {
    _sc.paradoDesde = 0;
    _scSetTxt(det ? (det.bom ? 'Folha encontrada — segure firme' : det.aviso) : 'Aponte para a folha e segure firme');
    return 0;
  }
  if (!_sc.paradoDesde) _sc.paradoDesde = agora;
  const tempoNecessario = det ? _SC_TEMPO : _SC_TEMPO * 2; // sem folha detectada, espera um pouco mais
  const prog = Math.min(1, (agora - _sc.paradoDesde) / tempoNecessario);
  if (!_sc.auto) { _scSetTxt(det?.bom ? 'Folha encontrada — toque em 📷' : 'Toque em 📷'); return 0; }
  if (prog >= 1) { _scSetTxt('📷 Capturando...'); _sc.paradoDesde = 0; _scCapturar(true); return 1; }
  _scSetTxt(det?.bom ? 'Segure firme... capturando' : 'Segure firme...');
  return prog;
}

function _scDistQuad(a, b) {
  let m = 0;
  for (let i = 0; i < 4; i++) m = Math.max(m, Math.hypot(a[i].x - b[i].x, a[i].y - b[i].y));
  return m;
}

function _scDesenharOverlay(vid, det, prog = 0) {
  const cv = document.getElementById('sc-overlay');
  if (!cv) return;
  const r = cv.getBoundingClientRect();
  if (cv.width !== Math.round(r.width)) { cv.width = Math.round(r.width); cv.height = Math.round(r.height); }
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  if (prog > 0) {
    const cx = cv.width / 2, cy = cv.height / 2;
    ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 34, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
    ctx.strokeStyle = '#43a047'; ctx.stroke();
  }
  if (!det) return;
  // vídeo em object-fit: cover
  const vw = vid.videoWidth, vh = vid.videoHeight;
  const e = Math.max(cv.width / vw, cv.height / vh);
  const ox = (cv.width - vw * e) / 2, oy = (cv.height - vh * e) / 2;
  const pts = det.cantosNorm.map(p => ({ x: ox + p.x * vw * e, y: oy + p.y * vh * e }));
  ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath();
  ctx.fillStyle = det.bom ? 'rgba(67,160,71,.25)' : 'rgba(253,216,53,.2)'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = det.bom ? '#43a047' : '#fdd835'; ctx.stroke();
}

// ── Detecção da folha ────────────────────────────────────────────
// Folha clara sobre fundo mais escuro: limiar de Otsu, maior região clara,
// cantos pelos extremos de x+y e x−y. Devolve cantos normalizados (0–1) TL,TR,BR,BL.

function _scDetectar(fonte, fw, fh, largura) {
  const W = largura, H = Math.round(fh * largura / fw);
  const c = _scDetectar._c || (_scDetectar._c = document.createElement('canvas'));
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.filter = 'blur(1.5px)';
  ctx.drawImage(fonte, 0, 0, W, H);
  ctx.filter = 'none';
  const d = ctx.getImageData(0, 0, W, H).data;
  const g = new Uint8Array(W * H), hist = new Uint32Array(256);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) {
    // canal mínimo: papel branco é claro em todos os canais; fundos coloridos não
    const v = Math.min(d[i], d[i + 1], d[i + 2]) * 0.6 + (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) * 0.4;
    g[j] = v; hist[v | 0]++;
  }
  const lim = _scOtsu(hist, g.length);
  // maior componente clara (BFS)
  const lab = new Int32Array(W * H), fila = new Int32Array(W * H);
  let melhor = { n: 0, id: 0 }, id = 0;
  for (let s = 0; s < g.length; s++) {
    if (g[s] <= lim || lab[s]) continue;
    id++; let ini = 0, fim = 0, n = 0; fila[fim++] = s; lab[s] = id;
    while (ini < fim) {
      const p = fila[ini++]; n++;
      const x = p % W, y = (p / W) | 0;
      if (x > 0 && !lab[p - 1] && g[p - 1] > lim) { lab[p - 1] = id; fila[fim++] = p - 1; }
      if (x < W - 1 && !lab[p + 1] && g[p + 1] > lim) { lab[p + 1] = id; fila[fim++] = p + 1; }
      if (y > 0 && !lab[p - W] && g[p - W] > lim) { lab[p - W] = id; fila[fim++] = p - W; }
      if (y < H - 1 && !lab[p + W] && g[p + W] > lim) { lab[p + W] = id; fila[fim++] = p + W; }
    }
    if (n > melhor.n) melhor = { n, id };
  }
  if (melhor.n < W * H * 0.08) return null;
  let tl = null, tr = null, br = null, bl = null;
  let mS = Infinity, MS = -Infinity, mD = Infinity, MD = -Infinity, toca = 0;
  for (let p = 0; p < lab.length; p++) {
    if (lab[p] !== melhor.id) continue;
    const x = p % W, y = (p / W) | 0, s = x + y, df = x - y;
    if (s < mS) { mS = s; tl = { x, y }; }
    if (s > MS) { MS = s; br = { x, y }; }
    if (df > MD) { MD = df; tr = { x, y }; }
    if (df < mD) { mD = df; bl = { x, y }; }
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) toca++;
  }
  const cantos = [tl, tr, br, bl];
  const areaQuad = _scAreaQuad(cantos);
  const preench = melhor.n / Math.max(1, areaQuad);
  const fracao = areaQuad / (W * H);
  let bom = true, aviso = '';
  if (fracao < 0.12) { bom = false; aviso = 'Aproxime a câmera da folha'; }
  else if (toca > (W + H) * 0.25) { bom = false; aviso = 'A folha está cortada — afaste um pouco'; }
  else if (preench < 0.7 || preench > 1.15) { bom = false; aviso = 'Folha não encontrada inteira'; }
  return {
    bom, aviso,
    cantosNorm: cantos.map(p => ({ x: (p.x + 0.5) / W, y: (p.y + 0.5) / H })),
  };
}

function _scOtsu(hist, total) {
  let soma = 0; for (let i = 0; i < 256; i++) soma += i * hist[i];
  let sB = 0, wB = 0, max = 0, lim = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue;
    const wF = total - wB; if (!wF) break;
    sB += t * hist[t];
    const mB = sB / wB, mF = (soma - sB) / wF, v = wB * wF * (mB - mF) ** 2;
    if (v > max) { max = v; lim = t; }
  }
  return lim;
}

function _scAreaQuad(p) {
  let a = 0;
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; a += p[i].x * p[j].y - p[j].x * p[i].y; }
  return Math.abs(a) / 2;
}

// ── Captura ──────────────────────────────────────────────────────

async function _scCapturar(auto) {
  if (_sc.capturando) return;
  const vid = document.getElementById('sc-vid');
  if (!vid || vid.readyState < 2) return;
  _sc.capturando = true;
  _scSetTxt('📷 Capturando...');
  const quadVideo = _sc.quadAtual;
  let foto = null;
  try {
    if ('ImageCapture' in window && _sc.track) {
      const ic = new ImageCapture(_sc.track);
      let opts = {};
      try {
        const pc = await ic.getPhotoCapabilities();
        if (pc.imageWidth?.max) {
          const e = Math.min(1, 4096 / Math.max(pc.imageWidth.max, pc.imageHeight.max));
          opts = { imageWidth: Math.round(pc.imageWidth.max * e), imageHeight: Math.round(pc.imageHeight.max * e) };
        }
      } catch {}
      foto = await _scReduzir(await createImageBitmap(await ic.takePhoto(opts)), 4096);
      if (_sc.lanterna) _sc.track.applyConstraints({ advanced: [{ torch: true }] }).catch(() => {});
    }
  } catch {}
  if (!foto) {
    foto = document.createElement('canvas');
    foto.width = vid.videoWidth; foto.height = vid.videoHeight;
    foto.getContext('2d').drawImage(vid, 0, 0);
  }
  if (navigator.vibrate) navigator.vibrate(60);

  // detecta de novo na foto (a foto pode ter proporção diferente do vídeo)
  const det = _scDetectar(foto, foto.width, foto.height, 480);
  let cantosN = det?.cantosNorm || quadVideo?.cantosNorm || null;
  const boa = !!(det && det.bom);
  if (!cantosN) cantosN = [{ x: 0.05, y: 0.05 }, { x: 0.95, y: 0.05 }, { x: 0.95, y: 0.95 }, { x: 0.05, y: 0.95 }];
  const pag = { foto, cantos: cantosN.map(p => ({ x: p.x * foto.width, y: p.y * foto.height })), rot: 0, modo: 'documento', editada: null };
  await _scProcessarPagina(pag);
  _sc.paginas.push(pag);
  _sc.aguardandoMudanca = true; _sc.movMedio = null; _sc.quadroAnt = null;
  _sc.historico = [];
  _sc.capturando = false;

  const btn = document.getElementById('sc-btn-pags');
  if (btn) { btn.style.visibility = ''; btn.textContent = `${_sc.paginas.length} pág. ›`; }
  // AUTO com boa detecção: pula o ajuste de cantos. Senão, abre o ajuste.
  if (!(auto && boa)) { _scPararCamera(); _scAjustarCantos(_sc.paginas.length - 1, true); }
  else mostrarToast(`Página ${_sc.paginas.length} capturada ✓`, 'ok');
}

// Arquivo que já está no celular: imagens viram páginas; PDF entra pronto, como documento.
// Cada tipo tem seu botão: só imagem abre a galeria; só PDF abre os arquivos (juntos, o Android oferece a câmera).
function _scEscolherArquivo(origem) {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = origem === 'galeria' ? 'image/*' : 'application/pdf'; inp.multiple = true;
  _sc.escolhendo = true; // a captura automática espera
  const voltou = () => { _sc.escolhendo = false; };
  inp.addEventListener('cancel', voltou);
  window.addEventListener('focus', () => setTimeout(voltou, 1500), { once: true });
  inp.onchange = async () => {
    const fs = [...(inp.files || [])];
    if (!fs.length) return voltou();
    try { await _scReceberArquivos(fs); }
    catch (e) { mostrarToast('Não foi possível abrir o arquivo: ' + e.message, 'erro'); }
    finally { voltou(); }
  };
  inp.click();
}

const _SC_PDF_MAX = 15 * 1024 * 1024;
async function _scReceberArquivos(fs) {
  const pdfs = [], imgs = [];
  for (const f of fs) (await f.slice(0, 1024).text()).includes('%PDF-') ? pdfs.push(f) : imgs.push(f);
  if (pdfs.length && _sc.opcoes.projeto) {
    mostrarToast('O PDF não se junta a este documento: adicione como outro documento', 'erro');
    pdfs.length = 0;
  }

  const antes = _sc.paginas.length;
  if (imgs.length) _scSetTxt('Abrindo arquivo...');
  for (const f of imgs) {
    let bmp;
    try { bmp = await createImageBitmap(f); }
    catch (e) { mostrarToast(`"${f.name}" não é imagem nem PDF`, 'erro'); continue; }
    const foto = _scReduzir(bmp, 4096);
    const det = _scDetectar(foto, foto.width, foto.height, 480);
    const n = det?.cantosNorm || [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
    const pag = { foto, cantos: n.map(p => ({ x: p.x * foto.width, y: p.y * foto.height })), rot: 0, modo: 'documento', editada: null };
    await _scProcessarPagina(pag);
    _sc.paginas.push(pag);
  }

  let prontos = 0;
  for (const f of pdfs) {
    if (f.size > _SC_PDF_MAX) { mostrarToast(`"${f.name}" passa de 15 MB`, 'erro'); continue; }
    const base64 = await blobParaBase64(f);
    const nome = f.name.replace(/\.pdf$/i, '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 60) || 'arquivo';
    const paginas = ((await f.text()).match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length || 1;
    await _sc.opcoes.onConcluir?.({
      id: crypto.randomUUID(), nome: `${nome}.pdf`, base64, tipo: _sc.tipo, paginas,
      url_local: URL.createObjectURL(new Blob([f], { type: 'application/pdf' })),
    });
    prontos++;
  }
  if (prontos) mostrarToast(prontos === 1 ? 'Arquivo adicionado ✓' : `${prontos} arquivos adicionados ✓`, 'ok');

  const novas = _sc.paginas.length - antes;
  if (novas === 1) { _scPararCamera(); _scAjustarCantos(_sc.paginas.length - 1, true); }
  else if (novas > 1 || _sc.paginas.length) _scTelaPaginas();
  else if (prontos) _scFechar();
}

function _scReduzir(img, max) {
  const e = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * e); c.height = Math.round(img.height * e);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c;
}

// ── Perspectiva e filtros ────────────────────────────────────────

async function _scProcessarPagina(pag) {
  pag.recorte = _scEndireitar(pag.foto, pag.cantos);
  pag.estado = null;
  _scRenderPagina(pag);
}

function _scRenderPagina(pag) {
  let c = pag.recorte;
  for (let i = 0; i < pag.rot; i++) c = _scGirar90(c);
  pag.final = _scFiltro(c, pag.modo);
  pag.editada = pag.estado ? aplicarEstadoEdicao(pag.final, pag.estado) : null;
}

// Homografia: mapeia retângulo (0..w,0..h) → quadrilátero da foto
function _scHomografia(q, w, h) {
  const [p0, p1, p2, p3] = q;
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  const den = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (dx3 * dy2 - dx2 * dy3) / den, hh = (dx1 * dy3 - dx3 * dy1) / den;
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + hh * p3.x, c = p0.x;
  const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + hh * p3.y, f = p0.y;
  // (u,v) em 0..1 → (x,y) = ((a·u+b·v+c)/z, (d·u+e·v+f)/z), z = g·u+hh·v+1
  return { a, b, c, d, e, f, g, hh };
}

function _scEndireitar(foto, q) {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  let w = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2;
  let h = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2;
  const e = Math.min(_SC_PAG / Math.min(w, h), 1.4);
  w = Math.round(w * e); h = Math.round(h * e);
  const src = foto.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, foto.width, foto.height);
  const S = src.data, SW = foto.width, SH = foto.height;
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const octx = out.getContext('2d');
  const dst = octx.createImageData(w, h), D = dst.data;
  const { a, b, c, d, e: ee, f, g, hh } = _scHomografia(q, w, h);
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w, z = g * u + hh * v + 1;
      let sx = (a * u + b * v + c) / z, sy = (d * u + ee * v + f) / z;
      sx = Math.min(SW - 1.001, Math.max(0, sx - 0.5)); sy = Math.min(SH - 1.001, Math.max(0, sy - 0.5));
      const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0;
      const i00 = (y0 * SW + x0) * 4, i10 = i00 + 4, i01 = i00 + SW * 4, i11 = i01 + 4;
      const o = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) {
        const top = S[i00 + k] + (S[i10 + k] - S[i00 + k]) * fx;
        const bot = S[i01 + k] + (S[i11 + k] - S[i01 + k]) * fx;
        D[o + k] = top + (bot - top) * fy;
      }
      D[o + 3] = 255;
    }
  }
  octx.putImageData(dst, 0, 0);
  return out;
}

function _scGirar90(src) {
  const c = document.createElement('canvas');
  c.width = src.height; c.height = src.width;
  const ctx = c.getContext('2d');
  ctx.translate(c.width, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(src, 0, 0);
  return c;
}

// Documento: remove sombra/fundo dividindo pela iluminação local e aplica contraste
// limitado (não binariza, para letras finas não sumirem).
function _scFiltro(src, modo) {
  if (modo === 'original') return src;
  const w = src.width, h = src.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
  if (modo === 'cinza') {
    for (let i = 0, j = 0; j < g.length; i += 4, j++) d[i] = d[i + 1] = d[i + 2] = g[j];
    ctx.putImageData(img, 0, 0); return c;
  }
  // iluminação de fundo: imagem reduzida + desfocada (rápido)
  const pw = Math.max(8, Math.round(w / 16)), ph = Math.max(8, Math.round(h / 16));
  const bc = document.createElement('canvas'); bc.width = pw; bc.height = ph;
  const bctx = bc.getContext('2d', { willReadFrequently: true });
  bctx.filter = 'blur(3px)'; bctx.drawImage(c, 0, 0, pw, ph);
  const bg = document.createElement('canvas'); bg.width = w; bg.height = h;
  const bgctx = bg.getContext('2d', { willReadFrequently: true });
  bgctx.imageSmoothingQuality = 'high'; bgctx.drawImage(bc, 0, 0, w, h);
  const B = bgctx.getImageData(0, 0, w, h).data;
  for (let i = 0, j = 0; j < g.length; i += 4, j++) {
    const fundo = Math.max(40, B[i] * 0.299 + B[i + 1] * 0.587 + B[i + 2] * 0.114);
    let v = Math.min(1, g[j] / fundo);          // 1 = papel
    v = Math.pow(v, 2.2);                        // escurece a tinta, mantém traços finos
    v = v > 0.92 ? 1 : v / 0.92;                 // papel bem branco
    const r = Math.round(v * 255);
    d[i] = d[i + 1] = d[i + 2] = r;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// ── 3. Ajuste de cantos com lupa ─────────────────────────────────

function _scAjustarCantos(i, recemCapturada) {
  const pag = _sc.paginas[i];
  if (!pag) return;
  _sc.pagAberta = i;
  const wrap = document.getElementById('sc-wrap');
  wrap.innerHTML = `
    <div class="scanner-topo">
      <button class="editor-btn" onclick="${recemCapturada ? `_scDescartarUltima()` : `_scTelaPagina(${i})`}">${recemCapturada ? '↺ Refazer' : '←'}</button>
      <span>Ajuste os cantos</span>
      <button class="editor-btn editor-btn-ok" onclick="_scCantosOk(${i}, ${recemCapturada})">✓ OK</button>
    </div>
    <div id="sc-ajuste" style="position:relative;flex:1;overflow:hidden;touch-action:none">
      <canvas id="sc-aj-cv" style="position:absolute"></canvas>
      <canvas id="sc-lupa" width="140" height="140" class="scanner-lupa" style="display:none"></canvas>
    </div>`;
  const area = wrap.querySelector('#sc-ajuste'), cv = wrap.querySelector('#sc-aj-cv');
  let e = 1;
  const caber = () => {
    const r = area.getBoundingClientRect();
    e = Math.min((r.width - 32) / pag.foto.width, (r.height - 32) / pag.foto.height);
    cv.width = Math.round(pag.foto.width * e); cv.height = Math.round(pag.foto.height * e);
    cv.style.left = `${(r.width - cv.width) / 2}px`; cv.style.top = `${(r.height - cv.height) / 2}px`;
  };
  caber();
  const cantos = pag.cantos.map(p => ({ ...p }));
  _sc.cantosEdit = cantos;
  const desenhar = () => {
    const ctx = cv.getContext('2d');
    ctx.drawImage(pag.foto, 0, 0, cv.width, cv.height);
    ctx.beginPath(); cantos.forEach((p, k) => k ? ctx.lineTo(p.x * e, p.y * e) : ctx.moveTo(p.x * e, p.y * e)); ctx.closePath();
    ctx.lineWidth = 3; ctx.strokeStyle = '#43a047'; ctx.stroke();
    ctx.fillStyle = 'rgba(67,160,71,.15)'; ctx.fill();
    for (const p of cantos) { ctx.beginPath(); ctx.arc(p.x * e, p.y * e, 14, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke(); }
  };
  desenhar();
  // celular girou: refaz o tamanho, com os cantos no mesmo lugar da foto
  const girou = () => { if (!cv.isConnected) return removeEventListener('resize', girou); caber(); desenhar(); };
  addEventListener('resize', girou);
  const lupa = wrap.querySelector('#sc-lupa');
  let ativo = -1;
  cv.addEventListener('pointerdown', ev => {
    const b = cv.getBoundingClientRect(), x = (ev.clientX - b.left) / e, y = (ev.clientY - b.top) / e;
    let m = Infinity;
    cantos.forEach((p, k) => { const d = Math.hypot(p.x - x, p.y - y); if (d < m) { m = d; ativo = k; } });
    if (m * e > 60) { ativo = -1; return; }
    cv.setPointerCapture(ev.pointerId);
  });
  cv.addEventListener('pointermove', ev => {
    if (ativo < 0) return;
    const b = cv.getBoundingClientRect();
    const x = Math.min(pag.foto.width, Math.max(0, (ev.clientX - b.left) / e));
    const y = Math.min(pag.foto.height, Math.max(0, (ev.clientY - b.top) / e));
    cantos[ativo] = { x, y };
    desenhar();
    // lupa: 3× ao redor do canto, mostrada acima do dedo
    const lctx = lupa.getContext('2d'), z = 3, tam = 140 / z;
    lctx.fillStyle = '#000'; lctx.fillRect(0, 0, 140, 140);
    const lado = tam / e; // área da foto mostrada na lupa
    lctx.drawImage(pag.foto, x - lado / 2, y - lado / 2, lado, lado, 0, 0, 140, 140);
    lctx.strokeStyle = '#43a047'; lctx.lineWidth = 2;
    lctx.beginPath(); lctx.moveTo(70, 0); lctx.lineTo(70, 140); lctx.moveTo(0, 70); lctx.lineTo(140, 70); lctx.stroke();
    const ar = area.getBoundingClientRect();
    lupa.style.display = 'block';
    lupa.style.left = `${Math.min(ar.width - 150, Math.max(10, ev.clientX - ar.left - 70))}px`;
    lupa.style.top = `${Math.max(10, ev.clientY - ar.top - 190)}px`;
  });
  const soltar = () => { ativo = -1; lupa.style.display = 'none'; };
  cv.addEventListener('pointerup', soltar); cv.addEventListener('pointercancel', soltar);
}

function _scDescartarUltima() { _sc.paginas.pop(); _scTelaCamera(); }

async function _scCantosOk(i, recemCapturada) {
  const pag = _sc.paginas[i];
  _scSetTxt('Processando...');
  pag.cantos = _sc.cantosEdit.map(p => ({ ...p }));
  await new Promise(r => setTimeout(r, 30));
  await _scProcessarPagina(pag);
  if (recemCapturada) _scTelaCamera(); else _scTelaPagina(i);
}

// ── 4. Páginas ───────────────────────────────────────────────────

function _scTelaPaginas() {
  _scPararCamera();
  const wrap = document.getElementById('sc-wrap');
  const nomeTipo = (_SC_TIPOS.find(t => t[0] === _sc.tipo) || [])[1];
  const titulo = nomeTipo && _sc.tipo !== 'outro' ? nomeTipo : 'Documento';
  wrap.innerHTML = `
    <div class="scanner-topo">
      <button class="editor-btn" onclick="_scSair()">✕</button>
      <span>${escHTML(titulo)} · ${_sc.paginas.length} pág.</span>
      <button class="editor-btn editor-btn-ok" onclick="_scConcluir()" ${_sc.paginas.length ? '' : 'disabled'}>Concluir PDF</button>
    </div>
    <div style="flex:1;overflow:auto;padding:16px;display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:12px;align-content:start">
      ${_sc.paginas.map((p, i) => `
        <div style="text-align:center;cursor:pointer" onclick="_scTelaPagina(${i})">
          <img src="${_scMiniatura(p)}" style="width:100%;border-radius:6px;background:#fff">
          <div style="font-size:calc(12px * var(--ft, 1));opacity:.8;margin-top:4px">Página ${i + 1}${p.editada ? ' ✏️' : ''} · toque p/ editar</div>
        </div>`).join('')}
      <button class="scanner-opcao" style="min-height:140px;font-size:calc(15px * var(--ft, 1))" onclick="_scTelaCamera()">＋<br>Mais páginas</button>
      <button class="scanner-opcao" style="min-height:140px;font-size:calc(15px * var(--ft, 1))" onclick="_scEscolherArquivo('galeria')">${ic('imagem')}<br>Galeria</button>
      ${_sc.opcoes.projeto ? '' : `<button class="scanner-opcao" style="min-height:140px;font-size:calc(15px * var(--ft, 1))" onclick="_scEscolherArquivo('pdf')">${ic('documento')}<br>Arquivo PDF</button>`}
    </div>`;
}

function _scMiniatura(p) {
  const src = p.editada || p.final;
  const e = 240 / src.width;
  const c = document.createElement('canvas'); c.width = 240; c.height = Math.round(src.height * e);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}

function _scTelaPagina(i) {
  const p = _sc.paginas[i];
  if (!p) { _scTelaPaginas(); return; }
  const wrap = document.getElementById('sc-wrap');
  const modos = [['documento', 'Documento'], ['cinza', 'Cinza'], ['original', 'Original']];
  wrap.innerHTML = `
    <div class="scanner-topo">
      <button class="editor-btn" onclick="_scTelaPaginas()">←</button>
      <span>Página ${i + 1} de ${_sc.paginas.length}</span>
      <button class="editor-btn" onclick="_scApagarPagina(${i})">🗑️</button>
    </div>
    <div style="flex:1;display:flex;align-items:center;justify-content:center;padding:12px;overflow:hidden">
      <img src="${(p.editada || p.final).toDataURL('image/jpeg', 0.8)}" style="max-width:100%;max-height:100%;background:#fff;box-shadow:0 2px 12px rgba(0,0,0,.5)">
    </div>
    <div class="editor-barra">
      ${modos.map(([m, n]) => `<button class="editor-chip ${p.modo === m ? 'ativo' : ''}" onclick="_scModo(${i}, '${m}')">${n}</button>`).join('')}
    </div>
    <div class="editor-barra">
      ${p.foto ? `<button class="editor-chip" onclick="_scAjustarCantos(${i}, false)">⛶ Cantos</button>` : ''}
      ${i > 0 ? `<button class="editor-chip" onclick="_scMoverPagina(${i}, -1)">← Mover</button>` : ''}
      ${i < _sc.paginas.length - 1 ? `<button class="editor-chip" onclick="_scMoverPagina(${i}, 1)">Mover →</button>` : ''}
      <button class="editor-chip" onclick="_scGirarPagina(${i})">⟳ Girar</button>
    </div>
    <div class="editor-barra" style="padding-bottom:max(12px, env(safe-area-inset-bottom))">
      <button class="editor-btn editor-btn-ok" style="width:100%;max-width:420px;height:48px" onclick="_scMarcar(${i})">✏️ Editar: formas, textos, cores, zoom</button>
    </div>`;
}

function _scAvisoEdicao(p) {
  if (p.estado && !confirm('As marcações desta página serão perdidas. Continuar?')) return false;
  p.estado = null; return true;
}
// trocar o modo mantém as marcações (mesma geometria)
function _scModo(i, m) { const p = _sc.paginas[i]; p.modo = m; _scRenderPagina(p); _scTelaPagina(i); }
function _scGirarPagina(i) { const p = _sc.paginas[i]; if (!_scAvisoEdicao(p)) return; p.rot = (p.rot + 1) % 4; _scRenderPagina(p); _scTelaPagina(i); }
function _scMoverPagina(i, d) {
  const j = i + d;
  [_sc.paginas[i], _sc.paginas[j]] = [_sc.paginas[j], _sc.paginas[i]];
  _scTelaPagina(j);
}
function _scApagarPagina(i) {
  if (!confirm(`Apagar a página ${i + 1}?`)) return;
  _sc.paginas.splice(i, 1); _scTelaPaginas();
}
function _scMarcar(i) {
  const p = _sc.paginas[i];
  abrirEditorImagem(p.final, {
    titulo: `Página ${i + 1}`, marcaTexto: true, maxLado: 3508, estado: p.estado,
    onConcluir: (c, estado) => { p.estado = estado; p.editada = estado ? c : null; _scTelaPagina(i); },
  });
}

// ── 5. PDF ───────────────────────────────────────────────────────

async function _scConcluir() {
  if (!_sc.paginas.length) return;
  const btn = document.querySelector('#sc-wrap .editor-btn-ok');
  if (btn) { btn.disabled = true; btn.textContent = 'Gerando...'; }
  try {
    const imgs = [];
    for (const p of _sc.paginas) {
      const c = p.editada || p.final;
      const blob = await canvasParaBlob(c, 0.88);
      imgs.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height });
    }
    const pdf = gerarPDFdeJPEGs(imgs);
    const blob = new Blob([pdf], { type: 'application/pdf' });
    const data = diaLocal();
    const doc = {
      id: crypto.randomUUID(),
      nome: `${_sc.tipo === 'outro' ? 'documento' : _sc.tipo}_${data}_${Date.now() % 100000}.pdf`,
      base64: await blobParaBase64(blob),
      tipo: _sc.tipo, paginas: imgs.length,
      url_local: URL.createObjectURL(blob),
      miniatura: _scMiniatura(_sc.paginas[0]),
      projeto: await _scCriarProjeto(),
    };
    const cb = _sc.opcoes.onConcluir;
    _sc.paginas = [];
    _scFechar();
    mostrarToast(`PDF com ${doc.paginas} página(s) pronto ✓`, 'ok');
    await cb?.(doc);
  } catch (e) {
    mostrarToast('Erro ao gerar PDF: ' + e.message, 'erro');
    if (btn) { btn.disabled = false; btn.textContent = 'Concluir PDF'; }
  }
}

// PDF mínimo: uma imagem JPEG por página (A4 de largura, altura proporcional)
function gerarPDFdeJPEGs(imgs) {
  const enc = new TextEncoder();
  const partes = []; let tam = 0; const offs = [];
  const add = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; partes.push(b); tam += b.length; };
  const obj = (n, corpo) => { offs[n] = tam; add(`${n} 0 obj\n`); corpo(); add('\nendobj\n'); };
  const n = imgs.length;
  add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const kids = imgs.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  obj(1, () => add('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => add(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`));
  imgs.forEach((im, i) => {
    const pg = 3 + i * 3, ct = pg + 1, xo = pg + 2;
    const L = 595.28, A = +(L * im.h / im.w).toFixed(2);
    obj(pg, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${L} ${A}] /Resources << /XObject << /Im${i} ${xo} 0 R >> >> /Contents ${ct} 0 R >>`));
    const cmd = `q ${L} 0 0 ${A} 0 0 cm /Im${i} Do Q`;
    obj(ct, () => { add(`<< /Length ${cmd.length} >>\nstream\n`); add(cmd); add('\nendstream'); });
    obj(xo, () => {
      add(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpeg.length} >>\nstream\n`);
      add(im.jpeg); add('\nendstream');
    });
  });
  const total = 3 + n * 3;
  const xref = tam;
  let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let k = 1; k < total; k++) x += `${String(offs[k]).padStart(10, '0')} 00000 n \n`;
  add(x);
  add(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  const out = new Uint8Array(tam); let p = 0;
  for (const b of partes) { out.set(b, p); p += b.length; }
  return out;
}
