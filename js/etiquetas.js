// patrimonio-sc — Etiquetas 45 × 20 mm (spec 5.18)
// A impressora ainda não foi escolhida: a etiqueta sai em PDF ou imagem no tamanho exato, para o aplicativo da impressora.

const ETQ_W = 45, ETQ_H = 20;
const _etq = { bem: null, comps: [], qtd: {}, previa: '' };

// ── Código de barras ─────────────────────────────────────────────

const _C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
const _C39 = { 0: 'nnnwwnwnn', 1: 'wnnwnnnnw', 2: 'nnwwnnnnw', 3: 'wnwwnnnnn', 4: 'nnnwwnnnw', 5: 'wnnwwnnnn', 6: 'nnwwwnnnn', 7: 'nnnwnnwnw', 8: 'wnnwnnwnn', 9: 'nnwwnnwnn', '*': 'nwnnwnwnn' };

// Devolve as larguras (em módulos) alternando barra, espaço, barra...
function etqBarras(num, formato) {
  if (formato === 'code_39') {
    const w = [];
    [...`*${num}*`].forEach((c, i) => { if (i) w.push(1); [..._C39[c]].forEach(x => w.push(x === 'w' ? 3 : 1)); });
    return w;
  }
  // Code 128 conjunto C (pares de dígitos): menos traços, portanto traços mais largos
  const v = [105, ...num.match(/\d\d/g).map(Number)];
  v.push(v.reduce((a, x, i) => a + x * Math.max(1, i), 0) % 103, 106);
  return v.flatMap(x => [..._C128[x]].map(Number));
}

// Formato igual ao das plaquetas: o leitor da câmera anota o que leu
function etqFormato() {
  const f = ajuste('etq_formato') || localStorage.getItem('barcode_formato');
  return f === 'code_39' ? 'code_39' : 'code_128';
}
function etqLembrarFormato(f) { if (f && localStorage.getItem('barcode_formato') !== f) localStorage.setItem('barcode_formato', f); }

// ── Desenho (mesma receita para a prévia, a imagem e o PDF) ──────

let _etqLogoP = null;
function _etqLogo() {
  return _etqLogoP = _etqLogoP || new Promise(ok => {
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0); ok(c); };
    img.onerror = () => { _etqLogoP = null; ok(null); };
    img.src = 'icons/logo-etiqueta.png';
  });
}

// Lista de elementos em mm
function _etqElementos(num, comp, logo) {
  const el = [], mmPt = 72 / 25.4;
  const cabe = (t, tam, larg, neg) => { while (tam > 2 && pdfLargura(t, tam, neg) > larg) tam -= 0.1; return tam; };
  // Esquerda: logotipo e nome do hospital
  const ex = 1, ew = 12.4;
  if (logo) { const h = Math.min(10.5, ew * logo.height / logo.width), w = h * logo.width / logo.height; el.push({ k: 'img', img: logo, x: ex + (ew - w) / 2, y: 1.6, w, h }); }
  ['Irmandade', 'Sta. Casa de', 'Presidente', 'Venceslau'].forEach((t, i) =>
    el.push({ k: 'txt', t, x: ex + ew / 2, y: 14 + i * 1.6, tam: cabe(t, 4.3, ew, true), neg: true }));
  // Direita: PATRIMÔNIO, código de barras e número
  const dx = 13.6, dw = ETQ_W - dx - 0.8, cx = dx + dw / 2, dpi = +ajuste('etq_dpi') || 300, ponto = 25.4 / dpi;
  el.push({ k: 'txt', t: 'PATRIMÔNIO', x: cx, y: 3.7, tam: 8, neg: true });
  const barras = etqBarras(num, etqFormato()), mod = barras.reduce((a, b) => a + b, 0);
  const pts = Math.max(1, Math.floor(dw / ((mod + 20) * ponto))); // traço em pontos inteiros da impressora, com margem silenciosa
  const lm = pts * ponto, yb = 4.6, hb = comp ? 8.4 : 9.4;
  let x = Math.round((cx - mod * lm / 2) / ponto) * ponto;
  barras.forEach((b, i) => { if (i % 2 === 0) el.push({ k: 'ret', x, y: yb, w: b * lm, h: hb }); x += b * lm; });
  const tamN = comp ? 12 : 14, yN = yb + hb + tamN / mmPt * 0.74 + 0.6;
  el.push({ k: 'txt', t: num, x: cx, y: yN, tam: tamN, neg: true, esp: true });
  if (comp) el.push({ k: 'txt', t: comp, x: cx, y: yN + 2.3, tam: cabe(comp, 5.6, dw, false) });
  return el;
}

