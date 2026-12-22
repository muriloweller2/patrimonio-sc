// patrimonio-sc — Retirada para manutenção e retorno (Etapa 7 / spec 5.7, 5.8)

const _ret = { bens: [], empresaId: null, empresaNome: '' };

// ── RETIRADA ─────────────────────────────────────────────────────

async function iniciarRetirada(id) {
  _ret.bens = [];
  _ret.empresaId = null; _ret.empresaNome = '';
  if (id) {
    const bens = (await cacheLer('bens')) || [];
    const bem = bens.find(b => b.id === id);
    if (bem) _ret.bens.push(bem);
  }
  navegar('retirada');
  document.getElementById('tela-retirada').innerHTML = _htmlFormRetirada();
  fotosInit('ret-fotos'); docsInit('ret-docs');
  setTimeout(() => { _retRenderizarBens(); _trPrepararFormulario(); }, 50);
}

function _htmlFormRetirada() {
  return `
    ${cabForm("voltarTela('inicio')", 'Retirar para manutenção', 'Saída do hospital')}

    ${formCard('Bens a retirar', 'caixa', 'laranja', `
    <div id="ret-lista-bens"></div>
    <div class="campo-grupo" style="margin-bottom:8px">
      <input id="ret-busca" type="text" class="campo-input" autocomplete="off"
        placeholder="Nº do patrimônio (ex.: 1792) ou descrição"
        oninput="_retBuscar(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();_retBuscarEnter()}">
      <div id="ret-busca-lista" class="lista-sugestoes"></div>
    </div>
    <button class="btn-secundario w100" onclick="_retAdicionarBem()">📷 Escanear bem</button>`)}

    ${formCard('Para onde vai', 'caminhao', 'laranja', `
    <div class="campo-grupo">
      <label class="campo-label">Empresa destino *</label>
      <input type="text" id="ret-empresa" class="campo-input" placeholder="Buscar empresa..." autocomplete="off"
        oninput="buscaCadastroGenerico('empresa',this.value,'ret-empresa-lista',(id,nome)=>{_ret.empresaId=id;_ret.empresaNome=nome;document.getElementById('ret-empresa').value=nome;document.getElementById('ret-empresa-id').value=id;document.getElementById('ret-empresa-lista').innerHTML=''})">
      <input type="hidden" id="ret-empresa-id">
      <div id="ret-empresa-lista" class="lista-sugestoes"></div>
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Motivo *</label>
      <div class="form-chips">
        ${['Conserto','Manutenção','Manutenção preventiva','Calibração','Outro'].map(m =>
          `<button class="btn-chip btn-motivo-ret" onclick="_retSelecionarMotivo('${m}',this)">${m}</button>`
        ).join('')}
      </div>
      <input type="hidden" id="ret-motivo-tipo">
      <input id="ret-motivo-det" type="text" class="campo-input" placeholder="Detalhe (obrigatório para Outro)" style="display:none;margin-top:8px">
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Previsão de retorno *</label>
      <div class="form-chips">
        ${['7 dias','15 dias','30 dias','Sem previsão'].map(p =>
          `<button class="btn-chip btn-prazo-ret" onclick="_retSelecionarPrazo('${p}',this)">${p}</button>`
        ).join('')}
        <button class="btn-chip btn-prazo-ret" onclick="_retSelecionarPrazo('data',this)">Data...</button>
      </div>
      <input type="hidden" id="ret-previsao">
      <input id="ret-data-custom" type="date" class="campo-input" style="display:none;margin-top:8px"
        min="${diaLocal()}"
        onchange="document.getElementById('ret-previsao').value=this.value">
      <div id="ret-previsao-info" class="form-dica"></div>
    </div>`)}

    ${cardFotos('ret-fotos', 'Estado dos bens ao sair. Ficam na pasta da retirada no Drive e no termo.', 'Fotos na saída')}

    ${cardDocs('ret-docs', 'Orçamento, ordem de serviço... Ficam na ficha de cada bem da retirada.')}

    ${formCard('Quem leva', 'usuario', 'azul', `
    <div class="campo-grupo">
      <label class="campo-label">Quem está retirando * <span class="form-opc">técnico, empresa ou transportadora</span></label>
      <input type="text" id="ret-retirou-nome" class="campo-input" placeholder="Digite o nome para buscar" autocomplete="off"
        oninput="pessoaDigitou('ret-retirou')" onfocus="pessoaBuscar('ret-retirou')">
      <input type="hidden" id="ret-retirou-pid">
      <div id="ret-retirou-lista" class="lista-sugestoes"></div>
      <input type="text" id="ret-retirou-doc" class="campo-input" style="margin-top:6px" placeholder="Documento (RG, CPF, crachá) — opcional">
      <input type="tel" id="ret-retirou-tel" class="campo-input" style="margin-top:6px" placeholder="WhatsApp com DDD — opcional">
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Transportadora <span class="form-opc">se for ela quem leva</span></label>
      <input type="text" id="ret-transp" class="campo-input" placeholder="Opcional — buscar transportadora..." autocomplete="off"
        oninput="document.getElementById('ret-transp-id').value='';buscaCadastroGenerico('transportadora',this.value,'ret-transp-lista',(id,nome)=>{document.getElementById('ret-transp').value=nome;document.getElementById('ret-transp-id').value=id;document.getElementById('ret-transp-lista').innerHTML=''})">
      <input type="hidden" id="ret-transp-id">
      <div id="ret-transp-lista" class="lista-sugestoes"></div>
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Data da retirada</label>
      <input type="date" id="ret-data" class="campo-input" value="${diaLocal()}"
        onchange="verificarDataRetroativa(this,'btn-ret-termo')">
    </div>`)}

    ${formCard('Termo', 'termo', 'verde', _htmlTermoForm())}

    <button id="btn-ret-termo" class="btn-primario btn-retirar w100" onclick="_retGerarTermo()">
      📝 Gerar termo e enviar
    </button>
    <button id="btn-ret" class="btn-link w100" style="margin-top:10px" onclick="_salvarRetirada()">
      Registrar sem termo (funciona sem internet)
    </button>
    <div style="height:20px"></div>
  `;
}

