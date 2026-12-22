// patrimonio-sc — Relatórios (spec 5.16) e relatório do inventário (spec 5.10)

const _rel = {
  tipo: 'bens', agrupar: 'setor', status: 'ativos', setor: '', local: '', grupo: '', subgrupo: '', estado: '',
  de: '', ate: '', mov: '', ret: 'fora',
};
const REL_STATUS = { ativos: 'Ativos (inclui retirados)', ATIVO: 'Só no hospital', 'FORA DO HOSPITAL': 'Só retirados', BAIXADO: 'Desincorporados', todos: 'Todos' };
const REL_AGRUPAR = { setor: 'Setor', local: 'Local', grupo: 'Grupo', estado: 'Estado de conservação', '': 'Não agrupar' };
const REL_RET = { fora: 'Fora do hospital', atrasadas: 'Atrasadas', retornadas: 'Já retornaram', todas: 'Todas' };
const REL_STATUS_NOME = { ATIVO: 'Ativo', 'FORA DO HOSPITAL': 'Retirado', BAIXADO: 'Desincorporado', RASCUNHO: 'Rascunho' };

async function _relBase() {
  const ks = ['bens', 'setores', 'locais', 'grupos', 'subgrupos', 'movimentacoes', 'retiradas', 'retiradaItens', 'empresas', 'desincorporacoes', 'desincorporacaoItens'];
  const vs = await Promise.all(ks.map(k => cacheLer(k)));
  const d = Object.fromEntries(ks.map((k, i) => [k, vs[i] || []]));
  const mapa = l => Object.fromEntries(l.map(x => [x.id, x]));
  d.m = { bens: mapa(d.bens), setores: mapa(d.setores), locais: mapa(d.locais), grupos: mapa(d.grupos), subgrupos: mapa(d.subgrupos), empresas: mapa(d.empresas), retiradas: mapa(d.retiradas) };
  d.nome = (tab, id) => d.m[tab][id]?.nome || '';
  return d;
}

const _relCmp = (a, b) => normalizar(a || '').localeCompare(normalizar(b || ''));
const _relPer = () => _rel.de || _rel.ate ? `${diaBR(_rel.de) || 'início'} a ${diaBR(_rel.ate) || 'hoje'}` : 'Qualquer data';
const _relNaData = dia => (!_rel.de || dia >= _rel.de) && (!_rel.ate || dia <= _rel.ate);

// ── Monta cada relatório (mesmo formato do exportar.js) ──────────

