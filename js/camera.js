// patrimonio-sc — Leitor de plaquetas pela câmera (Etapa 4)
// BarcodeDetector (Chrome Android) + Tesseract.js fallback

const _cam = {
  ativa: false, stream: null, track: null,
  opcoes: {}, leituras: {}, zoom: 2, lanterna: false,
  confirmandoOCR: false, numOCR: null,
  loopId: null, ultimaOCR: 0,
};

async function abrirCamera(opcoes = {}) {
  if (_cam.ativa) { fecharCamera(); return; }
  _cam.ativa = true; _cam.opcoes = opcoes;
  _cam.leituras = {}; _cam.confirmandoOCR = false; _cam.numOCR = null;
  _cam.ultimaOCR = Date.now();

  _criarUICamera();

  try {
    _cam.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { exact: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } }
    }).catch(() => navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }));

    const vid = document.getElementById('cam-vid');
    vid.srcObject = _cam.stream;
    _cam.track = _cam.stream.getVideoTracks()[0];
    await _camZoom(_cam.zoom);
    _camLoop();
  } catch {
    fecharCamera();
    mostrarToast('Câmera indisponível', 'info');
    setTimeout(() => _camAbrirDigitar(), 300);
  }
}

function fecharCamera() {
  if (_cam.loopId) { cancelAnimationFrame(_cam.loopId); _cam.loopId = null; }
  if (_cam.stream) { _cam.stream.getTracks().forEach(t => t.stop()); _cam.stream = null; }
  document.getElementById('cam-wrap')?.remove();
  _cam.ativa = false;
}

function _criarUICamera() {
  const wrap = document.createElement('div');
  wrap.id = 'cam-wrap';
  wrap.className = 'camera-view';
  wrap.innerHTML = `
    <span class="camera-status" id="cam-txt">Aponte para a plaqueta</span>
    <video id="cam-vid" class="camera-video" autoplay playsinline muted></video>
    <div class="camera-overlay">
      <div class="camera-moldura" id="cam-moldura"></div>
    </div>
    <div id="cam-res" class="camera-resultado" style="display:none"></div>
    <div id="cam-ocr-box" style="display:none;position:absolute;bottom:110px;left:50%;transform:translateX(-50%);text-align:center;z-index:10">
      <div style="background:rgba(0,0,0,.85);color:#fff;padding:14px 24px;border-radius:14px;margin-bottom:12px">
        <div style="font-size:12px;color:#ffd700;margin-bottom:6px">⚠️ Lido pelo número — confirme:</div>
        <div id="cam-ocr-num" style="font-size:32px;font-weight:700;letter-spacing:.12em"></div>
      </div>
      <div style="display:flex;gap:12px;justify-content:center">
        <button class="camera-btn" onclick="_camCancelarOCR()">Novo</button>
        <button class="camera-btn camera-btn-foto" onclick="_camConfirmarOCR()">✓ OK</button>
      </div>
    </div>
    <div class="camera-controles">
      <button class="camera-btn" id="cam-btn-luz" onclick="_camToggleLuz()" style="opacity:.6" title="Lanterna">🔦</button>
      <button class="camera-btn camera-btn-foto" onclick="_camFotoReserva()" title="Capturar foto">📷</button>
      <button class="camera-zoom-btn" id="cam-btn-zoom" onclick="_camTrocarZoom()">2×</button>
    </div>
    <button onclick="fecharCamera()"
      style="position:absolute;top:16px;right:16px;width:40px;height:40px;border-radius:50%;border:none;background:rgba(255,255,255,.18);color:#fff;font-size:20px;cursor:pointer">✕</button>
    <button onclick="fecharCamera();_camAbrirDigitar()"
      style="position:absolute;bottom:160px;left:50%;transform:translateX(-50%);padding:8px 18px;border-radius:20px;border:1px solid rgba(255,255,255,.4);background:rgba(0,0,0,.3);color:#fff;font-size:13px;cursor:pointer;white-space:nowrap">⌨ Digitar número</button>
  `;
  document.body.appendChild(wrap);
}

let _camDetector = null;
function _camGetDetector() {
  if (!_camDetector && 'BarcodeDetector' in window) {
    try { _camDetector = new BarcodeDetector({ formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'upc_a', 'codabar'] }); } catch {}
  }
  return _camDetector;
}

async function _camLoop() {
  const vid = document.getElementById('cam-vid');
  if (!_cam.ativa || !vid || _cam.confirmandoOCR) {
    if (_cam.ativa) _cam.loopId = requestAnimationFrame(_camLoop);
    return;
  }

  const detector = _camGetDetector();
  if (detector && vid.readyState >= 2) {
    try {
      const res = await detector.detect(vid);
      for (const r of res) {
        const n = _camNum6(r.rawValue);
        if (n) _camRegistrar(n, 'barcode');
      }
    } catch {}
  }

  // OCR fallback: tenta após 3s sem leitura de código de barras
  if (!_camTemConfirmacao() && Date.now() - _cam.ultimaOCR > 3000) {
    _cam.ultimaOCR = Date.now();
    _camOCR(vid);
  }

  _cam.loopId = requestAnimationFrame(_camLoop);
}

function _camNum6(str) {
  const d = String(str || '').replace(/\D/g, '');
  if (d.length === 6) return d;
  const m = d.match(/(\d{6})/);
  return m ? m[1] : null;
}

function _camRegistrar(num, tipo) {
  const chave = tipo + '_' + num;
  _cam.leituras[chave] = (_cam.leituras[chave] || 0) + 1;
  _camSetTxt(`${num}...`);
  if (_cam.leituras[chave] >= 3) _camConcluir(num);
}