function _retRenderizarBens() {
  const lista = document.getElementById('ret-lista-bens');
  if (!lista) return;
  if (_ret.bens.length === 0) {
    lista.innerHTML = `<div class="form-vazio">Nenhum bem adicionado</div>`;
    return;
  }
  _termoPreencherSetor();
  lista.innerHTML = _ret.bens.map((b, i) => _bemMini(b, '', `_retRemoverBem(${i})`)).join('');
}

function _retRemoverBem(i) { _ret.bens.splice(i, 1); _retRenderizarBens(); }

// Bens que podem entrar na retirada: os da planilha + os que ainda estão nas Pendências
async function _retCandidatos() {
  const bens = ((await cacheLer('bens')) || []).map(b => ({ ...b }));
  const porId = {};
  bens.forEach(b => { porId[b.id] = b; });
  const fila = (await filaListar()) || [];
  for (const i of fila.sort((a, b) => a.quando.localeCompare(b.quando))) {
    const d = i.data || {};
    if (['INCORPORACAO', 'RASCUNHO'].includes(i.action) && d.id) {
      if (porId[d.id]) { Object.assign(porId[d.id], d, { _naFila: true, status: porId[d.id].status }); continue; }
      const novo = { ...d, status: d.status || (i.action === 'RASCUNHO' ? 'RASCUNHO' : 'ATIVO'), _naFila: true };
      porId[d.id] = novo; bens.push(novo);
    }
    if (i.action === 'RETIRADA') (d.bens_ids || []).forEach(id => { if (porId[id]) porId[id]._retiradaPendente = true; });
    if (i.action === 'BAIXA' && porId[d.bem_id || d.id]) porId[d.bem_id || d.id]._baixaPendente = true;
    if (i.action === 'DESINCORPORACAO') (d.bens_ids || []).forEach(id => { if (porId[id]) porId[id]._baixaPendente = true; });
  }
  return bens.filter(b => b.status !== 'RASCUNHO');
}

function _retMotivoBloqueio(bem) {
  if (bem.status === 'FORA DO HOSPITAL' || bem._retiradaPendente) return 'Já está fora do hospital (ou com retirada a caminho da planilha)';
  if (bem.status === 'BAIXADO' || bem._baixaPendente) return 'Bem baixado não pode ser retirado';
  return '';
}