// lista: { bens, agrupar, sub } = os bens já escolhidos na tela Bens, em vez dos filtros desta tela
function _relBens(d, lista) {
  const r = lista ? { agrupar: lista.agrupar } : _rel;
  const bens = (lista ? lista.bens.slice() : d.bens.filter(b => b.status !== 'RASCUNHO'
    && (r.status === 'todos' || (r.status === 'ativos' ? b.status !== 'BAIXADO' : b.status === r.status))
    && (!r.setor || b.setor_id === r.setor) && (!r.local || b.local_id === r.local)
    && (!r.grupo || b.grupo_id === r.grupo) && (!r.subgrupo || b.subgrupo_id === r.subgrupo)
    && (!r.estado || b.estado_conservacao === r.estado)))
    .sort((a, b) => _relCmp(a.descricao, b.descricao) || numPat(a.patrimonio).localeCompare(numPat(b.patrimonio)));
  const lugar = b => [d.nome('setores', b.setor_id), d.nome('locais', b.local_id)].filter(Boolean).join(' / ');
  const chave = { setor: b => d.nome('setores', b.setor_id) || 'Sem setor', local: b => lugar(b) || 'Sem local',
    grupo: b => d.nome('grupos', b.grupo_id) || 'Sem grupo', estado: b => b.estado_conservacao || 'Sem estado', '': () => 'Bens' }[r.agrupar];
  const grupos = {};
  bens.forEach(b => { (grupos[chave(b)] = grupos[chave(b)] || []).push(b); });
  const ordemEst = ['ÓTIMO', 'BOM', 'REGULAR', 'RUIM', 'PÉSSIMO'];
  const nomes = Object.keys(grupos).sort(r.agrupar === 'estado' ? (a, b) => (ordemEst.indexOf(a) + 9) % 9 - (ordemEst.indexOf(b) + 9) % 9 : _relCmp);
  const colunas = [{ t: 'Patrimônio', l: 1.5, n: true }, { t: 'Descrição', l: 4 }, { t: 'Grupo', l: 2.6 }, { t: 'Setor / Local', l: 3.4 }, { t: 'Marca / Modelo', l: 2.2 }, { t: 'Estado', l: 1.4 }, { t: 'Situação', l: 1.6 }];
  const lin = b => [numOuSem(b.patrimonio), b.descricao || '', [d.nome('grupos', b.grupo_id), d.nome('subgrupos', b.subgrupo_id)].filter(Boolean).join(' / '), lugar(b), [b.marca, b.modelo].filter(Boolean).join(' '), b.estado_conservacao || '', REL_STATUS_NOME[b.status] || b.status];
  const filtros = [REL_STATUS[r.status], r.setor && 'Setor: ' + d.nome('setores', r.setor), r.local && 'Local: ' + d.nome('locais', r.local),
    r.grupo && 'Grupo: ' + d.nome('grupos', r.grupo), r.subgrupo && 'Subgrupo: ' + d.nome('subgrupos', r.subgrupo), r.estado && 'Estado: ' + r.estado].filter(Boolean);
  return {
    titulo: lista ? 'Lista de bens' : 'Relatório de bens', sub: lista ? lista.sub : filtros.join(' · '), paisagem: true, arquivo: 'bens', total: bens.length,
    info: r.agrupar ? ['Agrupado por ' + REL_AGRUPAR[r.agrupar].toLowerCase() + '.'] : [],
    resumo: [['Total de bens', bens.length], ...(lista ? Object.entries(REL_STATUS_NOME).map(([s, n]) => [n, bens.filter(b => (b.status || 'ATIVO') === s).length]).filter(x => x[1]) : []), ...ordemEst.map(e => [e, bens.filter(b => b.estado_conservacao === e).length])],
    porGrupo: r.agrupar ? nomes.map(n => [n, grupos[n].length]) : [],
    secoes: nomes.map(n => ({ titulo: n, colunas, linhas: grupos[n].map(lin) })),
    planilha: [
      { nome: 'Bens', colunas: ['Patrimônio', 'Placa antiga', 'Descrição', 'Grupo', 'Subgrupo', 'Setor', 'Local', 'Estado', 'Situação', 'Marca', 'Modelo', 'Nº de série', 'Origem', 'Empresa de origem', 'Observações', 'Cadastrado em'].map(t => ({ t })),
        linhas: nomes.flatMap(n => grupos[n]).map(b => [numOuSem(b.patrimonio), numPat(b.patrimonio_alternativo), b.descricao || '', d.nome('grupos', b.grupo_id), d.nome('subgrupos', b.subgrupo_id), d.nome('setores', b.setor_id), d.nome('locais', b.local_id), b.estado_conservacao || '', REL_STATUS_NOME[b.status] || b.status, b.marca || '', b.modelo || '', String(b.numero_serie ?? ''), AQUISICAO_NOMES[b.aquisicao] || '', d.nome('empresas', b.aquisicao_empresa_id), b.observacoes || '', diaBR(b.criado_em)]) },
      ...(r.agrupar ? [{ nome: 'Por ' + REL_AGRUPAR[r.agrupar], colunas: [{ t: REL_AGRUPAR[r.agrupar] }, { t: 'Quantidade' }], linhas: nomes.map(n => [n, grupos[n].length]) }] : []),
    ],
  };
}

