// patrimonio-sc — Leitor de plaquetas pela câmera (Etapa 4)
// BarcodeDetector (Chrome Android) + número impresso (leitor-numero.js)

const _cam = {
  ativa: false, stream: null, track: null, deviceId: null, lentes: [],
  opcoes: {}, leituras: {}, zoom: 2, lanterna: false, hd: false,
  confirmandoOCR: false, numOCR: null, congelada: false,
  loopId: null, ultimaOCR: 0, ocrOcupado: false, ocrTentativa: 0,
  pinca: null,
};

// ── Abrir / fechar ───────────────────────────────────────────────

async function abrirCamera(opcoes = {}) {
  if (_cam.ativa) { fecharCamera(); return; }
  _cam.ativa = true; _cam.opcoes = opcoes;
  const foto = opcoes.modo === 'foto';
  // zoom guardado à parte: plaqueta começa em 2×, foto do bem em 1×
  if (foto) { _cam.zoomLeitura = _cam.zoom; _cam.zoom = 1; }
  else if (_cam.zoomLeitura) { _cam.zoom = _cam.zoomLeitura; _cam.zoomLeitura = 0; }
  _cam.leituras = {}; _cam.confirmandoOCR = false; _cam.numOCR = null; _cam.congelada = false;
  _cam.ultimaOCR = Date.now(); _cam.lanterna = false; _cam.ultimoCont = null;
  if (!foto) _lnGetWorker().catch(() => {}); // já deixa o leitor de números pronto

  _cam.lenteManual = false;
  _criarUICamera();
  if (foto) _camModoFoto();
  try {
    const inicial = ajuste('lente') || _cam.deviceId;
    try { await _camIniciarStream(inicial); }
    catch (e) { if (!inicial) throw e; salvarAjuste('lente', ''); await _camIniciarStream(null); } // lente salva sumiu
    if (_camEhFrontal(_cam.track)) { _cam.deviceId = null; await _camIniciarStream(null); }
    if (!foto) {
      _camLoop();
      if (ajuste('lanterna_scanner') && !_cam.lanterna && _camCaps().torch) _camToggleLuz();
    }
  } catch {
    fecharCamera();
    mostrarToast('Câmera indisponível', 'info');
    if (foto) opcoes.onFalha?.();
    else setTimeout(() => _camAbrirDigitar(), 300);
  }
}

async function _camIniciarStream(deviceId, vistas = new Set()) {
  _camPararStream();
  const res = _cam.hd ? { width: { ideal: 4096 }, height: { ideal: 2160 } }
                      : { width: { ideal: 2560 }, height: { ideal: 1440 } };
  // Sem lente escolhida: EXIGE a traseira (o "ideal" deixava alguns aparelhos abrirem a frontal)
  const tentativas = deviceId
    ? [{ deviceId: { exact: deviceId }, ...res }, { deviceId: { exact: deviceId } }]
    : [{ facingMode: { exact: 'environment' }, ...res }, { facingMode: { exact: 'environment' } },
       { facingMode: { ideal: 'environment' }, ...res }, { facingMode: 'environment' }];
  let erro;
  for (const video of tentativas) {
    try { _cam.stream = await navigator.mediaDevices.getUserMedia({ video }); break; } catch (e) { erro = e; }
  }
  if (!_cam.stream) throw erro;
  _cam.track = _cam.stream.getVideoTracks()[0];
  // abriu a frontal mesmo assim? procura uma traseira
  if (_camEhFrontal(_cam.track) && !_cam.lenteManual) {
    await _camListarLentes();
    vistas.add(_cam.track.getSettings?.().deviceId);
    const alt = _cam.lentes.find(id => !vistas.has(id));
    if (alt) return _camIniciarStream(alt, vistas);
  }
  _cam.deviceId = _cam.track.getSettings?.().deviceId || deviceId || null;

  const vid = document.getElementById('cam-vid');
  if (vid) { vid.srcObject = _cam.stream; await vid.play().catch(() => {}); }

  await _camListarLentes();
  // Na 1ª abertura, se a lente escolhida não tem lanterna, procura a principal (que tem)
  if (!deviceId && !_camCaps().torch) await _camProcurarLenteComLuz();

  await _camAplicarFoco('continuous');
  await _camZoom(_cam.zoom);
  _camAtualizarBotoes();
}

function _camPararStream() {
  if (_cam.stream) { _cam.stream.getTracks().forEach(t => t.stop()); }
  _cam.stream = null; _cam.track = null;
}

function fecharCamera() {
  if (_cam.loopId) { cancelAnimationFrame(_cam.loopId); _cam.loopId = null; }
  _camPararStream();
  document.getElementById('cam-wrap')?.remove();
  _cam.ativa = false; _cam.lanterna = false; _cam.congelada = false;
}

function _camCaps() {
  try { return _cam.track?.getCapabilities?.() || {}; } catch { return {}; }
}