function _retIncluir(bem) {
  const bloq = _retMotivoBloqueio(bem);
  if (bloq) { mostrarToast(bloq, 'erro'); return false; }
  if (_ret.bens.find(b => b.id === bem.id)) { mostrarToast('Bem já adicionado', 'info'); return false; }
  _ret.bens.push(bem);
  _retRenderizarBens();
  return true;
}

function _retAdicionarBem() {
  abrirCamera({
    modo: 'plaqueta',
    onLeitura: async (num) => {
      const bem = (await _retCandidatos()).find(b => mesmoPat(b, num));
      if (!bem) { mostrarToast(`Patrimônio ${numPat(num)} não cadastrado`, 'erro'); return; }
      _retIncluir(bem);
    },
  });
}

// Busca enquanto digita (regra 3.1.1: 4 últimos dígitos, começo > meio > fim)
let _retLista = [];
async function _retBuscar(txt) {
  const box = document.getElementById('ret-busca-lista');
  if (!box) return;
  txt = String(txt || '').trim();
  const t = normalizar(txt);
  if (!t || t === '0' || t === '00') { box.innerHTML = ''; _retLista = []; return; }
  const bens = await _retCandidatos();
  let res;
  if (/^\d+$/.test(t)) {
    if (t.startsWith('00')) {
      res = bens.filter(b => numPat(b.patrimonio).startsWith(t) || (b.patrimonio_alternativo && numPat(b.patrimonio_alternativo).startsWith(t)))
        .sort((a, b) => Number(numPat(a.patrimonio)) - Number(numPat(b.patrimonio)));
    } else {
      const grupos = { comeco: [], meio: [], fim: [] };
      for (const b of bens) {
        const p = b.patrimonio ? numPat(b.patrimonio).slice(-4) : '';
        const pa = b.patrimonio_alternativo ? numPat(b.patrimonio_alternativo).slice(-4) : '';
        const m = _melhorPosicao(_classificarDigitos(p, t), _classificarDigitos(pa, t));
        if (m) grupos[m].push(b);
      }
      const ord = (a, b) => Number(numPat(a.patrimonio)) - Number(numPat(b.patrimonio));
      res = [...grupos.comeco.sort(ord), ...grupos.meio.sort(ord), ...grupos.fim.sort(ord)];
      // número exato primeiro
      const exato = res.findIndex(b => numPat(b.patrimonio).slice(-4) === t.padStart(4, '0'));
      if (exato > 0) res.unshift(res.splice(exato, 1)[0]);
    }
  } else {
    const palavras = t.split(/\s+/);
    res = bens.filter(b => { const h = normalizar([b.patrimonio, b.patrimonio_alternativo, b.descricao, b.marca, b.modelo].join(' ')); return palavras.every(p => h.includes(p)); })
      .sort((a, b) => normalizar(a.descricao).localeCompare(normalizar(b.descricao)));
  }
  _retLista = res.slice(0, 20);
  if (!_retLista.length) { box.innerHTML = `<div class="sugestao-item" style="opacity:.7">Nenhum patrimônio encontrado</div>`; return; }
  box.innerHTML = _retLista.map((b, i) => {
    const bloq = _retMotivoBloqueio(b);
    const ja = _ret.bens.find(x => x.id === b.id);
    const local = typeof _nomeLocal === 'function' ? _nomeLocal(b.local_id, b.setor_id) : '';
    return `<div class="sugestao-item" style="${bloq || ja ? 'opacity:.5' : ''}" onclick="_retEscolher(${i})">
      <strong>${destacar(numOuSem(b.patrimonio), /^\d+$/.test(t) ? t : '')}</strong> · ${escHTML(b.descricao || '—')}
      <div style="font-size:calc(12px * var(--ft, 1));opacity:.7">${escHTML(local)}${b._naFila ? ' · enviando' : ''}${bloq ? ' · ' + (b.status === 'BAIXADO' || b._baixaPendente ? 'baixado' : 'fora do hospital') : ''}${ja ? ' · já adicionado' : ''}</div>
    </div>`;
  }).join('');
}

function _retEscolher(i) {
  const bem = _retLista[i];
  if (!bem) return;
  if (_retIncluir(bem)) {
    const inp = document.getElementById('ret-busca');
    if (inp) inp.value = '';
    document.getElementById('ret-busca-lista').innerHTML = '';
    _retLista = [];
  }
}