function _relMovs(d) {
  const itens = d.movimentacoes.filter(m => d.m.bens[m.bem_id] && (!_rel.mov || m.tipo === _rel.mov))
    .map(m => ({ m, b: d.m.bens[m.bem_id], dia: diaLocal(m.data_hora || m.criado_em || '') })).filter(x => _relNaData(x.dia))
    .sort((a, b) => a.dia.localeCompare(b.dia) || String(a.m.criado_em).localeCompare(String(b.m.criado_em)));
  const tipos = [...new Set(itens.map(x => x.m.tipo))];
  const colunas = [{ t: 'Data', l: 1.5 }, { t: 'Tipo', l: 2 }, { t: 'Patrimônio', l: 1.6, n: true }, { t: 'Descrição', l: 3.4 }, { t: 'Detalhes', l: 5.5 }, { t: 'Quem', l: 1.8 }];
  return {
    titulo: 'Movimentações', sub: _relPer() + (_rel.mov ? ' · ' + _TIPO_MOV[_rel.mov] : ''), paisagem: true, arquivo: 'movimentacoes', total: itens.length,
    resumo: tipos.map(t => [_TIPO_MOV[t] || t, itens.filter(x => x.m.tipo === t).length]),
    porGrupo: tipos.map(t => [_TIPO_MOV[t] || t, itens.filter(x => x.m.tipo === t).length]),
    secoes: [{ titulo: 'Movimentações', colunas, linhas: itens.map(x => [diaBR(x.dia), _TIPO_MOV[x.m.tipo] || x.m.tipo, numOuSem(x.b.patrimonio), x.b.descricao || '', _textoMov(x.m, d), soNome(x.m.criado_por)]) }],
  };
}

function _relRetiradas(d) {
  const hoje = diaLocal();
  const itens = d.retiradaItens.map(i => ({ i, r: d.m.retiradas[i.retirada_id], b: d.m.bens[i.bem_id] })).filter(x => x.r && x.b).map(x => {
    const prev = x.r.previsao_retorno ? diaLocal(x.r.previsao_retorno) : '', volta = x.i.retornou_em ? diaLocal(x.i.retornou_em) : '';
    const atraso = !volta && prev && prev < hoje ? Math.round((new Date(hoje + 'T12:00') - new Date(prev + 'T12:00')) / 864e5) : 0;
    return { ...x, prev, volta, atraso, dia: diaLocal(x.r.criado_em || '') };
  }).filter(x => ({ fora: !x.volta, atrasadas: x.atraso > 0, retornadas: !!x.volta, todas: true })[_rel.ret] && _relNaData(x.dia))
    .sort((a, b) => a.dia.localeCompare(b.dia));
  const colunas = [{ t: 'Código', l: 1.9 }, { t: 'Saída', l: 1.5 }, { t: 'Patrimônio', l: 1.5, n: true }, { t: 'Descrição', l: 3 }, { t: 'Destino', l: 2.6 }, { t: 'Motivo', l: 2.8 }, { t: 'Previsão', l: 1.5 }, { t: 'Situação', l: 2 }];
  return {
    titulo: 'Retiradas', sub: REL_RET[_rel.ret] + ' · ' + _relPer(), paisagem: true, arquivo: 'retiradas', total: itens.length,
    resumo: [['Total', itens.length], ['Fora do hospital', itens.filter(x => !x.volta).length], ['Atrasados', itens.filter(x => x.atraso).length], ['Retornaram', itens.filter(x => x.volta).length]], porGrupo: [],
    secoes: [{ titulo: 'Retiradas', colunas, linhas: itens.map(x => [x.r.codigo, diaBR(x.dia), numOuSem(x.b.patrimonio), x.b.descricao || '', d.nome('empresas', x.r.destino_empresa_id), x.r.motivo || '', diaBR(x.prev) || 'Sem previsão',
      x.volta ? 'Voltou em ' + diaBR(x.volta) : x.atraso ? `Atrasado ${x.atraso} dia${x.atraso > 1 ? 's' : ''}` : 'Fora']) }],
  };
}

