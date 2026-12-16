// patrimonio-sc — Comunicação com o backend Apps Script

// tempo: limite de espera. O Google às vezes trava 2 minutos numa chamada; melhor desistir e tentar de novo
async function chamarBackend(action, dados = {}, { tempo = 90000, organiza = false } = {}) {
  const usuario = await authLer();
  if (!usuario) throw new Error('Não autenticado');

  const nome = typeof ajuste === 'function' ? ajuste('nome') : '';
  const body = JSON.stringify({ action, token: usuario.id_token, data: dados, nome, ...(organiza ? { organiza: true } : {}) });

  const ctl = new AbortController();
  const relogio = setTimeout(() => ctl.abort(), tempo);
  try {
  const resp = await fetch(APP_CONFIG.BACKEND_URL, {
    method: 'POST',
    // Apps Script precisa de text/plain para evitar preflight CORS
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body,
    signal: ctl.signal,
    keepalive: body.length < 30000, // termina de enviar mesmo se a pessoa trocar para o WhatsApp
  });

  if (!resp.ok) throw new Error(`Erro HTTP ${resp.status}`);
  const json = await resp.json();
  if (!json.ok) {
    const e = new Error(json.erro || 'Erro desconhecido no servidor');
    e.definitivo = !json.excecao; // recusado pela regra (não adianta repetir)
    throw e;
  }
  return json;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('O servidor demorou demais para responder');
    throw e;
  } finally { clearTimeout(relogio); }
}

// ── CARGA INICIAL ─────────────────────────────────────────────

// Cadastros salvos enquanto uma sincronização estava a caminho: a resposta dela ainda não os tem,
// então entram de novo na lista (senão sumiam da tela logo depois de salvos)
let _cadRecentes = [];
function _comCadRecentes(chave, lista, inicio) {
  for (const r of _cadRecentes) {
    if (r.chave !== chave || r.em < inicio) continue;
    const i = lista.findIndex(x => x.id === r.dados.id);
    if (i >= 0) lista[i] = { ...lista[i], ...r.dados }; else lista.push({ ...r.dados });
  }
  return lista;
}

async function carregarTudo() {
  const inicio = Date.now();
  const res = await chamarBackend('carregarTudo');
  // Cadastros ainda a caminho contam como recentes (a planilha não os tem)
  const aCaminho = (await saidaListar()).filter(o => o.cad).map(o => ({ chave: _CAD_CHAVE[o.cad], dados: o.dados, em: Infinity }));
  _cadRecentes = _cadRecentes.filter(r => r.em !== Infinity).concat(aCaminho);
  // Salvar em cache local
  await cacheSalvarVarios({
    'bens': res.bens || [],
    'setores': _comCadRecentes('setores', res.setores || [], inicio),
    'locais': _comCadRecentes('locais', res.locais || [], inicio),
    'grupos': _comCadRecentes('grupos', res.grupos || [], inicio),
    'subgrupos': _comCadRecentes('subgrupos', res.subgrupos || [], inicio),
    'empresas': _comCadRecentes('empresas', res.empresas || [], inicio),
    'transportadoras': _comCadRecentes('transportadoras', res.transportadoras || [], inicio),
    'responsaveisFinanceiro': _comCadRecentes('responsaveisFinanceiro', res.responsaveisFinanceiro || [], inicio),
    'pessoas': _comCadRecentes('pessoas', res.pessoas || [], inicio),
    'usuarios': res.usuarios || [],
    'config': res.config || [],
    'retiradas': res.retiradas || [],
    'retiradaItens': res.retiradaItens || [],
    'desincorporacoes': res.desincorporacoes || [],
    'desincorporacaoItens': res.desincorporacaoItens || [],
    'doacoes': res.doacoes || [],
    'doacaoItens': res.doacaoItens || [],
    'inventarios': res.inventarios || [],
    'inventarioItens': res.inventarioItens || [],
    'fotos': res.fotos || [],
    'documentos': res.documentos || [],
    'movimentacoes': res.movimentacoes || [],
    'componentes': res.componentes || [],
    'etiquetas': res.etiquetas || [],
    'backup': res.backup || null,
    'ultimaSincronizacao': res.carregadoEm,
  });
  if (res.perfil) localStorage.setItem('perfil', res.perfil); else localStorage.removeItem('perfil');
  aplicarPerfil();
  localStorage.setItem('backend_meta', JSON.stringify({ versao_backend: res.versao_backend || '', planilha_url: res.planilha_url || '' }));
  return res;
}