// ── Lentes ───────────────────────────────────────────────────────

async function _camListarLentes() {
  try {
    const devs = await navigator.mediaDevices.enumerateDevices();
    const vids = devs.filter(d => d.kind === 'videoinput');
    const traseiras = vids.filter(d => /back|rear|traseira|environment/i.test(d.label));
    const semFrontal = vids.filter(d => !/front|frontal|user|selfie/i.test(d.label));
    _cam.lentes = (traseiras.length ? traseiras : semFrontal.length ? semFrontal : vids).map(d => d.deviceId);
  } catch { _cam.lentes = []; }
}

function _camEhFrontal(track) {
  try { return track?.getSettings?.().facingMode === 'user' || /front|frontal|selfie/i.test(track?.label || ''); }
  catch { return false; }
}

async function _camProcurarLenteComLuz() {
  const original = _cam.deviceId;
  if (!original || _cam.lentes.length < 2) return;
  _camPararStream(); // alguns Android não abrem duas câmeras ao mesmo tempo
  for (const id of _cam.lentes) {
    if (id === original) continue;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: id } } });
      const t = s.getVideoTracks()[0];
      const temLuz = !!t.getCapabilities?.().torch && !_camEhFrontal(t);
      s.getTracks().forEach(x => x.stop());
      if (temLuz) { await _camIniciarStream(id); return; }
    } catch {}
  }
  await _camIniciarStream(original); // nenhuma tem lanterna: volta à original
}

async function _camTrocarLente() {
  if (_cam.lentes.length < 2) { mostrarToast('Só uma lente disponível', 'info'); return; }
  const i = _cam.lentes.indexOf(_cam.deviceId);
  const prox = _cam.lentes[(i + 1) % _cam.lentes.length];
  _cam.lanterna = false;
  _cam.lenteManual = true;
  try {
    await _camIniciarStream(prox);
    if (ajuste('lembrar_lente')) { salvarAjuste('lente', prox); salvarAjuste('lente_nome', `Lente ${_cam.lentes.indexOf(prox) + 1} (trocada na câmera)`); }
    mostrarToast(`Lente ${_cam.lentes.indexOf(prox) + 1} de ${_cam.lentes.length}`, 'info');
  } catch { mostrarToast('Não foi possível trocar a lente', 'erro'); }
}

async function _camToggleHD() {
  _cam.hd = !_cam.hd;
  const luz = _cam.lanterna;
  try {
    await _camIniciarStream(_cam.deviceId);
    if (luz) { _cam.lanterna = false; await _camToggleLuz(); }
    const s = _cam.track?.getSettings?.() || {};
    mostrarToast(`${_cam.hd ? 'Alta resolução' : 'Resolução normal'} (${s.width || '?'}×${s.height || '?'})`, 'info');
  } catch { _cam.hd = !_cam.hd; mostrarToast('Resolução não suportada', 'erro'); }
}

// ── Interface ────────────────────────────────────────────────────

function _criarUICamera() {
  const wrap = document.createElement('div');
  wrap.id = 'cam-wrap';
  wrap.className = 'camera-view';
  wrap.innerHTML = `
    <span class="camera-status" id="cam-txt">Aponte para a plaqueta</span>
    <video id="cam-vid" class="camera-video" autoplay playsinline muted></video>
    <img id="cam-congelada" class="camera-video" style="display:none;position:absolute;inset:0;height:100%;object-fit:contain;background:#000" alt="">
    <div class="camera-overlay">
      <div class="camera-moldura" id="cam-moldura"></div>
    </div>
    <div id="cam-foco" class="camera-foco" style="display:none"></div>
    <div id="cam-res" class="camera-resultado" style="display:none"></div>
    <div id="cam-ocr-box" style="display:none;position:absolute;bottom:120px;left:50%;transform:translateX(-50%);text-align:center;z-index:10">
      <div style="background:rgba(0,0,0,.85);color:#fff;padding:14px 24px;border-radius:14px;margin-bottom:12px">
        <div id="cam-ocr-aviso" style="font-size:calc(12px * var(--ft, 1));color:#ffd700;margin-bottom:6px">⚠️ Lido pelo número impresso. Confira!</div>
        <div id="cam-ocr-num" style="font-size:32px;font-weight:700;letter-spacing:.12em"></div>
      </div>
      <div style="display:flex;gap:12px;justify-content:center">
        <button class="camera-btn" onclick="_camCancelarOCR()" title="Ler de novo">↺</button>
        <button class="camera-btn camera-btn-foto" onclick="_camConfirmarOCR()">✓</button>
      </div>
    </div>
    <div id="cam-congelada-acoes" style="display:none;position:absolute;bottom:120px;left:0;right:0;justify-content:center;gap:12px;z-index:10">
      <button class="camera-zoom-btn" onclick="_camDescongelar()">↺ Voltar à câmera</button>
      <button class="camera-zoom-btn" onclick="fecharCamera();_camAbrirDigitar()">⌨ Digitar</button>
    </div>
    <div class="camera-controles" id="cam-controles">
      <button class="camera-btn" id="cam-btn-luz" onclick="_camToggleLuz()" style="opacity:.6" title="Lanterna">🔦</button>
      <button class="camera-btn" id="cam-btn-lente" onclick="_camTrocarLente()" title="Trocar lente">🔄</button>
      <button class="camera-btn camera-btn-foto" onclick="_camFotoReserva()" title="Foto em resolução máxima">📷</button>
      <button class="camera-zoom-btn" id="cam-btn-zoom" onclick="_camTrocarZoom()">2×</button>
      <button class="camera-zoom-btn" id="cam-btn-hd" onclick="_camToggleHD()">HD</button>
    </div>
    <button onclick="fecharCamera()"
      style="position:absolute;top:16px;right:16px;width:40px;height:40px;border-radius:50%;border:none;background:rgba(255,255,255,.18);color:#fff;font-size:20px;cursor:pointer;z-index:10">✕</button>
    <button id="cam-btn-digitar" onclick="fecharCamera();_camAbrirDigitar()"
      style="position:absolute;bottom:120px;left:50%;transform:translateX(-50%);padding:8px 18px;border-radius:20px;border:1px solid rgba(255,255,255,.4);background:rgba(0,0,0,.3);color:#fff;font-size:calc(13px * var(--ft, 1));cursor:pointer;white-space:nowrap">⌨ Digitar número</button>
  `;
  document.body.appendChild(wrap);

  const vid = wrap.querySelector('#cam-vid');
  vid.addEventListener('click', _camToqueFoco);
  vid.addEventListener('touchstart', _camPincaInicio, { passive: true });
  vid.addEventListener('touchmove', _camPincaMove, { passive: true });
  vid.addEventListener('touchend', () => { _cam.pinca = null; }, { passive: true });
}

