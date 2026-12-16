// patrimonio-sc — Termo de retirada: aprovação por WhatsApp e assinaturas (spec 5.7.1)
// Setor e financeiro recebem um link e dão "de acordo". Quem retira e o responsável
// pelo patrimônio assinam com o dedo aqui no app. Tudo pronto → PDF no Drive.

const _termo = { textos: null, finId: '', atual: null };

// ── PARTE DO FORMULÁRIO DE RETIRADA ─────────────────────────────

function _htmlTermoForm() {
  _termo.textos = null; _termo.finId = '';
  return htmlTermoPadrao('tr', '_trEditarTextos()', '<b>Assina</b> aqui no celular: quem retira (e o responsável pelo patrimônio, se ligado).');
}

// Cartão "Termo" igual na retirada e na desincorporação (pre = prefixo dos campos: tr ou des)
function htmlTermoPadrao(pre, editarTextos, dica) {
  return `
    ${dica ? `<p class="form-dica" style="margin:0 0 12px">${dica}</p>` : ''}
    ${cienciaHTML(pre + '-ci')}

    <label class="aj-linha" style="margin-bottom:6px">
      <span class="aj-texto"><span>Responsável pelo patrimônio assina</span></span>
      <input type="checkbox" id="${pre}-eu-assino" class="aj-switch" ${ajuste('termo_patrimonio') ? 'checked' : ''}
        onchange="salvarAjuste('termo_patrimonio', this.checked);document.getElementById('${pre}-eu-grupo').style.display=this.checked?'block':'none'">
    </label>
    <div class="campo-grupo" id="${pre}-eu-grupo" style="${ajuste('termo_patrimonio') ? '' : 'display:none'}">
      <input type="text" id="${pre}-eu-nome" class="campo-input" placeholder="Nome do responsável pelo patrimônio" autocomplete="off"
        value="${escHTML(ajuste('nome') || '')}" oninput="pessoaDigitou('${pre}-eu')" onfocus="pessoaBuscar('${pre}-eu')">
      <input type="hidden" id="${pre}-eu-pid">
      <div id="${pre}-eu-lista" class="lista-sugestoes"></div>
    </div>

    <button class="btn-secundario w100" onclick="${editarTextos}">${ic('lapis')} Editar o texto do termo</button>
  `;
}

// ── CIÊNCIA (opcional): pessoas que recebem o termo no WhatsApp e tocam em "De acordo" ──
// Começa vazio; o ＋ adiciona quantas pessoas forem necessárias (vale para retirada e desincorporação).
const _ciN = {};
function cienciaHTML(id, naJanela = false) {
  _ciN[id] = 0;
  return `<div class="campo-grupo">
    <label class="campo-label">Ciência <span style="font-weight:400;opacity:.6">(opcional)</span></label>
    <p class="texto-suave" style="font-size:calc(12px * var(--ft, 1));margin:0 0 8px">Quem precisa ficar ciente recebe o termo no WhatsApp e toca em "De acordo". Pode ir sem ninguém e adicionar depois.</p>
    <div id="${id}"></div>
    <button type="button" class="${naJanela ? 'btn-secundario' : 'btn-primario'} w100" onclick="cienciaAdd('${id}')">${ic('mais')} ${naJanela ? 'Mais uma pessoa' : 'Adicionar pessoa'}</button>
  </div>`;
}

function cienciaAdd(id, p = {}, focar = true) {
  const pre = `${id}${_ciN[id] = (_ciN[id] || 0) + 1}`;
  const div = document.createElement('div');
  div.className = 'ciencia-item';
  div.dataset.pre = pre;
  div.style.cssText = 'padding:10px;border:1px solid var(--cor-borda);border-radius:10px;margin-bottom:8px';
  div.innerHTML = `
    <div style="display:flex;gap:8px;align-items:center">
      <input type="text" id="${pre}-nome" class="campo-input" style="flex:1" placeholder="Nome (digite para buscar no cadastro)" autocomplete="off"
        value="${escHTML(p.nome || '')}" oninput="pessoaDigitou('${pre}')" onfocus="pessoaBuscar('${pre}')" onblur="pessoaCompletar('${pre}')">
      <button type="button" onclick="this.closest('.ciencia-item').remove()" class="btn-icone" title="Tirar" style="color:#d9483b">✕</button>
    </div>
    <input type="hidden" id="${pre}-pid" value="${escHTML(p.pessoa_id || '')}">
    <div id="${pre}-lista" class="lista-sugestoes"></div>
    <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
      <input type="text" id="${pre}-cargo" class="campo-input" placeholder="Cargo" value="${escHTML(p.cargo || '')}">
      <input type="tel" id="${pre}-tel" class="campo-input" placeholder="WhatsApp com DDD"
        value="${escHTML(p.whatsapp ? _trTelVisivel(p.whatsapp) : '')}">
    </div>`;
  document.getElementById(id).appendChild(div);
  if (!p.nome && focar) document.getElementById(`${pre}-nome`)?.focus();
}

function cienciaColetar(id) {
  return [...document.querySelectorAll(`#${id} .ciencia-item`)].map(el => {
    const pre = el.dataset.pre, v = k => document.getElementById(`${pre}-${k}`)?.value.trim() || '';
    return { nome: v('nome'), cargo: v('cargo'), whatsapp: _trTelCompleto(v('tel')), pessoa_id: v('pid') };
  }).filter(p => p.nome);
}

async function _trPrepararFormulario() {
  _termo.financeiros = ((await cacheLer('responsaveisFinanceiro')) || []).filter(r => !(r.ativo === false || String(r.ativo).toUpperCase() === 'FALSE'));
}