function _relBaixas(d) {
  const des = Object.fromEntries(d.desincorporacoes.map(x => [x.id, x]));
  const itens = d.desincorporacaoItens.map(i => ({ i, d: des[i.desincorporacao_id], b: d.m.bens[i.bem_id] })).filter(x => x.d && x.b)
    .map(x => ({ ...x, dia: diaLocal(x.d.data || x.d.criado_em || '') })).filter(x => _relNaData(x.dia)).sort((a, b) => a.dia.localeCompare(b.dia));
  const val = itens.filter(x => !x.i.estornado_em);
  const motivos = [...new Set(val.map(x => x.d.motivo || 'Sem motivo'))];
  const colunas = [{ t: 'Código', l: 1.9 }, { t: 'Data', l: 1.4 }, { t: 'Patrimônio', l: 1.5, n: true }, { t: 'Descrição', l: 3.4 }, { t: 'Motivo', l: 3 }, { t: 'Destino', l: 2.4 }, { t: 'Situação', l: 1.7 }];
  return {
    titulo: 'Desincorporações', sub: _relPer(), paisagem: true, arquivo: 'desincorporacoes', total: itens.length,
    resumo: [['Bens desincorporados', val.length], ['Estornados', itens.length - val.length]],
    porGrupo: motivos.map(m => [m, val.filter(x => (x.d.motivo || 'Sem motivo') === m).length]),
    secoes: [{ titulo: 'Desincorporações', colunas, linhas: itens.map(x => [x.d.codigo, diaBR(x.dia), numOuSem(x.b.patrimonio), x.b.descricao || '', x.d.motivo || '', x.d.destino || '', x.i.estornado_em ? 'Estornado' : 'Baixado']) }],
  };
}

const _REL_FN = { bens: _relBens, movs: _relMovs, retiradas: _relRetiradas, baixas: _relBaixas };

// ── Tela ─────────────────────────────────────────────────────────

async function iniciarRelatorios() { navegar('relatorios'); }

async function renderRelatorios() {
  const tela = document.getElementById('tela-relatorios');
  if (!tela) return;
  const d = await _relBase(), doc = _REL_FN[_rel.tipo](d), r = _rel;
  const tipo = (v, n) => `<button class="chip-st ${r.tipo === v ? 'ativo' : ''}" onclick="_relSet('tipo','${v}')">${n}</button>`;
  const sel = (k, rot, pares, todos) => `<div class="campo-grupo"><label>${rot}</label><select class="campo-input" onchange="_relSet('${k}',this.value)">
    ${todos ? `<option value="">${todos}</option>` : ''}${pares.map(([v, n]) => `<option value="${escHTML(v)}" ${r[k] === v ? 'selected' : ''}>${escHTML(n)}</option>`).join('')}</select></div>`;
  const cad = l => l.map(x => [x.id, x.nome + (_inativo(x) ? ' (desativado)' : '')]).sort((a, b) => _relCmp(a[1], b[1]));
  const datas = `<div class="form-grade2">
    <div class="campo-grupo"><label>De</label><input type="date" class="campo-input" value="${r.de}" onchange="_relSet('de',this.value)"></div>
    <div class="campo-grupo"><label>Até</label><input type="date" class="campo-input" value="${r.ate}" onchange="_relSet('ate',this.value)"></div></div>`;
  const filtros = {
    bens: () => `<div class="form-grade2">${sel('status', 'Situação', Object.entries(REL_STATUS))}${sel('agrupar', 'Agrupar por', Object.entries(REL_AGRUPAR))}
      ${sel('setor', 'Setor', cad(d.setores), 'Todos')}${sel('local', 'Local', cad(d.locais.filter(l => !r.setor || l.setor_id === r.setor)), 'Todos')}
      ${sel('grupo', 'Grupo', cad(d.grupos), 'Todos')}${sel('subgrupo', 'Subgrupo', cad(d.subgrupos.filter(s => !r.grupo || s.grupo_id === r.grupo)), 'Todos')}
      ${sel('estado', 'Estado', ['ÓTIMO', 'BOM', 'REGULAR', 'RUIM', 'PÉSSIMO'].map(e => [e, e]), 'Qualquer')}</div>`,
    movs: () => datas + sel('mov', 'Tipo', LANC_TIPOS.map(t => [t[0], t[1]]), 'Todos'),
    retiradas: () => sel('ret', 'Mostrar', Object.entries(REL_RET)) + datas,
    baixas: () => datas,
  }[r.tipo]();
  const previa = doc.secoes.flatMap(s => s.linhas).slice(0, 5);
  const iNum = doc.secoes[0]?.colunas.findIndex(c => c.n) ?? 0;

  tela.innerHTML = `
    ${cabForm("voltarTela('mais')", 'Relatórios', 'PDF e planilha')}
    <div class="chips-status" style="margin-top:0;margin-bottom:12px">${tipo('bens', 'Bens')}${tipo('movs', 'Movimentações')}${tipo('retiradas', 'Retiradas')}${tipo('baixas', 'Desincorporações')}</div>
    ${formCard('O que entra', 'filtro', 'azul', filtros)}
    ${formCard('Resultado', 'grafico', 'verde', `
      <div class="rel-total"><span class="inv-prog-n">${doc.total}</span> <span class="inv-prog-r">${doc.total === 1 ? 'item encontrado' : 'itens encontrados'}</span></div>
      ${doc.porGrupo.length ? `<div class="rel-grupos">${doc.porGrupo.slice(0, 30).map(([n, q]) => `<div class="rel-grupo"><span>${escHTML(n)}</span><b>${q}</b></div>`).join('')}${doc.porGrupo.length > 30 ? `<p class="form-dica">e mais ${doc.porGrupo.length - 30}</p>` : ''}</div>`
        : previa.map(l => `<div class="rel-grupo"><span><b>${escHTML(l[iNum])}</b> ${escHTML(l[iNum + 1] || '')}</span></div>`).join('')}
      ${doc.total ? `<div class="exp-botoes" style="margin-top:14px">
        <button class="btn-primario inv-btn" onclick="_relExportar('pdf')">${ic('documento')} Gerar PDF</button>
        <button class="btn-secundario inv-btn" onclick="_relExportar('xlsx')">${ic('grafico')} Planilha</button></div>` : ''}`)}
    <button class="btn-secundario w100 inv-btn" onclick="iniciarInventario()">${ic('prancheta')} Relatórios de inventário</button>
    <div style="height:20px"></div>`;
}