function _camTemConfirmacao() {
  return Object.values(_cam.leituras).some(v => v >= 3);
}

async function _camOCR(vid) {
  if (typeof Tesseract === 'undefined') return;
  try {
    const c = document.createElement('canvas');
    c.width = vid.videoWidth; c.height = vid.videoHeight;
    c.getContext('2d').drawImage(vid, 0, 0);
    // Recortar área da moldura central
    const w = Math.floor(c.width * 0.7);
    const h = Math.floor(w / 2.5);
    const x = Math.floor((c.width - w) / 2);
    const y = Math.floor((c.height - h) / 2);
    const crop = document.createElement('canvas');
    crop.width = w; crop.height = h;
    crop.getContext('2d').drawImage(c, x, y, w, h, 0, 0, w, h);

    const { data } = await Tesseract.recognize(crop, 'eng', {
      tessedit_char_whitelist: '0123456789',
      logger: () => {},
    });
    const n = _camNum6(data.text.replace(/\D/g, ''));
    if (n) {
      const chave = 'ocr_' + n;
      _cam.leituras[chave] = (_cam.leituras[chave] || 0) + 1;
      if (_cam.leituras[chave] >= 2 && !_cam.confirmandoOCR) _camMostrarOCR(n);
    }
  } catch {}
}

function _camMostrarOCR(num) {
  if (_cam.confirmandoOCR) return;
  _cam.confirmandoOCR = true; _cam.numOCR = num;
  const box = document.getElementById('cam-ocr-box');
  if (box) { box.style.display = 'block'; document.getElementById('cam-ocr-num').textContent = num; }
}

function _camConfirmarOCR() { if (_cam.numOCR) _camConcluir(_cam.numOCR); }

function _camCancelarOCR() {
  _cam.confirmandoOCR = false; _cam.numOCR = null; _cam.leituras = {};
  _cam.ultimaOCR = Date.now();
  const box = document.getElementById('cam-ocr-box');
  if (box) box.style.display = 'none';
}

function _camConcluir(num) {
  if (navigator.vibrate) navigator.vibrate(100);
  const res = document.getElementById('cam-res');
  if (res) { res.textContent = `${num} ✓`; res.style.display = 'block'; }
  _camSetTxt('Lido! ✓');
  const cb = _cam.opcoes.onLeitura;
  setTimeout(() => { fecharCamera(); if (cb) cb(num); }, 700);
}

function _camSetTxt(msg) {
  const el = document.getElementById('cam-txt');
  if (el) el.textContent = msg;
}

async function _camZoom(z) {
  if (!_cam.track) return;
  try {
    const caps = _cam.track.getCapabilities?.();
    if (caps?.zoom) {
      const v = Math.min(Math.max(z, caps.zoom.min), caps.zoom.max);
      await _cam.track.applyConstraints({ advanced: [{ zoom: v }] });
    }
  } catch {}
}

async function _camTrocarZoom() {
  const niveis = [1, 2, 3, 5];
  _cam.zoom = niveis[(niveis.indexOf(_cam.zoom) + 1) % niveis.length];
  await _camZoom(_cam.zoom);
  const btn = document.getElementById('cam-btn-zoom');
  if (btn) btn.textContent = `${_cam.zoom}×`;
}

async function _camToggleLuz() {
  if (!_cam.track) return;
  _cam.lanterna = !_cam.lanterna;
  try { await _cam.track.applyConstraints({ advanced: [{ torch: _cam.lanterna }] }); }
  catch { _cam.lanterna = false; mostrarToast('Lanterna indisponível', 'info'); }
  const btn = document.getElementById('cam-btn-luz');
  if (btn) btn.style.opacity = _cam.lanterna ? '1' : '.6';
}

async function _camFotoReserva() {
  const vid = document.getElementById('cam-vid');
  if (!vid || vid.readyState < 2) return;
  const c = document.createElement('canvas');
  c.width = vid.videoWidth; c.height = vid.videoHeight;
  c.getContext('2d').drawImage(vid, 0, 0);
  const det = _camGetDetector();
  if (det) {
    try {
      const res = await det.detect(c);
      for (const r of res) {
        const n = _camNum6(r.rawValue);
        if (n) { _camConcluir(n); return; }
      }
    } catch {}
  }
  mostrarToast('Não lido na foto. Use ⌨ Digitar.', 'info');
}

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
  const cb = _cam.opcoes.onLeitura;
  _cam.opcoes = {};
  fecharModal();
  if (cb) cb(num);
}

// ── Ponto de entrada para incorporação ──────────────────────────

function abrirCameraIncorporacao(campo) {
  abrirCamera({
    modo: 'plaqueta',
    onLeitura: async (num) => {
      const bens = (await cacheLer('bens')) || [];
      const existe = bens.find(b => b.patrimonio === num || b.patrimonio_alternativo === num);
      const inp = document.getElementById(campo === 'patrimonio' ? 'inc-patrimonio' : 'inc-patrimonio-alt');
      if (inp) inp.value = num;
      if (campo === 'patrimonio' && existe && existe.status !== 'BAIXADO') {
        mostrarToast(`Patrimônio ${num} já cadastrado!`, 'erro');
        setTimeout(() => abrirBem(existe.id), 1500);
      } else if (campo === 'alt' && existe) {
        mostrarToast(`Nº ${num} já usado em outro bem`, 'erro');
      }
    },
  });
}