// ── CADASTROS (envio automático) ──────────────────────────────

async function salvarCadastro(tipo, dados) {
  const acoes = {
    setor: 'salvarSetor', local: 'salvarLocal',
    grupo: 'salvarGrupo', subgrupo: 'salvarSubgrupo',
    empresa: 'salvarEmpresa', transportadora: 'salvarTransportadora',
    responsavelFinanceiro: 'salvarResponsavelFinanceiro', pessoa: 'salvarPessoa',
  };
  const action = acoes[tipo];
  if (!action) throw new Error(`Tipo desconhecido: ${tipo}`);
  // Fica guardado no celular e sobe sozinho em segundo plano (js/saida.js): a tela não espera a planilha
  await saidaAdicionar(action, 'cadastros', { ...dados }, { cad: tipo });
  return { ok: true, id: dados.id };
}

// ── ENVIO DA FILA ─────────────────────────────────────────────

async function enviarFila(itens) {
  return chamarBackend('enviarFila', itens, { organiza: _appOrganiza() });
}

// Depois do envio, o próprio app manda a planilha se organizar (nomes, links das fotos, ordem, Por setor).
// A marca fica no celular: se o app fechar no meio, termina na próxima abertura.
const _appOrganiza = () => _servidorTem('2026-12-15d');
let _organizando = null, _organizarDeNovo = false;
function organizarPlanilha() {
  if (!_appOrganiza()) return Promise.resolve();
  localStorage.setItem('organizar_planilha', '1');
  if (_organizando) { _organizarDeNovo = true; return _organizando; }
  _organizando = (async () => {
    try {
      do {
        _organizarDeNovo = false;
        await chamarBackend('organizarPlanilha', {}, { tempo: 180000 });
      } while (_organizarDeNovo);
      localStorage.removeItem('organizar_planilha');
    } catch (e) { console.warn('Organizar planilha:', e.message); }
    finally { _organizando = null; }
  })();
  return _organizando;
}
function retomarOrganizacao() {
  if (localStorage.getItem('organizar_planilha') && navigator.onLine) organizarPlanilha();
}
window.addEventListener('online', () => setTimeout(retomarOrganizacao, 3000));

// ── UPLOAD DE ARQUIVO ─────────────────────────────────────────

async function uploadArquivo(params) {
  return chamarBackend('uploadArquivo', params, { organiza: _appOrganiza() });
}

// Até 3 arquivos ao mesmo tempo; uma falha passageira tenta mais uma vez (o upload_id evita gravar em dobro)
let _upAtivos = 0;
const _upEspera = [];
async function uploadNaVez(params) {
  if (_upAtivos >= 3) await new Promise(ok => _upEspera.push(ok)); else _upAtivos++;
  try {
    try { return await uploadArquivo(params); }
    catch (e) {
      if (e.definitivo || /demorou/.test(e.message)) throw e;
      await new Promise(ok => setTimeout(ok, 1500));
      return await uploadArquivo(params);
    }
  } finally { const prox = _upEspera.shift(); if (prox) prox(); else _upAtivos--; }
}

// ── CÓDIGO DE RETIRADA ────────────────────────────────────────

async function gerarCodigoRetirada() {
  return chamarBackend('gerarCodigoRetirada');
}

// ── ASSINATURAS ───────────────────────────────────────────────

async function gerarLinkAssinatura(dados) {
  return chamarBackend('gerarLinkAssinatura', dados);
}
