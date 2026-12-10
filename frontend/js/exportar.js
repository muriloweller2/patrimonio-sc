// patrimonio-sc — Exportação em PDF e planilha (.xlsx), feita no próprio aparelho (funciona sem internet)

// ── PDF ──────────────────────────────────────────────────────────
// Medidas em milímetros, origem no canto superior esquerdo. Fonte Helvetica (padrão de todo leitor de PDF).

const _PDF_L = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number);
const _PDF_LN = '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584'.split(' ').map(Number);
const _PDF_ESP = { '–': 0x96, '—': 0x97, '•': 0x95, '“': 0x93, '”': 0x94, '‘': 0x91, '’': 0x92, '…': 0x85, '€': 0x80 };

function _pdfLimpar(t) {
  return String(t ?? '').normalize('NFC').replace(/→/g, '>').replace(/[\r\n\t]+/g, ' ').replace(/[✓✔⚠️]/g, '').replace(/ /g, ' ');
}
// Largura do texto em mm (tam em pontos)
function pdfLargura(txt, tam, negrito) {
  const tab = negrito ? _PDF_LN : _PDF_L;
  let s = 0;
  for (const c of _pdfLimpar(txt)) {
    const b = c.normalize('NFD').charCodeAt(0);
    s += tab[b - 32] ?? (c === '—' ? 1000 : 556);
  }
  return s / 1000 * tam * 25.4 / 72;
}
function pdfQuebrar(txt, larg, tam, negrito) {
  const linhas = [];
  let atual = '';
  for (let p of _pdfLimpar(txt).split(/ +/)) {
    const teste = atual ? atual + ' ' + p : p;
    if (pdfLargura(teste, tam, negrito) <= larg) { atual = teste; continue; }
    if (atual) linhas.push(atual);
    // palavra maior que a coluna: corta
    while (pdfLargura(p, tam, negrito) > larg && p.length > 1) {
      let n = p.length - 1;
      while (n > 1 && pdfLargura(p.slice(0, n), tam, negrito) > larg) n--;
      linhas.push(p.slice(0, n));
      p = p.slice(n);
    }
    atual = p;
  }
  if (atual || !linhas.length) linhas.push(atual);
  return linhas;
}