// ── PESSOAS: busca enquanto digita (nome, cargo, WhatsApp, documento) ──
// Campos de um prefixo: <prefixo>-nome, -lista, -pid e, se houver, -tel e -doc

const _pesLista = {};
const _ativoCad = x => !(x.ativo === false || String(x.ativo).toUpperCase() === 'FALSE');

async function pessoasTodas() {
  const onde = await cadVinculos();
  const ps = ((await cacheLer('pessoas')) || []).filter(_ativoCad).map(p => ({ ...p, _onde: onde.nome(p.empresa_id) }));
  const fins = ((await cacheLer('responsaveisFinanceiro')) || []).filter(_ativoCad);
  for (const r of fins) {
    const p = ps.find(x => normalizar(x.nome) === normalizar(r.nome));
    if (p) { p._finId = r.id; if (!p.whatsapp) p.whatsapp = r.whatsapp; }
    else ps.push({ id: '', nome: r.nome, cargo: r.cargo || 'Financeiro', whatsapp: r.whatsapp, _finId: r.id });
  }
  return ps;
}

function pessoaDigitou(prefixo) {
  const pid = document.getElementById(prefixo + '-pid');
  if (pid) pid.value = '';
  pessoaBuscar(prefixo);
}

async function pessoaBuscar(prefixo) {
  const box = document.getElementById(prefixo + '-lista');
  const inp = document.getElementById(prefixo + '-nome');
  if (!box || !inp) return;
  const t = normalizar(inp.value.trim());
  const palavras = t.split(/\s+/).filter(Boolean);
  // Quem retira: primeiro as pessoas da transportadora ou empresa escolhida. Nos outros campos: as do hospital.
  const val = id => document.getElementById(id)?.value || '';
  const pref = prefixo === 'doa-resp' ? [val('doa-empresa-id')].filter(Boolean) : prefixo === 'ret-retirou' ? [val('ret-transp-id'), val('ret-empresa-id')].filter(Boolean) : [VINC_HOSPITAL];
  const peso = p => { const k = pref.indexOf(p.empresa_id); return k < 0 ? 9 : k; };
  const res = (await pessoasTodas())
    .filter(p => palavras.every(w => normalizar(`${p.nome} ${p.cargo || ''} ${p._onde || ''}`).includes(w)))
    .sort((a, b) => peso(a) - peso(b) || (normalizar(a.nome).startsWith(t) ? 0 : 1) - (normalizar(b.nome).startsWith(t) ? 0 : 1) ||
      normalizar(a.nome).localeCompare(normalizar(b.nome)))
    .slice(0, 20);
  _pesLista[prefixo] = res;
  const exato = res.some(p => normalizar(p.nome) === t);
  let html = res.map((p, i) => `<div class="sugestao-item" onpointerdown="event.preventDefault()" onclick="_pessoaEscolher('${prefixo}',${i})">
      <b>${escHTML(p.nome)}</b>${p.cargo ? ` <span style="opacity:.6">· ${escHTML(p.cargo)}</span>` : ''}${p._onde ? ` <span style="opacity:.6">· ${escHTML(p._onde)}</span>` : ''}
      ${p.whatsapp ? `<div style="font-size:calc(12px * var(--ft, 1));opacity:.6">📱 ${escHTML(_trTelVisivel(p.whatsapp))}</div>` : ''}</div>`).join('');
  if (t && !exato) html += `<div class="sugestao-item" style="opacity:.7;cursor:default">＋ "${escHTML(inp.value.trim())}" é nova: fica cadastrada ao gerar o termo</div>`;
  if (!html) html = `<div class="sugestao-item" style="opacity:.6;cursor:default">Nenhuma pessoa cadastrada ainda. Digite o nome.</div>`;
  box.innerHTML = html;
}

function _pessoaEscolher(prefixo, i) {
  const p = (_pesLista[prefixo] || [])[i];
  if (!p) return;
  const el = suf => document.getElementById(`${prefixo}-${suf}`);
  el('nome').value = p.nome;
  if (el('pid')) el('pid').value = p.id || '';
  if (el('tel') && p.whatsapp) el('tel').value = _trTelVisivel(p.whatsapp);
  if (el('doc') && p.documento) el('doc').value = p.documento;
  if (el('cargo') && p.cargo) el('cargo').value = p.cargo;
  if (prefixo === 'tr-fin') _termo.finId = p._finId || '';
  el('lista').innerHTML = '';
}