function _retBuscarEnter() {
  const livres = _retLista.filter(b => !_retMotivoBloqueio(b) && !_ret.bens.find(x => x.id === b.id));
  if (_retLista.length === 1 || livres.length === 1) _retEscolher(_retLista.indexOf(livres[0] || _retLista[0]));
}

function _retSelecionarMotivo(motivo, btn) {
  document.querySelectorAll('.btn-motivo-ret').forEach(b => b.classList.remove('ativo'));
  btn.classList.add('ativo');
  document.getElementById('ret-motivo-tipo').value = motivo;
  const det = document.getElementById('ret-motivo-det');
  if (det) det.style.display = motivo === 'Outro' ? 'block' : 'none';
}

function _retSelecionarPrazo(prazo, btn) {
  document.querySelectorAll('.btn-prazo-ret').forEach(b => b.classList.remove('ativo'));
  btn.classList.add('ativo');
  const dataCustom = document.getElementById('ret-data-custom');
  const info = document.getElementById('ret-previsao-info');
  if (prazo === 'data') {
    if (dataCustom) dataCustom.style.display = 'block';
    if (info) info.textContent = '';
    return;
  }
  if (dataCustom) dataCustom.style.display = 'none';
  if (prazo === 'Sem previsão') {
    document.getElementById('ret-previsao').value = '';
    if (info) info.textContent = 'Sem data de retorno definida';
    return;
  }
  const dias = parseInt(prazo);
  const data = new Date();
  data.setDate(data.getDate() + dias);
  const isoData = diaLocal(data);
  document.getElementById('ret-previsao').value = isoData;
  if (info) info.textContent = `Previsto para: ${data.toLocaleDateString('pt-BR')}`;
}

function _retColetar() {
  if (_ret.bens.length === 0) { mostrarToast('Adicione pelo menos um bem', 'erro'); return null; }
  const empresaId = document.getElementById('ret-empresa-id')?.value;
  const motivo = document.getElementById('ret-motivo-tipo')?.value;
  const motivoDet = document.getElementById('ret-motivo-det')?.value.trim();
  const nomePessoa = document.getElementById('ret-retirou-nome')?.value.trim();
  if (!empresaId) {
    const txt = document.getElementById('ret-empresa')?.value.trim();
    mostrarToast(document.getElementById('ret-empresa-lista')?.dataset.salvando ? 'Aguarde: a empresa ainda está sendo salva'
      : txt ? `Empresa "${txt}": escolha na lista ou toque em Adicionar` : 'Informe a empresa destino', 'erro');
    return null;
  }
  if (!motivo) { mostrarToast('Selecione o motivo', 'erro'); return null; }
  if (motivo === 'Outro' && !motivoDet) { mostrarToast('Informe o detalhe do motivo', 'erro'); return null; }
  if (!nomePessoa) { mostrarToast('Informe quem está retirando', 'erro'); return null; }
  return {
    id: crypto.randomUUID(),
    destino_empresa_id: empresaId,
    destino_empresa_nome: _ret.empresaNome,
    motivo: motivo + (motivoDet ? ': ' + motivoDet : ''),
    previsao_retorno: document.getElementById('ret-previsao')?.value || null,
    retirado_por_nome: nomePessoa,
    retirado_por_documento: document.getElementById('ret-retirou-doc')?.value.trim() || '',
    retirado_por_whatsapp: typeof _trTelCompleto === 'function' ? _trTelCompleto(document.getElementById('ret-retirou-tel')?.value) : '',
    retirado_por_pessoa_id: document.getElementById('ret-retirou-pid')?.value || '',
    transportadora_id: document.getElementById('ret-transp-id')?.value || '',
    bens_ids: _ret.bens.map(b => b.id),
    data: document.getElementById('ret-data')?.value || diaLocal(),
  };
}

async function _salvarRetirada() {
  const dados = _retColetar();
  if (!dados) return;
  await enfileirar('RETIRADA', dados);
  await _retEnfileirarFotos(dados.id);
  _ret.bens = [];
  mostrarToast('Retirada registrada ✓', 'ok');
  navegar('inicio');
}

