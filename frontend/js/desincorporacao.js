// patrimonio-sc — Desincorporação (baixa) com termo de ciência da administração (spec 5.9)
// Só bens que já existem na planilha. Os administradores recebem o termo por WhatsApp
// e dão "De acordo"; o responsável pelo patrimônio (opcional) assina com o dedo.

const _des = { bens: [], textos: null, nCiencia: 0 };
const MOTIVOS_BAIXA = ['Descarte', 'Doação', 'Sucata / irreparável', 'Perda / extravio', 'Furto / roubo', 'Obsolescência', 'Outro'];

async function iniciarDesincorporacao(id) {
  _des.bens = []; _des.textos = null; _des.nCiencia = 0;
  navegar('desincorporacao');
  document.getElementById('tela-desincorporacao').innerHTML = _htmlFormDes();
  fotosInit('des-fotos');
  _desCienciaInicial();
  if (id) {
    const bem = (await _desCandidatos()).find(b => b.id === id);
    if (bem) _desIncluir(bem);
  }
  _desRenderizarBens();
}

function _htmlFormDes() {
  const hoje = new Date().toISOString().slice(0, 10);
  return `
    <div class="pagina-cabecalho">
      <button onclick="navegar('inicio')" class="btn-icone">←</button>
      <h2>Desincorporar</h2>
    </div>
    <button class="btn-link w100" style="margin:-6px 0 10px;text-align:left" onclick="iniciarListaDesincorporacoes()">📄 Ver desincorporações e termos</button>

    <h3 class="secao-titulo">Bens a desincorporar</h3>
    <div id="des-lista-bens" style="margin-bottom:12px"></div>
    <div class="campo-grupo" style="margin-bottom:8px">
      <input id="des-busca" type="text" class="campo-input" autocomplete="off"
        placeholder="Digite o nº do patrimônio (ex.: 1792) ou a descrição"
        oninput="_desBuscar(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();_desBuscarEnter()}">
      <div id="des-busca-lista" class="lista-sugestoes"></div>
    </div>
    <button class="btn-secundario w100" style="margin-bottom:20px" onclick="_desEscanear()">📷 Escanear bem</button>

    <div class="campo-grupo">
      <label class="campo-label">Motivo *</label>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${MOTIVOS_BAIXA.map(m => `<button class="btn-chip btn-motivo-des" onclick="_desMotivo('${m}',this)">${m}</button>`).join('')}
      </div>
      <input type="hidden" id="des-motivo-tipo">
      <input id="des-motivo-det" type="text" class="campo-input" style="margin-top:8px"
        placeholder="Detalhe (opcional; obrigatório em Outro). Ex.: placa queimada, sem conserto">
    </div>

    <div class="campo-grupo">
      <label class="campo-label">Destino <span style="font-weight:400;opacity:.6">(opcional)</span></label>
      <input id="des-destino" type="text" class="campo-input" placeholder="Ex.: empresa de reciclagem, instituição que recebe a doação">
    </div>

    <div class="campo-grupo">
      <label class="campo-label">Data da desincorporação</label>
      <input type="date" id="des-data" class="campo-input" value="${hoje}" max="${hoje}" onchange="verificarDataRetroativa(this,'btn-des-termo')">
    </div>

    <div class="campo-grupo">
      <label class="campo-label">Observações <span style="font-weight:400;opacity:.6">(opcional)</span></label>
      <textarea id="des-obs" class="campo-input" rows="2" placeholder="Ex.: laudo técnico nº 123"></textarea>
    </div>

    <h3 class="secao-titulo" style="margin-top:8px">Fotos para o termo</h3>
    <p class="texto-suave" style="font-size:13px;margin:-4px 0 8px">Mostre o defeito ou o estado do bem. Toque na foto para marcar (círculo, seta, texto).</p>
    <div id="des-fotos" style="margin-bottom:8px"></div>
    <button class="btn-secundario w100" style="margin-bottom:20px" onclick="tirarFotoIncorporacao()">📷 Adicionar foto</button>

    <h3 class="secao-titulo" style="margin-top:8px">Termo e ciência</h3>
    <p class="texto-suave" style="font-size:13px;margin:-4px 0 12px">
      Os <b>administradores</b> recebem o termo no WhatsApp e tocam em "De acordo".<br>
      O <b>responsável pelo patrimônio</b> assina com o dedo aqui no celular (opcional).<br>Cada pessoa sai no termo com uma linha de assinatura: <b>nome</b> e <b>cargo</b>.<br>
      Digite o nome para puxar do cadastro (<b>Cadastros → Pessoas</b>). Se mudar o cargo ou o WhatsApp aqui, o cadastro é atualizado.</p>
    <div id="des-ciencia"></div>
    <button class="btn-secundario w100" style="margin-bottom:14px" onclick="_desAddCiencia()">＋ Adicionar outra pessoa</button>

    <label class="aj-linha" style="margin-bottom:6px">
      <span class="aj-texto"><span>Responsável pelo patrimônio assina</span></span>
      <input type="checkbox" id="des-eu-assino" class="aj-switch" ${ajuste('termo_patrimonio') ? 'checked' : ''}
        onchange="salvarAjuste('termo_patrimonio', this.checked);document.getElementById('des-eu-grupo').style.display=this.checked?'block':'none'">
    </label>
    <div class="campo-grupo" id="des-eu-grupo" style="${ajuste('termo_patrimonio') ? '' : 'display:none'}">
      <input type="text" id="des-eu-nome" class="campo-input" placeholder="Nome do responsável pelo patrimônio" autocomplete="off"
        value="${escHTML(ajuste('nome') || '')}" oninput="pessoaDigitou('des-eu')" onfocus="pessoaBuscar('des-eu')">
      <input type="hidden" id="des-eu-pid">
      <div id="des-eu-lista" class="lista-sugestoes"></div>
    </div>

    <button class="btn-secundario w100" style="margin-bottom:16px" onclick="_desEditarTextos()">✏️ Editar o texto do termo</button>

    <button id="btn-des-termo" class="btn-primario btn-baixa w100" onclick="_desGerarTermo()">📝 Gerar termo e enviar</button>
    <button class="btn-link w100" style="margin-top:10px" onclick="_desSalvarSemTermo()">Registrar sem termo (funciona sem internet)</button>
    <div style="height:20px"></div>`;
}