// Saiu do campo do nome: se digitou o nome inteiro de alguém já cadastrado, puxa cargo e WhatsApp
async function pessoaCompletar(prefixo) {
  const el = suf => document.getElementById(`${prefixo}-${suf}`);
  const t = normalizar((el('nome')?.value || '').trim());
  if (t && !el('pid')?.value) {
    const iguais = (await pessoasTodas()).filter(p => normalizar(p.nome) === t);
    if (iguais.length === 1 && el('nome') && normalizar(el('nome').value.trim()) === t) {
      const p = iguais[0];
      if (el('pid')) el('pid').value = p.id || '';
      if (el('tel') && !el('tel').value && p.whatsapp) el('tel').value = _trTelVisivel(p.whatsapp);
      if (el('cargo') && !el('cargo').value && p.cargo) el('cargo').value = p.cargo;
    }
  }
  if (el('lista') && document.activeElement !== el('nome')) el('lista').innerHTML = '';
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
    ${cabModal('Texto do termo', 'lapis', 'laranja', 'Retirada')}
    <p class="form-intro" style="margin-top:0">A tabela dos bens, os dados da retirada e as assinaturas entram sozinhos.</p>
    <div class="campo-grupo">
      <label class="campo-label">Abertura</label>
      <textarea id="tr-txt-abertura" class="campo-input" rows="6">${escHTML(t.abertura)}</textarea>
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Encerramento</label>
      <textarea id="tr-txt-encerramento" class="campo-input" rows="4">${escHTML(t.encerramento)}</textarea>
    </div>
    <div class="modal-botoes">
      <button class="btn-secundario" style="flex:1" onclick="_termo.textos=null;fecharModal();mostrarToast('Texto padrão','info')">Voltar ao padrão</button>
      <button class="btn-primario btn-retirar" style="flex:1" onclick="_trSalvarTextos()">Usar este texto</button>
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
  const ciencia = cienciaColetar('tr-ci');
  const euAssino = document.getElementById('tr-eu-assino')?.checked;
  const euNome = val('tr-eu-nome');
  if (euAssino && !euNome) { mostrarToast('Informe seu nome para o termo', 'erro'); return; }
  if (!navigator.onLine) { mostrarToast('Sem internet: use "Registrar sem termo"', 'erro'); return; }
  if (euAssino && euNome !== ajuste('nome')) salvarAjuste('nome', euNome);

  if (await bemComPendencia(_ret.bens.map(b => b.id))) { mostrarToast('Este bem tem envio pendente: envie as Pendências antes de gerar o termo', 'erro'); return; }
  if (termoRapido()) {
    const uid = () => crypto.randomUUID();
    ciencia.forEach(p => { p.assinatura_id = uid(); });
    const retId = uid(), patId = uid();
    const bens = _ret.bens.slice();
    document.getElementById('btn-ret-termo').disabled = true;
    try { await _termoCriarNaHora({
      action: 'criarTermoRetirada', id: dados.id, tipo: 'RETIRADA', bens, motivo: dados.motivo, destino: dados.destino_empresa_nome || '',
      participantes: [
        ...ciencia.map(p => _trParticipante(p.assinatura_id, 'ciencia', p.nome, p)),
        _trParticipante(retId, 'retirante', dados.retirado_por_nome, { documento: dados.retirado_por_documento }),
        ...(euAssino ? [_trParticipante(patId, 'patrimonio', euNome)] : []),
      ],
      dados: {
        retirada: dados, termo: _termo.textos || {}, ciencia, retirante_assinatura_id: retId,
        patrimonio: euAssino ? { nome: euNome, assinatura_id: patId } : null,
      },
      pessoas: [
        { nome: dados.retirado_por_nome, documento: dados.retirado_por_documento, whatsapp: dados.retirado_por_whatsapp, pessoa_id: dados.retirado_por_pessoa_id },
        ...(euAssino ? [{ nome: euNome, cargo_padrao: 'Patrimônio' }] : []), ...ciencia,
      ],
    }); } catch (e) {
      mostrarToast('Erro: ' + e.message, 'erro');
      const b = document.getElementById('btn-ret-termo'); if (b) b.disabled = false;
      return;
    }
    await _retEnfileirarFotos(dados.id);
    _ret.bens = [];
    return;
  }

  const btn = document.getElementById('btn-ret-termo');
  btn.disabled = true; btn.textContent = 'Gerando o termo...';
  try {
    const res = await chamarBackend('criarTermoRetirada', {
      retirada: dados,
      termo: _termo.textos || {},
      ciencia,
      patrimonio: euAssino ? { nome: euNome } : null,
      base_url: new URL('termo.html', location.href).href,
    });
    await _retEnfileirarFotos(res.id || dados.id);
    _ret.bens = [];
    mostrarToast(`Termo ${res.codigo} criado ✓`, 'ok');
    carregarTudo().catch(() => {});
    abrirTermo(res.id);
  } catch (e) {
    mostrarToast('Erro: ' + e.message, 'erro');
    btn.disabled = false; btn.textContent = '📝 Gerar termo e enviar';
  }
}

// ── PEDIR CIÊNCIA DEPOIS ────────────────────────────────────────
// Termo que já existe: mais alguém precisa ficar ciente. Registro sem termo: cria o termo agora.
// O registro de retirada/desincorporação não muda.
const _ciDepois = { id: '', novo: false, ids: {} };
function cienciaPedirDepois(id, novo) {
  if (!_servidorTem('2026-12-10f')) { mostrarToast('Para pedir a ciência agora, atualize o Codigo.gs e toque em Sincronizar', 'erro'); return; }
  _ciDepois.id = id; _ciDepois.novo = !!novo;
  _ciDepois.ids = { retirante: crypto.randomUUID(), patrimonio: crypto.randomUUID() };
  abrirModal(`
    ${cabModal(novo ? 'Gerar termo' : 'Adicionar pessoa', 'termo', 'verde', novo ? 'Escolha quem deve ficar ciente' : 'Quem mais deve ficar ciente?')}
    ${cienciaHTML('tm-ci', true)}
    ${novo ? `<label class="aj-linha" style="margin-bottom:6px">
      <span class="aj-texto"><span>Responsável pelo patrimônio assina</span></span>
      <input type="checkbox" id="tm-eu-assino" class="aj-switch" ${ajuste('termo_patrimonio') ? 'checked' : ''}>
    </label>
    <div class="campo-grupo"><input type="text" id="tm-eu-nome" class="campo-input" placeholder="Nome do responsável pelo patrimônio" autocomplete="off"
      value="${escHTML(ajuste('nome') || '')}"></div>` : ''}
    <div class="modal-botoes">
      <button class="btn-secundario" style="flex:1" onclick="fecharModal()">Cancelar</button>
      <button id="tm-ok" class="btn-primario" style="flex:1" onclick="_cienciaDepoisSalvar()">${novo ? 'Gerar termo' : 'Adicionar'}</button>
    </div>`);
  cienciaAdd('tm-ci', {}, false);
}