// Documentos: anexos de cada bem. Fotos na saída: vão pela fila (Pendências), depois da retirada, para a pasta dela no Drive
async function _retEnfileirarFotos(retiradaId) {
  const docs = obterDocsForm();
  docsInit('ret-docs');
  await anexarDoFormulario(_ret.bens.map(b => b.id), [], docs);
  const fotos = [];
  for (const f of obterFotosForm()) {
    const b64 = f.base64_editada || f.base64;
    if (!b64) continue;
    const c = await reduzirImagem(base64ParaBlob(b64, 'image/jpeg'), 1600);
    fotos.push({ nome: f.nome, legenda: f.legenda || '', ordem: f.ordem || 0, base64: await blobParaBase64(await canvasParaBlob(c, 0.82)) });
  }
  if (!fotos.length) return;
  await enfileirar('FOTO_RETIRADA', { retirada_id: retiradaId }, { fotos, silencioso: true });
  fotosInit('ret-fotos');
}

// ── TELA FORA DO HOSPITAL ────────────────────────────────────────

// RET-261221-2 → '2612210002': compara a ordem de registro
const ordemCodigo = c => { const m = String(c || '').match(/-(\d{6})-(\d+)$/); return m ? m[1] + m[2].padStart(4, '0') : ''; };

async function iniciarForaHospital() {
  navegar('fora-hospital');
  const tela = document.getElementById('tela-fora-hospital');
  tela.innerHTML = await _htmlForaHospital();
  termosAdiantar();
  // atualiza com a planilha em segundo plano e redesenha (situação dos termos sempre em dia)
  if (navigator.onLine) carregarTudo().then(async () => {
    if (document.getElementById('tela-fora-hospital') === tela && tela.offsetParent !== null) tela.innerHTML = await _htmlForaHospital();
  }).catch(() => {});
}

