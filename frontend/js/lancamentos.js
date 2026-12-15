// patrimonio-sc — Lançamentos: o que foi feito em cada dia, para lançar no Wareline (spec 5.17)
// A marca "lançado" é guardada por movimentação. Sobe sozinha quando há internet (como os cadastros).

const LANC_TIPOS = [
  ['INCORPORACAO', 'Incorporações', 'mais', 'verde'], ['ALTERACAO', 'Alterações', 'lapis', 'azul'],
  ['TRANSFERENCIA', 'Transferências', 'transferir', 'roxo'], ['RETIRADA', 'Retiradas', 'caminhao', 'laranja'],
  ['RETORNO', 'Retornos', 'desfazer', 'laranja'], ['BAIXA', 'Desincorporações', 'lixeira', 'vermelho'],
  ['ESTORNO_BAIXA', 'Estornos de desincorporação', 'desfazer', 'azul'],
];
const _lanc = { periodo: 'tudo', de: '', ate: '', sit: 'pend', max: 100, tipo: '' };

// ── Dados ────────────────────────────────────────────────────────

// Marcas feitas aqui e ainda não gravadas na planilha (localStorage: não se perde ao limpar os dados baixados)
function _lancMarcas() { try { return JSON.parse(localStorage.getItem('lanc_marcas') || '{}'); } catch { return {}; } }
function _lancGravarMarcas(m) { localStorage.setItem('lanc_marcas', JSON.stringify(m)); }

async function lancTodos() {
  const [movs, bens] = await Promise.all([cacheLer('movimentacoes'), cacheLer('bens')]);
  const bMap = {}, marcas = _lancMarcas(), tipos = new Set(LANC_TIPOS.map(t => t[0]));
  (bens || []).forEach(b => { bMap[b.id] = b; });
  return (movs || []).filter(m => tipos.has(m.tipo) && bMap[m.bem_id]).map(m => {
    const bem = bMap[m.bem_id];
    let lancado = !!m.lancado_em || (m.tipo === 'INCORPORACAO' && ehSim(bem.lancado_wareline));
    if (m.id in marcas) lancado = marcas[m.id];
    return { m, bem, lancado, dia: diaLocal(m.data_hora || '') || diaLocal(m.criado_em || '') };
  }).sort((a, b) => b.dia.localeCompare(a.dia) || String(b.m.criado_em).localeCompare(String(a.m.criado_em)));
}

async function lancPendentes() { return (await lancTodos()).filter(x => !x.lancado); }

async function lancCtx() {
  const ks = ['locais', 'setores', 'grupos', 'subgrupos', 'retiradas', 'empresas', 'desincorporacoes'];
  const vs = await Promise.all(ks.map(k => cacheLer(k)));
  return Object.fromEntries(ks.map((k, i) => [k, vs[i] || []]));
}

// O que precisa ser digitado no outro sistema
function lancDetalhe(x, c) {
  if (x.m.tipo !== 'INCORPORACAO') return _textoMov(x.m, c);
  const n = (l, id) => (l.find(i => i.id === id) || {}).nome || '', b = x.bem;
  return [
    [n(c.grupos, b.grupo_id), n(c.subgrupos, b.subgrupo_id)].filter(Boolean).join(' / '),
    [n(c.setores, b.setor_id), n(c.locais, b.local_id)].filter(Boolean).join(' / '),
    b.estado_conservacao, [b.marca, b.modelo].filter(Boolean).join(' '), b.numero_serie ? 'Série ' + b.numero_serie : '',
  ].filter(Boolean).join(' · ');
}

function _lancFaixa() {
  const h = diaLocal();
  return { hoje: [h, h], ontem: [diaMais(-1), diaMais(-1)], '7': [diaMais(-6), h], data: [_lanc.de, _lanc.ate] }[_lanc.periodo] || ['', ''];
}

function _lancNoPeriodo(todos) {
  const [de, ate] = _lancFaixa();
  return todos.filter(x => (!de || x.dia >= de) && (!ate || x.dia <= ate));
}
const _lancNaSit = x => _lanc.sit === 'todos' || (_lanc.sit === 'pend') === !x.lancado;