function _camAtualizarBotoes() {
  const caps = _camCaps();
  const luz = document.getElementById('cam-btn-luz');
  if (luz) { luz.style.opacity = _cam.lanterna ? '1' : (caps.torch ? '.6' : '.3'); luz.style.background = _cam.lanterna ? 'rgba(255,215,0,.6)' : ''; }
  const lente = document.getElementById('cam-btn-lente');
  if (lente) lente.style.display = _cam.lentes.length > 1 ? '' : 'none';
  const hd = document.getElementById('cam-btn-hd');
  if (hd) { hd.style.background = _cam.hd ? 'rgba(255,255,255,.85)' : ''; hd.style.color = _cam.hd ? '#000' : ''; }
  const z = document.getElementById('cam-btn-zoom');
  if (z) z.textContent = `${Math.round(_cam.zoom * 10) / 10}×`;
}

// ── Loop de leitura ao vivo ──────────────────────────────────────

let _camDetector = null;
function _camGetDetector() {
  if (!_camDetector && 'BarcodeDetector' in window) {
    try { _camDetector = new BarcodeDetector({ formats: ['code_128', 'code_39', 'code_93', 'ean_13', 'ean_8', 'upc_a', 'codabar', 'itf'] }); } catch {}
  }
  return _camDetector;
}

async function _camLoop() {
  const vid = document.getElementById('cam-vid');
  if (!_cam.ativa) return;
  if (!vid || _cam.confirmandoOCR || _cam.congelada) {
    _cam.loopId = requestAnimationFrame(_camLoop);
    return;
  }

  const detector = _camGetDetector();
  if (detector && vid.readyState >= 2 && vid.videoWidth) {
    try {
      // só a área dentro do retângulo (o que está no escuro é ignorado)
      const res = await detector.detect(_camRecorteCor(vid, _camAreaMoldura(vid), 0, 1280));
      for (const r of res) {
        const n = _camNum6(r.rawValue);
        if (n) { _cam.ultimoFormato = r.format; etqLembrarFormato(r.format); _camRegistrar(n, 'barcode'); }
      }
    } catch {}
  }

  // OCR: após 3s sem leitura de código de barras, a cada ~1,5s
  if (!_cam.ocrOcupado && !_camTemConfirmacao() && Date.now() - _cam.ultimaOCR > (_cam.ocrTentativa ? 1500 : 3000)) {
    _cam.ultimaOCR = Date.now();
    _camOCRAoVivo(vid);
  }

  if (_cam.ativa) _cam.loopId = requestAnimationFrame(_camLoop);
}

function _camNum6(str) {
  const d = String(str || '').replace(/\D/g, '');
  if (d.length === 6) return d;
  return null; // códigos que não tenham exatamente 6 dígitos são ignorados
}

function _camRegistrar(num, tipo) {
  if (_cam.opcoes.continuo && num === _cam.ultimoCont) return; // mesma plaqueta ainda na frente da câmera
  const chave = tipo + '_' + num;
  _cam.leituras[chave] = (_cam.leituras[chave] || 0) + 1;
  _camSetTxt(`${num}...`);
  if (_cam.leituras[chave] >= 3) _camConcluir(num);
}

