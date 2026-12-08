// patrimonio-sc — Termo de retirada: aprovação por WhatsApp e assinaturas (spec 5.7.1)
// Setor e financeiro recebem um link e dão "de acordo". Quem retira e o responsável
// pelo patrimônio assinam com o dedo aqui no app. Tudo pronto → PDF no Drive.

const _termo = { textos: null, finId: '', atual: null };

// ── PARTE DO FORMULÁRIO DE RETIRADA ─────────────────────────────

function _htmlTermoForm() {
  _termo.textos = null; _termo.finId = '';
  return `
    <h3 class="secao-titulo" style="margin-top:8px">Termo e aprovações</h3>
    <p class="texto-suave" style="font-size:13px;margin:-4px 0 12px">
      O responsável do setor e o financeiro recebem o termo no WhatsApp e dão o "de acordo".
      Você e quem retira assinam aqui no celular.</p>

    <div class="campo-grupo">
      <label class="campo-label">Responsável do setor *</label>
      <input type="text" id="tr-setor-nome" class="campo-input" placeholder="Nome">
      <input type="tel" id="tr-setor-tel" class="campo-input" style="margin-top:6px" placeholder="WhatsApp com DDD (ex.: 47 99999-9999)">
      <input type="hidden" id="tr-setor-id">
      <div id="tr-setor-info" style="font-size:12px;opacity:.6;margin-top:4px"></div>
    </div>

    <div class="campo-grupo">
      <label class="campo-label">Responsável do financeiro *</label>
      <div id="tr-fin-chips" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"></div>
      <input type="text" id="tr-fin-nome" class="campo-input" placeholder="Nome" oninput="_termo.finId='';_trMarcarFin()">
      <input type="tel" id="tr-fin-tel" class="campo-input" style="margin-top:6px" placeholder="WhatsApp com DDD">
    </div>

    <label class="aj-linha" style="margin-bottom:6px">
      <span class="aj-texto"><span>Eu assino como responsável pelo patrimônio</span></span>
      <input type="checkbox" id="tr-eu-assino" class="aj-switch" ${ajuste('termo_patrimonio') ? 'checked' : ''}
        onchange="salvarAjuste('termo_patrimonio', this.checked);document.getElementById('tr-eu-nome').style.display=this.checked?'block':'none'">
    </label>
    <input type="text" id="tr-eu-nome" class="campo-input" placeholder="Seu nome no termo" value="${escHTML(ajuste('nome') || '')}"
      style="margin-bottom:10px;${ajuste('termo_patrimonio') ? '' : 'display:none'}">

    <button class="btn-secundario w100" style="margin-bottom:16px" onclick="_trEditarTextos()">✏️ Editar o texto do termo</button>
  `;
}

async function _trPrepararFormulario() {
  const resp = ((await cacheLer('responsaveisFinanceiro')) || []).filter(r => !(r.ativo === false || String(r.ativo).toUpperCase() === 'FALSE'));
  const chips = document.getElementById('tr-fin-chips');
  if (chips) chips.innerHTML = resp.map(r =>
    `<button class="btn-chip btn-fin-tr" data-id="${escHTML(r.id)}" onclick="_trEscolherFin('${escHTML(r.id)}')">${escHTML(r.nome)}</button>`).join('');
  _termo.financeiros = resp;
}

function _trEscolherFin(id) {
  const r = (_termo.financeiros || []).find(x => x.id === id);
  if (!r) return;
  _termo.finId = id;
  document.getElementById('tr-fin-nome').value = r.nome;
  document.getElementById('tr-fin-tel').value = _trTelVisivel(r.whatsapp);
  _trMarcarFin();
}

function _trMarcarFin() {
  document.querySelectorAll('.btn-fin-tr').forEach(b => b.classList.toggle('ativo', b.dataset.id === _termo.finId));
}

