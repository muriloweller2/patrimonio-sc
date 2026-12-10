// patrimonio-sc — Desincorporação (baixa) com termo de ciência da administração (spec 5.9)
// Só bens que já existem na planilha. Os administradores recebem o termo por WhatsApp
// e dão "De acordo"; o responsável pelo patrimônio (opcional) assina com o dedo.

const _des = { bens: [], textos: null, nCiencia: 0 };
const MOTIVOS_BAIXA = ['Descarte', 'Doação', 'Sucata / irreparável', 'Perda / extravio', 'Furto / roubo', 'Obsolescência', 'Outro'];

async function iniciarDesincorporacao(id) {
  _des.bens = []; _des.textos = null; _des.nCiencia = 0;
  navegar('desincorporacao');
  document.getElementById('tela-desincorporacao').innerHTML = _htmlFormDes();
  fotosInit('des-fotos'); docsInit('des-docs');
  if (id) {
    const bem = (await _desCandidatos()).find(b => b.id === id);
    if (bem) _desIncluir(bem);
  }
  _desRenderizarBens();
  cienciaAdd('des-ci', {}, false); // já abre o campo de quem deve ter ciência
}

function _htmlFormDes() {
  const hoje = diaLocal();
  return `
    ${cabForm("voltarTela('inicio')", 'Desincorporar', 'Baixa definitiva')}
    <button class="btn-link form-link-topo" onclick="iniciarListaDesincorporacoes()">📄 Ver desincorporações e termos</button>

    ${formCard('Bens a desincorporar', 'caixa', 'vermelho', `
    <div id="des-lista-bens"></div>
    <div class="campo-grupo" style="margin-bottom:8px">
      <input id="des-busca" type="text" class="campo-input" autocomplete="off"
        placeholder="Nº do patrimônio (ex.: 1792) ou descrição"
        oninput="_desBuscar(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();_desBuscarEnter()}">
      <div id="des-busca-lista" class="lista-sugestoes"></div>
    </div>
    <button class="btn-secundario w100" onclick="_desEscanear()">📷 Escanear bem</button>`)}

    ${formCard('Motivo', 'alerta', 'vermelho', `
    <div class="campo-grupo">
      <label class="campo-label">Motivo *</label>
      <div class="form-chips">
        ${MOTIVOS_BAIXA.map(m => `<button class="btn-chip btn-motivo-des" onclick="_desMotivo('${m}',this)">${m}</button>`).join('')}
      </div>
      <input type="hidden" id="des-motivo-tipo">
      <input id="des-motivo-det" type="text" class="campo-input" style="margin-top:8px"
        placeholder="Detalhe (opcional; obrigatório em Outro). Ex.: placa queimada, sem conserto">
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Destino <span class="form-opc">opcional</span></label>
      <input id="des-destino" type="text" class="campo-input" placeholder="Ex.: empresa de reciclagem, instituição que recebe a doação">
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Data da desincorporação</label>
      <input type="date" id="des-data" class="campo-input" value="${hoje}" max="${hoje}" onchange="verificarDataRetroativa(this,'btn-des-termo')">
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Observações <span class="form-opc">opcional</span></label>
      <textarea id="des-obs" class="campo-input" rows="2" placeholder="Ex.: laudo técnico nº 123"></textarea>
    </div>`)}

    ${formCard('Fotos para o termo', 'camera', 'laranja', `
    <p class="form-dica" style="margin:0 0 10px">Mostre o defeito ou o estado do bem. Toque na foto para marcar (círculo, seta, texto).</p>
    <div id="des-fotos" style="margin-bottom:8px"></div>
    <button class="btn-secundario w100" onclick="tirarFotoIncorporacao()">📷 Adicionar foto</button>`, 'opcional')}

    ${formCard('Documentos', 'documento', 'azul', `
    <div class="campo-grupo">
      <div id="des-docs" style="display:flex;flex-direction:column;gap:8px"></div>
      <button class="btn-secundario" onclick="adicionarDocumentoForm()">📄 Digitalizar ou enviar arquivo</button>
      <p class="form-dica">Laudo técnico, termo de doação...</p>
    </div>`, 'opcional')}

    ${formCard('Termo', 'termo', 'verde', `
    <p class="form-dica" style="margin:0 0 12px">Cada pessoa sai no termo com <b>nome</b> e <b>cargo</b>. O nome puxa do cadastro (<b>Cadastros → Pessoas</b>); se mudar o cargo ou o WhatsApp aqui, o cadastro é atualizado.</p>
    ${cienciaHTML('des-ci')}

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

    <button class="btn-secundario w100" onclick="_desEditarTextos()">✏️ Editar o texto do termo</button>`)}

    <button id="btn-des-termo" class="btn-primario btn-baixa w100" onclick="_desGerarTermo()">📝 Gerar termo e enviar</button>
    <button class="btn-link w100" style="margin-top:10px" onclick="_desSalvarSemTermo()">Registrar sem termo (funciona sem internet)</button>
    <div style="height:20px"></div>`;
}