function _camTemConfirmacao() {
  return Object.values(_cam.leituras).some(v => v >= 3);
}

// ── OCR ──────────────────────────────────────────────────────────

// Área da moldura no vídeo (o vídeo usa object-fit: cover)
function _camAreaMoldura(vid) {
  const mold = document.getElementById('cam-moldura');
  const vw = vid.videoWidth, vh = vid.videoHeight;
  if (!mold || !vw) return { x: vw * 0.15, y: vh * 0.35, w: vw * 0.7, h: vh * 0.3 };
  const rv = vid.getBoundingClientRect(), rm = mold.getBoundingClientRect();
  const esc = Math.max(rv.width / vw, rv.height / vh);
  const offX = (rv.width - vw * esc) / 2, offY = (rv.height - vh * esc) / 2;
  const margem = 0.04; // folga mínima (borda do retângulo), nada do que está no escuro
  let x = (rm.left - rv.left - offX) / esc, y = (rm.top - rv.top - offY) / esc;
  let w = rm.width / esc, h = rm.height / esc;
  x -= w * margem; y -= h * margem; w *= 1 + 2 * margem; h *= 1 + 2 * margem;
  x = Math.max(0, x); y = Math.max(0, y);
  w = Math.min(vw - x, w); h = Math.min(vh - y, h);
  return { x, y, w, h };
}

async function _camOCRAoVivo(vid) {
  if (vid.readyState < 2) return;
  _cam.ocrOcupado = true;
  try {
    _cam.ocrTentativa++;
    // quadro parado: o vídeo continua andando enquanto lê
    const quadro = _camRecorteCor(vid, _camAreaMoldura(vid), 0, 1600);
    const r = await lerNumeroImpresso([{ fonte: quadro, r: { x: 0, y: 0, w: quadro.width, h: quadro.height } }],
      { rapido: true, limite: 2500, continuar: () => _cam.ativa && !_cam.congelada && !_cam.confirmandoOCR });
    if (r && r.conf >= 60 && !_cam.confirmandoOCR && !_cam.congelada && !(_cam.opcoes.continuo && r.num === _cam.ultimoCont)) {
      const chave = 'ocr_' + r.num;
      _cam.leituras[chave] = (_cam.leituras[chave] || 0) + 1;
      _camSetTxt(`${r.num}?${r.graus ? ' (invertida)' : ''}`);
      if (_cam.leituras[chave] >= 2) _camMostrarOCR(r.num);
    }
  } catch {}
  _cam.ultimaOCR = Date.now();
  _cam.ocrOcupado = false;
}

// incerta = leitura fraca: pede confirmação mesmo com o ajuste desligado
function _camMostrarOCR(num, incerta = false) {
  if (_cam.confirmandoOCR) return;
  if (!incerta && !ajuste('confirmar_ocr')) { _camConcluir(num); return; }
  _cam.confirmandoOCR = true; _cam.numOCR = num;
  avisoLeitura([40, 40, 40]);
  const box = document.getElementById('cam-ocr-box');
  if (box) {
    box.style.display = 'block';
    document.getElementById('cam-ocr-num').textContent = num;
    document.getElementById('cam-ocr-aviso').textContent = incerta
      ? '⚠️ Imagem difícil, leitura incerta. Confira cada dígito!' : '⚠️ Lido pelo número impresso. Confira!';
  }
  document.getElementById('cam-congelada-acoes')?.style.setProperty('display', 'none');
  _camMostrarDigitar(false);
}

function _camConfirmarOCR() {
  const num = _cam.numOCR;
  _cam.numOCR = null; // toque duplo não conta duas vezes
  if (num) _camConcluir(num);
}

function _camCancelarOCR() {
  _cam.confirmandoOCR = false; _cam.numOCR = null; _cam.leituras = {};
  _cam.ultimaOCR = Date.now();
  const box = document.getElementById('cam-ocr-box');
  if (box) box.style.display = 'none';
  _camDescongelar();
}

function _camMostrarDigitar(sim) {
  const b = document.getElementById('cam-btn-digitar');
  if (b) b.style.display = sim ? '' : 'none';
}

function _camConcluir(num) {
  avisoLeitura(100);
  if (_cam.opcoes.continuo) { _camConcluirContinuo(num); return; }
  const res = document.getElementById('cam-res');
  if (res) { res.textContent = `${num} lido ✓`; res.style.display = 'block'; }
  document.getElementById('cam-ocr-box')?.style.setProperty('display', 'none');
  _camSetTxt('Lido! ✓');
  if (_cam.ultimoFormato) console.info('[camera] formato do código de barras:', _cam.ultimoFormato);
  const cb = _cam.opcoes.onLeitura;
  _cam.confirmandoOCR = true; // trava o loop
  setTimeout(() => { fecharCamera(); if (cb) cb(num); }, 700);
}

