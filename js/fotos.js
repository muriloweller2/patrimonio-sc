// patrimonio-sc — Gerenciamento de fotos nos formulários

let _fotosForm = [];
let _fotosContainerId = '';

function fotosInit(containerId) {
  _fotosForm = [];
  _fotosContainerId = containerId;
  _renderFotos();
}

function tirarFotoIncorporacao() {
  _abrirSeletorFoto((foto) => {
    _fotosForm.push(foto);
    _renderFotos();
  });
}

function _abrirSeletorFoto(cb) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.capture = 'environment';
  document.body.appendChild(input);
  input.onchange = async () => {
    const file = input.files?.[0];
    document.body.removeChild(input);
    if (!file) return;
    try {
      const dataUrl = await _lerArquivo(file);
      const url = URL.createObjectURL(file);
      cb({
        id: crypto.randomUUID(),
        nome: `foto_${Date.now()}.jpg`,
        base64: dataUrl.split(',')[1],
        url_local: url,
        legenda: '',
        ordem: _fotosForm.length,
      });
    } catch (e) { mostrarToast('Erro na foto: ' + e.message, 'erro'); }
  };
  input.click();
}

function _renderFotos() {
  const c = document.getElementById(_fotosContainerId);
  if (!c) return;
  c.innerHTML = _fotosForm.map((f, i) => `
    <div style="position:relative;display:inline-flex;flex-direction:column;align-items:center;gap:3px">
      <img src="${f.url_local}"
        style="width:80px;height:80px;object-fit:cover;border-radius:8px;cursor:pointer;border:2px solid var(--cor-borda)"
        onclick="editarLegendaFoto(${i})" alt="${escHTML(f.legenda || 'Foto')}">
      <button onclick="removerFotoForm(${i})"
        style="position:absolute;top:-5px;right:-5px;width:20px;height:20px;border-radius:50%;border:none;background:#d9483b;color:#fff;font-size:11px;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0">×</button>
      <span style="font-size:10px;max-width:80px;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:.6">${escHTML(f.legenda || '—')}</span>
    </div>
  `).join('');
}

function removerFotoForm(i) {
  if (_fotosForm[i]) URL.revokeObjectURL(_fotosForm[i].url_local);
  _fotosForm.splice(i, 1);
  _fotosForm.forEach((f, j) => f.ordem = j);
  _renderFotos();
}

function editarLegendaFoto(i) {
  const f = _fotosForm[i];
  if (!f) return;
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <h3>Legenda da foto</h3>
      <button onclick="fecharModal()" class="btn-icone">✕</button>
    </div>
    <img src="${f.url_local}" style="width:100%;max-height:180px;object-fit:contain;border-radius:8px;margin-bottom:12px">
    <div class="campo-grupo">
      <input id="modal-leg" type="text" class="campo-input" value="${escHTML(f.legenda)}"
        placeholder="Ex.: Vista frontal, Detalhe...">
    </div>
    <div style="display:flex;gap:8px">
      <button class="btn-secundario" style="flex:1" onclick="fecharModal()">Cancelar</button>
      <button class="btn-primario btn-incorporar" style="flex:1" onclick="_salvarLeg(${i})">Salvar</button>
    </div>
  `);
  setTimeout(() => document.getElementById('modal-leg')?.focus(), 80);
}

function _salvarLeg(i) {
  if (_fotosForm[i]) _fotosForm[i].legenda = document.getElementById('modal-leg')?.value || '';
  fecharModal();
  _renderFotos();
}

function obterFotosForm() { return [..._fotosForm]; }

async function _lerArquivo(file) {
  return new Promise((r, e) => {
    const reader = new FileReader();
    reader.onload = () => r(reader.result);
    reader.onerror = () => e(new Error('Leitura falhou'));
    reader.readAsDataURL(file);
  });
}