// ── Tela ─────────────────────────────────────────────────────────

let _lancVisiveis = []; // lista mostrada (para "marcar todos" e exportar)

async function renderLancamentos() {
  const tela = document.getElementById('tela-wareline');
  if (!tela) return;
  const [todos, c, fila] = await Promise.all([lancTodos(), lancCtx(), filaListar()]);
  const noPer = _lancNoPeriodo(todos);
  const lista = _lancVisiveis = noPer.filter(x => _lancNaSit(x) && (!_lanc.tipo || x.m.tipo === _lanc.tipo));
  const pend = noPer.filter(x => !x.lancado).length;
  const mostrar = new Set(lista.slice(0, _lanc.max).map(x => x.m.id));
  const chip = (k, v, n) => `<button class="chip-st ${_lanc[k] === v ? 'ativo' : ''}" onclick="_lancSet('${k}','${v}')">${n}</button>`;
  const naFila = fila.filter(i => ['INCORPORACAO', 'ALTERACAO', 'TRANSFERENCIA', 'RETIRADA', 'RETORNO', 'DESINCORPORACAO'].includes(i.action)).length;
  const marcasPend = Object.keys(_lancMarcas()).length;
  const erro = localStorage.getItem('lanc_erro');

  tela.innerHTML = `
    ${cabForm("voltarTela('mais')", 'Lançamentos', 'O que lançar no Wareline')}
    ${naFila ? `<div class="alerta-banner alerta-banner-aviso" onclick="navegar('pendencias')"><span class="alerta-banner-ic">${ic('nuvem')}</span><span class="alerta-banner-txt">${naFila === 1 ? '1 registro ainda não foi enviado para a planilha e não aparece aqui' : naFila + ' registros ainda não foram enviados para a planilha e não aparecem aqui'}</span></div>` : ''}
    ${marcasPend && (erro || !navigator.onLine) ? `<p class="form-dica" style="margin:0 0 10px">${ic('nuvem')} ${marcasPend} marca(s) guardada(s) no aparelho, esperando ir para a planilha. ${escHTML(erro || '')}</p>` : ''}

    <section class="form-card">
      <div class="inv-prog-nums">
        <div><span class="inv-prog-n">${noPer.length}</span><span class="inv-prog-r">no período</span></div>
        <div class="inv-ok"><span class="inv-prog-n" id="lanc-n-ok">${noPer.length - pend}</span><span class="inv-prog-r">lançados</span></div>
        <div class="inv-alerta"><span class="inv-prog-n" id="lanc-n-pend">${pend}</span><span class="inv-prog-r">faltam</span></div>
      </div>
    </section>

    <div class="chips-status">${chip('sit', 'pend', 'Pendentes')}${chip('sit', 'ok', 'Lançados')}${chip('sit', 'todos', 'Todos')}</div>
    <div class="chips-status">${chip('periodo', 'tudo', 'Qualquer data')}${chip('periodo', 'hoje', 'Hoje')}${chip('periodo', 'ontem', 'Ontem')}${chip('periodo', '7', '7 dias')}${chip('periodo', 'data', 'Escolher datas')}</div>
    ${_lanc.periodo === 'data' ? `<div class="form-grade2 rel-datas">
      <label>De<input type="date" class="campo-input" value="${_lanc.de}" onchange="_lancSet('de',this.value)"></label>
      <label>Até<input type="date" class="campo-input" value="${_lanc.ate}" onchange="_lancSet('ate',this.value)"></label></div>` : ''}
    <select class="campo-input" style="margin:8px 0 14px" onchange="_lancSet('tipo',this.value)">
      <option value="">Todos os tipos</option>
      ${LANC_TIPOS.map(([t, n]) => `<option value="${t}" ${_lanc.tipo === t ? 'selected' : ''}>${n} (${noPer.filter(x => x.m.tipo === t && _lancNaSit(x)).length})</option>`).join('')}
    </select>

    ${LANC_TIPOS.map(([t, n, icone, cor]) => {
      const g = lista.filter(x => x.m.tipo === t), vis = g.filter(x => mostrar.has(x.m.id));
      return vis.length ? formCard(n, icone, cor, vis.map(x => _lancItem(x, c)).join(''), `${g.length}`) : '';
    }).join('') || `<div class="form-vazio pend-vazio">${ic('check')}<span>${_lanc.sit === 'pend' ? 'Nada para lançar neste período' : 'Nada neste período'}</span></div>`}
    ${lista.length > _lanc.max ? `<button class="btn-secundario w100" style="margin-bottom:14px" onclick="_lanc.max+=200;renderLancamentos()">Ver mais ${lista.length - _lanc.max}</button>` : ''}

    ${lista.length ? `<div class="exp-botoes">
      <button class="btn-secundario inv-btn" onclick="_lancExportar('pdf')">${ic('documento')} PDF</button>
      <button class="btn-secundario inv-btn" onclick="_lancExportar('xlsx')">${ic('grafico')} Planilha</button>
    </div>
    ${_lanc.sit === 'pend' ? `<button class="btn-secundario w100 inv-btn" style="margin-top:8px" onclick="_lancMarcarTodos()">${ic('check')} Marcar todos os ${lista.length} como lançados</button>` : ''}` : ''}
    <div style="height:20px"></div>`;
}

