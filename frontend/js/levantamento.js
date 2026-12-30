// patrimonio-sc — Levantamento rápido / rascunhos (Etapa 5 / spec 5.4)

const _lev = {
  setorId: null, setorNome: '', localId: null, localNome: '',
  bens: [], subgruposFav: [],
};
const _levAtual = {
  patrimonio: null, foto: null, fotos: [],
  subgrupoId: null, subgrupoNome: '', grupoId: null, grupoNome: '',
};

// ── Iniciar levantamento ─────────────────────────────────────────

async function iniciarLevantamento() {
  _lev.subgruposFav = JSON.parse(localStorage.getItem('subgrupos_fav') || '[]');
  navegar('levantamento');
  document.getElementById('tela-levantamento').innerHTML = await _htmlLevEscolhaLocal();
  if (ajuste('local_id')) {
    if (ajuste('setor_id')) _levSelecionarSetor(ajuste('setor_id'), ajuste('setor_nome'));
    _levSelecionarLocal(ajuste('local_id'), ajuste('local_nome'));
  }
}

async function _htmlLevEscolhaLocal() {
  return `
    ${cabForm("voltarTela('inicio')", 'Levantamento rápido', 'Registrar bens de uma sala')}
    <p class="form-intro">Escolha uma vez onde você está. Tudo o que registrar depois fica neste local.</p>
    ${formCard('Onde você está', 'local', 'azul', `
      <div class="campo-grupo">
        <label>Setor *</label>
        <input type="text" id="lev-setor" class="campo-input" placeholder="Buscar setor..." autocomplete="off"
          oninput="buscaCadastroGenerico('setor',this.value,'lev-setor-lista',_levSelecionarSetor)">
        <input type="hidden" id="lev-setor-id">
        <div id="lev-setor-lista" class="lista-sugestoes"></div>
      </div>
      <div class="campo-grupo" style="margin-bottom:0">
        <label>Local *</label>
        <input type="text" id="lev-local" class="campo-input" placeholder="Buscar local..." autocomplete="off"
          oninput="buscaCadastroGenerico('local',this.value,'lev-local-lista',_levSelecionarLocal)">
        <input type="hidden" id="lev-local-id">
        <div id="lev-local-lista" class="lista-sugestoes"></div>
      </div>`)}
    <button class="btn-primario btn-levantamento w100" onclick="_levIniciarScan()">Começar levantamento</button>
  `;
}

function _levSelecionarSetor(id, nome) {
  // trocou o setor: o local era de outro
  if (_lev.setorId !== id && document.getElementById('lev-local-id')?.value) _levSelecionarLocal('', '');
  _lev.setorId = id; _lev.setorNome = nome;
  document.getElementById('lev-setor').value = nome;
  document.getElementById('lev-setor-id').value = id;
  document.getElementById('lev-setor-lista').innerHTML = '';
}

function _levSelecionarLocal(id, nome, item) {
  if (item?.setor_id) _levSelecionarSetor(item.setor_id, item._setorNome || '');
  _lev.localId = id; _lev.localNome = nome;
  document.getElementById('lev-local').value = nome;
  document.getElementById('lev-local-id').value = id;
  document.getElementById('lev-local-lista').innerHTML = '';
}

async function _levIniciarScan() {
  const setorId = document.getElementById('lev-setor-id')?.value;
  const localId = document.getElementById('lev-local-id')?.value;
  if (!localId) { mostrarToast('Selecione o local', 'erro'); return; }
  _lev.setorId = setorId; _lev.localId = localId;
  _lev.setorNome = document.getElementById('lev-setor')?.value || '';
  // o setor é sempre o do local (o servidor recusa se não combinarem)
  const _loc = ((await cacheLer('locais')) || []).find(l => l.id === localId);
  const _set = _loc?.setor_id && ((await cacheLer('setores')) || []).find(s => s.id === _loc.setor_id);
  if (_set) { _lev.setorId = _set.id; _lev.setorNome = _set.nome; }
  _lev.localNome = document.getElementById('lev-local')?.value || '';
  _lev.bens = [];
  _levLiberarFotos(); Object.assign(_levAtual, { patrimonio: null, foto: null, fotos: [], subgrupoId: null, subgrupoNome: '', grupoId: null, grupoNome: '' });
  document.getElementById('tela-levantamento').innerHTML = await _htmlLevScan();
}

