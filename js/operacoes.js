// patrimonio-sc — Alteração, Transferência e Baixa (Etapa 6 / spec 5.5, 5.6, 5.9)

// ── ALTERAÇÃO ─────────────────────────────────────────────────────

async function editarBem(id) {
  const bens = (await cacheLer('bens')) || [];
  const bem = bens.find(b => b.id === id);
  if (!bem) { mostrarToast('Bem não encontrado', 'erro'); return; }
  navegar('incorporacao');
  document.getElementById('tela-incorporacao').innerHTML = await _htmlFormAlteracao(bem);
}

async function _htmlFormAlteracao(bem) {
  const grupos = (await cacheLer('grupos')) || [];
  const subgrupos = (await cacheLer('subgrupos')) || [];
  const grupo = grupos.find(g => g.id === bem.grupo_id);
  const sub = subgrupos.find(s => s.id === bem.subgrupo_id);

  return `
    <div class="pagina-cabecalho">
      <button onclick="abrirBem('${bem.id}')" class="btn-icone">←</button>
      <h2>Alterar bem ${escHTML(bem.patrimonio)}</h2>
    </div>

    <div class="campo-grupo">
      <label class="campo-label">Descrição *</label>
      <input type="text" id="alt-descricao" class="campo-input" value="${escHTML(bem.descricao || '')}">
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      <div class="campo-grupo">
        <label class="campo-label">Grupo *</label>
        <input type="text" id="alt-grupo" class="campo-input" value="${escHTML(grupo?.nome || '')}" autocomplete="off"
          oninput="buscaCadastroGenerico('grupo',this.value,'alt-grupo-lista',(id,nome)=>{document.getElementById('alt-grupo-id').value=id;document.getElementById('alt-grupo').value=nome;document.getElementById('alt-grupo-lista').innerHTML='';document.getElementById('alt-subgrupo').value='';document.getElementById('alt-subgrupo-id').value=''})">
        <input type="hidden" id="alt-grupo-id" value="${escHTML(bem.grupo_id || '')}">
        <div id="alt-grupo-lista" class="lista-sugestoes"></div>
      </div>
      <div class="campo-grupo">
        <label class="campo-label">Subgrupo *</label>
        <input type="text" id="alt-subgrupo" class="campo-input" value="${escHTML(sub?.nome || '')}" autocomplete="off"
          oninput="buscaCadastroGenerico('subgrupo',this.value,'alt-subgrupo-lista',(id,nome,item)=>{document.getElementById('alt-subgrupo-id').value=id;document.getElementById('alt-subgrupo').value=nome;document.getElementById('alt-subgrupo-lista').innerHTML='';if(item?.grupo_id&&!document.getElementById('alt-grupo-id').value){document.getElementById('alt-grupo-id').value=item.grupo_id}})">
        <input type="hidden" id="alt-subgrupo-id" value="${escHTML(bem.subgrupo_id || '')}">
        <div id="alt-subgrupo-lista" class="lista-sugestoes"></div>
      </div>
    </div>

    <div class="campo-grupo">
      <label class="campo-label">Estado de conservação *</label>
      <div class="botoes-estado">
        ${['ÓTIMO','BOM','REGULAR','RUIM','PÉSSIMO'].map(e =>
          `<button class="btn-estado chip-${e} ${bem.estado_conservacao === e ? 'selecionado' : ''}"
            onclick="selecionarEstado('${e}',this,'alt-estado')">${e}</button>`
        ).join('')}
      </div>
      <input type="hidden" id="alt-estado" value="${escHTML(bem.estado_conservacao || '')}">
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      <div class="campo-grupo">
        <label class="campo-label">Marca</label>
        <input type="text" id="alt-marca" class="campo-input" value="${escHTML(bem.marca || '')}">
      </div>
      <div class="campo-grupo">
        <label class="campo-label">Modelo</label>
        <input type="text" id="alt-modelo" class="campo-input" value="${escHTML(bem.modelo || '')}">
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      <div class="campo-grupo">
        <label class="campo-label">Nº de série</label>
        <input type="text" id="alt-serie" class="campo-input" value="${escHTML(bem.numero_serie || '')}">
      </div>
      <div class="campo-grupo">
        <label class="campo-label">Valor (R$)</label>
        <input type="text" id="alt-valor" class="campo-input" value="${escHTML(String(bem.valor || ''))}">
      </div>
    </div>

    <div class="campo-grupo">
      <label class="campo-label">Observações</label>
      <textarea id="alt-obs" class="campo-input" rows="2">${escHTML(bem.observacoes || '')}</textarea>
    </div>

    <div class="campo-grupo">
      <label class="campo-label">Data do registro</label>
      <input type="date" id="alt-data" class="campo-input" value="${new Date().toISOString().slice(0,10)}"
        onchange="verificarDataRetroativa(this,'btn-alt')">
    </div>

    <p style="font-size:13px;opacity:.6;margin-bottom:12px">⚠️ Para mudar o setor/local use Transferência</p>

    <button id="btn-alt" class="btn-primario btn-levantamento w100" onclick="_salvarAlteracao('${bem.id}')">
      Salvar alteração
    </button>
    <div style="height:20px"></div>
  `;
}