// Setor do primeiro bem → responsável lembrado no cadastro do setor
async function _termoPreencherSetor() {
  if (!document.getElementById('tr-setor-nome')) return;
  if (!_termo.financeiros) _trPrepararFormulario();
  const bem = _ret.bens[0];
  if (!bem) return;
  const setores = (await cacheLer('setores')) || [];
  const s = setores.find(x => x.id === bem.setor_id);
  const idEl = document.getElementById('tr-setor-id');
  if (!s || idEl.value === s.id) return;
  idEl.value = s.id;
  document.getElementById('tr-setor-info').textContent = `Setor: ${s.nome}`;
  const nomeEl = document.getElementById('tr-setor-nome'), telEl = document.getElementById('tr-setor-tel');
  if (s.responsavel_nome) nomeEl.value = s.responsavel_nome;
  if (s.responsavel_whatsapp) telEl.value = _trTelVisivel(s.responsavel_whatsapp);
}

function _trTelVisivel(t) {
  let d = String(t || '').replace(/\D/g, '');
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  if (d.length === 11) return `${d.slice(0, 2)} ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `${d.slice(0, 2)} ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}

function _trTelCompleto(t) {
  let d = String(t || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.length <= 11) d = '55' + d;
  return d;
}

function _trTextosPadrao() {
  const motivo = document.getElementById('ret-motivo-tipo')?.value || 'manutenção';
  const det = document.getElementById('ret-motivo-det')?.value.trim();
  const m = (motivo + (det ? ': ' + det : '')).toLowerCase();
  const varios = _ret.bens.length > 1;
  return {
    abertura: `Para fins de ciência e controle patrimonial, informamos que ${varios ? 'os equipamentos abaixo identificados foram retirados' : 'o equipamento abaixo identificado foi retirado'} das dependências desta instituição para ${m}, encontrando-se temporariamente fora da instituição.`,
    encerramento: `O presente comunicado tem como objetivo registrar a saída ${varios ? 'dos equipamentos' : 'do equipamento'} e manter a instituição ciente de sua localização externa durante o período necessário para a realização dos serviços.`,
  };
}

