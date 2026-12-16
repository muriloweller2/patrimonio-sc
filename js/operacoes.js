// patrimonio-sc — Alteração, Transferência e Baixa (Etapa 6 / spec 5.5, 5.6, 5.9)

// ── ALTERAÇÃO ─────────────────────────────────────────────────────

async function editarBem(id) {
  const bens = (await cacheLer('bens')) || [];
  const bem = bens.find(b => b.id === id);
  if (!bem) { mostrarToast('Bem não encontrado', 'erro'); return; }
  navegar('incorporacao');
  document.getElementById('tela-incorporacao').innerHTML = await _htmlFormAlteracao(bem);
  fotosInit('alt-fotos'); docsInit('alt-docs');
}

async function _htmlFormAlteracao(bem) {
  const grupos = (await cacheLer('grupos')) || [];
  const subgrupos = (await cacheLer('subgrupos')) || [];
  const grupo = grupos.find(g => g.id === bem.grupo_id);
  const sub = subgrupos.find(s => s.id === bem.subgrupo_id);
  const empOrigem = await nomeEmpresa(bem.aquisicao_empresa_id);

  return `
    <div class="pagina-cabecalho">
      <button onclick="abrirBem('${bem.id}')" class="btn-icone">←</button>
      <h2>Alterar bem ${escHTML(bem.patrimonio || '')}</h2>
    </div>

    ${bem.patrimonio ? '' : `<div class="campo-grupo">
      <label class="campo-label">Nº de Patrimônio</label>
      <div class="form-campo-linha">
        <input type="text" id="alt-patrimonio" class="campo-input campo-numero" placeholder="000000" maxlength="6" inputmode="numeric"
          oninput="validarPatrimonioInput(this)">
        <button class="btn-quadrado form-btn-cam" title="Escanear"
          onclick="abrirCamera({modo:'plaqueta',onLeitura:n=>{document.getElementById('alt-patrimonio').value=n}})">${ic('camera')}</button>
      </div>
      <p class="form-dica">Este bem está Sem Nº de Patrimônio. Preencha quando a placa for colocada, ou deixe vazio.</p>
    </div>`}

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
          oninput="buscaCadastroGenerico('subgrupo',this.value,'alt-subgrupo-lista',(id,nome,item)=>{document.getElementById('alt-subgrupo-id').value=id;document.getElementById('alt-subgrupo').value=nome;document.getElementById('alt-subgrupo-lista').innerHTML='';if(item?.grupo_id){document.getElementById('alt-grupo-id').value=item.grupo_id;document.getElementById('alt-grupo').value=item._grupoNome||''}})">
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

    <div class="campo-grupo" style="margin-bottom:6px">
      <label class="campo-label">Origem</label>
    </div>
    ${htmlCampoAquisicao('alt', bem.aquisicao || '', bem.aquisicao_empresa_id || '', empOrigem)}

    <div class="campo-grupo">
      <label class="campo-label">Observações</label>
      <textarea id="alt-obs" class="campo-input" rows="2">${escHTML(bem.observacoes || '')}</textarea>
    </div>

    <div class="campo-grupo">
      <label class="campo-label">Data do registro</label>
      <input type="date" id="alt-data" class="campo-input" value="${diaLocal()}"
        onchange="verificarDataRetroativa(this,'btn-alt')">
    </div>

    ${cardFotos('alt-fotos', 'São somadas às fotos que o bem já tem.')}

    ${cardDocs('alt-docs', 'Nota fiscal, laudo, manual... Ficam na ficha do bem.')}

    <p style="font-size:calc(13px * var(--ft, 1));opacity:.6;margin-bottom:12px">⚠️ Para mudar o setor/local use Transferência</p>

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
  if (!document.getElementById('alt-subgrupo-id')?.value) { mostrarToast('Selecione o subgrupo', 'erro'); return; }
  if (!estado) { mostrarToast('Selecione o estado', 'erro'); return; }
  const aq = lerAquisicao('alt');
  if (aq.erro) { mostrarToast(aq.erro, 'erro'); return; }
  const num = document.getElementById('alt-patrimonio')?.value || ''; // só existe em bem sem número
  if (num) {
    if (!/^\d{6}$/.test(num)) { mostrarToast('Patrimônio deve ter 6 dígitos', 'erro'); return; }
    const rep = await procurarPatrimonioRepetido(num);
    const meu = rep && (rep.bem?.id === bemId || rep.item?.data?.bem_id === bemId);
    if (rep && !meu) { mostrarToast(`${num} já existe: ${[rep.texto, rep.descricao].filter(Boolean).join(' · ')}`, 'erro'); return; }
  }

  const btn = document.getElementById('btn-alt');
  if (btn) btn.disabled = true;
  const fotos = obterFotosForm(), docs = obterDocsForm();
  await enfileirar('ALTERACAO', {
    bem_id: bemId,
    ...(num ? { patrimonio: num } : {}),
    descricao,
    grupo_id: grupoId,
    subgrupo_id: document.getElementById('alt-subgrupo-id')?.value || '',
    estado_conservacao: estado,
    marca: document.getElementById('alt-marca')?.value.trim() || '',
    modelo: document.getElementById('alt-modelo')?.value.trim() || '',
    numero_serie: document.getElementById('alt-serie')?.value.trim() || '',
    valor: document.getElementById('alt-valor')?.value.trim() || '',
    observacoes: document.getElementById('alt-obs')?.value.trim() || '',
    ...aq,
    data: document.getElementById('alt-data')?.value || diaLocal(),
  });
  await anexarDoFormulario([bemId], fotos, docs);
  fotosInit('alt-fotos'); docsInit('alt-docs');
  navegar('inicio');
}

// ── TRANSFERÊNCIA ────────────────────────────────────────────────

async function iniciarTransferencia(id) {
  const bens = (await cacheLer('bens')) || [];
  const bem = id ? bens.find(b => b.id === id) : null;
  navegar('transferencia');
  document.getElementById('tela-transferencia').innerHTML = await _htmlFormTransferencia(bem);
  fotosInit('trf-fotos'); docsInit('trf-docs');
}

async function _htmlFormTransferencia(bemInicial) {
  const setores = (await cacheLer('setores')) || [];
  const locais = (await cacheLer('locais')) || [];

  const bemHtml = bemInicial ? _bemMini(bemInicial,
    `Atualmente: ${escHTML(setores.find(s => s.id === bemInicial.setor_id)?.nome || '')} · ${escHTML(locais.find(l => l.id === bemInicial.local_id)?.nome || '')}`) : '';

  return `
    ${cabForm(bemInicial ? `abrirBem('${bemInicial.id}')` : "voltarTela('inicio')", 'Transferir bem', 'Mudar de local')}

    ${formCard('Bem a transferir', 'caixa', 'roxo', `
    <div class="campo-grupo">
      <div class="form-campo-linha">
        <input type="text" id="trf-bem-busca" class="campo-input campo-numero" placeholder="000000"
          value="${bemInicial ? escHTML(bemInicial.patrimonio || '') : ''}" maxlength="6" inputmode="numeric"
          oninput="this.value=this.value.replace(/\\D/g,'').slice(0,6);_trfBuscarBem(this.value)">
        <button class="btn-quadrado form-btn-cam" title="Escanear"
          onclick="abrirCamera({modo:'plaqueta',onLeitura:(n)=>{document.getElementById('trf-bem-busca').value=n;_trfBuscarBem(n)}})">${ic('camera')}</button>
      </div>
      <div id="trf-bem-info">${bemHtml}</div>
      <input type="hidden" id="trf-bem-id" value="${bemInicial?.id || ''}">
    </div>`)}

    ${formCard('Destino', 'local', 'roxo', `
    <div class="campo-grupo">
      <label class="campo-label">Setor *</label>
      <input type="text" id="trf-setor-dest" class="campo-input" placeholder="Buscar setor..." autocomplete="off"
        oninput="buscaCadastroGenerico('setor',this.value,'trf-setor-lista',_trfSetor)">
      <input type="hidden" id="trf-setor-id">
      <div id="trf-setor-lista" class="lista-sugestoes"></div>
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Local *</label>
      <input type="text" id="trf-local-dest" class="campo-input" placeholder="Buscar local..." autocomplete="off"
        oninput="buscaCadastroGenerico('local',this.value,'trf-local-lista',_trfLocal)">
      <input type="hidden" id="trf-local-id">
      <div id="trf-local-lista" class="lista-sugestoes"></div>
      <p class="form-dica">Escolhido o setor, aparecem só os locais dele.</p>
    </div>`)}

    ${formCard('Detalhes', 'lapis', 'azul', `
    <div class="campo-grupo">
      <label class="campo-label">Motivo <span class="form-opc">opcional</span></label>
      <input type="text" id="trf-motivo" class="campo-input" placeholder="Ex.: Reorganização de setor">
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Data</label>
      <input type="date" id="trf-data" class="campo-input" value="${diaLocal()}"
        onchange="verificarDataRetroativa(this,'btn-trf')">
    </div>`)}

    ${cardFotos('trf-fotos', 'Estado do bem na transferência. Ficam na ficha do bem.')}

    ${cardDocs('trf-docs', 'Memorando, pedido de transferência... Ficam na ficha do bem.')}

    <button id="btn-trf" class="btn-primario btn-transferir w100" onclick="_salvarTransferencia()">
      Registrar transferência
    </button>
    <div style="height:20px"></div>
  `;
}

function _trfSetor(id, nome) {
  const el = k => document.getElementById(k);
  if (el('trf-setor-id').value !== id) { el('trf-local-id').value = ''; el('trf-local-dest').value = ''; }
  el('trf-setor-id').value = id; el('trf-setor-dest').value = nome; el('trf-setor-lista').innerHTML = '';
}
function _trfLocal(id, nome, item) {
  if (item?.setor_id) _trfSetor(item.setor_id, item._setorNome || '');
  document.getElementById('trf-local-id').value = id;
  document.getElementById('trf-local-dest').value = nome;
  document.getElementById('trf-local-lista').innerHTML = '';
}

// Cartãozinho de um bem escolhido (formulários)
function _bemMini(b, linha2, removerJs) {
  return `<div class="bem-mini">
    <span class="bem-mini-ic c-roxo">${ic('caixa')}</span>
    <div class="bem-mini-txt">
      <div class="bem-mini-num">${escHTML(numOuSem(b.patrimonio))}</div>
      <div class="bem-mini-desc">${escHTML(b.descricao || '—')}</div>
      ${linha2 ? `<div class="bem-mini-desc">${linha2}</div>` : ''}
    </div>
    ${removerJs ? `<button class="bem-mini-x" onclick="${removerJs}" title="Remover">${ic('fechar')}</button>` : ''}
  </div>`;
}

async function _trfBuscarBem(num) {
  const info = document.getElementById('trf-bem-info');
  document.getElementById('trf-bem-id').value = '';
  if (!info) return;
  if (!num || num.length < 3) { info.innerHTML = ''; return; }
  const bens = (await cacheLer('bens')) || [];
  const bem = bens.find(b => mesmoPat(b, num));
  const aviso = (t, cls) => `<p class="form-aviso ${cls}">${ic('alerta')} ${t}</p>`;
  if (!bem) { info.innerHTML = aviso(`Patrimônio ${num} não encontrado`, 'c-vermelho'); return; }
  if (bem.status === 'BAIXADO') { info.innerHTML = aviso('Bem baixado não pode ser transferido', 'c-vermelho'); return; }
  if (bem.status === 'FORA DO HOSPITAL') { info.innerHTML = aviso('Bem está fora do hospital', 'c-laranja'); return; }
  const setores = (await cacheLer('setores')) || [];
  const locais = (await cacheLer('locais')) || [];
  const s = setores.find(x => x.id === bem.setor_id);
  const l = locais.find(x => x.id === bem.local_id);
  info.innerHTML = _bemMini(bem, `Atualmente: ${escHTML(s?.nome || '')} · ${escHTML(l?.nome || '')}`);
  document.getElementById('trf-bem-id').value = bem.id;
}

async function _salvarTransferencia() {
  const bemId = document.getElementById('trf-bem-id')?.value;
  const localDestId = document.getElementById('trf-local-id')?.value;
  if (!bemId) { mostrarToast('Selecione o bem a transferir', 'erro'); return; }
  if (!localDestId) { mostrarToast('Selecione o local de destino', 'erro'); return; }

  const btn = document.getElementById('btn-trf');
  if (btn) btn.disabled = true;
  const fotos = obterFotosForm(), docs = obterDocsForm();
  const destino = ((await cacheLer('locais')) || []).find(l => l.id === localDestId);
  await enfileirar('TRANSFERENCIA', {
    bem_id: bemId,
    setor_destino_id: destino?.setor_id || document.getElementById('trf-setor-id')?.value || '',
    local_destino_id: localDestId,
    motivo: document.getElementById('trf-motivo')?.value.trim() || '',
    data: document.getElementById('trf-data')?.value || diaLocal(),
  });
  await anexarDoFormulario([bemId], fotos, docs);
  fotosInit('trf-fotos'); docsInit('trf-docs');
  navegar('inicio');
}

// ── BAIXA (DESINCORPORAÇÃO) ──────────────────────────────────────

// A baixa agora tem tela própria, com termo de ciência: ver desincorporacao.js
function confirmarBaixa(id) { iniciarDesincorporacao(id); }

// ── Helper: data retroativa ──────────────────────────────────────

function verificarDataRetroativa(input, btnId) {
  const hoje = diaLocal();
  const btn = document.getElementById(btnId);
  if (btn) {
    btn.classList.toggle('btn-retroativo', !!input.value && input.value !== hoje);
  }
}