function selecionarEstado(estado, btn, hiddenId = 'inc-estado') {
  const container = btn.closest('.botoes-estado');
  if (container) container.querySelectorAll('.btn-estado').forEach(b => b.classList.remove('selecionado'));
  btn.classList.add('selecionado');
  const hidden = document.getElementById(hiddenId);
  if (hidden) hidden.value = estado;
}

async function _salvarAlteracao(bemId) {
  const descricao = document.getElementById('alt-descricao')?.value.trim();
  const grupoId = document.getElementById('alt-grupo-id')?.value;
  const estado = document.getElementById('alt-estado')?.value;
  if (!descricao) { mostrarToast('Informe a descrição', 'erro'); return; }
  if (!grupoId) { mostrarToast('Selecione o grupo', 'erro'); return; }
  if (!estado) { mostrarToast('Selecione o estado', 'erro'); return; }

  await enfileirar('ALTERACAO', {
    bem_id: bemId,
    descricao,
    grupo_id: grupoId,
    subgrupo_id: document.getElementById('alt-subgrupo-id')?.value || '',
    estado_conservacao: estado,
    marca: document.getElementById('alt-marca')?.value.trim() || '',
    modelo: document.getElementById('alt-modelo')?.value.trim() || '',
    numero_serie: document.getElementById('alt-serie')?.value.trim() || '',
    valor: document.getElementById('alt-valor')?.value.trim() || '',
    observacoes: document.getElementById('alt-obs')?.value.trim() || '',
    data: document.getElementById('alt-data')?.value || new Date().toISOString().slice(0, 10),
  });
  navegar('inicio');
}

// ── TRANSFERÊNCIA ────────────────────────────────────────────────

async function iniciarTransferencia(id) {
  const bens = (await cacheLer('bens')) || [];
  const bem = id ? bens.find(b => b.id === id) : null;
  navegar('transferencia');
  document.getElementById('tela-transferencia').innerHTML = await _htmlFormTransferencia(bem);
}