// ── PESSOAS QUE DÃO CIÊNCIA ─────────────────────────────────────

function _desCienciaInicial() {
  const salvas = ajuste('des_ciencia');
  const lista = Array.isArray(salvas) && salvas.length ? salvas
    : [{}, {}];
  lista.forEach(p => _desAddCiencia(p));
}

function _desAddCiencia(p = {}) {
  const i = _des.nCiencia++;
  const pre = `des-c${i}`;
  const div = document.createElement('div');
  div.className = 'campo-grupo des-ciencia-item';
  div.dataset.pre = pre;
  div.style.cssText = 'padding:10px;border:1px solid var(--cor-borda);border-radius:10px';
  div.innerHTML = `
    <div style="display:flex;gap:8px;align-items:center">
      <input type="text" id="${pre}-nome" class="campo-input" style="flex:1" placeholder="Nome (digite para buscar no cadastro)" autocomplete="off"
        value="${escHTML(p.nome || '')}" oninput="pessoaDigitou('${pre}')" onfocus="pessoaBuscar('${pre}')">
      <button onclick="this.closest('.des-ciencia-item').remove()" class="btn-icone" title="Tirar" style="color:#d9483b">✕</button>
    </div>
    <input type="hidden" id="${pre}-pid" value="${escHTML(p.pessoa_id || '')}">
    <div id="${pre}-lista" class="lista-sugestoes"></div>
    <div style="display:flex;gap:8px;margin-top:6px">
      <input type="text" id="${pre}-cargo" class="campo-input" style="flex:1" placeholder="Cargo (ex.: Administradora)" value="${escHTML(p.cargo || '')}">
      <input type="tel" id="${pre}-tel" class="campo-input" style="flex:1" placeholder="WhatsApp com DDD"
        value="${escHTML(p.whatsapp ? _trTelVisivel(p.whatsapp) : '')}">
    </div>`;
  document.getElementById('des-ciencia').appendChild(div);
}

