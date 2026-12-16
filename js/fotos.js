// patrimonio-sc — Fotos e documentos nos formulários (5.11 / 5.12)
// Cada foto guarda a ORIGINAL (base64) e, se editada, uma versão à parte (base64_editada).

let _fotosForm = [];
let _fotosContainerId = '';
let _docsForm = [];
let _docsContainerId = '';

function fotosInit(containerId) {
  _fotosForm.forEach(_liberarFoto);
  _fotosForm = [];
  _fotosContainerId = containerId;
  _renderFotos();
}

function docsInit(containerId) {
  _docsForm.forEach(d => d.url_local && URL.revokeObjectURL(d.url_local));
  _docsForm = [];
  _docsContainerId = containerId;
  _renderDocs();
}

// Recoloca no formulário as fotos/documentos guardados num item da fila (completar rascunho)
function fotosCarregar(lista) {
  _fotosForm = (lista || []).slice().sort((a, b) => (a.ordem || 0) - (b.ordem || 0)).map(f => {
    let estado = null;
    try { estado = f.marcacoes ? JSON.parse(f.marcacoes) : (f.estado || null); } catch (e) {}
    return {
      id: f.id || crypto.randomUUID(), nome: f.nome, base64: f.base64,
      url_local: f.base64 ? URL.createObjectURL(base64ParaBlob(f.base64, 'image/jpeg')) : (f.url_local || ''),
      base64_editada: f.base64_editada || '',
      url_editada: f.base64_editada ? URL.createObjectURL(base64ParaBlob(f.base64_editada, 'image/jpeg')) : '',
      estado, legenda: f.legenda || '', ordem: f.ordem || 0,
    };
  });
  _renderFotos();
}

function docsCarregar(lista) {
  _docsForm = (lista || []).map(d => {
    let projeto = null;
    try { projeto = d.projeto_json ? JSON.parse(d.projeto_json) : null; } catch (e) {}
    const { projeto_json, ...resto } = d;
    return {
      ...resto, projeto,
      url_local: d.base64 ? URL.createObjectURL(base64ParaBlob(d.base64, 'application/pdf')) : '',
      miniatura: projeto?.paginas?.[0]?.recorte || '',
    };
  });
  _renderDocs();
}

function _liberarFoto(f) {
  if (f.url_local) URL.revokeObjectURL(f.url_local);
  if (f.url_editada) URL.revokeObjectURL(f.url_editada);
}

// ── Blocos de foto e documento, iguais em todos os formulários ───

function cardFotos(id, dica, titulo = 'Fotos', antes = '') {
  return formCard(titulo, 'camera', 'laranja', `
    <div class="campo-grupo">
      ${antes}
      <div id="${id}"></div>
      <button type="button" class="btn-primario w100 btn-anexo" onclick="tirarFotoIncorporacao()">${ic('camera')} Adicionar foto</button>
      <p class="form-dica">${dica}</p>
    </div>`, 'opcional');
}

function cardDocs(id, dica) {
  return formCard('Documentos', 'documento', 'azul', `
    <div class="campo-grupo">
      <div id="${id}" style="display:flex;flex-direction:column;gap:8px"></div>
      <button type="button" class="btn-primario w100 btn-anexo" onclick="adicionarDocumentoForm()">${ic('documento')} Digitalizar ou enviar arquivo</button>
      <p class="form-dica">${dica}</p>
    </div>`, 'opcional');
}

// Guarda na fila as fotos e os documentos do formulário, como anexos de cada bem.
// As fotos entram depois das que o bem já tem (a principal não muda).
async function anexarDoFormulario(bensIds, fotos, docs) {
  if (!fotos.length && !docs.length) return;
  const todas = fotos.length ? ((await cacheLer('fotos')) || []) : [];
  for (const bemId of bensIds) {
    const n = todas.filter(f => f.bem_id === bemId).length;
    await enfileirar('ANEXO', { bem_id: bemId }, { fotos: fotos.map((f, i) => ({ ...f, ordem: n + i })), docs, silencioso: true });
  }
}