// Modo contínuo (inventário): a câmera fica aberta e mostra o resultado de cada leitura
const _CAM_COR_RES = { ok: 'rgba(30,140,70,.92)', aviso: 'rgba(217,130,43,.95)', erro: 'rgba(200,50,40,.95)', info: 'rgba(60,60,60,.9)' };
async function _camConcluirContinuo(num) {
  _cam.confirmandoOCR = true; _cam.ultimoCont = num;
  document.getElementById('cam-ocr-box')?.style.setProperty('display', 'none');
  let msg = null;
  try { msg = await _cam.opcoes.onLeitura?.(num); } catch (e) { msg = { texto: 'Erro: ' + e.message, tipo: 'erro' }; }
  const res = document.getElementById('cam-res');
  if (res) {
    res.textContent = msg?.texto || `${num} lido ✓`;
    res.style.display = 'block'; res.style.whiteSpace = 'normal'; res.style.maxWidth = '90vw'; res.style.textAlign = 'center';
    res.style.background = _CAM_COR_RES[msg?.tipo] || '';
  }
  if (msg?.vibrar && ajuste('vibrar') && navigator.vibrate) navigator.vibrate(msg.vibrar);
  _camSetTxt(msg?.contador || 'Aponte para a próxima plaqueta');
  _camMostrarDigitar(true);
  setTimeout(() => {
    if (!_cam.ativa) return;
    if (_cam.congelada) { // leu por foto: volta para a câmera (antes ficava presa na foto)
      _camDescongelar();
      _camSetTxt(msg?.contador || 'Aponte para a próxima plaqueta');
    }
    _cam.leituras = {}; _cam.numOCR = null; _cam.confirmandoOCR = false;
    _cam.ocrTentativa = 0; _cam.ultimaOCR = Date.now();
  }, 900);
}

function _camSetTxt(msg) {
  const el = document.getElementById('cam-txt');
  if (el) el.textContent = msg;
}

// ── Zoom, pinça, foco, lanterna ──────────────────────────────────

async function _camZoom(z) {
  if (!_cam.track) return;
  const caps = _camCaps();
  if (!caps.zoom) return;
  const v = Math.min(Math.max(z, caps.zoom.min), caps.zoom.max);
  _cam.zoom = v;
  try { await _cam.track.applyConstraints({ advanced: [{ zoom: v }] }); } catch {}
}

async function _camTrocarZoom() {
  const niveis = [1, 2, 3, 5];
  const atual = niveis.findIndex(n => n >= _cam.zoom - 0.05);
  const prox = niveis[(atual + 1) % niveis.length];
  if (!_camCaps().zoom) { mostrarToast('Zoom não suportado nesta lente', 'info'); return; }
  await _camZoom(prox);
  _camAtualizarBotoes();
}

function _camDistToques(e) {
  const [a, b] = e.touches;
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}
function _camPincaInicio(e) {
  if (e.touches.length === 2) _cam.pinca = { d: _camDistToques(e), z: _cam.zoom };
}
let _camPincaT = 0;
function _camPincaMove(e) {
  if (!_cam.pinca || e.touches.length !== 2) return;
  const agora = Date.now();
  if (agora - _camPincaT < 60) return;
  _camPincaT = agora;
  _camZoom(_cam.pinca.z * (_camDistToques(e) / _cam.pinca.d)).then(_camAtualizarBotoes);
}

async function _camAplicarFoco(modo, ponto) {
  if (!_cam.track) return;
  const caps = _camCaps();
  const adv = {};
  if (caps.focusMode?.includes(modo)) adv.focusMode = modo;
  if (ponto && caps.pointsOfInterest !== undefined) adv.pointsOfInterest = [ponto];
  if (!Object.keys(adv).length) return false;
  try { await _cam.track.applyConstraints({ advanced: [adv] }); return true; } catch { return false; }
}

async function _camToqueFoco(e) {
  const vid = e.currentTarget;
  const r = vid.getBoundingClientRect();
  const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
  const f = document.getElementById('cam-foco');
  if (f) {
    f.style.left = `${e.clientX - 30}px`; f.style.top = `${e.clientY - 30}px`;
    f.style.display = 'block';
    clearTimeout(f._t); f._t = setTimeout(() => { f.style.display = 'none'; }, 900);
  }
  const ok = await _camAplicarFoco('single-shot', { x: px, y: py })
          || await _camAplicarFoco('manual', { x: px, y: py });
  // volta ao foco contínuo depois de alguns segundos
  setTimeout(() => _camAplicarFoco('continuous'), 4000);
  if (!ok) _camAplicarFoco('continuous');
}