async function _cienciaDepoisSalvar() {
  const ciencia = cienciaColetar('tm-ci');
  if (!ciencia.length) { mostrarToast('Escolha quem deve ter ciência', 'erro'); return; }
  const euNome = document.getElementById('tm-eu-assino')?.checked ? document.getElementById('tm-eu-nome').value.trim() : '';
  if (document.getElementById('tm-eu-assino')?.checked && !euNome) { mostrarToast('Informe o nome do responsável pelo patrimônio', 'erro'); return; }
  if (_ciDepois.novo && !navigator.onLine) { mostrarToast('Precisa de internet para gerar o termo', 'erro'); return; }
  const id = _ciDepois.id, btn = document.getElementById('tm-ok');
  if (btn.disabled) return;
  // o mesmo id se tocar de novo depois de uma queda: a pessoa não entra duas vezes
  ciencia.forEach(p => { const k = 'c:' + normalizar(p.nome); p.assinatura_id = _ciDepois.ids[k] = _ciDepois.ids[k] || crypto.randomUUID(); });
  btn.disabled = true; btn.textContent = 'Enviando...';
  // Termo que já existe (mesmo ainda subindo): a pessoa entra na tela na hora e vai para a planilha por trás
  if (!_ciDepois.novo) {
    try {
      await saidaAdicionar('pedirCiencia', id, { termo_id: id, ciencia, base_url: new URL('termo.html', location.href).href });
      await saidaAdicionar('lembrarPessoas', id, { termo_id: id, pessoas: ciencia.map(p => ({ ...p, cargo_padrao: 'Administração' })) });
      fecharModal();
      mostrarToast('Pessoa adicionada ✓', 'ok');
      await _termoRedesenhar(id);
    } catch (e) {
      mostrarToast('Erro: ' + e.message, 'erro');
      btn.disabled = false; btn.textContent = 'Tentar de novo';
    }
    return;
  }
  try {
    const t = await chamarBackend('pedirCiencia', { termo_id: id, ciencia, retirante_assinatura_id: _ciDepois.ids.retirante,
      patrimonio: euNome ? { nome: euNome, assinatura_id: _ciDepois.ids.patrimonio } : null, base_url: new URL('termo.html', location.href).href });
    await cacheSalvar('termo:' + id, t);
    _trGuardarStatusLocal(t).catch(() => {});
    saidaAdicionar('lembrarPessoas', id, { termo_id: id, pessoas: [...ciencia.map(p => ({ ...p, cargo_padrao: 'Administração' })), ...(euNome ? [{ nome: euNome, cargo_padrao: 'Patrimônio' }] : [])] });
    fecharModal();
    mostrarToast('Agora toque em "Enviar no WhatsApp" ✓', 'ok');
    abrirTermo(id);
  } catch (e) {
    mostrarToast('Erro: ' + e.message, 'erro');
    btn.disabled = false; btn.textContent = 'Tentar de novo';
  }
}

// ── TELA DO TERMO ───────────────────────────────────────────────

const _TR_NOME = { RETIRADA: 'Termo de retirada', BAIXA: 'Termo de desincorporação', DOACAO: 'Termo de doação' };
const _TR_SUB = { RETIRADA: 'Retirada', BAIXA: 'Desincorporação', DOACAO: 'Doação recebida' };
const _TR_ROTULO = { doador: 'RESPONSÁVEL PELA DOAÇÃO', ciencia: 'CIÊNCIA DA ADMINISTRAÇÃO', retirante: 'RESPONSÁVEL PELA RETIRADA', patrimonio: 'RESPONSÁVEL PELO PATRIMÔNIO' };
function _trParticipante(id, papel, nome, p = {}) {
  return { id, papel, nome, rotulo: papel === 'ciencia' && p.cargo ? p.cargo.toUpperCase() : _TR_ROTULO[papel],
    tipo: papel === 'ciencia' ? 'aprovacao' : 'assinatura', remoto: papel === 'doador', documento: p.documento || '', telefone: p.whatsapp || '',
    link: new URL('termo.html', location.href).href + '?t=' + id, resposta: '', feito: false, assinado_em: '' };
}

// Guarda o termo no celular, abre a tela na hora (já dá para assinar) e manda para a planilha por trás
async function _termoCriarNaHora({ action, id, tipo, bens, motivo, destino, participantes, dados, pessoas, extra = {} }) {
  await cacheSalvar('termo:' + id, { id, tipo, codigo: '', motivo, destino, termo_status: 'AGUARDANDO', link_termo: '', participantes,
    bens: bens.map(b => ({ patrimonio: numOuSem(b.patrimonio), descricao: b.descricao })) });
  await saidaAdicionar(action, id, { ...dados, rapido: true, base_url: new URL('termo.html', location.href).href }, extra);
  await saidaAdicionar('lembrarPessoas', id, { pessoas, termo_id: id });
  // o bem já aparece incorporado/fora/baixado nas listas (a sincronização confirma depois)
  const ids = new Set(bens.map(b => b.id));
  const todos = (await cacheLer('bens')) || [];
  if (tipo === 'DOACAO') todos.push(...bens.filter(b => !todos.some(x => x.id === b.id)));
  else todos.forEach(b => { if (ids.has(b.id)) b.status = tipo === 'BAIXA' ? 'BAIXADO' : 'FORA DO HOSPITAL'; });
  await cacheSalvar('bens', todos);
  carregarCacheBusca().then(_atualizarContadoresTela).catch(() => {});
  mostrarToast('Termo pronto ✓', 'ok');
  abrirTermo(id);
}