async function _htmlLevScan() {
  const subgrupos = (await cacheLer('subgrupos')) || [];
  const grupos = (await cacheLer('grupos')) || [];
  const favIds = _lev.subgruposFav.slice(0, 8);
  const ligado = s => s && _cadAtivo(s) && grupos.some(g => g.id === s.grupo_id && _cadAtivo(g)); // só subgrupo com grupo
  const favSubs = favIds.map(id => subgrupos.find(s => s.id === id)).filter(ligado);
  if (favSubs.length < 6) {
    const extra = subgrupos
      .filter(s => !favIds.includes(s.id) && ligado(s))
      .sort((a, b) => normalizar(a.nome).localeCompare(normalizar(b.nome)))
      .slice(0, 6 - favSubs.length);
    favSubs.push(...extra);
  }
  const botoesSubgrupos = favSubs.map(s => {
    const g = grupos.find(g => g.id === s.grupo_id);
    return `<button class="btn-subgrupo-rapido" data-sid="${s.id}" onclick="_levSelecionarSubgrupo('${s.id}','${escHTML(s.nome).replace(/'/g, "\\'")}','${s.grupo_id || ''}','${escHTML(g?.nome || '').replace(/'/g, "\\'")}',this)">
      <span>${escHTML(s.nome)}</span>
      ${g ? `<small>${escHTML(g.nome)}</small>` : ''}
    </button>`;
  }).join('');

  return `
    <div class="pagina-cabecalho form-cabecalho">
      <button onclick="iniciarLevantamento()" class="btn-quadrado" title="Trocar local">${ic('voltar')}</button>
      <div class="ficha-cab-txt">
        <span class="texto-suave">${escHTML(_lev.setorNome ? _lev.setorNome + ' · ' : '')}${escHTML(_lev.localNome)}</span>
        <h2>Levantamento</h2>
      </div>
      <span id="lev-contador" class="badge-contador lev-contador">0 bens</span>
    </div>

    ${formCard('Bem atual', 'caixa', 'azul', `
      <div id="lev-bem-atual" class="lev-bem-atual-box"></div>
      <div class="lev-acoes">
        <button class="btn-primario btn-levantamento lev-btn-scan" onclick="_levEscanear()">${ic('camera')} Escanear plaqueta</button>
        <button class="btn-quadrado" onclick="_levEntrarManual()" title="Digitar número">${ic('lapis')}</button>
      </div>
      <button class="btn-primario w100 lev-btn-foto" onclick="_levTirarFoto()">${ic('camera')} Tirar foto <span id="lev-n-fotos"></span></button>
    `)}

    ${formCard('Classificação rápida', 'pastas', 'azul', `
      <div class="botoes-subgrupos-rapidos" id="lev-subgrupos">
        ${botoesSubgrupos}
        <button class="btn-subgrupo-rapido btn-subgrupo-outro" onclick="_levSubgrupoOutro()">Outro...</button>
      </div>
      <div id="lev-form-extra" style="margin-top:12px">
        <input type="text" id="lev-descricao" class="campo-input" placeholder="Breve descrição (opcional)" oninput="_levAtualizarSalvarBtn()">
      </div>
    `)}

    <button class="btn-primario btn-levantamento w100" id="lev-btn-salvar" onclick="_levSalvar()" disabled>
      Salvar e próximo ${ic('seguir')}
    </button>

    <div class="lev-registrados">
      <h3 class="secao-titulo">Registrados aqui</h3>
      <div id="lev-lista"><div class="form-vazio">Nenhum bem registrado ainda</div></div>
    </div>
  `;
}