async function _htmlFormTransferencia(bemInicial) {
  const setores = (await cacheLer('setores')) || [];
  const locais = (await cacheLer('locais')) || [];

  let bemHtml = '';
  if (bemInicial) {
    const setorAtual = setores.find(s => s.id === bemInicial.setor_id);
    const localAtual = locais.find(l => l.id === bemInicial.local_id);
    bemHtml = `<div style="padding:10px 12px;border-radius:8px;background:var(--cor-fundo-alt);margin-bottom:6px">
      <strong>${escHTML(bemInicial.patrimonio)}</strong> — ${escHTML(bemInicial.descricao || '—')}
      <div style="font-size:12px;opacity:.6">Atualmente: ${escHTML(setorAtual?.nome || '')} · ${escHTML(localAtual?.nome || '')}</div>
    </div>`;
  }

  return `
    <div class="pagina-cabecalho">
      <button onclick="${bemInicial ? `abrirBem('${bemInicial.id}')` : "navegar('inicio')"}" class="btn-icone">←</button>
      <h2>Transferir bem</h2>
    </div>

    <div class="campo-grupo">
      <label class="campo-label">Bem a transferir *</label>
      ${bemHtml}
      <div style="display:flex;gap:8px">
        <input type="text" id="trf-bem-busca" class="campo-input" placeholder="${bemInicial ? escHTML(bemInicial.patrimonio) : '000000'}"
          value="${bemInicial ? escHTML(bemInicial.patrimonio) : ''}" maxlength="6" inputmode="numeric"
          oninput="this.value=this.value.replace(/\\D/g,'').slice(0,6);_trfBuscarBem(this.value)">
        <button class="btn-icone" style="font-size:22px"
          onclick="abrirCamera({modo:'plaqueta',onLeitura:(n)=>{document.getElementById('trf-bem-busca').value=n;_trfBuscarBem(n)}})">📷</button>
      </div>
      <div id="trf-bem-info" style="margin-top:6px"></div>
      <input type="hidden" id="trf-bem-id" value="${bemInicial?.id || ''}">
    </div>

    <div class="campo-grupo">
      <label class="campo-label">Destino: Local *</label>
      <input type="text" id="trf-local-dest" class="campo-input" placeholder="Buscar local..." autocomplete="off"
        oninput="buscaCadastroGenerico('local',this.value,'trf-local-lista',(id,nome,item)=>{document.getElementById('trf-local-id').value=id;document.getElementById('trf-local-dest').value=nome;document.getElementById('trf-setor-id').value=item?.setor_id||'';document.getElementById('trf-local-lista').innerHTML=''})">
      <input type="hidden" id="trf-local-id">
      <input type="hidden" id="trf-setor-id">
      <div id="trf-local-lista" class="lista-sugestoes"></div>
    </div>

    <div class="campo-grupo">
      <label class="campo-label">Motivo (opcional)</label>
      <input type="text" id="trf-motivo" class="campo-input" placeholder="Ex.: Reorganização de setor">
    </div>

    <div class="campo-grupo">
      <label class="campo-label">Data</label>
      <input type="date" id="trf-data" class="campo-input" value="${new Date().toISOString().slice(0,10)}"
        onchange="verificarDataRetroativa(this,'btn-trf')">
    </div>

    <button id="btn-trf" class="btn-primario btn-transferir w100" onclick="_salvarTransferencia()">
      Registrar transferência
    </button>
    <div style="height:20px"></div>
  `;
}

async function _trfBuscarBem(num) {
  const info = document.getElementById('trf-bem-info');
  document.getElementById('trf-bem-id').value = '';
  if (!info) return;
  if (!num || num.length < 3) { info.innerHTML = ''; return; }
  const bens = (await cacheLer('bens')) || [];
  const bem = bens.find(b => b.patrimonio === num || b.patrimonio_alternativo === num);
  if (!bem) { info.innerHTML = `<p style="color:#d9483b;font-size:13px">Patrimônio ${num} não encontrado</p>`; return; }
  if (bem.status === 'BAIXADO') { info.innerHTML = `<p style="color:#d9483b;font-size:13px">Bem baixado não pode ser transferido</p>`; return; }
  if (bem.status === 'FORA DO HOSPITAL') { info.innerHTML = `<p style="color:#d9822b;font-size:13px">Bem está fora do hospital</p>`; return; }
  const setores = (await cacheLer('setores')) || [];
  const locais = (await cacheLer('locais')) || [];
  const s = setores.find(x => x.id === bem.setor_id);
  const l = locais.find(x => x.id === bem.local_id);
  info.innerHTML = `<div style="padding:10px;border-radius:8px;background:var(--cor-fundo-alt)">
    <strong>${escHTML(bem.patrimonio)}</strong> — ${escHTML(bem.descricao || '—')}
    <div style="font-size:12px;opacity:.6">Atualmente: ${escHTML(s?.nome || '')} · ${escHTML(l?.nome || '')}</div>
  </div>`;
  document.getElementById('trf-bem-id').value = bem.id;
}