function _desColetarCiencia() {
  return [...document.querySelectorAll('.des-ciencia-item')].map(el => {
    const pre = el.dataset.pre, v = s => document.getElementById(`${pre}-${s}`)?.value.trim() || '';
    return { nome: v('nome'), cargo: v('cargo'), whatsapp: _trTelCompleto(v('tel')), pessoa_id: v('pid') };
  }).filter(p => p.nome);
}

// ── BENS ────────────────────────────────────────────────────────

// Bens que podem ser desincorporados: só os que já estão na planilha
async function _desCandidatos() {
  const naPlanilha = new Set(((await cacheLer('bens')) || []).map(b => b.id));
  return (await _retCandidatos()).map(b => ({ ...b, _naPlanilha: naPlanilha.has(b.id) }));
}

function _desBloqueio(bem) {
  if (bem.status === 'BAIXADO' || bem._baixaPendente) return 'Este bem já está baixado (ou com baixa aguardando envio)';
  if (!bem._naPlanilha) return 'Este bem ainda não está na planilha: envie as pendências antes de desincorporar';
  return '';
}

function _desIncluir(bem) {
  const bloq = _desBloqueio(bem);
  if (bloq) { mostrarToast(bloq, 'erro'); return false; }
  if (_des.bens.find(b => b.id === bem.id)) { mostrarToast('Bem já adicionado', 'info'); return false; }
  _des.bens.push(bem);
  if (bem.status === 'FORA DO HOSPITAL') mostrarToast('Atenção: este bem está fora do hospital', 'info');
  _desRenderizarBens();
  return true;
}

function _desRenderizarBens() {
  const lista = document.getElementById('des-lista-bens');
  if (!lista) return;
  if (!_des.bens.length) {
    lista.innerHTML = `<div style="padding:14px;border-radius:8px;border:1px dashed var(--cor-borda);text-align:center;opacity:.6">Nenhum bem adicionado</div>`;
    return;
  }
  lista.innerHTML = _des.bens.map((b, i) =>
    `<div style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:8px;background:var(--cor-fundo-alt);margin-bottom:6px">
      <div style="flex:1">
        <div style="font-weight:700">${escHTML(b.patrimonio)}</div>
        <div style="font-size:13px;opacity:.7">${escHTML(b.descricao || '—')}${b.status === 'FORA DO HOSPITAL' ? ' · <b>fora do hospital</b>' : ''}</div>
      </div>
      <button onclick="_des.bens.splice(${i},1);_desRenderizarBens()" style="border:none;background:none;cursor:pointer;color:#d9483b;font-size:18px;padding:4px">✕</button>
    </div>`).join('');
}

function _desEscanear() {
  abrirCamera({
    modo: 'plaqueta',
    onLeitura: async (num) => {
      const bem = (await _desCandidatos()).find(b => mesmoPat(b, num));
      if (!bem) { mostrarToast(`Patrimônio ${numPat(num)} não cadastrado: não dá para desincorporar`, 'erro'); return; }
      _desIncluir(bem);
    },
  });
}

