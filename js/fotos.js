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

function _liberarFoto(f) {
  if (f.url_local) URL.revokeObjectURL(f.url_local);
  if (f.url_editada) URL.revokeObjectURL(f.url_editada);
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

function _abrirSeletorFoto(camera) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  if (camera) input.capture = 'environment';
  else input.multiple = true;
  input.style.display = 'none';
  document.body.appendChild(input);
  input.onchange = async () => {
    const files = [...(input.files || [])];
    input.remove();
    for (const file of files) {
      try {
        _fotosForm.push(await _novaFoto(file));
      } catch (e) { mostrarToast('Erro na foto: ' + e.message, 'erro'); }
    }
    _renderFotos();
  };
  input.click();
}

// Reduz para 2560 px, JPEG 0,85
async function _novaFoto(file) {
  const canvas = await reduzirImagem(file, 2560);
  const blob = await canvasParaBlob(canvas, 0.85);
  return {
    id: crypto.randomUUID(),
    nome: `foto_${Date.now()}_${Math.floor(Math.random() * 1000)}.jpg`,
    base64: await blobParaBase64(blob),
    url_local: URL.createObjectURL(blob),
    base64_editada: '', url_editada: '',
    legenda: '',
    ordem: _fotosForm.length,
  };
}

// ── Lista ────────────────────────────────────────────────────────

function _renderFotos() {
  const c = document.getElementById(_fotosContainerId);
  if (!c) return;
  _fotosForm.forEach((f, j) => f.ordem = j);
  c.innerHTML = _fotosForm.map((f, i) => `
    <div style="position:relative;display:inline-flex;flex-direction:column;align-items:center;gap:3px">
      <img src="${f.url_editada || f.url_local}"
        style="width:80px;height:80px;object-fit:cover;border-radius:8px;cursor:pointer;border:2px solid var(--cor-borda)"
        onclick="menuFoto(${i})" alt="${escHTML(f.legenda || 'Foto')}">
      ${f.url_editada ? '<span style="position:absolute;top:2px;left:4px;font-size:12px">✏️</span>' : ''}
      <span style="font-size:10px;max-width:80px;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:.6">${escHTML(f.legenda || '—')}</span>
    </div>
  `).join('');
}

function menuFoto(i) {
  const f = _fotosForm[i];
  if (!f) return;
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <h3>Foto ${i + 1} de ${_fotosForm.length}</h3>
      <button onclick="fecharModal()" class="btn-icone">✕</button>
    </div>
    <img src="${f.url_editada || f.url_local}" style="width:100%;max-height:200px;object-fit:contain;border-radius:8px;margin-bottom:12px">
    <div class="campo-grupo">
      <label>Legenda</label>
      <input id="modal-leg" type="text" class="campo-input" value="${escHTML(f.legenda)}"
        placeholder="Ex.: Arco, Mesa, Lateral direita..." onchange="_salvarLeg(${i}, false)">
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
      <button class="btn-secundario" onclick="_salvarLeg(${i}, false);editarFoto(${i})">✏️ Marcar / recortar</button>
      ${f.url_editada ? `<button class="btn-secundario" onclick="_voltarOriginal(${i})">↺ Usar original</button>` : '<span></span>'}
      <button class="btn-secundario" ${i === 0 ? 'disabled' : ''} onclick="_salvarLeg(${i}, false);moverFoto(${i}, -1)">← Mover</button>
      <button class="btn-secundario" ${i === _fotosForm.length - 1 ? 'disabled' : ''} onclick="_salvarLeg(${i}, false);moverFoto(${i}, 1)">Mover →</button>
    </div>
    <div style="display:flex;gap:8px">
      <button class="btn-secundario" style="flex:1;color:#d9483b" onclick="removerFotoForm(${i})">🗑️ Apagar</button>
      <button class="btn-primario btn-incorporar" style="flex:1" onclick="_salvarLeg(${i}, true)">Salvar</button>
    </div>
  `);
}

function _salvarLeg(i, fechar) {
  const inp = document.getElementById('modal-leg');
  if (_fotosForm[i] && inp) _fotosForm[i].legenda = inp.value.trim();
  if (fechar) fecharModal();
  _renderFotos();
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
  f.url_editada = ''; f.base64_editada = '';
  _renderFotos();
  menuFoto(i);
}

// Edita a partir da ORIGINAL; a original continua guardada
function editarFoto(i) {
  const f = _fotosForm[i];
  if (!f) return;
  fecharModal();
  abrirEditorImagem(f.url_local, {
    titulo: `Foto ${i + 1}${f.legenda ? ' · ' + f.legenda : ''}`,
    onConcluir: async (canvas) => {
      const blob = await canvasParaBlob(canvas, 0.85);
      if (f.url_editada) URL.revokeObjectURL(f.url_editada);
      f.url_editada = URL.createObjectURL(blob);
      f.base64_editada = await blobParaBase64(blob);
      _renderFotos();
      menuFoto(i);
    },
    onCancelar: () => menuFoto(i),
  });
}

function obterFotosForm() { return _fotosForm.map(({ url_local, url_editada, ...f }) => f); }

// ── Documentos ───────────────────────────────────────────────────

const _NOMES_TIPO_DOC = { nota_fiscal: 'Nota fiscal', termo_doacao: 'Termo de doação', termo_assinado: 'Termo assinado', outro: 'Documento' };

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
      <div style="flex:1;font-size:13px">
        <strong>${escHTML(_NOMES_TIPO_DOC[d.tipo] || 'Documento')}</strong><br>
        <span class="texto-suave">${d.paginas} página(s) · PDF</span>
      </div>
      <button class="btn-icone" onclick="window.open('${d.url_local}','_blank')" title="Ver">👁️</button>
      <button class="btn-icone" onclick="removerDocForm(${i})" title="Apagar">🗑️</button>
    </div>`).join('');
}

function removerDocForm(i) {
  if (!_docsForm[i] || !confirm('Apagar este documento?')) return;
  if (_docsForm[i].url_local) URL.revokeObjectURL(_docsForm[i].url_local);
  _docsForm.splice(i, 1);
  _renderDocs();
}

function obterDocsForm() { return _docsForm.map(({ url_local, miniatura, ...d }) => d); }

// ── Anexar a um bem já cadastrado (ficha do bem) ─────────────────

function anexarFotoBem(bemId) {
  _fotosForm = []; _fotosContainerId = '';
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*'; input.capture = 'environment';
  input.style.display = 'none';
  document.body.appendChild(input);
  input.onchange = async () => {
    const file = input.files?.[0];
    input.remove();
    if (!file) return;
    const foto = await _novaFoto(file);
    _fotosForm = [foto];
    _modalAnexoFoto(bemId);
  };
  input.click();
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
    onConcluir: async (canvas) => {
      const blob = await canvasParaBlob(canvas, 0.85);
      f.url_editada = URL.createObjectURL(blob);
      f.base64_editada = await blobParaBase64(blob);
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
      const { url_local, miniatura, ...d } = doc;
      await enfileirar('ANEXO', { bem_id: bemId }, { docs: [d] });
    },
  });
}

async function _lerArquivo(file) {
  return new Promise((r, e) => {
    const reader = new FileReader();
    reader.onload = () => r(reader.result);
    reader.onerror = () => e(new Error('Leitura falhou'));
    reader.readAsDataURL(file);
  });
}
