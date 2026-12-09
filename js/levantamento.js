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
    <div class="pagina-cabecalho">
      <button onclick="voltarTela('inicio')" class="btn-icone">←</button>
      <h2>Levantamento rápido</h2>
    </div>
    <p style="margin-bottom:16px;opacity:.7">Escolha o setor e local onde você está</p>
    <div class="campo-grupo">
      <label>Setor</label>
      <input type="text" id="lev-setor" class="campo-input" placeholder="Buscar setor..." autocomplete="off"
        oninput="buscaCadastroGenerico('setor',this.value,'lev-setor-lista',_levSelecionarSetor)">
      <input type="hidden" id="lev-setor-id">
      <div id="lev-setor-lista" class="lista-sugestoes"></div>
    </div>
    <div class="campo-grupo">
      <label>Local *</label>
      <input type="text" id="lev-local" class="campo-input" placeholder="Buscar local..." autocomplete="off"
        oninput="buscaCadastroGenerico('local',this.value,'lev-local-lista',_levSelecionarLocal)">
      <input type="hidden" id="lev-local-id">
      <div id="lev-local-lista" class="lista-sugestoes"></div>
    </div>
    <button class="btn-primario btn-levantamento w100" onclick="_levIniciarScan()">Começar levantamento</button>
  `;
}

function _levSelecionarSetor(id, nome) {
  _lev.setorId = id; _lev.setorNome = nome;
  document.getElementById('lev-setor').value = nome;
  document.getElementById('lev-setor-id').value = id;
  document.getElementById('lev-setor-lista').innerHTML = '';
}

function _levSelecionarLocal(id, nome) {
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
  _lev.localNome = document.getElementById('lev-local')?.value || '';
  _lev.bens = [];
  _levLiberarFotos(); Object.assign(_levAtual, { patrimonio: null, foto: null, fotos: [], subgrupoId: null, subgrupoNome: '', grupoId: null, grupoNome: '' });
  document.getElementById('tela-levantamento').innerHTML = await _htmlLevScan();
}

async function _htmlLevScan() {
  const subgrupos = (await cacheLer('subgrupos')) || [];
  const grupos = (await cacheLer('grupos')) || [];
  const favIds = _lev.subgruposFav.slice(0, 8);
  const favSubs = favIds.map(id => subgrupos.find(s => s.id === id)).filter(Boolean);
  if (favSubs.length < 6) {
    const extra = subgrupos
      .filter(s => !favIds.includes(s.id) && s.ativo !== false)
      .sort((a, b) => normalizar(a.nome).localeCompare(normalizar(b.nome)))
      .slice(0, 6 - favSubs.length);
    favSubs.push(...extra);
  }
  const botoesSubgrupos = favSubs.map(s => {
    const g = grupos.find(g => g.id === s.grupo_id);
    return `<button class="btn-subgrupo-rapido" data-sid="${s.id}" onclick="_levSelecionarSubgrupo('${s.id}','${escHTML(s.nome).replace(/'/g, '&#39;')}','${s.grupo_id || ''}','${escHTML(g?.nome || '').replace(/'/g, '&#39;')}',this)">
      <span>${escHTML(s.nome)}</span>
      ${g ? `<small>${escHTML(g.nome)}</small>` : ''}
    </button>`;
  }).join('');

  return `
    <div class="pagina-cabecalho">
      <button onclick="iniciarLevantamento()" class="btn-icone">←</button>
      <div>
        <h2>Levantamento</h2>
        <p style="font-size:calc(13px * var(--ft, 1));opacity:.6">${escHTML(_lev.setorNome ? _lev.setorNome + ' · ' : '')}${escHTML(_lev.localNome)}</p>
      </div>
      <span id="lev-contador" class="badge-contador">0 bens</span>
    </div>

    <div id="lev-bem-atual" class="lev-bem-atual-box"></div>

    <div style="display:flex;gap:8px;margin-bottom:16px">
      <button class="btn-primario btn-incorporar" style="flex:1" onclick="_levEscanear()">📷 Escanear plaqueta</button>
      <button class="btn-secundario" onclick="_levEntrarManual()">⌨ Digitar</button>
    </div>
    <button class="btn-secundario w100" style="margin-bottom:16px" onclick="_levTirarFoto()">📸 Tirar foto <span id="lev-n-fotos"></span></button>

    <div class="campo-grupo">
      <label class="campo-label">Classificação rápida</label>
      <div class="botoes-subgrupos-rapidos" id="lev-subgrupos">
        ${botoesSubgrupos}
        <button class="btn-subgrupo-rapido btn-subgrupo-outro" onclick="_levSubgrupoOutro()">Outro...</button>
      </div>
    </div>

    <div id="lev-form-extra" class="campo-grupo">
      <input type="text" id="lev-descricao" class="campo-input" placeholder="Breve descrição (opcional)">
    </div>

    <div style="display:flex;gap:8px;margin-top:4px">
      <button class="btn-primario btn-levantamento" style="flex:1" id="lev-btn-salvar" onclick="_levSalvar()" disabled>
        Salvar e próximo ➜
      </button>
    </div>

    <hr style="margin:16px 0;opacity:.15">
    <h3 class="secao-titulo">Registrados aqui (${_lev.bens.length})</h3>
    <div id="lev-lista"></div>
  `;
}

// Atualiza painel do bem atual
function _levAtualizarBemAtual() {
  const div = document.getElementById('lev-bem-atual');
  if (!div) return;
  if (_levAtual.patrimonio || _levAtual.fotos.length) {
    div.innerHTML = `<div style="display:flex;align-items:center;gap:12px;padding:14px;border-radius:12px;background:var(--cor-fundo-alt)">
      ${_levAtual.fotos.length ? `<img src="${(_levAtual.fotos[_levAtual.fotos.length-1].url_editada || _levAtual.fotos[_levAtual.fotos.length-1].url_local)}" style="width:52px;height:52px;object-fit:cover;border-radius:8px;flex-shrink:0">` : ''}
      <div style="flex:1;min-width:0">
        <div style="font-size:22px;font-weight:700">${escHTML(_levAtual.patrimonio || '—')}</div>
        ${_levAtual.subgrupoNome ? `<div style="font-size:calc(13px * var(--ft, 1));opacity:.7">${escHTML(_levAtual.subgrupoNome)}</div>` : ''}
        ${_levAtual.fotos.length ? `<div style="font-size:calc(12px * var(--ft, 1));opacity:.6">📸 ${_levAtual.fotos.length} foto(s)</div>` : ''}
      </div>
      <button onclick="_levLimparAtual()" style="border:none;background:none;cursor:pointer;font-size:20px;color:#d9483b;flex-shrink:0">✕</button>
    </div>`;
  } else {
    div.innerHTML = `<div style="text-align:center;padding:20px;border-radius:12px;border:1px dashed var(--cor-borda);opacity:.6">
      Escaneie uma plaqueta ou adicione manualmente
    </div>`;
  }
}

function _levLimparAtual() {
  _levLiberarFotos(); Object.assign(_levAtual, { patrimonio: null, foto: null, fotos: [], subgrupoId: null, subgrupoNome: '', grupoId: null, grupoNome: '' });
  document.querySelectorAll('.btn-subgrupo-rapido').forEach(b => b.classList.remove('selecionado'));
  _levAtualizarBemAtual();
  _levAtualizarSalvarBtn();
}

function _levAtualizarSalvarBtn() {
  const btn = document.getElementById('lev-btn-salvar');
  if (btn) btn.disabled = !_levAtual.patrimonio && !_levAtual.fotos.length;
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
  if (!_levAtual.patrimonio && !_levAtual.fotos.length) { mostrarToast('Nenhum dado para salvar', 'erro'); return; }
  const dados = {
    id: crypto.randomUUID(),
    patrimonio: _levAtual.patrimonio || '',
    descricao: document.getElementById('lev-descricao')?.value.trim() || '',
    grupo_id: _levAtual.grupoId || '',
    subgrupo_id: _levAtual.subgrupoId || '',
    setor_id: _lev.setorId || '',
    local_id: _lev.localId || '',
    status: 'RASCUNHO',
    data: new Date().toISOString().slice(0, 10),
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
      `<div style="display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:8px;border:1px solid var(--cor-borda);margin-bottom:6px">
        <span style="font-size:calc(14px * var(--ft, 1));font-weight:700">${escHTML(b.patrimonio || '—')}</span>
        ${b.subgrupo ? `<span style="font-size:calc(13px * var(--ft, 1));opacity:.7">${escHTML(b.subgrupo)}</span>` : ''}
        <span style="margin-left:auto;font-size:calc(12px * var(--ft, 1));background:#d4f5e9;color:#0a5c3c;padding:2px 8px;border-radius:10px">Salvo</span>
      </div>`
    ).join('');
  }
  mostrarToast('Rascunho salvo ✓', 'ok');
}

// ── Tela de Rascunhos ────────────────────────────────────────────

async function iniciarRascunhos() {
  navegar('rascunhos');
  document.getElementById('tela-rascunhos').innerHTML = await _htmlRascunhos();
}

async function _htmlRascunhos() {
  const fila = (await filaListar()) || [];
  const rascunhos = fila.filter(i => i.action === 'RASCUNHO');
  if (rascunhos.length === 0) {
    return `
      <div class="pagina-cabecalho">
        <button onclick="voltarTela('mais')" class="btn-icone">←</button>
        <h2>Rascunhos</h2>
      </div>
      <p class="texto-suave texto-centro" style="padding:40px">Nenhum rascunho salvo</p>
    `;
  }
  // Agrupar por local_id
  const setores = (await cacheLer('setores')) || [];
  const locais = (await cacheLer('locais')) || [];
  const grupos = {};
  rascunhos.forEach(r => {
    const lid = r.data?.local_id || '';
    if (!grupos[lid]) grupos[lid] = [];
    grupos[lid].push(r);
  });
  const html = Object.entries(grupos).map(([lid, itens]) => {
    const local = locais.find(l => l.id === lid);
    const setor = setores.find(s => s.id === local?.setor_id);
    const titulo = local ? `${setor?.nome || ''} · ${local.nome}` : 'Sem local';
    return `
      <div style="margin-bottom:20px">
        <h3 class="secao-titulo">${escHTML(titulo)} <span class="badge-contador">${itens.length}</span></h3>
        ${itens.map(r => `
          <div style="display:flex;align-items:center;gap:10px;padding:12px;border-radius:10px;border:1px solid var(--cor-borda);margin-bottom:8px;cursor:pointer"
            onclick="_abrirRascunho('${r.id}')">
            <div style="flex:1">
              <div style="font-weight:600">${escHTML(r.data?.patrimonio || '—')}</div>
              <div style="font-size:calc(13px * var(--ft, 1));opacity:.6">${escHTML(r.data?.descricao || 'Sem descrição')} · ${new Date(r.quando).toLocaleDateString('pt-BR')}</div>
            </div>
            <span style="font-size:calc(13px * var(--ft, 1));opacity:.5">→</span>
          </div>
        `).join('')}
      </div>
    `;
  }).join('');
  return `
    <div class="pagina-cabecalho">
      <button onclick="voltarTela('mais')" class="btn-icone">←</button>
      <h2>Rascunhos</h2>
    </div>
    ${html}
  `;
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
  const item = fila.find(i => i.id !== ignorarFilaId && ['RASCUNHO', 'INCORPORACAO'].includes(i.action) &&
    i.data && mesmoPat(i.data, num));
  if (item) return {
    onde: 'fila', item, quando: item.quando,
    texto: item.action === 'RASCUNHO' ? 'Está nos rascunhos (ainda não enviado)' : 'Incorporação aguardando envio',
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