class PdfMini {
  constructor(larg, alt) { this.w = larg; this.h = alt; this.pags = []; this.imgs = {}; }
  pagina() { this.pags.push([]); this.p = this.pags[this.pags.length - 1]; return this; }
  _n(v) { return (v * 72 / 25.4).toFixed(3); }
  _cor(hex) { const v = parseInt((hex || '#000000').slice(1), 16); return [v >> 16, v >> 8 & 255, v & 255].map(x => (x / 255).toFixed(3)).join(' '); }
  ret(x, y, w, h, cor) { this.p.push(`${this._cor(cor)} rg ${this._n(x)} ${this._n(this.h - y - h)} ${this._n(w)} ${this._n(h)} re f`); }
  linha(x1, y1, x2, y2, cor, esp = 0.2) { this.p.push(`${this._cor(cor)} RG ${this._n(esp)} w ${this._n(x1)} ${this._n(this.h - y1)} m ${this._n(x2)} ${this._n(this.h - y2)} l S`); }
  // y é a linha de base do texto
  texto(x, y, txt, { tam = 10, negrito = false, cor = '#111111', alinhar = 'e' } = {}) {
    const t = _pdfLimpar(txt);
    if (alinhar !== 'e') { const l = pdfLargura(t, tam, negrito); x -= alinhar === 'c' ? l / 2 : l; }
    let hex = '';
    for (const c of t) {
      let b = _PDF_ESP[c] ?? c.codePointAt(0);
      if (b > 255 || b < 32) b = 63;
      hex += b.toString(16).padStart(2, '0');
    }
    this.p.push(`BT ${this._cor(cor)} rg /${negrito ? 'F2' : 'F1'} ${tam} Tf ${this._n(x)} ${this._n(this.h - y)} Td <${hex}> Tj ET`);
  }
  // canvas → imagem JPEG dentro do PDF
  imagem(nome, canvas, x, y, w, h) {
    if (!this.imgs[nome]) {
      const bin = atob(canvas.toDataURL('image/jpeg', 0.98).split(',')[1]);
      this.imgs[nome] = { w: canvas.width, h: canvas.height, bytes: Uint8Array.from(bin, c => c.charCodeAt(0)) };
    }
    this.p.push(`q ${this._n(w)} 0 0 ${this._n(h)} ${this._n(x)} ${this._n(this.h - y - h)} cm /${nome} Do Q`);
  }
  blob() {
    const enc = new TextEncoder(), partes = [], pos = [];
    let tam = 0;
    const por = d => { const b = typeof d === 'string' ? enc.encode(d) : d; partes.push(b); tam += b.length; };
    const obj = (n, d, bytes) => { pos[n] = tam; por(`${n} 0 obj\n${d}\n`); if (bytes) { por('stream\n'); por(bytes); por('\nendstream\n'); } por('endobj\n'); };
    por('%PDF-1.4\n');
    const nomes = Object.keys(this.imgs), base = 5 + nomes.length;
    obj(1, '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>');
    obj(2, `<< /Type /Pages /Count ${this.pags.length} /Kids [${this.pags.map((_, i) => `${base + i * 2} 0 R`).join(' ')}] >>`);
    obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    nomes.forEach((n, i) => { const m = this.imgs[n];
      obj(5 + i, `<< /Type /XObject /Subtype /Image /Width ${m.w} /Height ${m.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${m.bytes.length} >>`, m.bytes); });
    const xo = nomes.length ? `/XObject << ${nomes.map((n, i) => `/${n} ${5 + i} 0 R`).join(' ')} >>` : '';
    this.pags.forEach((c, i) => {
      const s = enc.encode(c.join('\n'));
      obj(base + i * 2, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this._n(this.w)} ${this._n(this.h)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> ${xo} >> /Contents ${base + i * 2 + 1} 0 R >>`);
      obj(base + i * 2 + 1, `<< /Length ${s.length} >>`, s);
    });
    const ini = tam, n = base + this.pags.length * 2;
    por(`xref\n0 ${n}\n0000000000 65535 f \n` + Array.from({ length: n - 1 }, (_, i) => String(pos[i + 1]).padStart(10, '0') + ' 00000 n \n').join(''));
    por(`trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${ini}\n%%EOF`);
    return new Blob(partes, { type: 'application/pdf' });
  }
}

// ── RELATÓRIO ────────────────────────────────────────────────────
// doc = { titulo, sub, info: [texto], resumo: [[rótulo, valor]], secoes: [{ titulo, colunas: [{ t, l, n }], linhas: [[...]] }],
//         planilha: [{ nome, colunas, linhas }] (opcional: abas diferentes das seções), paisagem, arquivo }
// coluna: t = título, l = largura (peso), n = destaque em negrito

const REL_HOSPITAL = 'Irmandade da Santa Casa de Presidente Venceslau';

function relatorioPDF(doc) {
  const W = doc.paisagem ? 297 : 210, H = doc.paisagem ? 210 : 297, M = 12, util = W - 2 * M, fim = H - 15;
  const pdf = new PdfMini(W, H);
  let y = 0;
  const nova = () => {
    pdf.pagina(); y = M + 4;
    if (pdf.pags.length > 1) { pdf.texto(M, y, doc.titulo + (doc.sub ? ' · ' + doc.sub : ''), { tam: 8, cor: '#777777' }); y += 4; }
  };
  nova();
  pdf.texto(M, y, REL_HOSPITAL, { tam: 9, cor: '#555555' }); y += 7.5;
  pdf.texto(M, y, doc.titulo, { tam: 16, negrito: true, cor: '#0F6E56' }); y += 6;
  if (doc.sub) pdfQuebrar(doc.sub, util, 10.5, true).forEach(l => { pdf.texto(M, y, l, { tam: 10.5, negrito: true }); y += 5; });
  (doc.info || []).forEach(t => pdfQuebrar(t, util, 9).forEach(l => { pdf.texto(M, y, l, { tam: 9, cor: '#555555' }); y += 4.4; }));
  y += 1.5;
  if (doc.resumo?.length) {
    const col = Math.min(doc.resumo.length, 6), lw = util / col;
    doc.resumo.forEach((r, i) => {
      const cx = M + (i % col) * lw, cy = y + Math.floor(i / col) * 16;
      pdf.ret(cx, cy, lw - 2, 14, '#F0F4F2');
      pdf.texto(cx + 3, cy + 6.5, r[1], { tam: 13, negrito: true });
      pdf.texto(cx + 3, cy + 11.5, r[0], { tam: 7.5, cor: '#555555' });
    });
    y += Math.ceil(doc.resumo.length / col) * 16 + 2;
  }
  for (const s of doc.secoes) {
    const peso = s.colunas.reduce((a, c) => a + (c.l || 1), 0);
    const larg = s.colunas.map(c => (c.l || 1) / peso * util);
    const cab = () => {
      pdf.ret(M, y, util, 6.4, '#E3EAE7');
      let x = M;
      s.colunas.forEach((c, i) => { pdf.texto(x + 1.5, y + 4.4, c.t, { tam: 8, negrito: true }); x += larg[i]; });
      y += 6.4;
    };
    if (y + 26 > fim) nova();
    y += 5;
    if (s.titulo) { pdfQuebrar(`${s.titulo} (${s.linhas.length})`, util, 11, true).forEach(l => { pdf.texto(M, y, l, { tam: 11, negrito: true }); y += 4.8; }); y -= 2; }
    if (!s.linhas.length) { y += 3; pdf.texto(M, y, s.vazio || 'Nenhum.', { tam: 9, cor: '#777777' }); y += 3; continue; }
    cab();
    for (const ln of s.linhas) {
      const cel = s.colunas.map((c, i) => pdfQuebrar(ln[i], larg[i] - 3, 8.5, c.n));
      const alt = Math.max(...cel.map(l => l.length)) * 3.7 + 2.3;
      if (y + alt > fim) { nova(); cab(); }
      let x = M;
      cel.forEach((ls, i) => { ls.forEach((l, k) => pdf.texto(x + 1.5, y + 4 + k * 3.7, l, { tam: 8.5, negrito: s.colunas[i].n })); x += larg[i]; });
      y += alt;
      pdf.linha(M, y, M + util, y, '#D5DAD8', 0.15);
    }
  }
  const quando = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  pdf.pags.forEach((p, i) => {
    pdf.p = p;
    pdf.texto(M, H - 8, `Gerado em ${quando}${nomeUsuario() ? ' por ' + nomeUsuario() : ''}`, { tam: 7.5, cor: '#777777' });
    pdf.texto(W - M, H - 8, `Página ${i + 1} de ${pdf.pags.length}`, { tam: 7.5, cor: '#777777', alinhar: 'd' });
  });
  return pdf.blob();
}

// ── PLANILHA (.xlsx) ─────────────────────────────────────────────

const _xEsc = t => String(t ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f￾￿]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const _xCol = n => { let s = ''; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };

let _crcTab = null;
function _crc32(b) {
  if (!_crcTab) { _crcTab = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; _crcTab[i] = c >>> 0; } }
  let c = 0xFFFFFFFF;
  for (let i = 0; i < b.length; i++) c = _crcTab[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function _zip(arquivos, mime) {
  const enc = new TextEncoder(), partes = [], central = [];
  let pos = 0;
  const num = lista => { const t = lista.reduce((a, [n]) => a + n, 0), u = new Uint8Array(t), v = new DataView(u.buffer); let o = 0; lista.forEach(([n, x]) => { n === 2 ? v.setUint16(o, x, true) : v.setUint32(o, x, true); o += n; }); return u; };
  for (const [nome, txt] of arquivos) {
    const nb = enc.encode(nome), d = enc.encode(txt);
    const comum = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x5A21], [4, _crc32(d)], [4, d.length], [4, d.length], [2, nb.length], [2, 0]];
    partes.push(num([[4, 0x04034b50], ...comum]), nb, d);
    central.push(num([[4, 0x02014b50], [2, 20], ...comum, [2, 0], [2, 0], [2, 0], [4, 0], [4, pos]]), nb);
    pos += 30 + nb.length + d.length;
  }
  const tc = central.reduce((a, x) => a + x.length, 0);
  return new Blob([...partes, ...central, num([[4, 0x06054b50], [2, 0], [2, 0], [2, arquivos.length], [2, arquivos.length], [4, tc], [4, pos], [2, 0]])], { type: mime });
}

const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function relatorioXLSX(doc) {
  const abas = [];
  const cab = [[doc.titulo], ...(doc.sub ? [[doc.sub]] : []), ...(doc.info || []).map(t => [t]), [], ...(doc.resumo || [])];
  abas.push({ nome: 'Resumo', larg: [34, 18], linhas: cab, titulo1: true });
  (doc.planilha || doc.secoes.map(s => ({ nome: s.titulo, colunas: s.colunas, linhas: s.linhas })))
    .forEach(s => abas.push({ nome: s.nome, cols: s.colunas, linhas: s.linhas }));
  const usados = new Set();
  abas.forEach(a => {
    const b = String(a.nome || 'Dados').replace(/[\[\]:*?\/\\']/g, ' ').trim().slice(0, 31) || 'Dados';
    let n = b, k = 2;
    while (usados.has(n.toLowerCase())) n = b.slice(0, 27) + ` (${k++})`;
    usados.add(n.toLowerCase()); a.nome = n;
  });
  const folha = a => {
    const linhas = a.cols ? [a.cols.map(c => c.t), ...a.linhas] : a.linhas;
    const nc = Math.max(1, ...linhas.map(l => l.length));
    const larg = a.larg || Array.from({ length: nc }, (_, i) => Math.min(55, Math.max(10, ...linhas.slice(0, 400).map(l => String(l[i] ?? '').length + 2))));
    const rows = linhas.map((l, r) => `<row r="${r + 1}">` + l.map((v, c) => {
      const ref = _xCol(c) + (r + 1), st = (a.cols && r === 0) ? 1 : (a.titulo1 && r === 0) ? 3 : a.cols ? 2 : 0;
      return typeof v === 'number' ? `<c r="${ref}" s="${st}"><v>${v}</v></c>` : `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${_xEsc(v)}</t></is></c>`;
    }).join('') + '</row>').join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      (a.cols ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '') +
      `<cols>${larg.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData>` +
      (a.cols ? `<autoFilter ref="A1:${_xCol(nc - 1)}${linhas.length}"/>` : '') + '</worksheet>';
  };
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  return _zip([
    ['[Content_Types].xml', `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${MIME_XLSX}.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${H}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${abas.map((a, i) => `<sheet name="${_xEsc(a.nome)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rIdS" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${H}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F6E56"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...abas.map((a, i) => [`xl/worksheets/sheet${i + 1}.xml`, folha(a)]),
  ], MIME_XLSX);
}

// ── ENTREGAR O ARQUIVO (baixar ou compartilhar) ──────────────────

let _entrega = [];
function entregarArquivos(arqs, titulo = 'Arquivo pronto', extra = '') {
  _entrega = arqs.map(a => new File([a.blob], a.nome, { type: a.blob.type }));
  const pode = f => { try { return !!navigator.canShare?.({ files: [f] }); } catch { return false; } };
  abrirModal(`${cabModal(titulo, 'documento', 'verde')}
    ${_entrega.map((f, i) => `<div class="exp-arq">
      <div class="exp-nome">${escHTML(f.name)}</div>
      <div class="exp-botoes">
        ${pode(f) ? `<button class="btn-primario inv-btn" onclick="_entregaCompartilhar(${i})">${ic('compartilhar')} Compartilhar</button>` : ''}
        <button class="${pode(f) ? 'btn-secundario' : 'btn-primario'} inv-btn" onclick="_entregaBaixar(${i})">${ic('baixar')} Baixar</button>
        ${f.type === 'application/pdf' ? `<button class="btn-secundario inv-btn" onclick="_entregaAbrir(${i})">${ic('olho')} Abrir</button>` : ''}
      </div></div>`).join('')}${extra}`);
}
function _entregaBaixar(i) {
  const u = URL.createObjectURL(_entrega[i]), a = document.createElement('a');
  a.href = u; a.download = _entrega[i].name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
  mostrarToast('Salvo em Downloads', 'ok');
}
function _entregaAbrir(i) {
  const u = URL.createObjectURL(_entrega[i]);
  if (!window.open(u, '_blank')) _entregaBaixar(i);
  setTimeout(() => URL.revokeObjectURL(u), 300000);
}
async function _entregaCompartilhar(i) {
  try { await navigator.share({ files: [_entrega[i]], title: _entrega[i].name }); }
  catch (e) { if (e.name !== 'AbortError') _entregaBaixar(i); }
}

function exportarRelatorio(doc, tipo) {
  try {
    const nome = `${doc.arquivo || 'relatorio'} ${diaLocal()}`.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').slice(0, 90);
    const blob = tipo === 'pdf' ? relatorioPDF(doc) : relatorioXLSX(doc);
    entregarArquivos([{ blob, nome: `${nome}.${tipo === 'pdf' ? 'pdf' : 'xlsx'}` }], tipo === 'pdf' ? 'PDF pronto' : 'Planilha pronta');
  } catch (e) { console.error(e); mostrarToast('Erro ao gerar: ' + e.message, 'erro'); }
}

// ── AUXILIARES ───────────────────────────────────────────────────

// Dia local (aaaa-mm-dd) de uma data da planilha ou de hoje
function diaLocal(v) {
  if (v === undefined) v = new Date();
  if (!v) return '';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const d = new Date(v);
  return isNaN(d) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function diaMais(n) { const d = new Date(); d.setDate(d.getDate() + n); return diaLocal(d); }
function diaBR(v) { const d = v ? diaLocal(v) : ''; return d ? d.split('-').reverse().join('/') : ''; }
const ehSim = v => v === true || ['TRUE', 'SIM'].includes(String(v).toUpperCase());
const soNome = v => String(v || '').replace(/\s*\([^)]*@[^)]*\)\s*$/, '');

// Cabeçalho das janelas no visual novo
function cabModal(titulo, icone, cor, sub = '') {
  return `<div class="modal-cab"><span class="form-card-ic c-${cor}">${ic(icone)}</span>
    <div class="modal-cab-txt"><h3>${escHTML(titulo)}</h3>${sub ? `<span class="texto-suave">${escHTML(sub)}</span>` : ''}</div>
    <button onclick="fecharModal()" class="btn-quadrado modal-x" title="Fechar">${ic('fechar')}</button></div>`;
}