function _trEditarTextos() {
  const t = _termo.textos || _trTextosPadrao();
  abrirModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <h3>Texto do termo</h3>
      <button onclick="fecharModal()" class="btn-icone">✕</button>
    </div>
    <p class="texto-suave" style="font-size:13px;margin-bottom:10px">A tabela dos bens, os dados da retirada e as assinaturas entram sozinhos.</p>
    <div class="campo-grupo">
      <label class="campo-label">Abertura</label>
      <textarea id="tr-txt-abertura" class="campo-input" rows="6">${escHTML(t.abertura)}</textarea>
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Encerramento</label>
      <textarea id="tr-txt-encerramento" class="campo-input" rows="4">${escHTML(t.encerramento)}</textarea>
    </div>
    <div style="display:flex;gap:8px">
      <button class="btn-secundario" style="flex:1" onclick="_termo.textos=null;fecharModal();mostrarToast('Texto padrão','info')">Voltar ao padrão</button>
      <button class="btn-primario" style="flex:1" onclick="_trSalvarTextos()">Usar este texto</button>
    </div>`);
}

function _trSalvarTextos() {
  _termo.textos = {
    abertura: document.getElementById('tr-txt-abertura').value.trim(),
    encerramento: document.getElementById('tr-txt-encerramento').value.trim(),
  };
  fecharModal();
  mostrarToast('Texto do termo alterado ✓', 'ok');
}

async function _retGerarTermo() {
  const dados = _retColetar();
  if (!dados) return;
  const val = id => document.getElementById(id)?.value.trim() || '';
  const setor = { setor_id: val('tr-setor-id'), nome: val('tr-setor-nome'), whatsapp: _trTelCompleto(val('tr-setor-tel')) };
  const fin = { id: _termo.finId, nome: val('tr-fin-nome'), whatsapp: _trTelCompleto(val('tr-fin-tel')) };
  const euAssino = document.getElementById('tr-eu-assino')?.checked;
  const euNome = val('tr-eu-nome');
  if (!setor.nome) { mostrarToast('Informe o responsável do setor', 'erro'); return; }
  if (!fin.nome) { mostrarToast('Informe o responsável do financeiro', 'erro'); return; }
  if (euAssino && !euNome) { mostrarToast('Informe seu nome para o termo', 'erro'); return; }
  if (!navigator.onLine) { mostrarToast('Sem internet: use "Registrar sem termo"', 'erro'); return; }
  if (euAssino && euNome !== ajuste('nome')) salvarAjuste('nome', euNome);

  const btn = document.getElementById('btn-ret-termo');
  btn.disabled = true; btn.textContent = 'Gerando o termo...';
  try {
    const res = await chamarBackend('criarTermoRetirada', {
      retirada: dados,
      termo: _termo.textos || {},
      setor, financeiro: fin,
      patrimonio: euAssino ? { nome: euNome } : null,
      base_url: new URL('termo.html', location.href).href,
    });
    _ret.bens = [];
    mostrarToast(`Termo ${res.codigo} criado ✓`, 'ok');
    carregarTudo().catch(() => {});
    abrirTermo(res.id);
  } catch (e) {
    mostrarToast('Erro: ' + e.message, 'erro');
    btn.disabled = false; btn.textContent = '📝 Gerar termo e enviar';
  }
}

// ── TELA DO TERMO ───────────────────────────────────────────────

async function abrirTermo(retId) {
  navegar('termo');
  const tela = document.getElementById('tela-termo');
  tela.innerHTML = `<div class="pagina-cabecalho"><button onclick="navegar('inicio')" class="btn-icone">←</button><h2>Termo</h2></div>
    <p class="texto-suave texto-centro" style="padding:40px">Carregando...</p>`;
  try {
    _termo.atual = await chamarBackend('statusTermo', { retirada_id: retId });
    _renderTermo();
  } catch (e) {
    tela.innerHTML = `<div class="pagina-cabecalho"><button onclick="navegar('inicio')" class="btn-icone">←</button><h2>Termo</h2></div>
      <p class="texto-suave texto-centro" style="padding:40px">Não foi possível abrir o termo (${escHTML(e.message)}).<br>Precisa de internet.</p>
      <button class="btn-secundario w100" onclick="abrirTermo('${escHTML(retId)}')">Tentar de novo</button>`;
  }
}

function _renderTermo() {
  const t = _termo.atual;
  const st = String(t.termo_status || '');
  const completo = st === 'COMPLETO';
  const chip = completo ? '<span class="tr-chip tr-ok">✅ Completo</span>'
    : st.startsWith('RECUSADO') ? '<span class="tr-chip tr-nao">❌ Alguém não concordou</span>'
    : '<span class="tr-chip tr-pend">⏳ Aguardando</span>';
  const qualquerLink = (t.participantes[0] || {}).link;

  document.getElementById('tela-termo').innerHTML = `
    <div class="pagina-cabecalho">
      <button onclick="navegar('inicio')" class="btn-icone">←</button>
      <h2>Termo ${escHTML(t.codigo)}</h2>
    </div>
    <div style="margin-bottom:14px">${chip}</div>
    <div style="padding:12px;border-radius:10px;background:var(--cor-fundo-alt);margin-bottom:14px;font-size:14px">
      ${t.bens.map(b => `<div><b>${escHTML(b.patrimonio)}</b> ${escHTML(b.descricao || '')}</div>`).join('')}
      <div style="opacity:.7;margin-top:6px">${escHTML(t.motivo || '')} → ${escHTML(t.destino || '')}</div>
    </div>
    ${completo && t.link_termo ? `<a class="btn-primario w100" style="display:block;text-align:center;margin-bottom:10px;text-decoration:none" href="${escHTML(t.link_termo)}" target="_blank">📄 Abrir termo assinado (PDF)</a>` : ''}
    ${qualquerLink ? `<a class="btn-secundario w100" style="display:block;text-align:center;margin-bottom:16px;text-decoration:none" href="${escHTML(qualquerLink)}" target="_blank">👁 Ver como está o termo</a>` : ''}
    ${t.participantes.map(_htmlParticipante).join('')}
    <button class="btn-secundario w100" style="margin-top:8px" onclick="abrirTermo('${escHTML(t.id)}')">🔄 Atualizar</button>
    <div style="height:20px"></div>`;
}

function _htmlParticipante(p) {
  let estado, acoes = '';
  if (p.tipo === 'aprovacao') {
    if (p.resposta === 'APROVADO') estado = `<span class="tr-ok">✅ De acordo em ${escHTML(p.assinado_em)}</span>`;
    else if (p.resposta === 'RECUSADO') estado = `<span class="tr-nao">❌ Não concorda: ${escHTML(p.observacao || '')}</span>`;
    else if (p.expirado) estado = `<span class="tr-nao">⏰ O link venceu</span>`;
    else estado = `<span class="tr-pend">⏳ Aguardando o de acordo</span>`;
    if (p.resposta !== 'APROVADO') {
      if (p.resposta === 'RECUSADO' || p.expirado) {
        acoes = `<button class="btn-secundario" style="flex:1" onclick="_trNovoLink('${p.id}')">🔄 Gerar novo link</button>`;
      } else {
        acoes = `<button class="btn-primario btn-whats" style="flex:1" onclick="_trWhatsApp('${p.id}')">📲 Enviar no WhatsApp</button>
          <button class="btn-secundario" style="flex:0 0 auto" onclick="_trCompartilhar('${p.id}')" title="Outro app">🔗</button>`;
      }
    }
  } else {
    if (p.feito) estado = `<span class="tr-ok">✍️ Assinado em ${escHTML(p.assinado_em)}</span>`;
    else {
      estado = `<span class="tr-pend">⏳ Falta assinar</span>`;
      acoes = `<button class="btn-primario" style="flex:1" onclick="_trAssinar('${p.id}')">✍️ Assinar agora</button>`;
    }
  }
  const tel = p.telefone ? ` · ${escHTML(_trTelVisivel(p.telefone))}` : '';
  return `<div class="tr-pessoa">
    <div class="tr-papel">${escHTML(p.rotulo)}</div>
    <div style="font-weight:600">${escHTML(p.nome)}<span style="font-weight:400;opacity:.6">${tel}</span></div>
    <div style="font-size:13px;margin-top:2px">${estado}</div>
    ${acoes ? `<div style="display:flex;gap:8px;margin-top:10px">${acoes}</div>` : ''}
  </div>`;
}

function _trMensagem(p) {
  const t = _termo.atual;
  const bens = t.bens.map(b => `${b.descricao || 'Bem'} (patrimônio ${b.patrimonio})`).join(', ');
  const primeiro = String(p.nome || '').split(' ')[0];
  return `Olá, ${primeiro}! Segue o termo de retirada ${t.codigo}:\n` +
    `${bens}\nMotivo: ${t.motivo}\nDestino: ${t.destino}\n\n` +
    `Por favor, confira e responda se está de acordo com o envio:\n${p.link}`;
}

async function _trWhatsApp(id) {
  const p = _termo.atual.participantes.find(x => x.id === id);
  let tel = p.telefone;
  if (!tel) {
    tel = _trTelCompleto(prompt(`WhatsApp de ${p.nome} (com DDD):`) || '');
    if (!tel) return;
    try { await chamarBackend('novoLinkTermo', { assinatura_id: id, telefone: tel }); p.telefone = tel; } catch (e) {}
  }
  window.open(`https://wa.me/${tel}?text=${encodeURIComponent(_trMensagem(p))}`, '_blank');
}