async function _camToggleLuz() {
  if (!_cam.track || _cam.ligandoLuz) return;
  _cam.ligandoLuz = true;
  const quer = !_cam.lanterna;
  const btn = document.getElementById('cam-btn-luz');
  if (btn) btn.style.opacity = '.4';
  let ok = await _camAplicarLuz(quer);

  if (!ok && quer) {
    // 2ª tentativa: reabre a mesma lente e liga logo em seguida
    try { await _camIniciarStream(_cam.deviceId); ok = await _camAplicarLuz(true); } catch {}
  }
  if (!ok && quer) {
    // 3ª tentativa: outras lentes traseiras
    const original = _cam.deviceId;
    for (const id of _cam.lentes) {
      if (id === original) continue;
      try {
        await _camIniciarStream(id);
        if (!_camCaps().torch) continue;
        if (await _camAplicarLuz(true)) { ok = true; mostrarToast('Lanterna ligada (troquei de lente)', 'info'); break; }
      } catch {}
    }
    if (!ok) { try { await _camIniciarStream(original); } catch {} }
  }

  _cam.lanterna = ok ? quer : false;
  _cam.ligandoLuz = false;
  _camAtualizarBotoes();
  if (!ok && quer) {
    const caps = _camCaps(), set = _cam.track?.getSettings?.() || {};
    const n = _cam.lentes.indexOf(_cam.deviceId) + 1;
    mostrarToast(`Lanterna não acendeu · lente ${n || '?'}/${_cam.lentes.length} · suporte:${caps.torch ? 'sim' : 'não'} · estado:${set.torch}`, 'erro');
    console.warn('[camera] lanterna', { caps, set, lentes: _cam.lentes, ua: navigator.userAgent });
  }
}

// Tenta várias formas de aplicar a lanterna e confere se ficou ligada de verdade
async function _camAplicarLuz(v) {
  const t = _cam.track;
  if (!t) return false;
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const formas = [
    { advanced: [{ torch: v }] },
    { torch: v },
    { advanced: [{ torch: v, focusMode: 'continuous' }] },
  ];
  for (const c of formas) {
    try {
      await t.applyConstraints(c);
      await espera(200);
      const st = t.getSettings?.() || {};
      if (st.torch === v) return true;
      if (st.torch === undefined && _camCaps().torch) return true; // navegador não informa o estado
    } catch {}
  }
  return false;
}

// ── Foto em resolução máxima (imagem parada) ─────────────────────

const _camLimite = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('demorou')), ms))]);

// Devolve as imagens do momento do toque: a foto do sensor inteiro e o quadro do vídeo.
// Uma cobre a outra: a foto tem mais detalhe, mas às vezes sai tremida ou sem foco.
async function _camCapturarMaxima() {
  const vid = document.getElementById('cam-vid');
  const imagens = [];
  if (vid && vid.readyState >= 2 && vid.videoWidth) {
    const c = document.createElement('canvas');
    c.width = vid.videoWidth; c.height = vid.videoHeight;
    c.getContext('2d').drawImage(vid, 0, 0);
    imagens.push({ fonte: c, w: c.width, h: c.height });
  }
  if ('ImageCapture' in window && _cam.track) {
    let opts = {};
    const ic = new ImageCapture(_cam.track);
    try {
      const pc = await _camLimite(ic.getPhotoCapabilities(), 1500);
      if (pc.imageWidth?.max) opts = { imageWidth: pc.imageWidth.max, imageHeight: pc.imageHeight.max };
      if (_cam.lanterna && pc.fillLightMode?.includes('flash')) opts.fillLightMode = 'flash';
    } catch {}
    // alguns aparelhos recusam a resolução máxima: tenta de novo no padrão
    for (const o of Object.keys(opts).length ? [opts, {}] : [{}]) {
      try {
        const blob = await _camLimite(ic.takePhoto(o), 5000);
        const bmp = await createImageBitmap(blob);
        imagens.unshift({ fonte: bmp, w: bmp.width, h: bmp.height, blob });
        break;
      } catch {}
    }
    // takePhoto pode desligar a lanterna em alguns aparelhos: religa
    if (_cam.lanterna) _cam.track?.applyConstraints({ advanced: [{ torch: true }] }).catch(() => {});
  }
  if (!imagens.length) return null;
  const p = imagens[0];
  return { imagens, w: p.w, h: p.h, url: p.blob ? URL.createObjectURL(p.blob) : p.fonte.toDataURL('image/jpeg', 0.9) };
}