function _termoMarcarAssinado(t, assinaturaId, quando) {
  const p = t.participantes.find(x => x.id === assinaturaId);
  if (p && !p.feito) { p.feito = true; p.resposta = 'ASSINADO'; p.assinado_em = quando || new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); }
}

// Soma ao termo o que ainda está na caixa de saída
async function _termoComPendencias(t) {
  const ops = (await saidaListar()).filter(o => o.termo === t.id);
  const r = JSON.parse(JSON.stringify(t));
  const erro = ops.find(o => o.erro);
  r._erro = erro ? erro.erro : '';
  r._criando = ops.some(o => o.action.startsWith('criarTermo'));
  r._enviando = !erro && ops.some(o => !_SAIDA_SILENCIOSA.includes(o.action));
  for (const o of ops) if (o.action === 'pedirCiencia' && !o.erro) {
    const novas = o.dados.ciencia.filter(p => !r.participantes.some(x => x.id === p.assinatura_id))
      .map(p => _trParticipante(p.assinatura_id, 'ciencia', p.nome, p));
    if (!novas.length) continue;
    const pos = r.participantes.findIndex(p => p.tipo === 'assinatura');
    r.participantes.splice(pos < 0 ? r.participantes.length : pos, 0, ...novas);
    if (r.termo_status === 'COMPLETO') r.termo_status = 'AGUARDANDO';
  }
  ops.filter(o => o.action === 'assinarTermo' && !o.erro).forEach(o => _termoMarcarAssinado(r, o.dados.assinatura_id));
  return r;
}

const _termoNaTela = id => _termo.abertoId === id && _telaAtual() === 'termo';

async function _termoRedesenhar(id) {
  if (!_termoNaTela(id)) return;
  const t = await cacheLer('termo:' + id);
  if (!t) return;
  const r = await _termoComPendencias(t);
  if (!_termoNaTela(id)) return;
  _termo.atual = r;
  _renderTermo();
}

// Busca a situação na planilha sem travar a tela
async function _termoAtualizar(id) {
  if ((await saidaListar()).some(o => o.termo === id && o.action.startsWith('criarTermo'))) return; // ainda não existe lá
  const t = await chamarBackend('statusTermo', { retirada_id: id }).catch(e => { if (e.definitivo) throw e; return chamarBackend('statusTermo', { retirada_id: id }, { tempo: 30000 }); });
  await cacheSalvar('termo:' + id, t);
  _trGuardarStatusLocal(t).catch(() => {});
  await _termoRedesenhar(id);
}

// Com o termo aberto e gente por responder, o "de acordo" aparece sozinho
setInterval(() => {
  const t = _termo.atual;
  if (!t || !navigator.onLine || document.visibilityState !== 'visible' || !_termoNaTela(t.id) || _termo.ocupado) return;
  if (!t.participantes.some(p => (p.tipo === 'aprovacao' || p.remoto) && !p.resposta && !p.expirado)) return;
  _termo.ocupado = true;
  _termoAtualizar(t.id).catch(() => {}).finally(() => { _termo.ocupado = false; });
}, 6000);

// Termo nunca aberto neste celular: mostra já o que veio na sincronização
async function _termoResumoLocal(id) {
  for (const [chave, itens, campo, tipo] of [['retiradas', 'retiradaItens', 'retirada_id', 'RETIRADA'], ['desincorporacoes', 'desincorporacaoItens', 'desincorporacao_id', 'BAIXA'], ['doacoes', 'doacaoItens', 'doacao_id', 'DOACAO']]) {
    const d = ((await cacheLer(chave)) || []).find(x => x.id === id);
    if (!d) continue;
    const bens = (await cacheLer('bens')) || [];
    const emp = tipo === 'RETIRADA' ? ((await cacheLer('empresas')) || []).find(e => e.id === d.destino_empresa_id) : null;
    return { id, tipo, codigo: d.codigo, motivo: tipo === 'DOACAO' ? 'Doação de ' + (d.empresa_nome || '') : d.motivo, destino: emp ? emp.nome : d.destino || '', termo_status: d.termo_status, link_termo: d.link_termo,
      bens: ((await cacheLer(itens)) || []).filter(i => i[campo] === id).map(i => bens.find(b => b.id === i.bem_id)).filter(Boolean),
      participantes: [], _parcial: true };
  }
  return null;
}

// Ao abrir Retiradas, busca antes os termos em andamento: tocar em "Termo" abre na hora
let _termoAdiantando = false;
async function termosAdiantar() {
  if (_termoAdiantando || !navigator.onLine) return;
  _termoAdiantando = true;
  try {
    const fora = new Set(((await cacheLer('bens')) || []).filter(b => b.status === 'FORA DO HOSPITAL').map(b => b.id));
    const ids = new Set(((await cacheLer('retiradaItens')) || []).filter(i => fora.has(i.bem_id) && !i.retornou_em).map(i => i.retirada_id));
    const abertos = ((await cacheLer('retiradas')) || []).filter(r => ids.has(r.id) && r.termo_status);
    let n = 0;
    for (const r of abertos) {
      if (n >= 4 || (await cacheLer('termo:' + r.id))) continue;
      n++;
      await _termoAtualizar(r.id);
    }
  } catch (e) { /* abre do jeito normal */ }
  finally { _termoAdiantando = false; }
}