// ── Adicionar foto ───────────────────────────────────────────────

function tirarFotoIncorporacao() {
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
      <h3>Adicionar foto</h3>
      <button onclick="fecharModal()" class="btn-icone">✕</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:10px">
      <button class="btn-primario" onclick="fecharModal();_abrirSeletorFoto(true)">📷 Câmera do celular (melhor qualidade)</button>
      <button class="btn-secundario" onclick="fecharModal();_abrirSeletorFoto(false)">🖼️ Escolher da galeria</button>
    </div>
  `);
}

// Câmera: a do app (traseira, a mesma do leitor de plaquetas). Senão, galeria.
function escolherImagens(camera, aoEscolher) {
  if (camera && navigator.mediaDevices?.getUserMedia) {
    abrirCamera({ modo: 'foto', onFoto: f => aoEscolher([f]), onFalha: () => escolherImagens(false, aoEscolher) });
    return;
  }
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  if (camera) input.setAttribute('capture', 'environment'); // traseira
  else input.multiple = true;
  input.style.display = 'none';
  document.body.appendChild(input);
  input.onchange = () => {
    const files = [...(input.files || [])];
    input.remove();
    if (files.length) aoEscolher(files);
  };
  input.click();
}

// Logo depois de tirar a foto: abre o recorte. Cancelar mantém a foto inteira.
function recortarFotoNova(f, titulo) {
  if (!ajuste('recorte')) return Promise.resolve();
  return new Promise(ok => {
    abrirEditorImagem(f.url_local, {
      titulo: titulo || 'Ajuste o recorte',
      iniciarRecorte: true,
      onConcluir: async (canvas, estado) => { await _aplicarEdicaoFoto(f, canvas, estado); ok(); },
      onCancelar: () => ok(),
    }).catch(e => { mostrarToast('Erro ao abrir o editor: ' + e.message, 'erro'); ok(); });
  });
}

function _abrirSeletorFoto(camera) {
  escolherImagens(camera, async (files) => {
    for (const file of files) {
      try {
        const f = await _novaFoto(file);
        _fotosForm.push(f);
        _renderFotos();
        if (camera) { await recortarFotoNova(f, `Foto ${_fotosForm.length}`); _renderFotos(); }
      } catch (e) { mostrarToast('Erro na foto: ' + e.message, 'erro'); }
    }
    _renderFotos();
  });
}

// Reduz conforme a qualidade escolhida em Ajustes (padrão 2560 px, JPEG 0,85)
async function _novaFoto(file) {
  const { lado, q } = qualidadeFoto();
  const canvas = await reduzirImagem(file, lado);
  const blob = await canvasParaBlob(canvas, q);
  return {
    id: crypto.randomUUID(),
    nome: `foto_${Date.now()}_${Math.floor(Math.random() * 1000)}.jpg`,
    base64: await blobParaBase64(blob),
    url_local: URL.createObjectURL(blob),
    base64_editada: '', url_editada: '', estado: null,
    legenda: '',
    ordem: _fotosForm.length,
  };
}

// ── Lista ────────────────────────────────────────────────────────

// Carrossel: desliza com o dedo (scroll-snap). Toque na foto abre as opções.
function _htmlSlideFotos(id, altura, aoTocar) {
  const n = _fotosForm.length;
  return `
    <div id="${id}" style="display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:8px;scrollbar-width:none;-webkit-overflow-scrolling:touch">
      ${_fotosForm.map((f, i) => `
        <div style="flex:0 0 ${n > 1 && aoTocar ? '88%' : '100%'};scroll-snap-align:center;position:relative">
          <img src="${f.url_editada || f.url_local}" ${aoTocar ? `onclick="${aoTocar}(${i})"` : ''}
            style="width:100%;height:${altura}px;object-fit:contain;background:#0001;border-radius:10px;display:block;${aoTocar ? 'cursor:pointer' : ''}"
            alt="${escHTML(f.legenda || 'Foto')}">
          <span style="position:absolute;top:6px;right:8px;background:#000a;color:#fff;font-size:calc(12px * var(--ft, 1));padding:2px 8px;border-radius:10px">${i + 1}/${n}${i === 0 ? ' · principal' : ''}</span>
          ${f.url_editada ? '<span style="position:absolute;top:6px;left:8px;background:#000a;border-radius:10px;padding:2px 6px;font-size:calc(12px * var(--ft, 1))">✏️</span>' : ''}
          ${f.legenda && aoTocar ? `<span style="position:absolute;bottom:6px;left:8px;right:8px;background:#000a;color:#fff;font-size:calc(12px * var(--ft, 1));padding:3px 8px;border-radius:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHTML(f.legenda)}</span>` : ''}
        </div>`).join('')}
    </div>
    ${n > 1 ? `<div style="text-align:center;font-size:calc(11px * var(--ft, 1));opacity:.55;margin-top:4px">⟵ deslize para ver as ${n} fotos ⟶</div>` : ''}`;
}

function _renderFotos() {
  const c = document.getElementById(_fotosContainerId);
  if (!c) return;
  _fotosForm.forEach((f, j) => f.ordem = j);
  c.innerHTML = _fotosForm.length ? _htmlSlideFotos('fotos-slide-form', 220, 'menuFoto') : '';
}

// Janela da foto: também desliza; legenda e ações valem para a foto visível
let _fotoAtual = 0;
function menuFoto(i) {
  if (!_fotosForm[i]) return;
  _fotoAtual = i;
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <h3 id="foto-titulo">Foto ${i + 1} de ${_fotosForm.length}</h3>
      <button onclick="_salvarLeg(_fotoAtual, true)" class="btn-icone">✕</button>
    </div>
    <div style="margin-bottom:12px">${_htmlSlideFotos('fotos-slide-modal', 260, '')}</div>
    <div class="campo-grupo">
      <label>Legenda</label>
      <input id="modal-leg" type="text" class="campo-input" value="${escHTML(_fotosForm[i].legenda)}"
        placeholder="Ex.: Arco, Mesa, Lateral direita..." onchange="_salvarLeg(_fotoAtual, false)">
    </div>
    <div id="foto-acoes"></div>
  `);
  const sl = document.getElementById('fotos-slide-modal');
  sl.scrollLeft = i * (sl.clientWidth + 8);
  let t;
  sl.addEventListener('scroll', () => {
    clearTimeout(t);
    t = setTimeout(() => {
      const j = Math.round(sl.scrollLeft / (sl.clientWidth + 8));
      if (j !== _fotoAtual && _fotosForm[j]) { _salvarLeg(_fotoAtual, false, true); _fotoAtual = j; _atualizarMenuFoto(); }
    }, 80);
  });
  _atualizarMenuFoto();
}

function _atualizarMenuFoto() {
  const i = _fotoAtual, f = _fotosForm[i];
  if (!f) return;
  document.getElementById('foto-titulo').textContent = `Foto ${i + 1} de ${_fotosForm.length}`;
  document.getElementById('modal-leg').value = f.legenda || '';
  document.getElementById('foto-acoes').innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
      <button class="btn-secundario" onclick="_salvarLeg(${i}, false, true);editarFoto(${i})">✏️ Marcar / recortar</button>
      ${f.url_editada ? `<button class="btn-secundario" onclick="_voltarOriginal(${i})">↺ Usar original</button>`
        : i > 0 ? `<button class="btn-secundario" onclick="_salvarLeg(${i}, false, true);tornarPrincipal(${i})">⭐ Tornar principal</button>` : '<span></span>'}
      ${f.url_editada && i > 0 ? `<button class="btn-secundario" style="grid-column:span 2" onclick="_salvarLeg(${i}, false, true);tornarPrincipal(${i})">⭐ Tornar principal</button>` : ''}
    </div>
    <div style="display:flex;gap:8px">
      <button class="btn-secundario" style="flex:1;color:#d9483b" onclick="removerFotoForm(${i})">🗑️ Apagar</button>
      <button class="btn-primario btn-incorporar" style="flex:1" onclick="_salvarLeg(${i}, true)">Salvar</button>
    </div>`;
}

function _salvarLeg(i, fechar, semRender) {
  const inp = document.getElementById('modal-leg');
  if (_fotosForm[i] && inp) _fotosForm[i].legenda = inp.value.trim();
  if (fechar) fecharModal();
  if (!semRender || fechar) _renderFotos();
}

// A foto principal (1ª) é a que aparece nas listas
function tornarPrincipal(i) {
  const [f] = _fotosForm.splice(i, 1);
  _fotosForm.unshift(f);
  _renderFotos();
  menuFoto(0);
}

// compatibilidade com chamadas antigas
function editarLegendaFoto(i) { menuFoto(i); }

function moverFoto(i, d) {
  const j = i + d;
  if (j < 0 || j >= _fotosForm.length) return;
  [_fotosForm[i], _fotosForm[j]] = [_fotosForm[j], _fotosForm[i]];
  _renderFotos();
  menuFoto(j);
}

function removerFotoForm(i) {
  if (!_fotosForm[i]) return;
  if (!confirm('Apagar esta foto?')) return;
  _liberarFoto(_fotosForm[i]);
  _fotosForm.splice(i, 1);
  fecharModal();
  _renderFotos();
}

function _voltarOriginal(i) {
  const f = _fotosForm[i];
  if (!f || !confirm('Descartar as marcações e usar a foto original?')) return;
  if (f.url_editada) URL.revokeObjectURL(f.url_editada);
  f.url_editada = ''; f.base64_editada = ''; f.estado = null;
  _renderFotos();
  menuFoto(i);
}

// Guarda a versão editada + o estado (marcações continuam editáveis depois)
async function _aplicarEdicaoFoto(f, canvas, estado) {
  if (f.url_editada) URL.revokeObjectURL(f.url_editada);
  f.estado = estado;
  if (!estado) { f.url_editada = ''; f.base64_editada = ''; return; }
  const blob = await canvasParaBlob(canvas, qualidadeFoto().q);
  f.url_editada = URL.createObjectURL(blob);
  f.base64_editada = await blobParaBase64(blob);
}

// Edita a partir da ORIGINAL; a original continua guardada
function editarFoto(i) {
  const f = _fotosForm[i];
  if (!f) return;
  fecharModal();
  abrirEditorImagem(f.url_local, {
    titulo: `Foto ${i + 1}${f.legenda ? ' · ' + f.legenda : ''}`,
    estado: f.estado,
    onConcluir: async (canvas, estado) => {
      await _aplicarEdicaoFoto(f, canvas, estado);
      _renderFotos();
      menuFoto(i);
    },
    onCancelar: () => menuFoto(i),
  });
}

function obterFotosForm() {
  return _fotosForm.map(({ url_local, url_editada, estado, ...f }) => ({ ...f, marcacoes: estado ? JSON.stringify(estado) : '' }));
}

// ── Documentos ───────────────────────────────────────────────────

const _NOMES_TIPO_DOC = { laudo: 'Laudo técnico', nota_fiscal: 'Nota fiscal', termo_doacao: 'Termo de doação', contrato_comodato: 'Contrato de comodato', termo_assinado: 'Termo assinado', outro: 'Documento' };

function adicionarDocumentoForm() {
  abrirScanner({
    onConcluir: (doc) => { _docsForm.push(doc); _renderDocs(); },
  });
}

function _renderDocs() {
  const c = document.getElementById(_docsContainerId);
  if (!c) return;
  c.innerHTML = _docsForm.map((d, i) => `
    <div style="display:flex;align-items:center;gap:10px;padding:8px;border:1px solid var(--cor-borda);border-radius:8px">
      ${d.miniatura ? `<img src="${d.miniatura}" style="width:40px;height:52px;object-fit:cover;border-radius:4px;background:#fff">` : '📄'}
      <div style="flex:1;font-size:calc(13px * var(--ft, 1))">
        <strong>${escHTML(_NOMES_TIPO_DOC[d.tipo] || 'Documento')}</strong><br>
        <span class="texto-suave">${d.paginas} página(s) · PDF</span>
      </div>
      <button class="btn-icone" onclick="window.open('${d.url_local}','_blank')" title="Ver">👁️</button>
      ${d.projeto ? `<button class="btn-icone" onclick="editarDocForm(${i})" title="Editar / mais páginas">✏️</button>` : ''}
      <button class="btn-icone" onclick="removerDocForm(${i})" title="Apagar">🗑️</button>
    </div>`).join('');
}

function editarDocForm(i) {
  const d = _docsForm[i];
  if (!d?.projeto) return;
  abrirScanner({
    projeto: d.projeto,
    onConcluir: (novo) => {
      if (d.url_local) URL.revokeObjectURL(d.url_local);
      _docsForm[i] = novo; _renderDocs();
    },
  });
}

function _docParaFila(doc, extra = {}) {
  const { url_local, miniatura, projeto, ...d } = doc;
  return { ...d, ...extra, projeto_json: projeto ? JSON.stringify(projeto) : '' };
}

function removerDocForm(i) {
  if (!_docsForm[i] || !confirm('Apagar este documento?')) return;
  if (_docsForm[i].url_local) URL.revokeObjectURL(_docsForm[i].url_local);
  _docsForm.splice(i, 1);
  _renderDocs();
}

function obterDocsForm() { return _docsForm.map(d => _docParaFila(d)); }

// ── Anexar a um bem já cadastrado (ficha do bem) ─────────────────

function anexarFotoBem(bemId) {
  _fotosForm = []; _fotosContainerId = '';
  escolherImagens(true, async ([file]) => {
    try {
      const foto = await _novaFoto(file);
      _fotosForm = [foto];
      await recortarFotoNova(foto, 'Nova foto do bem');
      _modalAnexoFoto(bemId);
    } catch (e) { mostrarToast('Erro na foto: ' + e.message, 'erro'); }
  });
}

function _modalAnexoFoto(bemId) {
  const f = _fotosForm[0];
  if (!f) return;
  abrirModal(`
    <h3 style="margin-bottom:12px">Nova foto do bem</h3>
    <img src="${f.url_editada || f.url_local}" style="width:100%;max-height:220px;object-fit:contain;border-radius:8px;margin-bottom:12px">
    <div class="campo-grupo">
      <label>Legenda</label>
      <input id="modal-leg" type="text" class="campo-input" value="${escHTML(f.legenda)}" placeholder="Opcional">
    </div>
    <button class="btn-secundario w100" style="margin-bottom:8px" onclick="_anexoEditar('${bemId}')">✏️ Marcar / recortar</button>
    <div style="display:flex;gap:8px">
      <button class="btn-secundario" style="flex:1" onclick="fecharModal()">Cancelar</button>
      <button class="btn-primario btn-incorporar" style="flex:1" onclick="_anexoSalvarFoto('${bemId}')">Salvar</button>
    </div>
  `);
}

function _anexoEditar(bemId) {
  const f = _fotosForm[0];
  f.legenda = document.getElementById('modal-leg')?.value.trim() || '';
  fecharModal();
  abrirEditorImagem(f.url_local, {
    estado: f.estado,
    onConcluir: async (canvas, estado) => {
      await _aplicarEdicaoFoto(f, canvas, estado);
      _modalAnexoFoto(bemId);
    },
    onCancelar: () => _modalAnexoFoto(bemId),
  });
}

async function _anexoSalvarFoto(bemId) {
  const f = _fotosForm[0];
  f.legenda = document.getElementById('modal-leg')?.value.trim() || '';
  const fotosExistentes = ((await cacheLer('fotos')) || []).filter(x => x.bem_id === bemId).length;
  f.ordem = fotosExistentes;
  fecharModal();
  await enfileirar('ANEXO', { bem_id: bemId }, { fotos: obterFotosForm() });
  _fotosForm = [];
}

function anexarDocumentoBem(bemId) {
  abrirScanner({
    onConcluir: async (doc) => {
      await enfileirar('ANEXO', { bem_id: bemId }, { docs: [_docParaFila(doc)] });
    },
  });
}

// ── Reeditar fotos e documentos JÁ ENVIADOS (precisa de internet) ─

function _idDrive(link) {
  const m = String(link || '').match(/\/d\/([\w-]+)|[?&]id=([\w-]+)/);
  return m ? (m[1] || m[2]) : '';
}

async function _baixarDoDrive(arquivoId) {
  if (!navigator.onLine) throw new Error('Sem internet');
  const res = await chamarBackend('baixarArquivo', { arquivo_id: arquivoId });
  return res;
}

async function abrirFotoBem(fotoId) {
  const f = ((await cacheLer('fotos')) || []).find(x => x.id === fotoId);
  if (!f) return;
  const link = f.link_editada || f.link_original;
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <h3>${escHTML(f.legenda || 'Foto')}</h3>
      <button onclick="fecharModal()" class="btn-icone">✕</button>
    </div>
    <img src="${escHTML(linkImagemDrive(link, 1000))}" style="width:100%;max-height:300px;object-fit:contain;border-radius:8px;margin-bottom:12px">
    <div style="display:flex;gap:8px">
      <button class="btn-secundario" style="flex:1" onclick="verFoto('${escHTML(link)}')">🔍 Abrir</button>
      <button class="btn-primario" style="flex:1" onclick="editarFotoBem('${f.id}')">✏️ Editar marcações</button>
    </div>
  `);
}

async function editarFotoBem(fotoId) {
  const f = ((await cacheLer('fotos')) || []).find(x => x.id === fotoId);
  if (!f) return;
  fecharModal();
  mostrarToast('Baixando a foto original...', 'info');
  try {
    const r = await _baixarDoDrive(_idDrive(f.link_original));
    const blob = base64ParaBlob(r.base64, r.mime || 'image/jpeg');
    let estado = null;
    try { estado = f.marcacoes ? JSON.parse(f.marcacoes) : null; } catch {}
    await abrirEditorImagem(blob, {
      titulo: f.legenda || 'Foto do bem', estado,
      onConcluir: async (canvas, est) => {
        const blobEd = est ? await canvasParaBlob(canvas, qualidadeFoto().q) : null;
        await enfileirar('ANEXO', { bem_id: f.bem_id }, { fotos: [{
          foto_id: f.id, nome: `foto_${Date.now()}.jpg`, base64: '',
          base64_editada: blobEd ? await blobParaBase64(blobEd) : '',
          marcacoes: est ? JSON.stringify(est) : '', legenda: f.legenda || '', ordem: f.ordem || 0,
        }] });
      },
    });
  } catch (e) { mostrarToast('Não foi possível abrir: ' + e.message, 'erro'); }
}

async function editarDocBem(docId) {
  const d = ((await cacheLer('documentos')) || []).find(x => x.id === docId);
  if (!d) return;
  if (!d.projeto_id) { mostrarToast('Este documento veio de um arquivo pronto: não dá para editar', 'info'); return; }
  mostrarToast('Baixando o documento...', 'info');
  try {
    const r = await _baixarDoDrive(d.projeto_id);
    const projeto = JSON.parse(await base64ParaTexto(r.base64));
    abrirScanner({
      projeto,
      onConcluir: async (doc) => {
        await enfileirar('ANEXO', { bem_id: d.bem_id }, { docs: [_docParaFila(doc, { substitui: d.id })] });
      },
    });
  } catch (e) { mostrarToast('Não foi possível abrir: ' + e.message, 'erro'); }
}

async function _lerArquivo(file) {
  return new Promise((r, e) => {
    const reader = new FileReader();
    reader.onload = () => r(reader.result);
    reader.onerror = () => e(new Error('Leitura falhou'));
    reader.readAsDataURL(file);
  });
}