function _lancItem(x, c) {
  const reg = diaLocal(x.m.criado_em || ''), det = lancDetalhe(x, c);
  return `<div class="lanc-item ${x.lancado ? 'lanc-ok' : ''}">
    <button class="lanc-check" onclick="_lancMarcar('${escHTML(x.m.id)}',this)" title="Lançado no Wareline" aria-label="Lançado no Wareline" aria-pressed="${x.lancado}">${ic('check')}</button>
    <div class="bem-mini-txt" onclick="abrirBem('${escHTML(x.bem.id)}')">
      <div><span class="bem-mini-num">${escHTML(numOuSem(x.bem.patrimonio))}</span> <span class="lanc-desc">${escHTML(x.bem.descricao || '')}</span></div>
      ${det ? `<div class="lanc-det">${escHTML(det)}</div>` : ''}
      <div class="inv-sub">${diaBR(x.dia)}${reg && reg !== x.dia ? ` · registrado em ${diaBR(reg)}` : ''}${x.m.criado_por ? ' · ' + escHTML(soNome(x.m.criado_por)) : ''}</div>
    </div></div>`;
}

function _lancSet(k, v) {
  _lanc[k] = v; _lanc.max = 100;
  if (k === 'periodo' && v === 'data' && !_lanc.de) { _lanc.de = diaMais(-6); _lanc.ate = diaLocal(); }
  renderLancamentos();
}

// ── Marcar ───────────────────────────────────────────────────────

function _lancMarcar(id, btn) {
  const x = _lancVisiveis.find(i => i.m.id === id);
  if (!x) return;
  x.lancado = !x.lancado;
  btn.closest('.lanc-item').classList.toggle('lanc-ok', x.lancado);
  btn.setAttribute('aria-pressed', x.lancado);
  // o item fica na tela até trocar o filtro, para poder desfazer
  const soma = (el, n) => { const e = document.getElementById(el); if (e) e.textContent = +e.textContent + n; };
  soma('lanc-n-ok', x.lancado ? 1 : -1); soma('lanc-n-pend', x.lancado ? -1 : 1);
  if (navigator.vibrate && ajuste('vibrar')) navigator.vibrate(20);
  const m = _lancMarcas(); m[id] = x.lancado; _lancGravarMarcas(m);
  _lancAgendar();
}

function _lancMarcarTodos() {
  const l = _lancVisiveis.filter(x => !x.lancado);
  if (!l.length || !confirm(`Marcar ${l.length} registro(s) como já lançados no Wareline?`)) return;
  const m = _lancMarcas();
  l.forEach(x => { m[x.m.id] = true; });
  _lancGravarMarcas(m);
  _lancAgendar();
  renderLancamentos();
}