async function abrirTermo(retId) {
  _termo.abertoId = retId;
  navegar('termo');
  const tela = document.getElementById('tela-termo');
  // o que o celular já sabe aparece na hora; a planilha atualiza em seguida
  const local = await cacheLer('termo:' + retId);
  const resumo = local ? null : await _termoResumoLocal(retId);
  if (local) await _termoRedesenhar(retId);
  else if (resumo) { _termo.atual = resumo; _renderTermo(); }
  else tela.innerHTML = `${cabForm("voltarTela('inicio')", 'Termo')}
    <p class="texto-suave texto-centro" style="padding:40px">Carregando...</p>`;
  try {
    await _termoAtualizar(retId);
  } catch (e) {
    if (local || !_termoNaTela(retId)) return;
    tela.innerHTML = `${cabForm("voltarTela('inicio')", 'Termo')}
      <p class="texto-suave texto-centro" style="padding:40px">Não foi possível abrir o termo (${escHTML(e.message)}).<br>Precisa de internet.</p>
      <button class="btn-secundario w100" onclick="abrirTermo('${escHTML(retId)}')">${ic('sincronizar')} Tentar de novo</button>`;
  }
}

function _renderTermo() {
  const t = _termo.atual;
  const st = String(t.termo_status || '');
  const completo = st === 'COMPLETO';
  const chip = st.startsWith('CANCELADO') ? `<span class="tr-chip tr-nao">${ic('proibido')} Cancelado (desincorporação estornada)</span>`
    : completo ? `<span class="tr-chip tr-ok">${ic('check')} Completo</span>`
    : st.startsWith('RECUSADO') ? `<span class="tr-chip tr-nao">${ic('erro')} Alguém não concordou</span>`
    : `<span class="tr-chip tr-pend">${ic('ampulheta')} Aguardando</span>`;
  const qualquerLink = (t.participantes[0] || {}).link;

  document.getElementById('tela-termo').innerHTML = `
    ${cabForm("voltarTela('inicio')", 'Termo ' + (escHTML(t.codigo) || 'novo'), _TR_SUB[t.tipo] || 'Retirada')}
    <div style="margin-bottom:14px">${chip}${t._enviando ? ` <span class="texto-suave" style="font-size:calc(13px * var(--ft, 1))">${ic('nuvem')} Guardado · enviando para a planilha</span>` : ''}</div>
    ${t._erro ? formCard('Não foi aceito pela planilha', 'alerta', 'vermelho', `<p style="margin:0 0 10px">${escHTML(t._erro)}</p>
      ${t._criando && t.tipo === 'DOACAO' ? `<button class="btn-primario w100" style="margin-bottom:8px" onclick="doacaoCorrigir('${t.id}')">${ic('lapis')} Corrigir a doação</button>` : ''}
      <div style="display:flex;gap:8px"><button class="btn-secundario" style="flex:1" onclick="saidaTentar('${t.id}')">Tentar de novo</button>
      <button class="btn-secundario" style="flex:1;color:#d9483b" onclick="saidaDescartar('${t.id}')">Descartar</button></div>`) : ''}
    ${formCard('Bens', 'caixa', { BAIXA: 'vermelho', DOACAO: 'verde' }[t.tipo] || 'laranja',
      t.bens.map(b => `<div class="tr-bem"><span class="bem-mini-num">${escHTML(b.patrimonio)}</span><span class="bem-mini-desc">${escHTML(b.descricao || '')}</span></div>`).join('') +
      `<div class="tr-motivo">${escHTML(t.motivo || '')}${t.destino ? ' → ' + escHTML(t.destino) : ''}</div>`, `${t.bens.length}`)}
    ${t.link_termo ? `<a class="btn-primario w100" style="display:block;text-align:center;margin-bottom:10px;text-decoration:none" href="${escHTML(t.link_termo)}" target="_blank">${ic('documento')} Abrir termo ${completo ? 'assinado' : '(versão atual)'} em PDF</a>` : ''}
    ${!t._criando && !t._parcial && (!completo || !t.link_termo) ? `<button class="btn-secundario w100" style="margin-bottom:10px" id="tr-btn-pdf" onclick="_trGerarPdf()">${ic('salvar')} Salvar PDF ${t.link_termo ? 'atualizado ' : ''}no Drive agora</button>
      <p class="texto-suave" style="font-size:calc(12px * var(--ft, 1));margin:-4px 0 12px">O PDF também é salvo sozinho na pasta ${{ BAIXA: 'da desincorporação', DOACAO: 'da doação' }[t.tipo] || 'da retirada'} quando as assinaturas ficam prontas, e de novo quando todos derem o de acordo.</p>` : ''}
    ${qualquerLink && !t._criando ? `<a class="btn-secundario w100" style="display:block;text-align:center;margin-bottom:16px;text-decoration:none" href="${escHTML(qualquerLink)}" target="_blank">${ic('olho')} Ver como está o termo</a>` : ''}
    ${formCard('Quem participa', 'assinar', 'azul', t._parcial ? '<p class="texto-suave texto-centro" style="padding:16px">Carregando quem participa…</p>' : t.participantes.map(p => _htmlParticipante(p, st.startsWith('CANCELADO'), t._criando && t._erro)).join('') || '<p class="texto-suave texto-centro" style="padding:8px">Ninguém foi escolhido para dar ciência.</p>')}
    ${!t._parcial && !t._erro && !st.startsWith('CANCELADO') ? `<button class="btn-primario w100" onclick="cienciaPedirDepois('${escHTML(t.id)}', false)">${ic('mais')} Adicionar pessoa</button>` : ''}
    <button class="btn-secundario w100" style="margin-top:8px" onclick="abrirTermo('${escHTML(t.id)}')">${ic('sincronizar')} Atualizar</button>
    <div style="height:20px"></div>`;
}