function _relSet(k, v) {
  _rel[k] = v;
  if (k === 'setor') _rel.local = '';
  if (k === 'grupo') _rel.subgrupo = '';
  renderRelatorios();
}
async function _relExportar(tipo) { exportarRelatorio(_REL_FN[_rel.tipo](await _relBase()), tipo); }

// ── RELATÓRIO DO INVENTÁRIO ──────────────────────────────────────

const _invComp = { id: '' }; // inventário escolhido para comparar

// Todas as leituras, completando com as do servidor (podem ter sido feitas em outro celular)
async function _invLeiturasTodas(inv) {
  const m = {};
  if (navigator.onLine) {
    try { ((await chamarBackend('lerInventarioItens', { inventario_id: inv.id })).itens || []).forEach(l => { m[l.id] = { ...l, patrimonio_lido: numPat(l.patrimonio_lido) }; }); } catch {}
  }
  (await _invLeituras(inv.id)).forEach(l => { m[l.id] = l; });
  return Object.values(m);
}

async function _invDadosRel(inv) {
  const leit = await _invLeiturasTodas(inv), por = t => leit.filter(l => l.resultado === t).sort((a, b) => String(a.patrimonio_lido).localeCompare(String(b.patrimonio_lido)));
  const r = { inv, conf: por('CONFERIDO'), fora: por('FORA_DO_LUGAR'), naoCad: por('NAO_CADASTRADO'), ne: por('NAO_ENCONTRADO'), baix: por('BAIXADO'), totais: _invTotais(inv), concluido: inv.status === 'CONCLUÍDO' };
  if (!r.concluido) {
    const c = _invCalcular(await _invEsperados(inv), leit);
    r.ne = c.faltam.map(b => ({ bem_id: b.id, patrimonio_lido: numPat(b.patrimonio), local_esperado_id: b.local_id, observacao: '' }));
    r.totais = { esperados: c.contam.length, conferidos: c.conferidos.length, fora_do_lugar: c.foraLugar.length, nao_cadastrados: c.naoCad.length, nao_encontrados: c.faltam.length, fora_hospital: c.foraHospital.length };
  }
  r.achados = new Set([...r.conf, ...r.fora].map(l => l.bem_id));
  r.neIds = new Set(r.ne.map(l => l.bem_id));
  return r;
}

// Inventários concluídos antes deste, do mesmo setor / locais
function _invChaveEscopo(inv) {
  const e = _invEscopo(inv);
  return e.tipo + '|' + (e.setor_id || [...(e.local_ids || [])].sort().join(','));
}
async function _invAnteriores(inv) {
  const k = _invChaveEscopo(inv);
  return (await _invLista()).filter(i => i.id !== inv.id && i.status === 'CONCLUÍDO' && _invChaveEscopo(i) === k && String(i.inicio) < String(inv.inicio));
}