async function _htmlForaHospital() {
  const bens = (await cacheLer('bens')) || [];
  const setores = (await cacheLer('setores')) || [];
  const locais = (await cacheLer('locais')) || [];
  const fora = bens.filter(b => b.status === 'FORA DO HOSPITAL');
  const fotos = (await cacheLer('fotos')) || [];
  const fotoDo = id => { const f = fotos.filter(x => x.bem_id === id).sort((a, b) => (a.ordem || 0) - (b.ordem || 0))[0];
    return f ? linkImagemDrive(f.link_editada || f.link_original, 200) : ''; };
  const rets = (await cacheLer('retiradas')) || [];
  const retItens = (await cacheLer('retiradaItens')) || [];
  const retDoBem = id => retiradaAtualDoBem(id, retItens, rets);

  // Bem que já voltou, mas o termo ainda tem assinatura ou acordo pendente
  const atuais = new Set(fora.map(b => retDoBem(b.id)?.id).filter(Boolean));
  const voltaram = rets.filter(r => !atuais.has(r.id) && termoPendente(r)).sort((a, b) => ordemCodigo(b.codigo).localeCompare(ordemCodigo(a.codigo)));
  // A última retirada fica em cima (a que ainda está subindo, antes de todas)
  const saiu = {};
  fora.forEach(b => {
    const r = retDoBem(b.id), aberta = r && retItens.some(i => i.bem_id === b.id && i.retirada_id === r.id && !i.retornou_em);
    saiu[b.id] = aberta ? ordemCodigo(r.codigo) : '~';
  });
  fora.sort((a, b) => saiu[b.id] < saiu[a.id] ? -1 : saiu[b.id] > saiu[a.id] ? 1 : 0);
  const htmlVoltaram = !voltaram.length ? '' : `<h3 class="secao-titulo" style="margin-top:6px">Já devolvidos, com termo pendente <span class="badge-contador">${voltaram.length}</span></h3>` +
    voltaram.map(r => {
      const nomes = retItens.filter(i => i.retirada_id === r.id).map(i => bens.find(b => b.id === i.bem_id)).filter(Boolean)
        .map(b => `${numOuSem(b.patrimonio)} ${b.descricao || ''}`).join(' · ');
      return `<div style="padding:14px;border-radius:12px;border:1px solid var(--cor-borda);margin-bottom:10px;display:flex;gap:10px;align-items:flex-start">
        <div style="flex:1;min-width:0"><b>${escHTML(r.codigo || '')}</b>
          <div style="font-size:calc(13px * var(--ft, 1));opacity:.7">${escHTML(nomes)}</div>
          <div style="font-size:calc(12px * var(--ft, 1));margin-top:4px">${termoPendente(r) === 'nao' ? '❌ ' : '⏳ '}${escHTML(String(r.termo_status).replace('AGUARDANDO', 'Aguardando').replace('RECUSADO', 'Não concordou'))}</div></div>
        <button class="btn-secundario" style="font-size:calc(13px * var(--ft, 1));padding:6px 12px" onclick="abrirTermo('${escHTML(r.id)}')">📄 Termo</button>
      </div>`;
    }).join('');

  if (fora.length === 0) {
    return `
      <div class="pagina-cabecalho">
        <button onclick="voltarTela('mais')" class="btn-icone">←</button>
        <h2>Retiradas</h2>
      </div>
      <p class="texto-suave texto-centro" style="padding:${htmlVoltaram ? 16 : 40}px">Nenhum bem fora do hospital no momento</p>
      ${htmlVoltaram}
    `;
  }

  const hoje = diaLocal();

  return `
    <div class="pagina-cabecalho">
      <button onclick="voltarTela('mais')" class="btn-icone">←</button>
      <h2>Retiradas (${fora.length})</h2>
    </div>
    ${(() => {
      // Separa em grupos: concluídos (verde), aguardando (amarelo), recusados (vermelho) e sem termo
      const grupo = b => { const st = String(retDoBem(b.id)?.termo_status || '');
        return !st ? 'sem' : st === 'COMPLETO' ? 'ok' : st.startsWith('RECUSADO') ? 'nao' : 'aguarda'; };
      const titulos = { ok: '✅ Concluídos (termo completo)', aguarda: '⏳ Aguardando assinatura ou ciência', nao: '❌ Alguém não concordou', sem: 'Sem termo' };
      return ['ok', 'aguarda', 'nao', 'sem'].map(g => {
        const lista = fora.filter(b => grupo(b) === g);
        if (!lista.length) return '';
        return `<h3 class="secao-titulo" style="margin-top:6px">${titulos[g]} <span class="badge-contador">${lista.length}</span></h3>` + lista.map(b => _cardFora(b, g)).join('');
      }).join('');
    })()}
    ${htmlVoltaram}
  `;

  function _cardFora(b, g) {
      const s = setores.find(x => x.id === b.setor_id);
      const l = locais.find(x => x.id === b.local_id);
      const r = retDoBem(b.id);
      const previsao = b.previsao_retorno || (r && String(r.previsao_retorno || '').slice(0, 10)) || '';
      const st = String(r?.termo_status || '');
      const termoTxt = !r ? '' : !st ? 'sem termo' : st === 'COMPLETO' ? '✅ termo completo'
        : st.startsWith('RECUSADO') ? '❌ alguém não concordou' : '⏳ termo aguardando';
      let prazoClass = '';
      let prazoTxt = previsao ? new Date(previsao + 'T00:00:00').toLocaleDateString('pt-BR') : 'Sem previsão';
      if (previsao) {
        if (previsao < hoje) { prazoClass = 'prazo-atrasado'; prazoTxt = `Atrasado — ${prazoTxt}`; }
        else if (previsao === hoje) { prazoClass = 'prazo-hoje'; prazoTxt = `Vence hoje — ${prazoTxt}`; }
        else prazoClass = 'prazo-ok';
      }
      const cor = { ok: ['#16a34a', 'rgba(22,163,74,.08)'], aguarda: ['#d4a017', 'rgba(234,179,8,.10)'],
        nao: ['#dc2626', 'rgba(220,38,38,.08)'], sem: ['var(--cor-borda)', 'transparent'] }[g];
      return `
        <div style="padding:14px;border-radius:12px;border:1px solid ${cor[0]};border-left:6px solid ${cor[0]};background:${cor[1]};margin-bottom:10px">
          <div style="display:flex;align-items:flex-start;gap:10px">
            ${fotoDo(b.id) ? `<img src="${escHTML(fotoDo(b.id))}" alt="Foto" loading="lazy" onclick="abrirBem('${b.id}')"
              style="width:64px;height:64px;border-radius:8px;object-fit:cover;flex-shrink:0;background:#eee;cursor:pointer"
              onerror="this.style.display='none'">` : `<div style="width:64px;height:64px;border-radius:8px;flex-shrink:0;background:var(--cor-borda);display:flex;align-items:center;justify-content:center;font-size:24px">📦</div>`}
            <div style="flex:1;min-width:0">
              <div style="font-weight:700;font-size:calc(16px * var(--ft, 1))">${escHTML(numOuSem(b.patrimonio))}</div>
              <div style="font-size:calc(13px * var(--ft, 1));opacity:.7">${escHTML(b.descricao || '—')}</div>
              <div style="font-size:calc(12px * var(--ft, 1));opacity:.6;margin-top:2px">${escHTML(s?.nome || '')} · ${escHTML(l?.nome || '')}</div>
              ${r ? `<div style="font-size:calc(12px * var(--ft, 1));margin-top:2px"><b>${escHTML(r.codigo || '')}</b> · ${escHTML(r.motivo || '')} · ${termoTxt}</div>` : ''}
              ${prazoTxt ? `<span class="prazo-chip ${prazoClass}" style="margin-top:6px;display:inline-block">${escHTML(prazoTxt)}</span>` : ''}
            </div>
            <div style="display:flex;flex-direction:column;gap:6px">
              <button class="btn-primario btn-incorporar" style="font-size:calc(13px * var(--ft, 1));padding:6px 12px;white-space:nowrap" onclick="registrarRetorno('${b.id}')">
                Registrar retorno
              </button>
              <button class="btn-secundario" style="font-size:calc(13px * var(--ft, 1));padding:6px 12px" onclick="termoDoBem('${b.id}')">📄 Termo</button>
            </div>
          </div>
        </div>
      `;
  }
}