function _htmlParticipante(p, cancelado, recusado) {
  let estado, acoes = '';
  if (p.tipo === 'aprovacao') {
    if (p.resposta === 'APROVADO') estado = `<span class="tr-ok">${ic('check')} De acordo em ${escHTML(p.assinado_em)}</span>`;
    else if (p.resposta === 'RECUSADO') estado = `<span class="tr-nao">${ic('erro')} Não concorda: ${escHTML(p.observacao || '')}</span>`;
    else if (p.expirado) estado = `<span class="tr-nao">${ic('relogio')} O link venceu</span>`;
    else estado = `<span class="tr-pend">${ic('ampulheta')} Aguardando o de acordo</span>`;
    if (p.resposta !== 'APROVADO') {
      if (p.resposta === 'RECUSADO' || p.expirado) {
        acoes = `<button class="btn-secundario" style="flex:1" onclick="_trNovoLink('${p.id}')">${ic('sincronizar')} Gerar novo link</button>`;
      } else {
        acoes = `<button class="btn-primario btn-whats" style="flex:1" onclick="_trWhatsApp('${p.id}')">${ic('mensagem')} Enviar no WhatsApp</button>
          <button class="btn-secundario" style="flex:0 0 auto" onclick="_trCompartilhar('${p.id}')" title="Outro app">${ic('compartilhar')}</button>`;
      }
    }
  } else {
    if (p.feito) estado = `<span class="tr-ok">${ic('assinar')} Assinado em ${escHTML(p.assinado_em)}</span>`;
    else {
      estado = p.remoto && p.expirado ? `<span class="tr-nao">${ic('relogio')} O link venceu</span>` : `<span class="tr-pend">${ic('ampulheta')} Falta assinar</span>`;
      // Doador: assina pelo link; estando no hospital, pode assinar neste celular
      if (p.remoto) acoes = (p.expirado ? `<button class="btn-secundario" style="flex:1" onclick="_trNovoLink('${p.id}')">${ic('sincronizar')} Gerar novo link</button>`
        : `<button class="btn-primario btn-whats" style="flex:1 1 100%" onclick="_trWhatsApp('${p.id}')">${ic('mensagem')} Enviar no WhatsApp</button>
          <button class="btn-secundario" style="flex:0 0 auto" onclick="_trCompartilhar('${p.id}')" title="Outro app">${ic('compartilhar')}</button>`)
        + `<button class="btn-secundario" style="flex:1" onclick="_trAssinar('${p.id}')">${ic('assinar')} Assinar aqui</button>`;
      else acoes = `<button class="btn-primario" style="flex:1" onclick="_trAssinar('${p.id}')">${ic('assinar')} Assinar agora</button>`;
    }
  }
  if (cancelado || recusado) acoes = ''; // termo estornado: nada mais a enviar ou assinar
  const tel = p.telefone ? ` · ${escHTML(_trTelVisivel(p.telefone))}` : '';
  return `<div class="tr-pessoa">
    <div class="tr-papel">${escHTML(p.rotulo)}</div>
    <div class="cad-nome">${escHTML(p.nome)}<span class="tr-tel">${tel}</span></div>
    <div class="tr-estado">${estado}</div>
    ${acoes ? `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">${acoes}</div>` : ''}
  </div>`;
}

// Resumo do termo dentro do link (depois do #): a página abre com os botões sem esperar o servidor.
// Só o que já vai escrito na mensagem. O servidor confere tudo quando a pessoa responde.
function _trResumoLink(p) {
  const t = _termo.atual, corta = (s, n) => String(s || '').slice(0, n);
  // dados do bem, para o documento já aparecer enquanto o oficial chega
  const extra = b => {
    const x = /^\d+$/.test(b.patrimonio) && _bensCached.find(y => String(y.patrimonio) === String(b.patrimonio));
    if (!x) return [];
    return [corta([x.marca, x.modelo].filter(Boolean).join(' / '), 40), corta(x.numero_serie, 25), corta((_setoresCached.find(s => s.id === x.setor_id) || {}).nome, 30), x.estado_conservacao || ''];
  };
  const o = { c: t.codigo || '', n: corta(p.nome, 60), x: { BAIXA: 1, DOACAO: 2 }[t.tipo] || 0, ...(p.remoto ? { a: 1 } : {}), m: corta(t.motivo, 100), d: corta(t.destino, 50),
    b: t.bens.slice(0, 5).map(b => [b.patrimonio, corta(b.descricao, 45), ...extra(b)]), q: t.bens.length };
  const bytes = new TextEncoder().encode(JSON.stringify(o));
  return '#' + btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function _trMensagem(p) {
  const t = _termo.atual;
  const primeiro = String(p.nome || '').split(' ')[0];
  const bens = t.bens.map(b => `• ${b.patrimonio} – ${b.descricao || 'Bem'}`).join('\n');
  // Link logo no começo, em linha própria: o WhatsApp mostra azul e fácil de tocar
  return `Olá, ${primeiro}! 👋\n` +
    `*${_TR_NOME[t.tipo] || 'Termo'}${t.codigo ? ' ' + t.codigo : ''}* aguardando sua ${p.remoto ? 'assinatura' : 'resposta'}.\n\n` +
    `👉 *${p.remoto ? 'Toque no link para ler e assinar com o dedo:' : 'Toque no link para responder se está de acordo:'}*\n${p.link}${_trResumoLink(p)}\n\n` +
    `${bens}\n${t.tipo === 'DOACAO' ? '' : 'Motivo: '}${t.motivo}${t.destino ? `\nDestino: ${t.destino}` : ''}`;
}

async function _trWhatsApp(id) {
  const p = _termo.atual.participantes.find(x => x.id === id);
  let tel = p.telefone;
  if (!tel) {
    tel = _trTelCompleto(prompt(`WhatsApp de ${p.nome} (com DDD):`) || '');
    if (!tel) return;
    p.telefone = tel;
    if (termoRapido()) saidaAdicionar('novoLinkTermo', _termo.atual.id, { assinatura_id: id, telefone: tel });
    else chamarBackend('novoLinkTermo', { assinatura_id: id, telefone: tel }).catch(() => {});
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

async function _trGerarPdf() {
  const btn = document.getElementById('tr-btn-pdf');
  if (btn) { btn.disabled = true; btn.textContent = 'Gerando PDF...'; }
  try {
    await chamarBackend('gerarPdfTermo', { retirada_id: _termo.atual.id });
    mostrarToast('PDF salvo no Drive ✓', 'ok');
    carregarTudo().catch(() => {});
    abrirTermo(_termo.atual.id);
  } catch (e) {
    mostrarToast('Erro: ' + e.message, 'erro');
    if (btn) { btn.disabled = false; btn.textContent = '💾 Salvar PDF no Drive agora'; }
  }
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
  _termo.assTermo = _termo.atual.id;
  const div = document.createElement('div');
  div.id = 'tr-assinatura';
  div.innerHTML = `
    <div class="tr-ass-topo">
      <div class="tr-ass-cab"><span class="form-card-ic c-azul">${ic('assinar')}</span><div><span class="tr-ass-sub">Assinatura · ${escHTML(_termo.atual.codigo || '')}</span><b>${escHTML(p.rotulo)}</b></div></div>
      ${p.papel === 'retirante' ? `<input id="tr-ass-doc" class="campo-input" placeholder="Documento (RG, CPF, crachá)" value="${escHTML(p.documento || '')}">` : ''}
    </div>
    <div class="tr-ass-area"><canvas id="tr-ass-canvas"></canvas>
      <div class="tr-ass-linha"></div><div class="tr-ass-nome">${escHTML(p.nome)}</div>
      <div class="tr-ass-dica">Assine com o dedo acima da linha</div></div>
    <div class="tr-ass-botoes">
      <button class="btn-secundario" onclick="document.getElementById('tr-assinatura').remove()">${ic('fechar')} Cancelar</button>
      <button class="btn-secundario" onclick="_trLimparAss()">${ic('borracha')} Limpar</button>
      <button class="btn-primario" id="tr-ass-ok" onclick="_trUsarAss('${p.id}')">${ic('check')} Usar</button>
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
  if (termoRapido()) {
    btn.disabled = true;
    const termoId = _termo.assTermo;
    try {
      // sem o termo guardado no celular não haveria o que mostrar enquanto envia
      if (!(await cacheLer('termo:' + termoId))) await cacheSalvar('termo:' + termoId, _termo.atual);
      await saidaAdicionar('assinarTermo', termoId, { assinatura_id: id, imagem, documento: docEl ? docEl.value.trim() : undefined });
    } catch (e) {
      mostrarToast('Não foi possível guardar a assinatura: ' + e.message, 'erro');
      btn.disabled = false;
      return;
    }
    document.getElementById('tr-assinatura').remove();
    mostrarToast('Assinado ✓', 'ok');
    _termoRedesenhar(termoId);
    return;
  }
  btn.disabled = true; btn.textContent = 'Salvando...';
  try {
    const res = await chamarBackend('assinarTermo', { assinatura_id: id, imagem, documento: docEl ? docEl.value.trim() : undefined });
    document.getElementById('tr-assinatura').remove();
    mostrarToast(res.termo_status === 'COMPLETO' ? 'Termo completo! PDF salvo no Drive ✓' : 'Assinatura salva ✓', 'ok');
    carregarTudo().catch(() => {});
    abrirTermo(_termo.atual.id);
  } catch (e) {
    mostrarToast('Erro: ' + e.message, 'erro');
    btn.disabled = false; btn.innerHTML = `${ic('check')} Usar`;
  }
}