async function _camFotoReserva() {
  if (_cam.congelada || (_cam.confirmandoOCR && !_cam.numOCR)) return; // já concluindo uma leitura
  // número ainda na tela esperando confirmação: a foto nova vale no lugar dele
  _cam.confirmandoOCR = false; _cam.numOCR = null;
  document.getElementById('cam-ocr-box')?.style.setProperty('display', 'none');
  document.getElementById('cam-res')?.style.setProperty('display', 'none');
  const vid = document.getElementById('cam-vid');
  // guarda a área da moldura antes de congelar
  const moldura = vid && vid.videoWidth ? { ..._camAreaMoldura(vid), vw: vid.videoWidth, vh: vid.videoHeight } : null;

  _cam.congelada = true;
  const vez = _cam.fotoVez = (_cam.fotoVez || 0) + 1;
  const vale = () => _cam.ativa && _cam.congelada && _cam.fotoVez === vez;
  _camMostrarDigitar(false);
  _camSetTxt('📷 Capturando, segure firme...');
  const foto = await _camCapturarMaxima();
  if (!vale()) return;
  if (!foto) { _camDescongelar(); mostrarToast('Não foi possível capturar', 'erro'); return; }

  const img = document.getElementById('cam-congelada');
  if (img) { img.src = foto.url; img.style.display = 'block'; }
  document.getElementById('cam-moldura')?.style.setProperty('visibility', 'hidden');
  _camSetTxt('🔍 Analisando a foto...');

  let num = null, semLeitor = false;
  try { num = await _camAnalisarFoto(foto, moldura, vale); }
  catch (e) { semLeitor = true; console.warn('[camera] leitura da foto', e); }
  if (!vale()) return;
  if (num?.barcode) { _camConcluir(num.num); return; }
  if (num) {
    _camSetTxt(num.graus ? `Lido na foto (plaqueta girada ${num.graus}°)` : 'Lido na foto');
    _camMostrarOCR(num.num, !num.seguro);
    return;
  }

  _camSetTxt(semLeitor ? 'Leitor de números não carregou. Verifique a internet' : 'Não consegui ler. Chegue mais perto e tente de novo');
  const acoes = document.getElementById('cam-congelada-acoes');
  if (acoes) acoes.style.display = 'flex';
}

// Onde a moldura do vídeo cai na foto. A foto (4:3) mostra mais que o vídeo (16:9), com o mesmo centro
function _camMolduraNaFoto(m, w, h) {
  if (!m || (m.vw > m.vh) !== (w > h)) return { x: w * 0.1, y: h * 0.25, w: w * 0.8, h: h * 0.5 };
  const esc = Math.min(w / m.vw, h / m.vh);
  return { x: (w - m.vw * esc) / 2 + m.x * esc, y: (h - m.vh * esc) / 2 + m.y * esc, w: m.w * esc, h: m.h * esc };
}

function _camAmpliar(r, fator, w, h) {
  const x = Math.max(0, r.x - r.w * (fator - 1) / 2), y = Math.max(0, r.y - r.h * (fator - 1) / 2);
  return { x, y, w: Math.min(w - x, r.w * fator), h: Math.min(h - y, r.h * fator) };
}

async function _camAnalisarFoto(foto, moldura, vale) {
  // Do mais provável ao menos provável: retângulo e, se não achar, uma área maior em volta
  const alvos = [];
  for (const fator of [1.1, 1.8]) {
    for (const i of foto.imagens) alvos.push({ fonte: i.fonte, r: _camAmpliar(_camMolduraNaFoto(moldura, i.w, i.h), fator, i.w, i.h) });
  }

  // 1) Código de barras (o detector já lê em qualquer direção; testa também girado e em outros tamanhos)
  const det = _camGetDetector();
  if (det) {
    for (const { fonte, r } of alvos) {
      for (const [g, lado] of [[0, 1600], [90, 1600], [0, 900]]) {
        if (!vale()) return null;
        try {
          for (const b of await det.detect(_camRecorteCor(fonte, r, g, lado))) {
            const n = _camNum6(b.rawValue);
            if (n) { _cam.ultimoFormato = b.format; etqLembrarFormato(b.format); return { num: n, barcode: true }; }
          }
        } catch {}
      }
    }
  }

  // 2) Número impresso
  _camSetTxt('🔍 Lendo o número impresso...');
  return lerNumeroImpresso(alvos, { continuar: vale });
}

// Recorte colorido (para o detector de código de barras), limitado a `maxLado` px
function _camRecorteCor(fonte, r, graus, maxLado) {
  const esc = Math.min(1, maxLado / Math.max(r.w, r.h));
  const w = Math.round(r.w * esc), h = Math.round(r.h * esc);
  const c = document.createElement('canvas');
  const lado = graus % 180 !== 0;
  c.width = lado ? h : w; c.height = lado ? w : h;
  const ctx = c.getContext('2d');
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate(graus * Math.PI / 180);
  ctx.drawImage(fonte, r.x, r.y, r.w, r.h, -w / 2, -h / 2, w, h);
  return c;
}

function _camDescongelar() {
  const img = document.getElementById('cam-congelada');
  if (img) { if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src); img.style.display = 'none'; img.removeAttribute('src'); }
  document.getElementById('cam-congelada-acoes')?.style.setProperty('display', 'none');
  document.getElementById('cam-moldura')?.style.setProperty('visibility', 'visible');
  _camMostrarDigitar(true);
  _cam.congelada = false; _cam.confirmandoOCR = false; _cam.numOCR = null;
  _cam.ultimaOCR = Date.now();
  _camSetTxt('Aponte para a plaqueta');
}