// Atualiza painel do bem atual
function _levAtualizarBemAtual() {
  const div = document.getElementById('lev-bem-atual');
  if (!div) return;
  if (_levAtual.patrimonio || _levAtual.fotos.length || _levAtual.subgrupoId) {
    const f = _levAtual.fotos[_levAtual.fotos.length - 1];
    div.innerHTML = `<div class="lev-atual">
      ${f ? `<img src="${f.url_editada || f.url_local}" class="lev-atual-foto">` : `<span class="lev-atual-foto c-azul">${ic('caixa')}</span>`}
      <div class="bem-mini-txt">
        <div class="lev-atual-num">${escHTML(_levAtual.patrimonio || SEM_NUM)}</div>
        ${_levAtual.subgrupoNome ? `<div class="bem-mini-desc">${escHTML(_levAtual.subgrupoNome)}</div>` : ''}
        ${_levAtual.fotos.length ? `<div class="bem-mini-desc">${_levAtual.fotos.length} foto(s)</div>` : ''}
      </div>
      <button onclick="_levLimparAtual()" class="bem-mini-x" title="Descartar">${ic('fechar')}</button>
    </div>`;
  } else {
    div.innerHTML = `<div class="form-vazio" style="margin-bottom:0">Escaneie a plaqueta. Sem Nº de Patrimônio? Tire uma foto ou escolha o tipo e salve</div>`;
  }
}

function _levLimparAtual() {
  _levLiberarFotos(); Object.assign(_levAtual, { patrimonio: null, foto: null, fotos: [], subgrupoId: null, subgrupoNome: '', grupoId: null, grupoNome: '' });
  document.querySelectorAll('.btn-subgrupo-rapido').forEach(b => b.classList.remove('selecionado'));
  _levAtualizarBemAtual();
  _levAtualizarSalvarBtn();
}

// O número não é obrigatório (bem sem Nº de Patrimônio): basta foto, tipo ou descrição
function _levTemDados() {
  return !!(_levAtual.patrimonio || _levAtual.fotos.length || _levAtual.subgrupoId ||
    document.getElementById('lev-descricao')?.value.trim());
}

function _levAtualizarSalvarBtn() {
  const btn = document.getElementById('lev-btn-salvar');
  if (btn) btn.disabled = !_levTemDados();
}

// Fotos do bem atual (câmera nativa, melhor qualidade)
function _levLiberarFotos() {
  (_levAtual.fotos || []).forEach(f => { f.url_local && URL.revokeObjectURL(f.url_local); f.url_editada && URL.revokeObjectURL(f.url_editada); });
}

function _levTirarFoto() {
  escolherImagens(true, async ([file]) => {
    try {
      const f = await _novaFoto(file);
      _levAtual.fotos.push(f);
      await recortarFotoNova(f, `Foto ${_levAtual.fotos.length}`);
      _levAtualizarBemAtual(); _levAtualizarSalvarBtn();
    } catch (e) { mostrarToast('Erro na foto: ' + e.message, 'erro'); }
  });
}

// Escaneamento
function _levEscanear() {
  abrirCamera({
    modo: 'levantamento',
    onLeitura: (num) => _levDefinirNumero(num),
  });
}

function _levEntrarManual() {
  abrirModal(`
    <h3 style="margin-bottom:16px">Número do patrimônio</h3>
    <div class="campo-grupo">
      <input id="lev-num-man" type="text" class="campo-input" maxlength="6" inputmode="numeric"
        placeholder="000000" oninput="this.value=this.value.replace(/\\D/g,'').slice(0,6)"
        onkeydown="if(event.key==='Enter')_levManualOk()">
    </div>
    <div style="display:flex;gap:8px">
      <button class="btn-secundario" style="flex:1" onclick="fecharModal()">Cancelar</button>
      <button class="btn-primario btn-levantamento" style="flex:1" onclick="_levManualOk()">OK</button>
    </div>
  `);
  setTimeout(() => document.getElementById('lev-num-man')?.focus(), 80);
}