function _invComparacao(at, an) {
  return {
    novos: at.ne.filter(l => an.achados.has(l.bem_id)),        // estavam antes, sumiram agora
    continuam: at.ne.filter(l => an.neIds.has(l.bem_id)),       // já não estavam
    voltaram: [...at.conf, ...at.fora].filter(l => an.neIds.has(l.bem_id)), // apareceram
    linhas: [['Esperados', 'esperados'], ['Conferidos', 'conferidos'], ['Fora do lugar', 'fora_do_lugar'], ['Não cadastrados', 'nao_cadastrados'], ['Não encontrados', 'nao_encontrados']]
      .map(([n, k]) => [n, Number(an.totais[k] || 0), Number(at.totais[k] || 0)]),
  };
}

// Bloco que entra na tela do inventário
async function invBlocoRelatorio(inv) {
  const ants = await _invAnteriores(inv);
  if (!ants.some(a => a.id === _invComp.id)) _invComp.id = ants[0]?.id || '';
  return formCard(inv.status === 'CONCLUÍDO' ? 'Relatório' : 'Relatório parcial', 'documento', 'verde', `
    <div class="exp-botoes">
      <button class="btn-primario inv-btn" onclick="_invExportar('${inv.id}','pdf')">${ic('documento')} PDF</button>
      <button class="btn-secundario inv-btn" onclick="_invExportar('${inv.id}','xlsx')">${ic('grafico')} Planilha</button>
    </div>
    ${ants.length ? `<div class="campo-grupo" style="margin:14px 0 0"><label>Comparar com o anterior</label>
      <select class="campo-input" onchange="_invComp.id=this.value;_invMostrarComparacao('${inv.id}')">
        ${ants.map(a => `<option value="${a.id}" ${a.id === _invComp.id ? 'selected' : ''}>${_invData(a.fim || a.inicio)}</option>`).join('')}
      </select><div id="inv-comparacao"></div></div>`
      : '<p class="form-dica" style="margin-top:10px">Quando houver outro inventário concluído do mesmo lugar, a comparação aparece aqui.</p>'}`);
}

async function _invMostrarComparacao(invId) {
  const div = document.getElementById('inv-comparacao');
  if (!div || !_invComp.id) return;
  div.innerHTML = '<p class="form-dica" style="margin-top:8px">Comparando…</p>';
  const [inv, ant] = await Promise.all([_invObter(invId), _invObter(_invComp.id)]);
  const [at, an] = await Promise.all([_invDadosRel(inv), _invDadosRel(ant)]);
  const c = _invComparacao(at, an), bens = Object.fromEntries(((await cacheLer('bens')) || []).map(b => [b.id, b]));
  if (!div.isConnected) return;
  const lista = (t, l, cls) => `<div class="rel-grupo"><span class="${cls}">${t}</span><b>${l.length}</b></div>` +
    l.slice(0, 20).map(x => `<div class="inv-sub" style="padding:2px 0 2px 8px">${escHTML(numOuSem(x.patrimonio_lido))} · ${escHTML(bens[x.bem_id]?.descricao || '')}</div>`).join('') +
    (l.length > 20 ? `<div class="inv-sub" style="padding-left:8px">e mais ${l.length - 20} (veja no PDF)</div>` : '');
  div.innerHTML = `<table class="rel-comp"><tr><th></th><th>${_invData(ant.fim || ant.inicio)}</th><th>Este</th></tr>
      ${c.linhas.map(l => `<tr><td>${l[0]}</td><td>${l[1]}</td><td><b>${l[2]}</b></td></tr>`).join('')}</table>
    ${lista('Deixaram de ser encontrados', c.novos, 'inv-erro')}${lista('Continuam não encontrados', c.continuam, 'inv-alerta')}${lista('Voltaram a aparecer', c.voltaram, 'inv-ok')}`;
}