function _etqCanvas(num, comp, logo, dpi) {
  const e = dpi / 25.4, c = document.createElement('canvas');
  c.width = Math.round(ETQ_W * e); c.height = Math.round(ETQ_H * e);
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000'; x.textAlign = 'center';
  for (const i of _etqElementos(num, comp, logo)) {
    if (i.k === 'ret') { const a = Math.round(i.x * e), b = Math.round((i.x + i.w) * e); x.fillRect(a, Math.round(i.y * e), b - a, Math.round(i.h * e)); }
    else if (i.k === 'img') x.drawImage(i.img, i.x * e, i.y * e, i.w * e, i.h * e);
    else { x.font = `${i.neg ? 'bold ' : ''}${i.tam * 25.4 / 72 * e}px Arial, Helvetica, sans-serif`; x.fillText(i.t, i.x * e, i.y * e); }
  }
  return c;
}

function _etqPdf(lista, logo) {
  const pdf = new PdfMini(ETQ_W, ETQ_H);
  for (const { num, comp, n } of lista) for (let k = 0; k < n; k++) {
    pdf.pagina();
    for (const i of _etqElementos(num, comp, logo)) {
      if (i.k === 'ret') pdf.ret(i.x, i.y, i.w, i.h, '#000000');
      else if (i.k === 'img') pdf.imagem('Logo', i.img, i.x, i.y, i.w, i.h);
      else pdf.texto(i.x, i.y, i.t, { tam: i.tam, negrito: i.neg, cor: '#000000', alinhar: 'c' });
    }
  }
  return pdf.blob();
}

// ── Componentes (partes do bem) ──────────────────────────────────

// Os da planilha + os que ainda estão na fila deste aparelho
async function _etqComponentes(bemId) {
  const m = {};
  ((await cacheLer('componentes')) || []).forEach(c => { m[c.id] = c; });
  (await filaListar()).filter(i => i.action === 'COMPONENTE').sort((a, b) => a.quando.localeCompare(b.quando)).forEach(i => { m[i.data.id] = { ...m[i.data.id], ...i.data }; });
  const todos = Object.values(m);
  return { doBem: todos.filter(c => c.bem_id === bemId && !_inativo(c)), nomes: [...new Set(todos.map(c => c.nome).filter(Boolean))].sort() };
}

// ── Tela ─────────────────────────────────────────────────────────

async function iniciarEtiquetas(bemId) {
  const bem = ((await cacheLer('bens')) || []).find(b => b.id === bemId);
  if (!bem || !/^\d{6}$/.test(numPat(bem.patrimonio))) { mostrarToast('O bem precisa do número de patrimônio', 'erro'); return; }
  Object.assign(_etq, { bem, qtd: {}, previa: '' });
  navegar('etiquetas');
  const { doBem } = await _etqComponentes(bemId);
  if (doBem.length) doBem.forEach(c => { _etq.qtd[c.id] = 1; }); else _etq.qtd[''] = 1;
  _etq.previa = doBem[0]?.id || '';
  renderEtiquetas();
}