function _levManualOk() {
  const v = document.getElementById('lev-num-man')?.value;
  if (!v || !/^\d{6}$/.test(v)) { mostrarToast('Digite 6 dígitos', 'erro'); return; }
  fecharModal();
  _levDefinirNumero(v);
}

// Só aceita o número se ainda não foi escaneado (bem cadastrado, rascunho ou pendência)
async function _levDefinirNumero(num) {
  const rep = await procurarPatrimonioRepetido(num);
  if (rep) { _levAvisoRepetido(num, rep); return; }
  _levAtual.patrimonio = num;
  _levAtualizarBemAtual();
  _levAtualizarSalvarBtn();
}

function _levAvisoRepetido(num, rep) {
  if (navigator.vibrate) navigator.vibrate([150, 80, 150]);
  const quando = rep.quando ? new Date(rep.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
  const ver = rep.onde === 'bem' ? `abrirBem('${rep.bem.id}')`
    : rep.onde === 'fila' && rep.item.action === 'RASCUNHO' ? `_abrirRascunho('${rep.item.id}')` : `navegar('pendencias')`;
  abrirModal(`
    <div style="text-align:center">
      <div style="font-size:40px">${rep.baixado ? '⛔' : '⚠️'}</div>
      <h3 style="margin:6px 0">${escHTML(num)} ${rep.baixado ? 'é de um bem desincorporado' : 'já foi escaneado'}</h3>
      <p style="opacity:.8;margin-bottom:4px">${escHTML(rep.texto)}</p>
      ${rep.descricao ? `<p style="font-weight:600">${escHTML(rep.descricao)}</p>` : ''}
      ${rep.local ? `<p style="font-size:calc(13px * var(--ft, 1));opacity:.7">📍 ${escHTML(rep.local)}</p>` : ''}
      ${quando ? `<p style="font-size:calc(12px * var(--ft, 1));opacity:.6">${quando}</p>` : ''}
    </div>
    <div style="display:flex;gap:8px;margin-top:16px">
      <button class="btn-secundario" style="flex:1" onclick="fecharModal();${ver}">Ver</button>
      <button class="btn-primario btn-incorporar" style="flex:1" onclick="fecharModal();_levEscanear()">📷 Escanear outro</button>
    </div>
  `);
}

// Classificação de subgrupo
function _levSelecionarSubgrupo(id, nome, grupoId, grupoNome, btn) {
  _levAtual.subgrupoId = id; _levAtual.subgrupoNome = nome;
  _levAtual.grupoId = grupoId; _levAtual.grupoNome = grupoNome;
  document.querySelectorAll('.btn-subgrupo-rapido').forEach(b => b.classList.remove('selecionado'));
  if (btn) btn.classList.add('selecionado');
  _levAtualizarBemAtual();
  _levAtualizarSalvarBtn();
  _levAtualizarFavs(id);
}

function _levAtualizarFavs(id) {
  _lev.subgruposFav = [id, ..._lev.subgruposFav.filter(x => x !== id)].slice(0, 10);
  localStorage.setItem('subgrupos_fav', JSON.stringify(_lev.subgruposFav));
}

function _levSubgrupoOutro() {
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
      <h3>Escolher subgrupo</h3>
      <button onclick="fecharModal()" class="btn-icone">✕</button>
    </div>
    <div class="campo-grupo">
      <input id="lev-sub-busca" type="text" class="campo-input" placeholder="Buscar subgrupo..." autocomplete="off"
        oninput="buscaCadastroGenerico('subgrupo',this.value,'lev-sub-lista',(id,nome,item)=>{fecharModal();_levSelecionarSubgrupo(id,nome,item?.grupo_id||'',item?._grupoNome||'',null)})">
      <div id="lev-sub-lista" class="lista-sugestoes" style="max-height:300px;overflow-y:auto"></div>
    </div>
  `);
  setTimeout(() => document.getElementById('lev-sub-busca')?.focus(), 80);
}

function _levToggleExtra() {
  const f = document.getElementById('lev-form-extra');
  if (f) f.style.display = f.style.display === 'none' ? 'block' : 'none';
}

// Salvar rascunho
async function _levSalvar() {
  if (!_levTemDados()) { mostrarToast('Nenhum dado para salvar', 'erro'); return; }
  const dados = {
    id: crypto.randomUUID(),
    patrimonio: _levAtual.patrimonio || '',
    descricao: document.getElementById('lev-descricao')?.value.trim() || '',
    grupo_id: _levAtual.grupoId || '',
    subgrupo_id: _levAtual.subgrupoId || '',
    setor_id: _lev.setorId || '',
    local_id: _lev.localId || '',
    status: 'RASCUNHO',
    data: diaLocal(),
  };
  const fotos = _levAtual.fotos.map(({ url_local, url_editada, estado, ...f }, i) => ({ ...f, ordem: i, marcacoes: estado ? JSON.stringify(estado) : '' }));
  await enfileirar('RASCUNHO', dados, { fotos });
  _lev.bens.push({ patrimonio: dados.patrimonio, subgrupo: _levAtual.subgrupoNome });
  // Limpar estado
  _levLiberarFotos(); Object.assign(_levAtual, { patrimonio: null, foto: null, fotos: [], subgrupoId: null, subgrupoNome: '', grupoId: null, grupoNome: '' });
  document.querySelectorAll('.btn-subgrupo-rapido').forEach(b => b.classList.remove('selecionado'));
  if (document.getElementById('lev-descricao')) document.getElementById('lev-descricao').value = '';
  _levAtualizarBemAtual();
  _levAtualizarSalvarBtn();
  const contador = document.getElementById('lev-contador');
  if (contador) contador.textContent = `${_lev.bens.length} bens`;
  const lista = document.getElementById('lev-lista');
  if (lista) {
    lista.innerHTML = _lev.bens.slice().reverse().map(b =>
      `<div class="lev-reg">
        <span class="lev-reg-ic">${ic('check')}</span>
        <span class="bem-mini-num">${escHTML(b.patrimonio || SEM_NUM)}</span>
        <span class="bem-mini-desc lev-reg-sub">${escHTML(b.subgrupo || '')}</span>
      </div>`
    ).join('');
  }
  mostrarToast(dados.patrimonio ? 'Rascunho salvo ✓' : 'Salvo Sem Nº de Patrimônio ✓', 'ok');
}

// ── Tela de Rascunhos ────────────────────────────────────────────

async function iniciarRascunhos() {
  navegar('rascunhos');
  document.getElementById('tela-rascunhos').innerHTML = await _htmlRascunhos();
}

async function _htmlRascunhos() {
  const fila = (await filaListar()) || [];
  const naFila = fila.filter(i => i.action === 'RASCUNHO');
  const idsFila = new Set(fila.map(i => i.data?.id || i.bem_id).filter(Boolean));
  // rascunhos que já estavam na planilha (de antes da v90 ou escritos direto nela)
  const doServidor = ((await cacheLer('bens')) || []).filter(b => b.status === 'RASCUNHO' && !idsFila.has(b.id));
  const subs = (await cacheLer('subgrupos')) || [];
  const nomeSub = id => subs.find(x => x.id === id)?.nome || '';
  const itens = [
    ...naFila.map(r => ({ d: r.data || {}, quando: r.quando, abrir: `_abrirRascunho('${r.id}')`, fila: r.id, enviado: false })),
    ...doServidor.map(b => ({ d: b, quando: b.criado_em, abrir: `completarRascunhoServidor('${b.id}')`, enviado: true })),
  ];
  const cab = cabForm("voltarTela('mais')", 'Rascunhos', 'Completar cadastro');
  if (itens.length === 0) {
    return `${cab}<div class="form-vazio" style="margin-top:8px">Nenhum rascunho salvo</div>`;
  }
  const setores = (await cacheLer('setores')) || [];
  const locais = (await cacheLer('locais')) || [];
  const grupos = {};
  itens.forEach(r => { const lid = r.d.local_id || ''; (grupos[lid] = grupos[lid] || []).push(r); });
  const dataTxt = q => { const dt = q ? new Date(q) : null; return dt && !isNaN(dt) ? ' · ' + dt.toLocaleDateString('pt-BR') : ''; };
  const html = Object.entries(grupos).map(([lid, lista]) => {
    const local = locais.find(l => l.id === lid);
    const setor = setores.find(s => s.id === local?.setor_id);
    const titulo = local ? (setor ? `${setor.nome} · ${local.nome}` : local.nome) : 'Sem local';
    return formCard(escHTML(titulo), 'local', 'azul', lista.map(r => `
      <div class="rasc-linha"><button class="rasc-item" onclick="${r.abrir}">
        <span class="bem-mini-txt">
          <span class="bem-mini-num">${escHTML(r.d.patrimonio || SEM_NUM)}</span>
          <span class="bem-mini-desc">${escHTML(r.d.descricao || r.d.subgrupo_nome || nomeSub(r.d.subgrupo_id) || 'Sem descrição')}${dataTxt(r.quando)}${r.enviado ? ' · já na planilha' : ''}</span>
        </span>
        ${ic('seguir')}
      </button>${r.fila ? `<button class="btn-icone pend-cancelar" onclick="cancelarItemFila('${r.fila}')" title="Apagar rascunho">${ic('fechar')}</button>` : ''}</div>`).join(''), `${lista.length}`);
  }).join('');
  return `${cab}<p class="form-intro">Toque num rascunho para completar. Ele tem uma cópia guardada no Google e só entra na lista de bens quando você tocar em <b>Finalizar cadastro</b>.</p>${html}`;
}

function _abrirRascunho(filaId) { return abrirItemFila(filaId); }

// Procura um número em: bens cadastrados (inclui rascunhos já enviados) e fila do aparelho
async function procurarPatrimonioRepetido(num, ignorarFilaId) {
  num = numPat(num);
  const locais = (await cacheLer('locais')) || [], setores = (await cacheLer('setores')) || [];
  const nomeLocal = (lid) => {
    const l = locais.find(x => x.id === lid); if (!l) return '';
    const st = setores.find(x => x.id === l.setor_id);
    return st ? `${st.nome} · ${l.nome}` : l.nome;
  };
  const fila = (await filaListar()) || [];
  const item = fila.find(i => i.id !== ignorarFilaId && ['RASCUNHO', 'INCORPORACAO', 'ALTERACAO'].includes(i.action) &&
    i.data && mesmoPat(i.data, num));
  if (item) return {
    onde: 'fila', item, quando: item.quando,
    texto: item.action === 'RASCUNHO' ? 'Já está em Rascunhos' : item.action === 'ALTERACAO' ? 'Colocado em outro bem, a caminho da planilha' : 'Incorporação a caminho da planilha',
    descricao: item.data?.descricao || '', local: nomeLocal(item.data?.local_id),
  };
  const bens = (await cacheLer('bens')) || [];
  const bem = bens.find(b => mesmoPat(b, num));
  if (bem) return {
    onde: 'bem', bem, quando: bem.criado_em, baixado: bem.status === 'BAIXADO',
    texto: bem.status === 'BAIXADO' ? 'Bem DESINCORPORADO: este número nunca pode ser reutilizado'
      : bem.status === 'RASCUNHO' ? 'Já está salvo como rascunho' : `Já cadastrado (${bem.status || 'ATIVO'})`,
    descricao: bem.descricao || '', local: nomeLocal(bem.local_id),
  };
  return null;
}