// ── RETORNO ──────────────────────────────────────────────────────

// paraBaixa: retorno pedido pela desincorporação: segue para ela
async function registrarRetorno(id, paraBaixa = false) {
  const bens = (await cacheLer('bens')) || [];
  const bem = bens.find(b => b.id === id);
  if (!bem) { mostrarToast('Bem não encontrado', 'erro'); return; }

  fecharModal();
  navegar('retirada');
  document.getElementById('tela-retirada').innerHTML = `
    ${cabForm("voltarTela('inicio')", 'Registrar retorno', 'O bem voltou')}

    ${formCard('Bem', 'caixa', 'laranja', _bemMini(bem))}

    ${formCard('Detalhes', 'lapis', 'azul', `
    <div class="campo-grupo">
      <label class="campo-label">Data do retorno</label>
      <input type="date" id="ret-data-retorno" class="campo-input" value="${diaLocal()}" onchange="verificarDataRetroativa(this,'btn-retorno')">
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Observações <span class="form-opc">opcional</span></label>
      <textarea id="ret-obs-retorno" class="campo-input" rows="2" placeholder="${paraBaixa === true ? 'Ex.: sem conserto, não voltou: ficou na empresa' : 'Estado ao retornar, etc.'}"></textarea>
    </div>`)}

    ${cardFotos('rtn-fotos', 'Estado do bem ao voltar. Ficam na ficha do bem.')}

    ${cardDocs('rtn-docs', 'Ordem de serviço, nota do conserto, laudo... Ficam na ficha do bem.')}

    <button id="btn-retorno" class="btn-primario btn-incorporar w100" onclick="_confirmarRetorno('${id}', ${paraBaixa === true})">Registrar retorno</button>
    <div style="height:20px"></div>`;
  fotosInit('rtn-fotos'); docsInit('rtn-docs');
}

async function _confirmarRetorno(bemId, paraBaixa) {
  const btn = document.getElementById('btn-retorno');
  if (btn) btn.disabled = true;
  const fotos = obterFotosForm(), docs = obterDocsForm();
  const bem = ((await cacheLer('bens')) || []).find(b => b.id === bemId) || {};
  await enfileirar('RETORNO', {
    bem_id: bemId,
    patrimonio: bem.patrimonio || '', descricao: bem.descricao || '', // para a lista de Pendências
    data: document.getElementById('ret-data-retorno')?.value || diaLocal(),
    observacoes: document.getElementById('ret-obs-retorno')?.value.trim() || '',
  });
  await anexarDoFormulario([bemId], fotos, docs);
  fotosInit('rtn-fotos'); docsInit('rtn-docs');
  mostrarToast('Retorno registrado ✓', 'ok');
  if (paraBaixa) { iniciarDesincorporacao(bemId); return; } // o termo da baixa espera o retorno chegar à planilha
  navegar('inicio');
}