async function _salvarTransferencia() {
  const bemId = document.getElementById('trf-bem-id')?.value;
  const localDestId = document.getElementById('trf-local-id')?.value;
  if (!bemId) { mostrarToast('Selecione o bem a transferir', 'erro'); return; }
  if (!localDestId) { mostrarToast('Selecione o local de destino', 'erro'); return; }

  await enfileirar('TRANSFERENCIA', {
    bem_id: bemId,
    setor_destino_id: document.getElementById('trf-setor-id')?.value || '',
    local_destino_id: localDestId,
    motivo: document.getElementById('trf-motivo')?.value.trim() || '',
    data: document.getElementById('trf-data')?.value || new Date().toISOString().slice(0, 10),
  });
  navegar('inicio');
}

// ── BAIXA (DESINCORPORAÇÃO) ──────────────────────────────────────

async function confirmarBaixa(id) {
  const bens = (await cacheLer('bens')) || [];
  const bem = bens.find(b => b.id === id);
  if (!bem) { mostrarToast('Bem não encontrado', 'erro'); return; }
  if (bem.status === 'BAIXADO') { mostrarToast('Bem já está baixado', 'info'); return; }

  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
      <h3>Dar baixa no bem</h3>
      <button onclick="fecharModal()" class="btn-icone">✕</button>
    </div>
    <div style="padding:12px;border-radius:8px;background:var(--cor-fundo-alt);margin-bottom:16px">
      <div style="font-size:18px;font-weight:700">${escHTML(bem.patrimonio)}</div>
      <div style="font-size:14px;opacity:.7">${escHTML(bem.descricao || '—')}</div>
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Motivo da baixa *</label>
      <select id="baixa-motivo-tipo" class="campo-input" onchange="_toggleBaixaDet()">
        <option value="">Selecione...</option>
        <option>Descarte</option>
        <option>Doação</option>
        <option>Perda / furto</option>
        <option>Sucata / irreparável</option>
        <option>Obsolescência</option>
        <option>Outro</option>
      </select>
    </div>
    <div class="campo-grupo" id="baixa-det-wrap" style="display:none">
      <input id="baixa-motivo-det" type="text" class="campo-input" placeholder="Detalhe (obrigatório para Outro)">
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Data</label>
      <input type="date" id="baixa-data" class="campo-input" value="${new Date().toISOString().slice(0,10)}">
    </div>
    <p style="font-size:13px;opacity:.6;margin-bottom:16px">Um documento pode ser anexado após o envio.</p>
    <div style="display:flex;gap:8px">
      <button class="btn-secundario" style="flex:1" onclick="fecharModal()">Cancelar</button>
      <button class="btn-primario btn-baixa" style="flex:1" onclick="_executarBaixa('${id}')">Confirmar baixa</button>
    </div>
  `);
}

function _toggleBaixaDet() {
  const v = document.getElementById('baixa-motivo-tipo')?.value;
  const wrap = document.getElementById('baixa-det-wrap');
  if (wrap) wrap.style.display = v === 'Outro' ? 'block' : 'none';
}

async function _executarBaixa(bemId) {
  const tipo = document.getElementById('baixa-motivo-tipo')?.value;
  if (!tipo) { mostrarToast('Informe o motivo', 'erro'); return; }
  const detalhe = document.getElementById('baixa-motivo-det')?.value.trim();
  if (tipo === 'Outro' && !detalhe) { mostrarToast('Informe o detalhe do motivo', 'erro'); return; }

  await enfileirar('BAIXA', {
    bem_id: bemId,
    motivo: tipo + (detalhe ? ': ' + detalhe : ''),
    data: document.getElementById('baixa-data')?.value || new Date().toISOString().slice(0, 10),
  });
  fecharModal();
  navegar('inicio');
}

// ── Helper: data retroativa ──────────────────────────────────────

function verificarDataRetroativa(input, btnId) {
  const hoje = new Date().toISOString().slice(0, 10);
  const btn = document.getElementById(btnId);
  if (btn) {
    if (input.value && input.value !== hoje) {
      btn.style.background = '#b7860b';
      btn.style.borderColor = '#b7860b';
    } else {
      btn.style.background = '';
      btn.style.borderColor = '';
    }
  }
}