// ── TERMO A PARTIR DE UM BEM FORA DO HOSPITAL ───────────────────

// Retirada atual do bem: a mais recente ainda em aberto (desempate pela hora do registro e pelo nº do código)
function retiradaAtualDoBem(bemId, itens, rets) {
  const seq = c => { const m = String(c || '').match(/^RET-(\d{6})-(\d+)$/); return m ? m[1] + String(m[2]).padStart(4, '0') : ''; };
  const ordenar = l => l.sort((a, b) => String(b.i.criado_em).localeCompare(String(a.i.criado_em)) || seq(b.r.codigo).localeCompare(seq(a.r.codigo)));
  const todos = itens.filter(i => i.bem_id === bemId).map(i => ({ i, r: rets.find(r => r.id === i.retirada_id) })).filter(x => x.r);
  const abertos = ordenar(todos.filter(x => !x.i.retornou_em));
  return (abertos[0] || ordenar(todos)[0] || {}).r || null;
}

async function termoDoBem(bemId) {
  const ret = retiradaAtualDoBem(bemId, (await cacheLer('retiradaItens')) || [], (await cacheLer('retiradas')) || []);
  if (!ret || !ret.termo_status) { mostrarToast('Esta retirada não tem termo', 'info'); return; }
  abrirTermo(ret.id);
}

// Situação do termo vista ao vivo: grava no aparelho para a lista "Fora do hospital" ficar igual
async function _trGuardarStatusLocal(t) {
  for (const chave of ['retiradas', 'desincorporacoes', 'doacoes']) {
    const l = (await cacheLer(chave)) || [];
    const d = l.find(x => x.id === t.id);
    if (d && d.termo_status !== t.termo_status) { d.termo_status = t.termo_status; if (t.link_termo) d.link_termo = t.link_termo; await cacheSalvar(chave, l); }
  }
}
