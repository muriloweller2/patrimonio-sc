// patrimonio-sc — Comunicação com o backend Apps Script

async function chamarBackend(action, dados = {}) {
  const usuario = await authLer();
  if (!usuario) throw new Error('Não autenticado');

  const nome = typeof ajuste === 'function' ? ajuste('nome') : '';
  const body = JSON.stringify({ action, token: usuario.id_token, data: dados, nome });

  const resp = await fetch(APP_CONFIG.BACKEND_URL, {
    method: 'POST',
    // Apps Script precisa de text/plain para evitar preflight CORS
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body,
  });

  if (!resp.ok) throw new Error(`Erro HTTP ${resp.status}`);
  const json = await resp.json();
  if (!json.ok) throw new Error(json.erro || 'Erro desconhecido no servidor');
  return json;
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
  // Salvar em cache local
  await cacheSalvar('bens', res.bens || []);
  await cacheSalvar('setores', _comCadRecentes('setores', res.setores || [], inicio));
  await cacheSalvar('locais', _comCadRecentes('locais', res.locais || [], inicio));
  await cacheSalvar('grupos', _comCadRecentes('grupos', res.grupos || [], inicio));
  await cacheSalvar('subgrupos', _comCadRecentes('subgrupos', res.subgrupos || [], inicio));
  await cacheSalvar('empresas', _comCadRecentes('empresas', res.empresas || [], inicio));
  await cacheSalvar('transportadoras', _comCadRecentes('transportadoras', res.transportadoras || [], inicio));
  await cacheSalvar('responsaveisFinanceiro', _comCadRecentes('responsaveisFinanceiro', res.responsaveisFinanceiro || [], inicio));
  await cacheSalvar('pessoas', _comCadRecentes('pessoas', res.pessoas || [], inicio));
  await cacheSalvar('usuarios', res.usuarios || []);
  await cacheSalvar('config', res.config || []);
  await cacheSalvar('retiradas', res.retiradas || []);
  await cacheSalvar('retiradaItens', res.retiradaItens || []);
  await cacheSalvar('desincorporacoes', res.desincorporacoes || []);
  await cacheSalvar('desincorporacaoItens', res.desincorporacaoItens || []);
  await cacheSalvar('inventarios', res.inventarios || []);
  await cacheSalvar('inventarioItens', res.inventarioItens || []);
  await cacheSalvar('fotos', res.fotos || []);
  await cacheSalvar('documentos', res.documentos || []);
  await cacheSalvar('movimentacoes', res.movimentacoes || []);
  await cacheSalvar('componentes', res.componentes || []);
  await cacheSalvar('etiquetas', res.etiquetas || []);
  await cacheSalvar('backup', res.backup || null);
  await cacheSalvar('ultimaSincronizacao', res.carregadoEm);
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
  const res = await chamarBackend(action, dados);
  _cadRecentes.push({ chave: _CAD_CHAVE[tipo], dados: { ...dados }, em: Date.now() });
  return res;
}

// ── ENVIO DA FILA ─────────────────────────────────────────────

async function enviarFila(itens) {
  return chamarBackend('enviarFila', itens);
}

// ── UPLOAD DE ARQUIVO ─────────────────────────────────────────

async function uploadArquivo(params) {
  return chamarBackend('uploadArquivo', params);
}

// ── CÓDIGO DE RETIRADA ────────────────────────────────────────

async function gerarCodigoRetirada() {
  return chamarBackend('gerarCodigoRetirada');
}

// ── ASSINATURAS ───────────────────────────────────────────────

async function gerarLinkAssinatura(dados) {
  return chamarBackend('gerarLinkAssinatura', dados);
}