// ── Digitar número ───────────────────────────────────────────────

function _camAbrirDigitar() {
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
      <h3>Número do patrimônio</h3>
      <button onclick="fecharModal()" class="btn-icone">✕</button>
    </div>
    <div class="campo-grupo">
      <label>Digite os 6 dígitos da plaqueta</label>
      <input id="cam-dig" type="text" class="campo-input" maxlength="6" inputmode="numeric"
        placeholder="000000" autocomplete="off"
        oninput="this.value=this.value.replace(/\\D/g,'').slice(0,6)"
        onkeydown="if(event.key==='Enter')_camDigitarOk()">
    </div>
    <div style="display:flex;gap:8px">
      <button class="btn-secundario" style="flex:1" onclick="fecharModal()">Cancelar</button>
      <button class="btn-primario btn-incorporar" style="flex:1" onclick="_camDigitarOk()">Confirmar</button>
    </div>
  `);
  setTimeout(() => document.getElementById('cam-dig')?.focus(), 80);
}

function _camDigitarOk() {
  const num = document.getElementById('cam-dig')?.value.trim();
  if (!num || !/^\d{6}$/.test(num)) { mostrarToast('Digite 6 dígitos', 'erro'); return; }
  const op = _cam.opcoes, cb = op.onLeitura;
  _cam.opcoes = {};
  fecharModal();
  if (!cb) return;
  Promise.resolve(cb(num)).then(m => {
    if (op.continuo && m?.texto) mostrarToast(m.texto, m.tipo === 'ok' ? 'ok' : m.tipo === 'erro' ? 'erro' : 'info');
  });
}

// ── Ponto de entrada para incorporação ──────────────────────────

function abrirCameraIncorporacao(campo) {
  abrirCamera({
    modo: 'plaqueta',
    onLeitura: async (num) => {
      const bens = (await cacheLer('bens')) || [];
      const meuId = _incServ?.id || _incFila?.data?.id; // completando um rascunho: ler a plaqueta dele não é repetição
      const existe = bens.find(b => mesmoPat(b, num) && b.id !== meuId);
      const inp = document.getElementById(campo === 'patrimonio' ? 'inc-patrimonio' : 'inc-patrimonio-alt');
      if (_incCopia) { // cópia: avisa no próprio formulário, sem sair dele
        if (inp) inp.value = num;
        await verificarNumeroInc();
        if (existe) mostrarToast(`Nº ${num} já existe${existe.status === 'BAIXADO' ? ' (bem DESINCORPORADO)' : ''}`, 'erro');
        return;
      }
      if (existe && existe.status === 'BAIXADO') {
        if (inp) inp.value = '';
        mostrarToast(`Nº ${num} é de um bem DESINCORPORADO e nunca pode ser reutilizado`, 'erro');
        setTimeout(() => abrirBem(existe.id), 1800);
        return;
      }
      if (inp) inp.value = num;
      if (campo === 'patrimonio' && existe) {
        const rasc = existe.status === 'RASCUNHO';
        mostrarToast(rasc ? `Patrimônio ${num} já está em Rascunhos` : `Patrimônio ${num} já cadastrado!`, 'erro');
        setTimeout(() => (rasc ? completarRascunhoServidor : abrirBem)(existe.id), 1500);
      } else if (campo === 'alt' && existe) {
        mostrarToast(`Nº ${num} já usado em outro bem`, 'erro');
      }
      verificarNumeroInc();
    },
  });
}


// ── Modo foto do bem: mesma câmera traseira, sem leitura de número ──

function _camModoFoto() {
  _camSetTxt('Foto do bem');
  document.getElementById('cam-moldura')?.style.setProperty('display', 'none');
  document.getElementById('cam-btn-digitar')?.remove();
  const bt = document.querySelector('#cam-controles .camera-btn-foto');
  if (bt) { bt.setAttribute('onclick', '_camTirarFotoBem()'); bt.title = 'Tirar foto'; }
}

async function _camTirarFotoBem() {
  if (_cam.congelada) return;
  _cam.congelada = true;
  _camSetTxt('📷 Capturando...');
  const foto = await _camCapturarMaxima();
  let blob = null;
  if (foto) {
    if (foto.url.startsWith('blob:')) blob = await fetch(foto.url).then(r => r.blob()).catch(() => null);
    if (!blob) {
      const c = document.createElement('canvas');
      c.width = foto.w; c.height = foto.h;
      c.getContext('2d').drawImage(foto.fonte, 0, 0);
      blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.92));
    }
    if (foto.url.startsWith('blob:')) URL.revokeObjectURL(foto.url);
  }
  const cb = _cam.opcoes.onFoto;
  fecharCamera();
  if (!blob) { mostrarToast('Não foi possível capturar', 'erro'); return; }
  cb?.(new File([blob], `foto_${Date.now()}.jpg`, { type: blob.type || 'image/jpeg' }));
}