let _desLista = [];
async function _desBuscar(txt) {
  const box = document.getElementById('des-busca-lista');
  if (!box) return;
  const t = normalizar(String(txt || '').trim());
  if (!t || t === '0' || t === '00') { box.innerHTML = ''; _desLista = []; return; }
  const bens = await _desCandidatos();
  const ord = (a, b) => Number(numPat(a.patrimonio)) - Number(numPat(b.patrimonio));
  let res;
  if (/^\d+$/.test(t)) {
    if (t.startsWith('00')) {
      res = bens.filter(b => numPat(b.patrimonio).startsWith(t) || (b.patrimonio_alternativo && numPat(b.patrimonio_alternativo).startsWith(t))).sort(ord);
    } else {
      const g = { comeco: [], meio: [], fim: [] };
      for (const b of bens) {
        const p = b.patrimonio ? numPat(b.patrimonio).slice(-4) : '';
        const pa = b.patrimonio_alternativo ? numPat(b.patrimonio_alternativo).slice(-4) : '';
        const m = _melhorPosicao(_classificarDigitos(p, t), _classificarDigitos(pa, t));
        if (m) g[m].push(b);
      }
      res = [...g.comeco.sort(ord), ...g.meio.sort(ord), ...g.fim.sort(ord)];
      const exato = res.findIndex(b => numPat(b.patrimonio).slice(-4) === t.padStart(4, '0'));
      if (exato > 0) res.unshift(res.splice(exato, 1)[0]);
    }
  } else {
    const palavras = t.split(/\s+/);
    res = bens.filter(b => { const h = normalizar([b.patrimonio, b.patrimonio_alternativo, b.descricao, b.marca, b.modelo].join(' ')); return palavras.every(p => h.includes(p)); })
      .sort((a, b) => normalizar(a.descricao).localeCompare(normalizar(b.descricao)));
  }
  _desLista = res.slice(0, 20);
  if (!_desLista.length) { box.innerHTML = `<div class="sugestao-item" style="opacity:.7">Nenhum patrimônio encontrado</div>`; return; }
  box.innerHTML = _desLista.map((b, i) => {
    const bloq = _desBloqueio(b);
    const ja = _des.bens.find(x => x.id === b.id);
    const local = typeof _nomeLocal === 'function' ? _nomeLocal(b.local_id, b.setor_id) : '';
    const obs = bloq ? (b.status === 'BAIXADO' || b._baixaPendente ? ' · já baixado' : ' · ainda não enviado') : ja ? ' · já adicionado' : '';
    return `<div class="sugestao-item" style="${bloq || ja ? 'opacity:.5' : ''}" onclick="_desEscolher(${i})">
      <strong>${destacar(numPat(b.patrimonio) || '(sem nº)', /^\d+$/.test(t) ? t : '')}</strong> · ${escHTML(b.descricao || '—')}
      <div style="font-size:12px;opacity:.7">${escHTML(local)}${obs}</div>
    </div>`;
  }).join('');
}

function _desEscolher(i) {
  const bem = _desLista[i];
  if (bem && _desIncluir(bem)) {
    document.getElementById('des-busca').value = '';
    document.getElementById('des-busca-lista').innerHTML = '';
    _desLista = [];
  }
}

function _desBuscarEnter() {
  const livres = _desLista.filter(b => !_desBloqueio(b) && !_des.bens.find(x => x.id === b.id));
  if (livres.length === 1) _desEscolher(_desLista.indexOf(livres[0]));
}

function _desMotivo(m, btn) {
  document.querySelectorAll('.btn-motivo-des').forEach(b => b.classList.remove('ativo'));
  btn.classList.add('ativo');
  document.getElementById('des-motivo-tipo').value = m;
}

// ── TEXTO DO TERMO ──────────────────────────────────────────────

function _desMotivoTexto() {
  const m = document.getElementById('des-motivo-tipo')?.value || '';
  const det = document.getElementById('des-motivo-det')?.value.trim() || '';
  return m + (m && det ? ': ' + det : '');
}