async function _trCompartilhar(id) {
  const p = _termo.atual.participantes.find(x => x.id === id);
  const texto = _trMensagem(p);
  if (navigator.share) { try { await navigator.share({ text: texto }); } catch (e) {} return; }
  try { await navigator.clipboard.writeText(texto); mostrarToast('Mensagem copiada ✓', 'ok'); }
  catch (e) { prompt('Copie a mensagem:', texto); }
}

async function _trNovoLink(id) {
  try {
    await chamarBackend('novoLinkTermo', { assinatura_id: id });
    mostrarToast('Novo link pronto: envie de novo', 'ok');
    abrirTermo(_termo.atual.id);
  } catch (e) { mostrarToast('Erro: ' + e.message, 'erro'); }
}

// ── ASSINATURA COM O DEDO ───────────────────────────────────────

function _trAssinar(id) {
  const p = _termo.atual.participantes.find(x => x.id === id);
  const div = document.createElement('div');
  div.id = 'tr-assinatura';
  div.innerHTML = `
    <div class="tr-ass-topo">
      <b>${escHTML(p.rotulo)}</b>
      ${p.papel === 'retirante' ? `<input id="tr-ass-doc" class="campo-input" placeholder="Documento (RG, CPF, crachá)" value="${escHTML(p.documento || '')}">` : ''}
    </div>
    <div class="tr-ass-area"><canvas id="tr-ass-canvas"></canvas>
      <div class="tr-ass-linha"></div><div class="tr-ass-nome">${escHTML(p.nome)}</div>
      <div class="tr-ass-dica">Assine com o dedo acima da linha</div></div>
    <div class="tr-ass-botoes">
      <button class="btn-secundario" onclick="document.getElementById('tr-assinatura').remove()">Cancelar</button>
      <button class="btn-secundario" onclick="_trLimparAss()">Limpar</button>
      <button class="btn-primario" id="tr-ass-ok" onclick="_trUsarAss('${p.id}')">Usar assinatura</button>
    </div>`;
  document.body.appendChild(div);

  const cv = document.getElementById('tr-ass-canvas');
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  cv.width = r.width * dpr; cv.height = r.height * dpr;
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0b1f5c';
  let desenhando = false, ultimo = null;
  _termo.assVazia = true;
  const pt = e => { const b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  cv.onpointerdown = e => { desenhando = true; ultimo = pt(e); cv.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.arc(ultimo.x, ultimo.y, 1.2, 0, 7); ctx.fillStyle = ctx.strokeStyle; ctx.fill(); _termo.assVazia = false; };
  cv.onpointermove = e => {
    if (!desenhando) return;
    const p2 = pt(e);
    ctx.beginPath(); ctx.moveTo(ultimo.x, ultimo.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    ultimo = p2;
  };
  cv.onpointerup = cv.onpointercancel = () => { desenhando = false; };
}

function _trLimparAss() {
  const cv = document.getElementById('tr-ass-canvas');
  cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
  _termo.assVazia = true;
}

// Recorta só o traço, para a assinatura ficar do tamanho certo no PDF
function _trRecortarAss(cv) {
  const ctx = cv.getContext('2d');
  const { data, width, height } = ctx.getImageData(0, 0, cv.width, cv.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x += 2) {
    if (data[(y * width + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return null;
  const m = 12;
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(width, x1 + m); y1 = Math.min(height, y1 + m);
  const escala = Math.min(1, 600 / (x1 - x0), 220 / (y1 - y0));
  const out = document.createElement('canvas');
  out.width = Math.round((x1 - x0) * escala); out.height = Math.round((y1 - y0) * escala);
  out.getContext('2d').drawImage(cv, x0, y0, x1 - x0, y1 - y0, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

async function _trUsarAss(id) {
  if (_termo.assVazia) { mostrarToast('Faça a assinatura primeiro', 'erro'); return; }
  const imagem = _trRecortarAss(document.getElementById('tr-ass-canvas'));
  if (!imagem) { mostrarToast('Faça a assinatura primeiro', 'erro'); return; }
  const docEl = document.getElementById('tr-ass-doc');
  const btn = document.getElementById('tr-ass-ok');
  btn.disabled = true; btn.textContent = 'Salvando...';
  try {
    const res = await chamarBackend('assinarTermo', { assinatura_id: id, imagem, documento: docEl ? docEl.value.trim() : undefined });
    document.getElementById('tr-assinatura').remove();
    mostrarToast(res.termo_status === 'COMPLETO' ? 'Termo completo! PDF salvo no Drive ✓' : 'Assinatura salva ✓', 'ok');
    abrirTermo(_termo.atual.id);
  } catch (e) {
    mostrarToast('Erro: ' + e.message, 'erro');
    btn.disabled = false; btn.textContent = 'Usar assinatura';
  }
}

// ── TERMO A PARTIR DE UM BEM FORA DO HOSPITAL ───────────────────

async function termoDoBem(bemId) {
  const itens = (await cacheLer('retiradaItens')) || [];
  const rets = (await cacheLer('retiradas')) || [];
  const daBem = itens.filter(i => i.bem_id === bemId)
    .map(i => rets.find(r => r.id === i.retirada_id)).filter(Boolean)
    .sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)));
  const ret = daBem.find(r => r.termo_status) ;
  if (!ret) { mostrarToast('Esta retirada não tem termo', 'info'); return; }
  abrirTermo(ret.id);
}