let _lancT = null, _lancEnviando = false;
function _lancAgendar() { clearTimeout(_lancT); _lancT = setTimeout(lancEnviar, 1500); _atualizarContadoresTela(); }

// Grava as marcas na planilha. Sem internet, ficam guardadas e vão depois.
async function lancEnviar() {
  if (_lancEnviando || !navigator.onLine || !APP_CONFIG.BACKEND_URL) return;
  const marcas = _lancMarcas(), ids = Object.keys(marcas);
  if (!ids.length) return;
  _lancEnviando = true;
  try {
    await chamarBackend('marcarLancamentos', { marcas });
    // atualiza a cópia local antes de esquecer as marcas
    const movs = (await cacheLer('movimentacoes')) || [], bens = (await cacheLer('bens')) || [];
    const mMap = Object.fromEntries(movs.map(x => [x.id, x])), bMap = Object.fromEntries(bens.map(b => [b.id, b]));
    ids.forEach(id => {
      const x = mMap[id];
      if (!x) return;
      x.lancado_em = marcas[id] ? new Date().toISOString() : '';
      if (x.tipo === 'INCORPORACAO' && bMap[x.bem_id]) bMap[x.bem_id].lancado_wareline = marcas[id];
    });
    await cacheSalvar('movimentacoes', movs); await cacheSalvar('bens', bens);
    const agora = _lancMarcas();
    ids.forEach(id => { if (agora[id] === marcas[id]) delete agora[id]; }); // mudou durante o envio: fica para a próxima
    _lancGravarMarcas(agora);
    localStorage.removeItem('lanc_erro');
    if (Object.keys(agora).length) _lancT = setTimeout(lancEnviar, 1500);
  } catch (e) {
    localStorage.setItem('lanc_erro', /desconhecida/i.test(e.message) ? 'O servidor precisa ser atualizado (nova versão da implantação).' : 'Não foi possível gravar agora.');
  } finally { _lancEnviando = false; }
}
window.addEventListener('online', () => setTimeout(lancEnviar, 2000));

// ── Exportar ─────────────────────────────────────────────────────

async function _lancExportar(tipo) {
  const c = await lancCtx(), [de, ate] = _lancFaixa();
  const per = de || ate ? (de === ate ? diaBR(de) : `${diaBR(de) || 'início'} a ${diaBR(ate) || 'hoje'}`) : 'Qualquer data';
  const sit = { pend: 'Pendentes de lançar', ok: 'Já lançados', todos: 'Todos' }[_lanc.sit];
  const colunas = [{ t: 'Data', l: 1.5 }, { t: 'Patrimônio', l: 1.5, n: true }, { t: 'Descrição', l: 3.5 }, { t: 'Detalhes', l: 6 }, { t: 'Quem', l: 1.8 }, { t: 'Lançado', l: 1.2 }];
  const lin = x => [diaBR(x.dia), numOuSem(x.bem.patrimonio), x.bem.descricao || '', lancDetalhe(x, c), soNome(x.m.criado_por), x.lancado ? 'Sim' : 'Não'];
  const grupos = LANC_TIPOS.map(([t, n]) => ({ n, l: _lancVisiveis.filter(x => x.m.tipo === t) })).filter(g => g.l.length);
  exportarRelatorio({
    titulo: 'Lançamentos para o Wareline', sub: `${per} · ${sit}`, paisagem: true, arquivo: 'lancamentos',
    resumo: grupos.map(g => [g.n, g.l.length]),
    secoes: grupos.map(g => ({ titulo: g.n, colunas, linhas: g.l.map(lin) })),
    planilha: [{ nome: 'Lançamentos', colunas: [{ t: 'Tipo' }, ...colunas], linhas: grupos.flatMap(g => g.l.map(x => [g.n, ...lin(x)])) }],
  }, tipo);
}