function _desTextosPadrao() {
  const varios = _des.bens.length > 1;
  return {
    abertura: `Para fins de ciência e controle patrimonial, informamos que ${varios ? 'os bens abaixo identificados estão sendo desincorporados' : 'o bem abaixo identificado está sendo desincorporado'} do patrimônio desta instituição, pelo motivo: ${(_desMotivoTexto() || '[motivo]').toLowerCase()}.`,
    encerramento: `O presente termo tem como objetivo registrar a baixa ${varios ? 'dos bens' : 'do bem'} e dar ciência à administração da instituição, para que a desincorporação seja registrada nos controles patrimoniais e contábeis.`,
  };
}

function _desEditarTextos() {
  const t = _des.textos || _desTextosPadrao();
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <h3>Texto do termo</h3>
      <button onclick="fecharModal()" class="btn-icone">✕</button>
    </div>
    <p class="texto-suave" style="font-size:13px;margin-bottom:10px">A tabela dos bens, o motivo, a data e as assinaturas entram sozinhos.</p>
    <div class="campo-grupo"><label class="campo-label">Abertura</label>
      <textarea id="des-txt-abertura" class="campo-input" rows="6">${escHTML(t.abertura)}</textarea></div>
    <div class="campo-grupo"><label class="campo-label">Encerramento</label>
      <textarea id="des-txt-encerramento" class="campo-input" rows="4">${escHTML(t.encerramento)}</textarea></div>
    <div style="display:flex;gap:8px">
      <button class="btn-secundario" style="flex:1" onclick="_des.textos=null;fecharModal();mostrarToast('Texto padrão','info')">Voltar ao padrão</button>
      <button class="btn-primario btn-baixa" style="flex:1" onclick="_desSalvarTextos()">Usar este texto</button>
    </div>`);
}

function _desSalvarTextos() {
  _des.textos = {
    abertura: document.getElementById('des-txt-abertura').value.trim(),
    encerramento: document.getElementById('des-txt-encerramento').value.trim(),
  };
  fecharModal();
  mostrarToast('Texto do termo alterado ✓', 'ok');
}

// ── SALVAR ──────────────────────────────────────────────────────

function _desColetar() {
  if (!_des.bens.length) { mostrarToast('Adicione pelo menos um bem', 'erro'); return null; }
  const tipo = document.getElementById('des-motivo-tipo')?.value;
  const det = document.getElementById('des-motivo-det')?.value.trim();
  if (!tipo) { mostrarToast('Escolha o motivo', 'erro'); return null; }
  if (tipo === 'Outro' && !det) { mostrarToast('Escreva o detalhe do motivo', 'erro'); return null; }
  const n = _des.bens.length;
  return {
    id: crypto.randomUUID(),
    bens_ids: _des.bens.map(b => b.id),
    motivo: _desMotivoTexto(),
    destino: document.getElementById('des-destino')?.value.trim() || '',
    data: document.getElementById('des-data')?.value || new Date().toISOString().slice(0, 10),
    observacoes: document.getElementById('des-obs')?.value.trim() || '',
    // resumo para a lista de Pendências
    patrimonio: _des.bens.map(b => b.patrimonio).slice(0, 3).join(', ') + (n > 3 ? ` +${n - 3}` : ''),
    descricao: n === 1 ? (_des.bens[0].descricao || '') : `${n} bens · ${tipo}`,
  };
}

function _desConfirmar(n) {
  return confirm(`Desincorporar ${n === 1 ? 'este bem' : `estes ${n} bens`}?\n\nO bem fica BAIXADO e não poderá mais ser alterado, transferido nem retirado.`);
}

// Fotos reduzidas (1400 px) para o termo; usa a versão marcada quando houver
async function _desFotosTermo() {
  const out = [];
  for (const f of obterFotosForm()) {
    const b64 = f.base64_editada || f.base64;
    if (!b64) continue;
    const c = await reduzirImagem(base64ParaBlob(b64, 'image/jpeg'), 1400);
    out.push({ nome: f.nome, base64: await blobParaBase64(await canvasParaBlob(c, 0.8)) });
  }
  return out;
}

async function _desSalvarSemTermo() {
  const dados = _desColetar();
  if (!dados || !_desConfirmar(dados.bens_ids.length)) return;
  await enfileirar('DESINCORPORACAO', dados, { fotos: await _desFotosTermo() });
  fotosInit('des-fotos');
  _des.bens = [];
  mostrarToast('Desincorporação salva ✓ · envie pelas Pendências', 'ok');
  navegar('inicio');
}

async function _desGerarTermo() {
  const dados = _desColetar();
  if (!dados) return;
  const ciencia = _desColetarCiencia();
  const euAssino = document.getElementById('des-eu-assino')?.checked;
  const euNome = document.getElementById('des-eu-nome')?.value.trim() || '';
  if (!ciencia.length) { mostrarToast('Informe pelo menos uma pessoa da administração', 'erro'); return; }
  if (euAssino && !euNome) { mostrarToast('Informe o nome do responsável pelo patrimônio', 'erro'); return; }
  if (!navigator.onLine) { mostrarToast('Sem internet: use "Registrar sem termo"', 'erro'); return; }
  if (!_desConfirmar(dados.bens_ids.length)) return;
  if (euAssino && euNome !== ajuste('nome')) salvarAjuste('nome', euNome);

  const btn = document.getElementById('btn-des-termo');
  btn.disabled = true; btn.textContent = 'Gerando o termo...';
  try {
    const res = await chamarBackend('criarTermoDesincorporacao', {
      desincorporacao: dados,
      termo: _des.textos || {},
      fotos: (await _desFotosTermo()).map((f, i) => ({ ...f, upload_id: `${dados.id}-f${i}` })),
      ciencia,
      patrimonio: euAssino ? { nome: euNome } : null,
      base_url: new URL('termo.html', location.href).href,
    });
    salvarAjuste('des_ciencia', ciencia.map(p => ({ nome: p.nome, cargo: p.cargo, whatsapp: p.whatsapp, pessoa_id: p.pessoa_id })));
    _des.bens = [];
    fotosInit('des-fotos');
    mostrarToast(`Termo ${res.codigo} criado ✓`, 'ok');
    carregarTudo().catch(() => {});
    abrirTermo(res.id);
  } catch (e) {
    mostrarToast('Erro: ' + e.message, 'erro');
    btn.disabled = false; btn.textContent = '📝 Gerar termo e enviar';
  }
}

// ── LISTA DE DESINCORPORAÇÕES ───────────────────────────────────

async function iniciarListaDesincorporacoes() {
  navegar('desincorporacao');
  const des = ((await cacheLer('desincorporacoes')) || []).slice()
    .sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)));
  const itens = (await cacheLer('desincorporacaoItens')) || [];
  const bens = (await cacheLer('bens')) || [];
  const porId = {}; bens.forEach(b => porId[b.id] = b);
  const chip = st => !st ? '<span style="opacity:.6">sem termo</span>' : st === 'COMPLETO' ? '✅ termo completo'
    : String(st).startsWith('RECUSADO') ? '❌ alguém não concordou' : '⏳ termo aguardando';
  document.getElementById('tela-desincorporacao').innerHTML = `
    <div class="pagina-cabecalho">
      <button onclick="iniciarDesincorporacao()" class="btn-icone">←</button>
      <h2>Desincorporações (${des.length})</h2>
    </div>
    ${!des.length ? '<p class="texto-suave texto-centro" style="padding:40px">Nenhuma desincorporação ainda</p>' : des.map(d => {
      const bs = itens.filter(i => i.desincorporacao_id === d.id).map(i => porId[i.bem_id]).filter(Boolean);
      const data = d.data ? new Date(String(d.data).slice(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR') : '';
      return `<div style="padding:14px;border-radius:12px;border:1px solid var(--cor-borda);margin-bottom:10px">
        <div style="display:flex;gap:10px;align-items:flex-start">
          <div style="flex:1">
            <div style="font-weight:700">${escHTML(d.codigo || '')} <span style="font-weight:400;opacity:.6">${escHTML(data)}</span></div>
            <div style="font-size:13px">${escHTML(d.motivo || '')}${d.destino ? ' → ' + escHTML(d.destino) : ''}</div>
            <div style="font-size:12px;opacity:.7;margin-top:2px">${itens.filter(i => i.desincorporacao_id === d.id).map(i => { const b = porId[i.bem_id]; return b ? `${escHTML(b.patrimonio)} ${escHTML(b.descricao || '')}${i.estornado_em ? ' <b style="color:#d9822b">(estornado)</b>' : ''}` : ''; }).filter(Boolean).join(' · ')}</div>
            <div style="font-size:12px;margin-top:4px">${chip(d.termo_status)}</div>
          </div>
          ${d.termo_status ? `<button class="btn-secundario" style="font-size:13px;padding:6px 12px" onclick="abrirTermo('${d.id}')">📄 Termo</button>` : ''}
        </div>
      </div>`;
    }).join('')}`;
}

// ── ESTORNO (desincorporação feita por engano) ──────────────────

function estornarDesincorporacao(bemId) {
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <h3>↩️ Estornar desincorporação</h3>
      <button onclick="fecharModal()" class="btn-icone">✕</button>
    </div>
    <p style="font-size:14px;margin-bottom:10px">Use só se a baixa foi feita <b>por engano</b>. O bem volta a <b>ATIVO</b> com o mesmo número.
      A desincorporação continua no histórico, seguida do estorno.</p>
    <div class="campo-grupo">
      <label class="campo-label">Justificativa *</label>
      <textarea id="est-just" class="campo-input" rows="3" placeholder="Ex.: baixa lançada no bem errado; o correto era o 004047"></textarea>
    </div>
    <label class="aj-linha" style="margin-bottom:12px">
      <span class="aj-texto"><span>Confirmo que a baixa foi um engano</span></span>
      <input type="checkbox" id="est-conf" class="aj-switch">
    </label>
    <button id="btn-est" class="btn-primario w100" onclick="_estornarConfirmar('${bemId}')">Estornar</button>`);
}

async function _estornarConfirmar(bemId) {
  const just = document.getElementById('est-just')?.value.trim() || '';
  if (just.length < 10) { mostrarToast('Escreva a justificativa (pelo menos 10 letras)', 'erro'); return; }
  if (!document.getElementById('est-conf')?.checked) { mostrarToast('Marque a confirmação', 'erro'); return; }
  if (!navigator.onLine) { mostrarToast('Precisa de internet para estornar', 'erro'); return; }
  const btn = document.getElementById('btn-est');
  btn.disabled = true; btn.textContent = 'Estornando...';
  try {
    await chamarBackend('estornarDesincorporacao', { bem_id: bemId, justificativa: just });
    fecharModal();
    mostrarToast('Desincorporação estornada ✓ · bem ATIVO', 'ok');
    await carregarTudo().catch(() => {});
    if (typeof carregarCacheBusca === 'function') await carregarCacheBusca().catch(() => {});
    abrirBem(bemId);
  } catch (e) {
    mostrarToast('Erro: ' + e.message, 'erro');
    btn.disabled = false; btn.textContent = 'Estornar';
  }
}

// Termo da baixa a partir da ficha do bem
async function termoDaBaixa(bemId) {
  const itens = (await cacheLer('desincorporacaoItens')) || [];
  const des = (await cacheLer('desincorporacoes')) || [];
  // a baixa vigente (não estornada) e mais recente; termos estornados ficam só no histórico
  const d = itens.filter(i => i.bem_id === bemId && !i.estornado_em)
    .map(i => des.find(x => x.id === i.desincorporacao_id))
    .filter(x => x && x.termo_status)
    .sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)))[0];
  if (!d) { mostrarToast('Esta baixa não tem termo', 'info'); return; }
  abrirTermo(d.id);
}