async function _invExportar(invId, tipo) {
  mostrarToast('Gerando relatório…', 'info');
  const inv = await _invObter(invId), r = await _invDadosRel(inv), nomes = await _invNomes();
  const bens = Object.fromEntries(((await cacheLer('bens')) || []).map(b => [b.id, b]));
  const ant = _invComp.id && (await _invAnteriores(inv)).find(a => a.id === _invComp.id);
  const lug = id => { const l = nomes.localObj(id); return l ? [nomes.setor(l.setor_id), l.nome].filter(Boolean).join(' / ') : '—'; };
  const desc = l => bens[l.bem_id]?.descricao || '', P = { t: 'Patrimônio', l: 1.4, n: true }, D = { t: 'Descrição', l: 4 };
  const t = r.totais, esp = Number(t.esperados || 0), conf = Number(t.conferidos || 0);
  const secoes = [
    { titulo: r.concluido ? 'Não encontrados' : 'Ainda não conferidos', colunas: [P, D, { t: 'Local esperado', l: 3 }, { t: 'Motivo', l: 2.6 }], linhas: r.ne.map(l => [numOuSem(l.patrimonio_lido), desc(l), lug(l.local_esperado_id), l.observacao || (r.concluido ? 'pendente de investigação' : '')]) },
    { titulo: 'Fora do lugar', colunas: [P, D, { t: 'Local cadastrado', l: 2.8 }, { t: 'Encontrado em', l: 2.8 }, { t: 'Providência', l: 2.2 }], linhas: r.fora.map(l => [numOuSem(l.patrimonio_lido), desc(l), lug(l.local_esperado_id), lug(l.local_encontrado_id), l.observacao || 'a decidir']) },
    { titulo: 'Não cadastrados', colunas: [P, { t: 'Lido em', l: 4 }, { t: 'Providência', l: 3 }], linhas: r.naoCad.map(l => [numOuSem(l.patrimonio_lido), lug(l.local_encontrado_id), l.observacao || 'a decidir']) },
    ...(r.baix.length ? [{ titulo: 'Encontrados, mas constam como desincorporados', colunas: [P, D, { t: 'Lido em', l: 4 }], linhas: r.baix.map(l => [numOuSem(l.patrimonio_lido), desc(l), lug(l.local_encontrado_id)]) }] : []),
    { titulo: 'Conferidos', colunas: [P, D, { t: 'Local', l: 3 }, { t: 'Lido em', l: 1.8 }, { t: 'Quem', l: 1.8 }], linhas: r.conf.map(l => [numOuSem(l.patrimonio_lido), desc(l), lug(l.local_encontrado_id), diaBR(l.data_hora), soNome(l.usuario || l.criado_por)]) },
  ];
  if (ant) {
    const c = _invComparacao(r, await _invDadosRel(ant)), q = _invData(ant.fim || ant.inicio), lin = l => [numOuSem(l.patrimonio_lido), desc(l)];
    secoes.push({ titulo: 'Comparação com ' + q.replace(/\//g, '-'), colunas: [{ t: 'Resultado', l: 3 }, { t: q, l: 1 }, { t: 'Este inventário', l: 1 }, { t: 'Diferença', l: 1 }], linhas: c.linhas.map(l => [...l, (l[2] > l[1] ? '+' : '') + (l[2] - l[1])]) },
      { titulo: 'Deixaram de ser encontrados', colunas: [P, D], linhas: c.novos.map(lin) },
      { titulo: 'Continuam não encontrados', colunas: [P, D], linhas: c.continuam.map(lin) },
      { titulo: 'Voltaram a aparecer', colunas: [P, D], linhas: c.voltaram.map(lin) });
  }
  exportarRelatorio({
    titulo: r.concluido ? 'Relatório de inventário' : 'Relatório parcial de inventário', sub: inv.nome, arquivo: inv.nome || 'inventario',
    info: [`Início: ${_invData(inv.inicio)}` + (inv.fim ? ` · Conclusão: ${_invData(inv.fim)}` : ' · Em andamento') + (esp ? ` · ${Math.round(conf / esp * 100)}% conferido` : '')],
    resumo: [['Esperados', esp], ['Conferidos', conf], ['Fora do lugar', +t.fora_do_lugar || 0], ['Não cadastrados', +t.nao_cadastrados || 0], [r.concluido ? 'Não encontrados' : 'Faltam', +t.nao_encontrados || 0], ['Retirados', +t.fora_hospital || 0]],
    secoes,
  }, tipo);
}