async function renderEtiquetas() {
  const tela = document.getElementById('tela-etiquetas'), bem = _etq.bem;
  if (!tela || !bem) return;
  const { doBem, nomes } = await _etqComponentes(bem.id);
  _etq.comps = doBem;
  const linha = (id, nome, sub) => `<div class="etq-linha ${_etq.previa === id ? 'etq-sel' : ''}">
    <button class="bem-mini-txt etq-nome" onclick="_etq.previa='${id}';renderEtiquetas()"><span class="cad-nome">${escHTML(nome)}</span>${sub ? `<span class="inv-sub">${sub}</span>` : ''}</button>
    <div class="etq-qtd"><button onclick="_etqQtd('${id}',-1)" aria-label="Menos">−</button><b>${_etq.qtd[id] || 0}</b><button onclick="_etqQtd('${id}',1)" aria-label="Mais">+</button></div>
    ${id ? `<button class="btn-icone" onclick="_etqTirar('${id}')" title="Tirar componente">${ic('lixeira')}</button>` : ''}</div>`;
  const total = _etqTotal();
  const aprendido = localStorage.getItem('barcode_formato');
  tela.innerHTML = `
    ${cabForm(`abrirBem('${bem.id}')`, 'Etiquetas', escHTML(numPat(bem.patrimonio) + ' · ' + (bem.descricao || '')))}
    <div class="etq-previa"><canvas id="etq-canvas"></canvas></div>
    <p class="form-dica texto-centro" style="margin:0 0 14px">Prévia · 45 × 20 mm</p>

    ${formCard('O que imprimir', 'prancheta', 'verde', `
      ${linha('', 'Etiqueta do bem', 'sem nome de componente')}
      ${doBem.map(c => linha(c.id, c.nome, '')).join('')}
      <div class="form-campo-linha" style="margin-top:10px">
        <input type="text" id="etq-novo" class="campo-input" list="etq-nomes" maxlength="30" placeholder="Novo componente (ex.: Mesa, Monitor)" onkeydown="if(event.key==='Enter')_etqAdd()">
        <datalist id="etq-nomes">${nomes.map(n => `<option value="${escHTML(n)}">`).join('')}</datalist>
        <button class="btn-quadrado btn-quadrado-primario" onclick="_etqAdd()" title="Adicionar componente">${ic('mais')}</button>
      </div>
      <p class="form-dica">Todas saem com o mesmo número. Ler qualquer uma abre este bem.</p>`)}

    <button class="btn-primario w100 inv-btn" ${total ? '' : 'disabled'} onclick="_etqGerar()">${ic('documento')} Gerar ${total} etiqueta${total === 1 ? '' : 's'}</button>

    <details class="etq-op"><summary>Ajustes da etiqueta</summary>
      <div class="form-grade2" style="margin-top:10px">
        <div class="campo-grupo"><label>Código de barras</label><select class="campo-input" onchange="salvarAjuste('etq_formato',this.value);renderEtiquetas()">
          ${[['', 'Igual às plaquetas'], ['code_128', 'Code 128'], ['code_39', 'Code 39']].map(([v, n]) => `<option value="${v}" ${(ajuste('etq_formato') || '') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <div class="campo-grupo"><label>Impressora</label><select class="campo-input" onchange="salvarAjuste('etq_dpi',this.value);renderEtiquetas()">
          ${[['300', '300 dpi'], ['203', '203 dpi']].map(([v, n]) => `<option value="${v}" ${String(ajuste('etq_dpi') || 300) === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      </div>
      <p class="form-dica">${aprendido ? `As plaquetas lidas por este celular usam <b>${escHTML(aprendido.replace('_', ' ').replace('code', 'Code'))}</b>.` : 'Leia uma plaqueta com a câmera para o app descobrir o formato. Até lá, usa Code 128.'}</p>
      <p class="form-dica">Papel térmico comum desbota com calor e produtos de limpeza. Para equipamentos, prefira etiqueta sintética (poliéster ou vinil) com ribbon.</p>
    </details>
    <div style="height:20px"></div>`;
  const comp = doBem.find(c => c.id === _etq.previa)?.nome || '';
  const c = _etqCanvas(numPat(bem.patrimonio), comp, await _etqLogo(), 600), alvo = document.getElementById('etq-canvas');
  if (alvo) { alvo.width = c.width; alvo.height = c.height; alvo.getContext('2d').drawImage(c, 0, 0); }
}

function _etqTotal() { return Object.entries(_etq.qtd).reduce((a, [id, n]) => a + (id === '' || _etq.comps.some(c => c.id === id) ? n : 0), 0); }
function _etqQtd(id, d) { _etq.qtd[id] = Math.min(20, Math.max(0, (_etq.qtd[id] || 0) + d)); _etq.previa = id; renderEtiquetas(); }

async function _etqAdd() {
  const nome = document.getElementById('etq-novo')?.value.trim().replace(/\s+/g, ' ');
  if (!nome) return;
  const igual = _etq.comps.find(c => normalizar(c.nome) === normalizar(nome));
  if (igual) { mostrarToast('Este componente já está na lista', 'info'); return; }
  const id = crypto.randomUUID();
  await enfileirar('COMPONENTE', { id, bem_id: _etq.bem.id, nome, patrimonio: numPat(_etq.bem.patrimonio), descricao: nome }, { silencioso: true });
  if (!_etq.comps.length) _etq.qtd[''] = 0; // com componentes, cada parte leva o seu nome
  _etq.qtd[id] = 1; _etq.previa = id;
  renderEtiquetas();
}

async function _etqTirar(id) {
  const c = _etq.comps.find(x => x.id === id);
  if (!c || !confirm(`Tirar o componente "${c.nome}" deste bem?`)) return;
  const naFila = (await filaListar()).filter(i => i.action === 'COMPONENTE' && i.data.id === id);
  for (const i of naFila) await filaRemover(i.id);
  const naPlanilha = ((await cacheLer('componentes')) || []).some(x => x.id === id);
  if (naPlanilha || naFila.some(i => i.estado !== 'pendente'))
    await enfileirar('COMPONENTE', { id, bem_id: _etq.bem.id, nome: c.nome, ativo: false, patrimonio: numPat(_etq.bem.patrimonio), descricao: c.nome + ' (retirado)' }, { silencioso: true });
  await _atualizarBadgePendencias();
  delete _etq.qtd[id];
  if (_etq.previa === id) _etq.previa = '';
  renderEtiquetas();
}

function _etqLista() {
  const num = numPat(_etq.bem.patrimonio);
  return [{ id: '', nome: '' }, ..._etq.comps].map(c => ({ num, id: c.id, comp: c.nome, n: _etq.qtd[c.id] || 0 })).filter(x => x.n);
}

async function _etqGerar() {
  const lista = _etqLista(), logo = await _etqLogo(), num = numPat(_etq.bem.patrimonio);
  if (!lista.length) return;
  if (!logo) mostrarToast('Logotipo não carregou: etiqueta sem o logo', 'erro');
  const dpi = +ajuste('etq_dpi') || 300;
  const arqs = [{ blob: _etqPdf(lista, logo), nome: `etiqueta-${num}.pdf` }];
  for (const x of lista) {
    const c = _etqCanvas(num, x.comp, logo, dpi);
    const suf = x.comp ? '-' + normalizar(x.comp).replace(/[^\w]+/g, '-') : '';
    arqs.push({ blob: await new Promise(ok => c.toBlob(ok, 'image/png')), nome: `etiqueta-${num}${suf}.png` });
  }
  entregarArquivos(arqs, 'Etiquetas prontas', `
    <p class="form-dica" style="margin:12px 0">O PDF tem todas as etiquetas, uma por página. Imprima em <b>tamanho real (100%)</b>. As imagens servem para o aplicativo da impressora.</p>
    <button class="btn-primario w100 inv-btn" onclick="_etqRegistrar()">${ic('check')} Já imprimi: registrar no histórico</button>`);
}

async function _etqRegistrar() {
  const lista = _etqLista();
  await enfileirar('ETIQUETA', {
    id: crypto.randomUUID(), bem_id: _etq.bem.id, patrimonio: numPat(_etq.bem.patrimonio), tamanho: `${ETQ_W}x${ETQ_H}`,
    descricao: `${lista.reduce((a, x) => a + x.n, 0)} etiqueta(s)`,
    itens: lista.map(x => ({ componente_id: x.id, componente: x.comp, copias: x.n })), data: new Date().toISOString(),
  });
  fecharModal();
  abrirBem(_etq.bem.id);
}
