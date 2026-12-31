// patrimonio-sc — Leitor de plaquetas pela câmera (Etapa 4)
// BarcodeDetector (Chrome Android) + número impresso (leitor-numero.js)

const _cam = {
  ativa: false, stream: null, track: null, deviceId: null, lentes: [],
  opcoes: {}, leituras: {}, zoom: 2, zoomBase: 2, zoomAuto: true, lanterna: false,
  confirmandoOCR: false, numOCR: null, congelada: false,
  loopId: null, ultimaOCR: 0, ocrOcupado: false, ocrTentativa: 0,
  pinca: null,
};

// ── Abrir / fechar ───────────────────────────────────────────────

async function abrirCamera(opcoes = {}) {
  if (_cam.ativa) { fecharCamera(); return; }
  _cam.ativa = true; _cam.opcoes = opcoes;
  const foto = opcoes.modo === 'foto';
  // plaqueta começa em 2× (ou no último zoom escolhido à mão); foto do bem em 1×
  _cam.zoom = foto ? 1 : _cam.zoomBase;
  _cam.zoomAuto = !foto; _cam.alvo = null; _cam.zoomSubiu = 0; _cam.zoomPausa = 0; _cam.firmeDesde = 0; _cam.ultimaBusca = Date.now(); _cam.passe = 0;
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
      mpIniciar();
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
  // sempre na maior resolução: é ela que permite ler de longe
  const res = { width: { ideal: 4096 }, height: { ideal: 2160 } };
  // Sem lente escolhida: EXIGE a traseira (o "ideal" deixava alguns aparelhos abrirem a frontal)
  const tentativas = deviceId
    ? [{ deviceId: { exact: deviceId }, ...res }, { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }, { deviceId: { exact: deviceId } }]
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

// ── Interface ────────────────────────────────────────────────────

function _criarUICamera() {
  const wrap = document.createElement('div');
  wrap.id = 'cam-wrap';
  wrap.className = 'camera-view';
  wrap.innerHTML = `
    <span class="camera-status" id="cam-txt">Aponte para a plaqueta</span>
    <span class="camera-diag" id="cam-diag"></span>
    <video id="cam-vid" class="camera-video" autoplay playsinline muted></video>
    <img id="cam-congelada" class="camera-video" style="display:none;position:absolute;inset:0;height:100%;object-fit:contain;background:#000" alt="">
    <div class="camera-overlay">
      <div class="camera-moldura" id="cam-moldura"><canvas id="cam-contorno"></canvas></div>
    </div>
    <div id="cam-foco" class="camera-foco" style="display:none"></div>
    <div id="cam-res" class="camera-resultado" style="display:none"></div>
    <div id="cam-ocr-box" style="display:none">
      <div class="camera-ocr-num">
        <div id="cam-ocr-aviso" style="font-size:calc(12px * var(--ft, 1));color:#ffd700;margin-bottom:6px">⚠️ Lido pelo número impresso. Confira!</div>
        <div id="cam-ocr-num" style="font-size:32px;font-weight:700;letter-spacing:.12em"></div>
      </div>
      <div class="camera-ocr-botoes">
        <button class="camera-btn" onclick="_camCancelarOCR()" title="Ler de novo">↺</button>
        <button class="camera-btn camera-btn-foto" onclick="_camConfirmarOCR()">✓</button>
      </div>
    </div>
    <div id="cam-congelada-acoes" style="display:none;position:absolute;bottom:206px;left:0;right:0;justify-content:center;gap:12px;z-index:10">
      <button class="camera-zoom-btn" onclick="_camDescongelar()">↺ Voltar à câmera</button>
      <button class="camera-zoom-btn" onclick="fecharCamera();_camAbrirDigitar()">⌨ Digitar</button>
    </div>
    <div class="camera-controles" id="cam-controles">
      <button class="camera-btn" id="cam-btn-luz" onclick="_camToggleLuz()" style="opacity:.6" title="Lanterna">🔦</button>
      <button class="camera-btn" id="cam-btn-lente" onclick="_camTrocarLente()" title="Trocar lente">🔄</button>
      <button class="camera-btn camera-btn-foto" onclick="_camFotoReserva()" title="Foto em resolução máxima">📷</button>
    </div>
    <div class="camera-zoom" id="cam-zoom">
      <div class="camera-zoom-linha">
        <input type="range" id="cam-zoom-barra" min="0" max="100" step="0.5" aria-label="Zoom" oninput="_camZoomBarra(this.value)">
        <b id="cam-zoom-val">2×</b>
      </div>
      <div class="camera-zoom-linha" id="cam-zoom-niveis"></div>
    </div>
    <button onclick="fecharCamera()"
      style="position:absolute;top:16px;right:16px;width:40px;height:40px;border-radius:50%;border:none;background:rgba(255,255,255,.18);color:#fff;font-size:20px;cursor:pointer;z-index:10">✕</button>
    <button class="camera-zoom-btn" id="cam-btn-longe" onclick="_camLerDeLonge()">📷 Ler de longe</button>
    <button id="cam-btn-digitar" onclick="fecharCamera();_camAbrirDigitar()"
      style="position:absolute;bottom:206px;left:calc(50% + 6px);padding:8px 14px;border-radius:20px;border:1px solid rgba(255,255,255,.4);background:rgba(0,0,0,.3);color:#fff;font-size:calc(13px * var(--ft, 1));cursor:pointer;white-space:nowrap">⌨ Digitar número</button>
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
  _camMostrarZoom();
  // qual lente e resolução o celular entregou: ajuda a descobrir por que lê mal
  const set = _cam.track?.getSettings?.() || {}, n = _cam.lentes.indexOf(_cam.deviceId) + 1;
  const diag = document.getElementById('cam-diag');
  if (diag) diag.textContent = [n && _cam.lentes.length > 1 ? `Lente ${n} de ${_cam.lentes.length}` : '', set.width ? `${set.width}×${set.height}` : ''].filter(Boolean).join(' · ');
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
      // só a área dentro do retângulo (o que está no escuro é ignorado), sem perder resolução.
      // Alterna com o miolo ampliado, onde fica a plaqueta distante
      const area = _camAreaMoldura(vid), longe = _cam.passe++ % 2;
      const res = await detector.detect(longe ? _camRecorteCor(vid, _camAmpliar(area, 0.5, vid.videoWidth, vid.videoHeight), 0, 1600, 2)
        : _camRecorteCor(vid, area, 0, 2048));
      for (const r of res) {
        const n = _camNum6(r.rawValue);
        if (n) { _cam.ultimoFormato = r.format; etqLembrarFormato(r.format); _camRegistrar(n, 'barcode'); }
      }
    } catch {}
  }

  // Procura onde está o número e aproxima sozinho
  if (!_cam.ocrOcupado && !_camTemConfirmacao() && Date.now() > _cam.ultimaBusca) {
    const t = Date.now();
    _camProcurarAlvo(vid);
    _cam.ultimaBusca = Date.now() + Math.max(200, (Date.now() - t) * 2); // celular lento: respira mais entre as buscas
  }

  // OCR: com o número na mira, começa logo (0,4 s de vantagem para o código de barras) e repete sem espera.
  // Sem nada à vista, só de vez em quando, para não gastar bateria
  const agora = Date.now(), naMira = _cam.alvo && agora - _cam.alvo.quando < 1200 && _cam.firmeDesde;
  const hora = naMira ? agora - _cam.firmeDesde > 400 && agora - _cam.ultimaOCR > 150 : agora - _cam.ultimaOCR > (_cam.ocrTentativa ? 1500 : 2500);
  if (!_cam.ocrOcupado && !_camTemConfirmacao() && hora && agora - _cam.zoomSubiu > 450) {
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
    const continuar = () => _cam.ativa && !_cam.congelada && !_cam.confirmandoOCR;
    const alvo = _cam.alvo && Date.now() - _cam.alvo.quando < 1500 ? _cam.alvo : null;
    let fonte = null, lado = 0;
    // longe: soma vários quadros (sempre se o número está miúdo; senão, uma tentativa sim, outra não)
    if (alvo && (alvo.alt < 20 || _cam.ocrTentativa % 2 === 0)) { fonte = await _camSomarQuadros(vid, alvo); lado = fonte?.width; }
    if (!continuar()) { _cam.ocrOcupado = false; return; }
    // perto (ou sem alvo): um quadro parado, alternando o retângulo todo e o miolo
    if (!fonte) {
      const area = _camAreaMoldura(vid);
      fonte = _camRecorteCor(vid, _cam.ocrTentativa % 3 === 0 ? _camAmpliar(area, 0.5, vid.videoWidth, vid.videoHeight) : area, 0, 2048);
      lado = _cam.ocrTentativa % 3 === 2 ? 1600 : 1000;
    }
    const r = await lerNumeroImpresso([{ fonte, r: { x: 0, y: 0, w: fonte.width, h: fonte.height } }], { rapido: true, lado, limite: 2500, continuar });
    if (r && r.conf >= 60 && !_cam.confirmandoOCR && !_cam.congelada && !(_cam.opcoes.continuo && r.num === _cam.ultimoCont)) {
      const chave = 'ocr_' + r.num;
      _cam.leituras[chave] = (_cam.leituras[chave] || 0) + 1;
      _camSetTxt(`${r.num}?${r.graus ? ' (invertida)' : ''}`);
      // várias versões da imagem já concordaram: não precisa ler de novo, pois a pessoa ainda confere
      if (_cam.leituras[chave] >= 2 || (r.seguro && ajuste('confirmar_ocr'))) _camMostrarOCR(r.num);
    }
  } catch {}
  _cam.ultimaOCR = Date.now();
  _cam.ocrOcupado = false;
}

// ── Longe: achar o número, aproximar sozinho e somar quadros ─────

function _camProcurarAlvo(vid) {
  if (vid.readyState < 2 || !vid.videoWidth) return;
  const area = _camAreaMoldura(vid), miolo = _camAmpliar(area, 0.5, vid.videoWidth, vid.videoHeight);
  _cam.buscaMiolo = !_cam.buscaMiolo;
  const r = _cam.buscaMiolo ? miolo : area;
  let a = null;
  try { a = lnLocalizar(vid, r, Math.min(1600, r.w * (_cam.buscaMiolo ? 2 : 1))); } catch {}
  const antes = _cam.alvo;
  if (a) {
    a.quando = Date.now();
    // vale quando duas buscas acham a mesma coisa: textura do fundo não se repete
    a.firme = !!antes && a.quando - antes.quando < 2000 && Math.abs(Math.log(a.alt / antes.alt)) < 0.3 && Math.abs(a.cx - antes.cx) < a.larg && Math.abs(a.cy - antes.cy) < a.alt * 4;
    _cam.alvo = a;
    if (a.firme) _cam.firmeDesde = _cam.firmeDesde || a.quando;
  } else if (antes && Date.now() - antes.quando > 1200) _cam.firmeDesde = 0;
  if (!_cam.zoomAuto || _cam.pinca) return;
  const caps = _camCaps();
  if (!caps.zoom) return; // sem zoom de verdade, ampliar a tela não traz detalhe
  const teto = Math.min(caps.zoom.max, _CAM_ZOOM_MAX) / _cam.zoom;
  const subir = k => {
    if (k < 1.2) return false;
    _cam.alvo = null; _cam.firmeDesde = 0; _mp.alvo = null; _cam.zoomSubiu = Date.now();
    _camZoom(_cam.zoom * k).then(_camMostrarZoom);
    return true;
  };
  // há plaqueta contornada, mas o número está miúdo demais para achar: aproxima por ela
  const q = _mp.alvo;
  if (q && !_cam.alvo && Date.now() - _mp.desde > 500 && Date.now() - _mp.visto < 300 && Date.now() - _cam.zoomSubiu > 700 && Date.now() > _cam.zoomPausa) {
    const larg = Math.max(Math.hypot(q[1].x - q[0].x, q[1].y - q[0].y), Math.hypot(q[2].x - q[1].x, q[2].y - q[1].y));
    const dx = Math.max(...q.map(p => Math.abs(p.x - vid.videoWidth / 2))) * 1.1, dy = Math.max(...q.map(p => Math.abs(p.y - vid.videoHeight / 2))) * 1.1;
    if (larg < area.w * 0.4 && subir(Math.min(area.w * 0.6 / larg, area.w / 2 / dx, area.h / 2 / dy, teto))) return;
  }
  if (a?.firme && a.alt < 32) {
    // o zoom abre do centro: só aproxima o que ainda mantém o número dentro do retângulo
    const dx = Math.abs(a.cx - vid.videoWidth / 2) + a.larg * 0.8, dy = Math.abs(a.cy - vid.videoHeight / 2) + a.alt * 1.2;
    subir(Math.min(42 / a.alt, 4, area.w / 2 / dx, area.h / 2 / dy, teto));
  } else if (_cam.zoomSubiu && Date.now() - Math.max(_cam.zoomSubiu, _cam.alvo?.quando || 0) > 3500) { // perdeu o número de vista
    _camZoomVoltar();
    _cam.zoomPausa = Date.now() + 3000; // não fica indo e voltando
  }
}

function _camZoomVoltar() {
  if (!_cam.zoomSubiu) return;
  _cam.zoomSubiu = 0; _cam.alvo = null; _cam.firmeDesde = 0;
  _camZoom(_cam.zoomBase).then(_camMostrarZoom);
}

// 6 quadros seguidos só da região do número, alinhados e somados
async function _camSomarQuadros(vid, a) {
  const f = 24, vw = vid.videoWidth, vh = vid.videoHeight;
  const x = Math.max(0, Math.round(a.cx - a.larg * 0.8 - f)), y = Math.max(0, Math.round(a.cy - a.alt * 2 - f));
  const r = { x, y, w: Math.min(vw - x, Math.round(a.larg * 1.6 + 2 * f)), h: Math.min(vh - y, Math.round(a.alt * 4 + 2 * f)) };
  if (r.w < 40 || r.h < 30) return null;
  const quadros = [], zoom = _cam.zoom;
  for (let i = 0; i < 6; i++) {
    if (!_cam.ativa || _cam.congelada || _cam.zoom !== zoom) return null;
    quadros.push(_camRecorteCor(vid, r, 0, 4096));
    await new Promise(ok => { // próximo quadro da câmera
      const t = setTimeout(ok, 120);
      vid.requestVideoFrameCallback?.(() => { clearTimeout(t); ok(); });
    });
  }
  return lnEmpilhar(quadros, Math.min(4, Math.max(1, 40 / a.alt)));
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
  for (const id of ['cam-btn-digitar', 'cam-btn-longe']) document.getElementById(id)?.style.setProperty('display', sim ? '' : 'none');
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
    _camZoomVoltar();
  }, 900);
}

function _camSetTxt(msg) {
  const el = document.getElementById('cam-txt');
  if (el) el.textContent = msg;
}

// ── Zoom, pinça, foco, lanterna ──────────────────────────────────

const _CAM_ZOOM_MAX = 15;

// O zoom da câmera vem primeiro. Se ela não tem (ou acaba antes de 8×), a tela amplia o resto, para enxergar e mirar
function _camZoomLimites() {
  const z = _camCaps().zoom;
  const hMin = z?.min || 1, hMax = Math.min(z?.max || 1, _CAM_ZOOM_MAX);
  return { hMin, hMax, min: hMin, max: Math.max(8, hMax) };
}

async function _camZoom(z) {
  if (!_cam.track) return;
  const l = _camZoomLimites();
  _cam.zoom = Math.min(Math.max(z, l.min), l.max);
  const camera = Math.min(_cam.zoom, l.hMax), tela = _cam.zoom / camera;
  for (const id of ['cam-vid', 'cam-congelada']) {
    const el = document.getElementById(id);
    if (el) el.style.transform = tela > 1.01 ? `scale(${tela})` : '';
  }
  if (!_camCaps().zoom) return;
  // arrastando a barra: só o último valor interessa
  _cam.zoomQuer = camera;
  if (_cam.zoomIndo) return _cam.zoomIndo;
  _cam.zoomIndo = (async () => {
    while (_cam.zoomQuer != null) {
      const v = _cam.zoomQuer; _cam.zoomQuer = null;
      try { await _cam.track?.applyConstraints({ advanced: [{ zoom: v }] }); } catch {}
    }
    _cam.zoomIndo = null;
  })();
  return _cam.zoomIndo;
}

// Zoom escolhido pela pessoa: o automático para de mexer até ela tocar em Auto
function _camZoomManual(z) {
  _cam.zoomAuto = false; _cam.zoomSubiu = 0; _cam.alvo = null;
  const p = _camZoom(z);
  if (_cam.opcoes.modo !== 'foto') _cam.zoomBase = _cam.zoom;
  _camMostrarZoom();
  return p;
}

function _camZoomBarra(v) {
  const { min, max } = _camZoomLimites();
  _camZoomManual(min * Math.pow(max / min, v / 100)); // passos iguais em qualquer ponto da barra
}

function _camZoomAuto() {
  _cam.zoomAuto = !_cam.zoomAuto; _cam.zoomSubiu = 0; _cam.alvo = null;
  _camMostrarZoom();
}

function _camMostrarZoom() {
  const cx = document.getElementById('cam-zoom-niveis');
  if (!cx) return;
  const { min, max } = _camZoomLimites(), z = _cam.zoom;
  const barra = document.getElementById('cam-zoom-barra');
  if (barra) barra.value = 100 * Math.log(z / min) / Math.log(max / min);
  document.getElementById('cam-zoom-val').textContent = `${String(Math.round(z * 10) / 10).replace('.', ',')}×`;
  const niveis = [1, 2, 3, 5, Math.floor(max)];
  const foto = _cam.opcoes.modo === 'foto';
  cx.innerHTML = (foto || !_camCaps().zoom ? '' : `<button class="camera-zoom-btn${_cam.zoomAuto ? ' ativo' : ''}" onclick="_camZoomAuto()" title="Aproxima sozinho quando acha um número">Auto</button>`) +
    niveis.map(n => `<button class="camera-zoom-btn${Math.abs(z - n) < 0.06 ? ' ativo' : ''}" onclick="_camZoomManual(${n})">${n}×</button>`).join('');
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
  _camZoomManual(_cam.pinca.z * (_camDistToques(e) / _cam.pinca.d));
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
  await _camLerFoto(foto, vale, () => _camAlvosDaMoldura(foto, moldura));
}

// Foto tirada na câmera do próprio celular: o zoom e o tratamento dela são melhores que os do navegador
function _camLerDeLonge() {
  if (_cam.congelada || _cam.confirmandoOCR) return;
  _cam.congelada = true;
  const vez = _cam.fotoVez = (_cam.fotoVez || 0) + 1;
  const vale = () => _cam.ativa && _cam.congelada && _cam.fotoVez === vez;
  const lente = _cam.deviceId;
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*'; input.setAttribute('capture', 'environment');
  input.style.display = 'none';
  document.body.appendChild(input);
  _camMostrarDigitar(false);
  _camSetTxt('Use o zoom e deixe a plaqueta no centro da foto');
  const reabrir = () => _camIniciarStream(lente).catch(() => { if (_cam.ativa) { fecharCamera(); mostrarToast('Câmera indisponível', 'erro'); } });
  input.oncancel = async () => { input.remove(); if (vale()) { await reabrir(); if (vale()) _camDescongelar(); } };
  input.onchange = async () => {
    const arq = input.files?.[0];
    input.remove();
    if (!vale()) return;
    await reabrir();
    if (!vale()) return;
    let bmp = null;
    try { bmp = arq && await createImageBitmap(arq); } catch {}
    if (!vale()) return;
    if (!bmp) { _camDescongelar(); mostrarToast('Não foi possível abrir a foto', 'erro'); return; }
    const w = bmp.width, h = bmp.height, url = URL.createObjectURL(arq);
    // a plaqueta pode estar pequena no meio de uma foto enorme: procura do miolo para fora
    const pedaco = f => ({ fonte: bmp, r: { x: w * (1 - f) / 2, y: h * (1 - f) / 2, w: w * f, h: h * f } });
    const procurar = () => {
      const alvos = [];
      for (const [f, lado] of [[0.25, 2000], [0.5, 2600], [1, 3600]]) { // primeiro acha a fileira de números, sem reduzir a foto
        const p = pedaco(f), a = lnLocalizar(bmp, p.r, lado, true);
        if (!a || alvos.some(o => Math.abs(o.cx - a.cx) < a.larg && Math.abs(o.cy - a.cy) < a.alt * 2)) continue;
        const r = { x: Math.max(0, a.cx - a.larg), y: Math.max(0, a.cy - a.alt * 5) };
        alvos.push({ fonte: bmp, cx: a.cx, cy: a.cy, r: { ...r, w: Math.min(w - r.x, a.larg * 2), h: Math.min(h - r.y, a.alt * 7) } });
      }
      if (alvos.length) { // mostra a plaqueta ampliada, para dar para conferir o número
        const img = document.getElementById('cam-congelada');
        if (img) img.src = _camRecorteCor(bmp, alvos[0].r, 0, 1000, 4).toDataURL('image/jpeg', 0.92);
      }
      return [...alvos, pedaco(0.5), pedaco(0.25), pedaco(1)];
    };
    await _camLerFoto({ url }, vale, procurar);
    if (vale() && _cam.numOCR) URL.revokeObjectURL(url);
  };
  _camPararStream(); // a câmera do celular precisa dela livre
  input.click();
}

async function _camLerFoto(foto, vale, alvos) {
  const img = document.getElementById('cam-congelada');
  if (img) { img.src = foto.url; img.style.display = 'block'; }
  document.getElementById('cam-moldura')?.style.setProperty('visibility', 'hidden');
  _camSetTxt('🔍 Analisando a foto...');

  await new Promise(ok => setTimeout(ok, 50)); // mostra a foto antes de começar
  let num = null, semLeitor = false;
  try { num = await _camAnalisarFoto(alvos(), vale); }
  catch (e) { semLeitor = true; console.warn('[camera] leitura da foto', e); }
  if (!vale()) return;
  if (num?.barcode) { _camConcluir(num.num); return; }
  if (num) {
    _camSetTxt(num.graus ? `Lido na foto (plaqueta girada ${num.graus}°)` : 'Lido na foto');
    _camMostrarOCR(num.num, !num.seguro);
    return;
  }

  _camSetTxt(semLeitor ? 'Leitor de números não carregou. Verifique a internet' : 'Não consegui ler. Aumente o zoom ou chegue mais perto');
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

function _camAlvosDaMoldura(foto, moldura) {
  // Do mais provável ao menos provável: retângulo e, se não achar, uma área maior em volta
  const alvos = [];
  for (const fator of [1.1, 1.8]) {
    for (const i of foto.imagens) alvos.push({ fonte: i.fonte, r: _camAmpliar(_camMolduraNaFoto(moldura, i.w, i.h), fator, i.w, i.h) });
  }
  return alvos;
}

async function _camAnalisarFoto(alvos, vale) {
  // 1) Código de barras (o detector já lê em qualquer direção; testa também girado e em outros tamanhos)
  const det = _camGetDetector();
  if (det) {
    for (const { fonte, r } of alvos) {
      for (const [g, lado] of [[0, 2400], [90, 1600], [0, 900]]) {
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
function _camRecorteCor(fonte, r, graus, maxLado, ampliar = 1) {
  const esc = Math.min(ampliar, maxLado / Math.max(r.w, r.h));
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
  document.getElementById('cam-btn-longe')?.remove();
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