// ── PESSOAS QUE DÃO CIÊNCIA ─────────────────────────────────────

function _desColetarCiencia() { return cienciaColetar('des-ci'); }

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
    lista.innerHTML = `<div class="form-vazio">Nenhum bem adicionado</div>`;
    return;
  }
  lista.innerHTML = _des.bens.map((b, i) => _bemMini(b, b.status === 'FORA DO HOSPITAL' ? '<b>fora do hospital</b>' : '',
    `_des.bens.splice(${i},1);_desRenderizarBens()`)).join('');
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
      <div style="font-size:calc(12px * var(--ft, 1));opacity:.7">${escHTML(local)}${obs}</div>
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
    ${cabModal('Texto do termo', 'lapis', 'vermelho', 'Desincorporação')}
    <p class="form-intro" style="margin-top:0">A tabela dos bens, o motivo, a data e as assinaturas entram sozinhos.</p>
    <div class="campo-grupo"><label class="campo-label">Abertura</label>
      <textarea id="des-txt-abertura" class="campo-input" rows="6">${escHTML(t.abertura)}</textarea></div>
    <div class="campo-grupo"><label class="campo-label">Encerramento</label>
      <textarea id="des-txt-encerramento" class="campo-input" rows="4">${escHTML(t.encerramento)}</textarea></div>
    <div class="modal-botoes">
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
    data: document.getElementById('des-data')?.value || diaLocal(),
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
  if (!dados) return;
  if (!confirm('Sem termo, ninguém será avisado nem dará o de acordo.\n\nContinuar sem termo?') || !_desConfirmar(dados.bens_ids.length)) return;
  await enfileirar('DESINCORPORACAO', dados, { fotos: await _desFotosTermo(), docs: obterDocsForm() });
  fotosInit('des-fotos'); docsInit('des-docs');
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
  if (euAssino && !euNome) { mostrarToast('Informe o nome do responsável pelo patrimônio', 'erro'); return; }
  if (!navigator.onLine) { mostrarToast('Sem internet: use "Registrar sem termo"', 'erro'); return; }
  if (await bemComPendencia(_des.bens.map(b => b.id))) { mostrarToast('Este bem tem envio pendente: envie as Pendências antes de gerar o termo', 'erro'); return; }
  const docs = obterDocsForm();
  if (docs.length && !_servidorTem('2026-12-10d')) { mostrarToast('Para enviar documentos, atualize o Codigo.gs e toque em Sincronizar', 'erro'); return; }
  if (!ciencia.length && !confirm('Ninguém foi escolhido para dar ciência da desincorporação.\n\nGerar o termo mesmo assim?')) {
    document.getElementById('des-ci')?.scrollIntoView({ block: 'center' });
    return;
  }
  if (!_desConfirmar(dados.bens_ids.length)) return;
  if (euAssino && euNome !== ajuste('nome')) salvarAjuste('nome', euNome);

  const btn = document.getElementById('btn-des-termo');
  btn.disabled = true; btn.textContent = 'Gerando o termo...';
  try {
    if (termoRapido()) {
      ciencia.forEach(p => { p.assinatura_id = crypto.randomUUID(); });
      const patId = crypto.randomUUID();
      const bens = _des.bens.slice();
      await _termoCriarNaHora({
        action: 'criarTermoDesincorporacao', id: dados.id, tipo: 'BAIXA', bens, motivo: dados.motivo, destino: dados.destino,
        participantes: [
          ...ciencia.map(p => _trParticipante(p.assinatura_id, 'ciencia', p.nome, p)),
          ...(euAssino ? [_trParticipante(patId, 'patrimonio', euNome)] : []),
        ],
        dados: {
          desincorporacao: dados, termo: _des.textos || {}, ciencia,
          fotos: (await _desFotosTermo()).map((f, i) => ({ ...f, upload_id: `${dados.id}-f${i}` })),
          patrimonio: euAssino ? { nome: euNome, assinatura_id: patId } : null,
        },
        pessoas: [...ciencia.map(p => ({ ...p, cargo_padrao: 'Administração' })), ...(euAssino ? [{ nome: euNome, cargo_padrao: 'Patrimônio' }] : [])],
      });
      for (const d of docs) await saidaAdicionar('uploadArquivo', dados.id, {
        upload_id: d.id, tipo_doc: 'documento_baixa', bem_id: dados.id, nome_arquivo: d.nome, tipo_mime: 'application/pdf',
        base64: d.base64, subtipo: d.tipo, paginas: d.paginas, projeto_base64: d.projeto_json ? await textoParaBase64(d.projeto_json) : '',
      });
      _des.bens = [];
      fotosInit('des-fotos'); docsInit('des-docs');
      return;
    }
    const res = await chamarBackend('criarTermoDesincorporacao', {
      desincorporacao: dados,
      termo: _des.textos || {},
      fotos: (await _desFotosTermo()).map((f, i) => ({ ...f, upload_id: `${dados.id}-f${i}` })),
      ciencia,
      patrimonio: euAssino ? { nome: euNome } : null,
      base_url: new URL('termo.html', location.href).href,
    });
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
            <div style="font-size:calc(13px * var(--ft, 1))">${escHTML(d.motivo || '')}${d.destino ? ' → ' + escHTML(d.destino) : ''}</div>
            <div style="font-size:calc(12px * var(--ft, 1));opacity:.7;margin-top:2px">${itens.filter(i => i.desincorporacao_id === d.id).map(i => { const b = porId[i.bem_id]; return b ? `${escHTML(b.patrimonio)} ${escHTML(b.descricao || '')}${i.estornado_em ? ' <b style="color:#d9822b">(estornado)</b>' : ''}` : ''; }).filter(Boolean).join(' · ')}</div>
            <div style="font-size:calc(12px * var(--ft, 1));margin-top:4px">${chip(d.termo_status)}</div>
          </div>
          ${d.termo_status ? `<button class="btn-secundario" style="font-size:calc(13px * var(--ft, 1));padding:6px 12px" onclick="abrirTermo('${d.id}')">📄 Termo</button>` : d.status === 'ESTORNADA' ? ''
            : `<button class="btn-secundario" style="font-size:calc(13px * var(--ft, 1));padding:6px 12px" onclick="cienciaPedirDepois('${d.id}', true)">📝 Gerar termo</button>`}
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
    <p style="font-size:calc(14px * var(--ft, 1));margin-bottom:10px">Use só se a baixa foi feita <b>por engano</b>. O bem volta a <b>ATIVO</b> com o mesmo número.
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
    .filter(Boolean)
    .sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)))[0];
  if (!d) { mostrarToast('Esta baixa não tem termo', 'info'); return; }
  if (!d.termo_status) { cienciaPedirDepois(d.id, true); return; }
  abrirTermo(d.id);
}
