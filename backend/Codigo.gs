// patrimonio-sc — Backend Google Apps Script
// Etapa 1: criação da planilha + importação dos bens atuais
// Versão: 2026-12-11d

// ─── CONFIGURAÇÃO ────────────────────────────────────────────────────────────

const CONFIG = {
  SPREADSHEET_ID: '1HE3-fPd6DDvvJ5XtTQp_SNPDJjM7T5RF1i2lZA5SvsM', // Preencher após criar a planilha
  DRIVE_ROOT_FOLDER: 'Patrimônio SC', // Pasta raiz no Drive
};

// ─── INICIALIZAÇÃO DA PLANILHA ────────────────────────────────────────────────

// Executar UMA VEZ para criar todas as abas.
// Vai no menu: Executar > criarPlanilha
function criarPlanilha() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const abas = [
    {
      nome: 'Bens',
      colunas: [
        'id','patrimonio','patrimonio_alternativo','descricao',
        'grupo_id','subgrupo_id','setor_id','local_id',
        'estado_conservacao','status',
        'marca','modelo','numero_serie','valor','observacoes',
        'lancado_wareline','pasta_drive',
        'criado_em','criado_por','aquisicao','aquisicao_empresa_id'
      ]
    },
    {
      nome: 'Fotos',
      colunas: ['id','bem_id','link_original','link_editada','legenda','ordem','criado_em','criado_por']
    },
    {
      nome: 'Documentos',
      colunas: ['id','bem_id','tipo','link','paginas','criado_em','criado_por']
    },
    {
      nome: 'Movimentacoes',
      colunas: ['id','bem_id','tipo','detalhes','data_hora','usuario','criado_em','criado_por']
    },
    {
      nome: 'Setores',
      colunas: ['id','nome','ativo','criado_em','criado_por']
    },
    {
      nome: 'Locais',
      colunas: ['id','setor_id','nome','ativo','criado_em','criado_por']
    },
    {
      nome: 'Grupos',
      colunas: ['id','nome','ativo','criado_em','criado_por']
    },
    {
      nome: 'Subgrupos',
      colunas: ['id','grupo_id','nome','ativo','criado_em','criado_por']
    },
    {
      nome: 'Empresas',
      colunas: ['id','nome','cnpj','telefone','ativo','criado_em','criado_por']
    },
    {
      nome: 'Transportadoras',
      colunas: ['id','nome','telefone','ativo','criado_em','criado_por']
    },
    {
      nome: 'ResponsaveisFinanceiro',
      colunas: ['id','nome','cargo','ativo','criado_em','criado_por']
    },
    {
      nome: 'Pessoas',
      colunas: ['id','nome','cargo','whatsapp','documento','ativo','criado_em','criado_por','empresa_id']
    },
    {
      nome: 'Retiradas',
      colunas: [
        'id','codigo','destino_empresa_id','motivo','previsao_retorno',
        'retirado_por_nome','retirado_por_documento','transportadora_id',
        'status','link_termo','pasta_drive','criado_em','criado_por'
      ]
    },
    {
      nome: 'RetiradaItens',
      colunas: ['id','retirada_id','bem_id','retornou_em','criado_em','criado_por']
    },
    {
      nome: 'Assinaturas',
      colunas: [
        'id','termo_tipo','termo_id','papel','nome','documento',
        'assinado_em','link_unico','expira_em','usado','criado_em','criado_por'
      ]
    },
    {
      nome: 'Inventarios',
      colunas: ['id','nome','escopo','inicio','fim','status','totais','criado_em','criado_por']
    },
    {
      nome: 'InventarioItens',
      colunas: [
        'id','inventario_id','bem_id','patrimonio_lido','resultado',
        'local_esperado_id','local_encontrado_id','data_hora','usuario','observacao',
        'criado_em','criado_por'
      ]
    },
    {
      nome: 'Usuarios',
      colunas: ['email','nome','perfil','ativo','criado_em','criado_por']
    },
    {
      nome: 'Componentes',
      colunas: ['id','bem_id','nome','observacao','criado_em','criado_por']
    },
    {
      nome: 'Etiquetas',
      colunas: ['id','bem_id','componente_id','copias','impresso_em','impresso_por','tamanho','impressora','criado_em','criado_por']
    },
    {
      nome: 'Config',
      colunas: ['chave','valor','atualizado_em']
    },
  ];

  // Remove aba padrão "Página1" se existir e estiver vazia
  const abasPadrao = ss.getSheets().filter(s => s.getName() === 'Página1' || s.getName() === 'Sheet1');

  for (const def of abas) {
    let aba = ss.getSheetByName(def.nome);
    if (!aba) {
      aba = ss.insertSheet(def.nome);
      Logger.log(`Criada aba: ${def.nome}`);
    } else {
      Logger.log(`Aba já existe (mantida): ${def.nome}`);
    }
    // Escreve cabeçalho apenas se a aba estiver vazia
    if (aba.getLastRow() === 0) {
      aba.appendRow(def.colunas);
      aba.getRange(1, 1, 1, def.colunas.length)
        .setFontWeight('bold')
        .setBackground('#0F6E56')
        .setFontColor('#FFFFFF');
      aba.setFrozenRows(1);
    }
  }

  // Remove abas padrão após criar as nossas
  for (const aba of abasPadrao) {
    if (ss.getSheets().length > 1) {
      ss.deleteSheet(aba);
    }
  }

  // Config inicial
  const abaConfig = ss.getSheetByName('Config');
  if (abaConfig.getLastRow() <= 1) {
    const agora = new Date().toISOString();
    abaConfig.appendRow(['versao_app', '1.0.0', agora]);
    abaConfig.appendRow(['nome_hospital', 'Irmandade Santa Casa de Presidente Venceslau', agora]);
    abaConfig.appendRow(['sigla_hospital', 'ISC', agora]);
    abaConfig.appendRow(['envio_dados_moveis', 'Sim', agora]);
    abaConfig.appendRow(['incluir_responsavel_patrimonio_no_termo', 'Nao', agora]);
    abaConfig.appendRow(['tema', 'Automatico', agora]);
    abaConfig.appendRow(['prazo_assinatura_horas', '48', agora]);
    abaConfig.appendRow(['bem_sai_fora_hospital', 'confirmacao_usuario', agora]);
  }

  SpreadsheetApp.getUi().alert(
    '✅ Planilha criada!\n\n' +
    'Abas criadas: ' + abas.map(a => a.nome).join(', ') + '\n\n' +
    'Próximo passo: copie o ID desta planilha e cole em CONFIG.SPREADSHEET_ID no Codigo.gs.'
  );
}

// ─── PROTEÇÃO DOS CABEÇALHOS ──────────────────────────────────────────────────

function protegerCabecalhos() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const eu = Session.getActiveUser().getEmail();

  for (const aba of ss.getSheets()) {
    const prot = aba.getRange(1, 1, 1, aba.getLastColumn()).protect();
    prot.setDescription('Cabeçalho — não editar');
    prot.addEditor(eu);
    prot.removeEditors(prot.getEditors().filter(e => e.getEmail() !== eu));
    if (prot.canDomainEdit()) prot.setDomainEdit(false);
  }
  SpreadsheetApp.getUi().alert('Cabeçalhos protegidos.');
}

// ─── ROTAS DA API (doPost) ────────────────────────────────────────────────────

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const { action, token, data } = body;
    _APP_ORGANIZA = body.organiza === true;

    // Termo pelo link do WhatsApp: público, só com o código único do link
    if (action === 'verTermo')       return resposta(verTermo(data || {}));
    if (action === 'responderTermo') return resposta(responderTermo(data || {}));
    if (action === 'fecharTermo')    return resposta(fecharTermo(data || {}));
    if (action === 'assinarTermoLink') return resposta(assinarTermoLink(data || {}));

    // Autenticação por token de identidade Google
    const email = verificarToken(token);
    if (!email) return resposta({ ok: false, erro: 'Não autorizado' });

    _PERFIL = _perfilDe(email);
    if (!_PERFIL) return resposta({ ok: false, erro: 'Email não autorizado' });

    // Quem fez: nome escolhido em Ajustes + e-mail (o e-mail continua sendo a identidade)
    const nomeAj = String(body.nome || '').replace(/[<>()]/g, '').trim().slice(0, 60);
    const quem = nomeAj ? nomeAj + ' (' + email + ')' : email;

    // Textos livres (descrição, marca, nomes...) gravados sempre em MAIÚSCULAS
    if (data && typeof data === 'object') _maiusculas(data);

    const negado = _semPermissao(action, data);
    const r = negado ? { ok: false, erro: negado } : _rota(action, data, quem, email);
    _registrarAcao(action, data, r, quem);
    return resposta(r);
  } catch (err) {
    // excecao: erro passageiro (trava, Google fora do ar): o app tenta de novo sozinho
    Logger.log(err.stack); return resposta({ ok: false, excecao: true, erro: err.message });
  }
}

function _rota(action, data, quem, email) {
  switch (action) {

      // ── Leitura geral (carga inicial do app) ──
      case 'carregarTudo':       return (carregarTudo(email));
      case 'lerInventarioItens': return (lerInventarioItens(data));

      // ── Cadastros (envio automático) ──
      case 'salvarSetor':        return (salvarCadastroItem('Setores', data, quem));
      case 'salvarLocal':        return (salvarCadastroItem('Locais', data, quem));
      case 'salvarGrupo':        return (salvarCadastroItem('Grupos', data, quem));
      case 'salvarSubgrupo':     return (salvarCadastroItem('Subgrupos', data, quem));
      case 'salvarEmpresa':      return (salvarCadastroItem('Empresas', data, quem));
      case 'salvarTransportadora': return (salvarCadastroItem('Transportadoras', data, quem));
      case 'salvarResponsavelFinanceiro': return (salvarCadastroItem('ResponsaveisFinanceiro', data, quem));
      case 'salvarPessoa':       return (salvarPessoa(data, quem));

      // ── Fila de pendências (envio manual) ──
      case 'enviarFila':         return (processarFila(data, quem));

      // ── Retiradas (código sequencial do servidor) ──
      case 'gerarCodigoRetirada': return (gerarCodigoRetirada(quem));

      // ── Link de assinatura ──
      case 'gerarLinkAssinatura': return (gerarLinkAssinatura(data, quem));
      case 'registrarAssinatura': return (registrarAssinatura(data));

      // ── Termo de retirada com aprovação ──
      case 'criarTermoRetirada': return (criarTermoRetirada(data, quem));
      case 'statusTermo':        return (statusTermo(data));
      case 'lembrarPessoas':     return (lembrarPessoas(data, quem));
      case 'novidadesTermos':    return (novidadesTermos(data || {}));
      case 'novoLinkTermo':      return (novoLinkTermo(data));
      case 'pedirCiencia':       return (pedirCiencia(data, quem));
      case 'assinarTermo':       return (assinarTermo(data, quem));
      case 'gerarPdfTermo':      return (gerarPdfTermoAgora(data));

      // ── Desincorporação (baixa) com termo de ciência ──
      case 'criarTermoDesincorporacao': return (criarTermoDesincorporacao(data, quem));
      case 'estornarDesincorporacao': return (estornarDesincorporacao(data, quem));

      // ── Doação recebida: incorpora os bens e gera o termo ──
      case 'criarTermoDoacao':   return (criarTermoDoacao(data, quem));

      // ── Lançamentos no Wareline e cópia de segurança ──
      case 'marcarLancamentos':  return (marcarLancamentos(data, quem));
      case 'fazerBackup':        return ({ ok: true, backup: fazerBackup() });
      case 'configurarBackup':   return ({ ok: true, backup: configurarBackup(data.ativo === true) });

      // ── Upload de arquivo para Drive ──
      // ── Usuários e registro de ações ──
      case 'salvarUsuario':      return (salvarUsuario(data, quem));
      case 'lerRegistro':        return (lerRegistro());

      case 'organizarPlanilha':  return (organizarPlanilha());
      case 'uploadArquivo':      return (uploadArquivo(data, quem));
      case 'baixarArquivo':      return (baixarArquivo(data));

      default:
        return ({ ok: false, erro: `Ação desconhecida: ${action}` });
    }
}

// ─── PERFIS DE ACESSO ─────────────────────────────────────────────────────────
// ADMIN: tudo. OPERADOR: movimenta os bens. CONSULTA: só lê. Vale aqui no servidor, não só na tela.

let _PERFIL = '';
const PERFIL_NOME = { ADMIN: 'Administrador', OPERADOR: 'Operador', CONSULTA: 'Consulta' };
const ACOES_CONSULTA = ['carregarTudo', 'lerInventarioItens', 'baixarArquivo', 'statusTermo', 'novidadesTermos'];
const ACOES_OPERADOR = ['enviarFila', 'uploadArquivo', 'organizarPlanilha', 'gerarCodigoRetirada', 'gerarLinkAssinatura', 'registrarAssinatura',
  'criarTermoRetirada', 'criarTermoDoacao', 'lembrarPessoas', 'novoLinkTermo', 'pedirCiencia', 'assinarTermo', 'gerarPdfTermo', 'marcarLancamentos'];
// Empresas e pessoas surgem no meio de uma retirada: o operador cria, mas não renomeia nem desativa
const ACOES_CADASTRO_OPERADOR = { salvarEmpresa: 'Empresas', salvarTransportadora: 'Transportadoras', salvarResponsavelFinanceiro: 'ResponsaveisFinanceiro', salvarPessoa: 'Pessoas' };
const FILA_SO_ADMIN = ['BAIXA', 'DESINCORPORACAO'];

const _semFormula = v => /^\s*[\d=+\-@.,']/.test(v) ? "'" + v : v;
const _ativoTxt = v => v === true || String(v).toUpperCase() === 'TRUE';
function _perfilTxt(v) {
  const t = _semAcento(v).toUpperCase().trim();
  return /^ADM/.test(t) ? 'ADMIN' : /^OPER/.test(t) ? 'OPERADOR' : /^CONS/.test(t) ? 'CONSULTA' : '';
}

// '' = não autorizado. Perfil em branco ou desconhecido só consulta, a não ser que ainda não exista nenhum administrador
function _perfilDe(email) {
  const cache = CacheService.getScriptCache(), k = 'perf_' + String(email).toLowerCase();
  const ja = cache.get(k);
  if (ja) return ja;
  const us = _lerObjs('Usuarios').filter(u => _ativoTxt(u.ativo));
  const eu = us.find(u => String(u.email).trim().toLowerCase() === String(email).toLowerCase());
  if (!eu) { Logger.log('Não autorizado ou inativo: ' + email); return ''; }
  const p = _perfilTxt(eu.perfil) || (us.some(u => _perfilTxt(u.perfil) === 'ADMIN') ? 'CONSULTA' : 'ADMIN');
  cache.put(k, p, 300);
  return p;
}

// Devolve o motivo da recusa, ou '' se pode
function _semPermissao(action, data) {
  if (_PERFIL === 'ADMIN' || ACOES_CONSULTA.includes(action)) return '';
  const nao = `O perfil ${PERFIL_NOME[_PERFIL]} não pode fazer isso`;
  if (_PERFIL !== 'OPERADOR') return nao;
  if (action === 'uploadArquivo') return /_baixa$/.test(String((data || {}).tipo_doc)) ? nao : '';
  if (ACOES_OPERADOR.includes(action)) return '';
  const aba = ACOES_CADASTRO_OPERADOR[action];
  if (!aba || !data || data.ativo === false) return nao;
  const atual = data.id && _abaSS(aba) ? _lerObjs(aba).find(o => o.id === data.id) : null;
  return !atual || (_ativoTxt(atual.ativo) && _normNome(atual.nome) === _normNome(data.nome)) ? '' : nao;
}

function _listaUsuarios() {
  return _lerObjs('Usuarios').filter(u => u.email).map(u => ({ email: String(u.email).trim().toLowerCase(), nome: u.nome, perfil: _perfilTxt(u.perfil), ativo: _ativoTxt(u.ativo) }));
}

function salvarUsuario(dados, quem) {
  const email = String(dados.email || '').trim().toLowerCase(), nome = String(dados.nome || '').trim().slice(0, 60), perfil = String(dados.perfil || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || /^[=+\-@]/.test(email)) return { ok: false, erro: 'E-mail inválido' };
  if (!nome) return { ok: false, erro: 'Informe o nome' };
  if (!PERFIL_NOME[perfil]) return { ok: false, erro: 'Perfil inválido' };
  const ativo = dados.ativo === true;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const us = _listaUsuarios();
    if (!(perfil === 'ADMIN' && ativo) && !us.some(u => u.email !== email && u.ativo && u.perfil === 'ADMIN'))
      return { ok: false, erro: 'Precisa sobrar pelo menos um administrador ativo' };
    const aba = _abaSS('Usuarios'), [h, ...rows] = aba.getDataRange().getValues();
    const c = { email: h.indexOf('email'), nome: h.indexOf('nome'), perfil: h.indexOf('perfil'), ativo: h.indexOf('ativo') };
    if (Object.keys(c).some(k => c[k] < 0)) return { ok: false, erro: 'A aba Usuarios está sem as colunas email, nome, perfil e ativo' };
    const campos = { nome: _semFormula(nome), perfil: PERFIL_NOME[perfil].toLowerCase(), ativo };
    let achou = false;
    rows.forEach((r, i) => {
      if (String(r[c.email]).trim().toLowerCase() !== email) return;
      achou = true;
      Object.keys(campos).forEach(k => aba.getRange(i + 2, c[k] + 1).setValue(campos[k]));
    });
    if (!achou) {
      const novo = { email, ...campos, criado_em: new Date().toISOString(), criado_por: quem };
      aba.appendRow(h.map(k => novo[k] !== undefined ? novo[k] : ''));
    }
    SpreadsheetApp.flush();
    CacheService.getScriptCache().remove('perf_' + email);
    return { ok: true, usuarios: _listaUsuarios() };
  } finally { lock.releaseLock(); }
}

// ─── REGISTRO DE AÇÕES ────────────────────────────────────────────────────────
// Uma linha por ação que grava, de todos os perfis, e também o que foi recusado. Aba "Registro".

const REGISTRO_COLS = ['quando', 'quem', 'perfil', 'acao', 'item', 'resultado'];
const REGISTRO_NOME = {
  INCORPORACAO: 'Incorporou', ALTERACAO: 'Alterou', TRANSFERENCIA: 'Transferiu', RETIRADA: 'Retirou', RETORNO: 'Registrou retorno', BAIXA: 'Deu baixa',
  DESINCORPORACAO: 'Desincorporou', RASCUNHO: 'Salvou rascunho', INVENTARIO: 'Inventário', INVENTARIO_ITEM: 'Conferiu no inventário', COMPONENTE: 'Componente',
  ETIQUETA: 'Etiqueta', ANEXO: 'Anexou arquivo', FOTO_RETIRADA: 'Foto na retirada',
  enviarFila: 'Envio de pendências', salvarSetor: 'Cadastro de setor', salvarLocal: 'Cadastro de local', salvarGrupo: 'Cadastro de grupo', salvarSubgrupo: 'Cadastro de subgrupo',
  salvarEmpresa: 'Cadastro de empresa', salvarTransportadora: 'Cadastro de transportadora', salvarResponsavelFinanceiro: 'Cadastro de responsável', salvarPessoa: 'Cadastro de pessoa',
  criarTermoRetirada: 'Retirou (termo)', criarTermoDesincorporacao: 'Desincorporou (termo)', criarTermoDoacao: 'Recebeu doação (termo)', estornarDesincorporacao: 'Estornou desincorporação',
  assinarTermo: 'Colheu assinatura', pedirCiencia: 'Pediu ciência', marcarLancamentos: 'Marcou lançamentos',
  salvarUsuario: 'Usuário do app', fazerBackup: 'Fez cópia de segurança', configurarBackup: 'Mudou a cópia diária', zerarDados: 'Zerou os dados',
};
// Não são ações da pessoa (o app faz sozinho) ou já aparecem junto de outra
const REGISTRO_FORA = ACOES_CONSULTA.concat(['organizarPlanilha', 'uploadArquivo', 'lembrarPessoas', 'gerarCodigoRetirada', 'novoLinkTermo', 'gerarLinkAssinatura', 'registrarAssinatura', 'gerarPdfTermo', 'lerRegistro']);

function _registrarAcao(action, data, r, quem) {
  try {
    if (REGISTRO_FORA.includes(action)) return;
    const linhas = [], agora = new Date().toISOString();
    let bens = null;
    const item = (d, res) => {
      d = d || {};
      const codigo = (res && res.codigo) || d.codigo || '';
      let p = d.patrimonio, t = d.descricao || d.nome || '';
      if (d.doacao) t = [d.doacao.empresa_nome, ...(d.doacao.itens || []).slice(0, 10).map(i => `${_numTxt(i.patrimonio)} ${i.descricao}`)].filter(Boolean).join(' · ');
      const ids = [].concat(d.bem_id || [], d.bens_ids || [], (d.retirada || d.desincorporacao || {}).bens_ids || []);
      if (!p && !t && ids.length) {
        bens = bens || _lerObjs('Bens');
        t = ids.slice(0, 10).map(id => { const b = bens.find(x => x.id === id); return b ? `${_numTxt(b.patrimonio)} ${b.descricao}` : ''; }).filter(Boolean).join(' · ') + (ids.length > 10 ? ` e mais ${ids.length - 10}` : '');
      }
      return [codigo, p ? _pat(p) : '', t, d.ativo === false ? '(desativado)' : ''].filter(Boolean).join(' ').slice(0, 400);
    };
    const por = (a, d, res) => {
      if (res && (res.repetido || res.duplicado)) return; // reenvio do mesmo
      const ok = res && res.ok;
      if (a === 'INVENTARIO_ITEM' && ok) return; // já tem aba própria, com quem conferiu
      let txt = item(d, res);
      if (a === 'salvarUsuario') txt = `${d.email} · ${PERFIL_NOME[d.perfil] || d.perfil}${d.ativo ? '' : ' (desativado)'}`;
      linhas.push([agora, _semFormula(quem), PERFIL_NOME[_PERFIL] || '', REGISTRO_NOME[a] || a, _semFormula(txt), ok ? '' : 'RECUSADO: ' + ((res && res.erro) || '')]);
    };
    if (action === 'enviarFila' && r.resultados) r.resultados.forEach((res, i) => { const it = (data || []).find(x => x.id === res.id) || data[i] || {}; por(it.action, it.data, res); });
    else por(action, data, r);
    if (!linhas.length) return;
    const aba = _abaRegistro();
    linhas.forEach(l => aba.appendRow(l));
  } catch (e) { Logger.log('Registro: ' + e.message); } // nunca atrapalha a ação
}

function _abaRegistro() {
  const ss = _planilha();
  let aba = ss.getSheetByName('Registro');
  if (!aba) {
    aba = ss.insertSheet('Registro', ss.getSheets().length);
    aba.appendRow(REGISTRO_COLS);
    aba.getRange(1, 1, 1, REGISTRO_COLS.length).setFontWeight('bold').setBackground('#0F6E56').setFontColor('#FFFFFF');
    aba.setFrozenRows(1);
    aba.protect().setDescription('Registro de ações').setWarningOnly(true);
  }
  return aba;
}

function lerRegistro() {
  const aba = _abaSS('Registro'), ult = aba ? aba.getLastRow() : 0;
  if (ult < 2) return { ok: true, linhas: [] };
  const ini = Math.max(2, ult - 199);
  return { ok: true, linhas: aba.getRange(ini, 1, ult - ini + 1, REGISTRO_COLS.length).getValues().reverse()
    .map(r => { const o = {}; REGISTRO_COLS.forEach((k, i) => o[k] = r[i] instanceof Date ? r[i].toISOString() : String(r[i])); return o; }) };
}

// Abre a planilha uma vez só por pedido (abrir de novo a cada leitura deixa tudo lento)
let _PLANILHA = null;
function _planilha() { return _PLANILHA || (_PLANILHA = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID)); }

function resposta(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ─── AUTENTICAÇÃO ─────────────────────────────────────────────────────────────

// Client ID fixo (evita ler planilha a cada requisição)
const GOOGLE_CLIENT_ID = '111190799799-vfo3e5ac2bgr1j80g4lv7eh1m04cbg1j.apps.googleusercontent.com';

function verificarToken(token) {
  if (!token) return null;
  // Mesmo token já conferido há pouco: não pergunta ao Google de novo (economiza ~0,5 s por ação)
  const chave = 'tok_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token));
  const cache = CacheService.getScriptCache();
  const ja = cache.get(chave);
  if (ja) return ja;
  const email = _verificarTokenGoogle(token);
  if (email) cache.put(chave, email, 1800);
  return email;
}

function _verificarTokenGoogle(token) {
  try {
    const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`;
    const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    const texto = resp.getContentText();
    const info = JSON.parse(texto);

    if (resp.getResponseCode() !== 200) {
      Logger.log('tokeninfo erro: ' + texto);
      return null;
    }
    if (info.aud !== GOOGLE_CLIENT_ID) {
      Logger.log('aud diverge. Esperado: ' + GOOGLE_CLIENT_ID + ' | Recebido: ' + info.aud);
      return null;
    }
    if (String(info.email_verified) !== 'true') return null;
    return info.email;
  } catch (e) {
    Logger.log('verificarToken erro: ' + e.message);
    return null;
  }
}

function obterClientId() {
  return GOOGLE_CLIENT_ID;
}


// ─── CARGA INICIAL ────────────────────────────────────────────────────────────

function carregarTudo(email) {
  _gravarPendentes();
  const ss = _planilha();

  const lerAba = (nome) => {
    const aba = ss.getSheetByName(nome);
    if (!aba || aba.getLastRow() <= 1) return [];
    const [header, ...rows] = aba.getDataRange().getValues();
    return rows.map(r => {
      const obj = {};
      header.forEach((k, i) => obj[k] = r[i]);
      return obj;
    });
  };

  return {
    ok: true,
    bens: lerAba('Bens').map(b => { COLS_PAT.forEach(k => { if (b[k] !== '') b[k] = _pat(b[k]); }); return b; }),
    setores: lerAba('Setores'),
    locais: lerAba('Locais'),
    grupos: lerAba('Grupos'),
    subgrupos: lerAba('Subgrupos'),
    empresas: lerAba('Empresas'),
    transportadoras: lerAba('Transportadoras'),
    responsaveisFinanceiro: lerAba('ResponsaveisFinanceiro'),
    pessoas: lerAba('Pessoas'),
    usuarios: _PERFIL === 'ADMIN' ? _listaUsuarios() : [],
    config: lerAba('Config'),
    retiradas: lerAba('Retiradas'),
    retiradaItens: lerAba('RetiradaItens'),
    desincorporacoes: lerAba('Desincorporacoes'),
    desincorporacaoItens: lerAba('DesincorporacaoItens'),
    doacoes: lerAba('Doacoes'),
    doacaoItens: lerAba('DoacaoItens'),
    inventarios: lerAba('Inventarios'),
    inventarioItens: _itensInventariosAbertos(),
    fotos: lerAba('Fotos'),
    documentos: lerAba('Documentos'),
    movimentacoes: lerAba('Movimentacoes'),
    carregadoEm: new Date().toISOString(),
    versao_backend: '2026-12-17b',
    perfil: _PERFIL,
    componentes: lerAba('Componentes'),
    etiquetas: lerAba('Etiquetas'),
    backup: _backupInfo(),
    planilha_url: ss.getUrl(),
  };
}

// ─── SALVAR ITEM DE CADASTRO ──────────────────────────────────────────────────

// Leituras dos inventários em andamento (para retomar em outro celular)
function _itensInventariosAbertos() {
  const abertos = new Set(_lerObjs('Inventarios').filter(i => i.status !== 'CONCLUÍDO').map(i => i.id));
  return abertos.size ? _lerObjs('InventarioItens').filter(i => abertos.has(i.inventario_id)) : [];
}

function salvarItem(nomeAba, dados, email) {
  const ss = _planilha();
  const aba = ss.getSheetByName(nomeAba);
  const header = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];

  const agora = new Date().toISOString();
  dados.criado_em = dados.criado_em || agora;
  dados.criado_por = email;

  // Verificar duplicidade por id
  if (dados.id) {
    const ids = aba.getLastRow() > 1
      ? aba.getRange(2, 1, aba.getLastRow() - 1, 1).getValues().flat()
      : [];
    if (ids.includes(dados.id)) {
      return { ok: true, duplicado: true, mensagem: 'Item já existe (ignorado)' };
    }
  } else {
    dados.id = Utilities.getUuid();
  }

  const linha = header.map(k => dados[k] !== undefined ? _celPat(k, dados[k]) : '');
  aba.appendRow(linha);
  return { ok: true, id: dados.id };
}

// ─── CADASTROS: cria ou atualiza, sem nomes repetidos ─────────────────────────

function _normNome(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

// ─── MAIÚSCULAS ───────────────────────────────────────────────────────────────
// Só estes campos viram maiúsculas. Ficam como digitados: e-mail, links, ids,
// motivos de botão (Conserto, Outro...), textos do termo, nomes de arquivo.
const CAMPOS_MAIUSC = ['descricao', 'marca', 'modelo', 'numero_serie', 'observacoes', 'observacao',
  'nome', 'legenda', 'cargo', 'documento', 'retirado_por_nome', 'retirado_por_documento',
  'responsavel_nome', 'responsavel_cargo', 'justificativa', 'justificativa_numero', 'destino_empresa_nome', 'motivo_detalhe', 'detalhe'];

function _maiusculas(obj, prof) {
  prof = prof || 0;
  if (!obj || typeof obj !== 'object' || prof > 6) return obj;
  Object.keys(obj).forEach(k => {
    const v = obj[k];
    if (typeof v === 'string') {
      if (CAMPOS_MAIUSC.includes(k) && !/^(data:|https?:)/i.test(v)) obj[k] = v.toUpperCase();
    } else if (v && typeof v === 'object') {
      _maiusculas(v, prof + 1);
    }
  });
  return obj;
}

// Menu: passa para MAIÚSCULAS os textos que já estão na planilha (uma vez só)
function menuConverterMaiusculas() {
  const ui = SpreadsheetApp.getUi();
  const ok = ui.alert('Passar para MAIÚSCULAS',
    'Converte descrição, marca, modelo, nº de série, observações, nomes de setores/locais/grupos/empresas/pessoas e legendas das fotos.\n\nE-mails, links e motivos não mudam. Faça uma cópia de segurança antes. Continuar?',
    ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  const abas = ['Bens', 'Setores', 'Locais', 'Grupos', 'Subgrupos', 'Empresas', 'Transportadoras',
    'ResponsaveisFinanceiro', 'Pessoas', 'Fotos', 'Componentes'];
  let total = 0;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    abas.forEach(nome => {
      const aba = _planilha().getSheetByName(nome);
      if (!aba || aba.getLastRow() < 2) return;
      const header = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
      header.forEach((h, c) => {
        if (!CAMPOS_MAIUSC.includes(String(h).trim())) return;
        const rg = aba.getRange(2, c + 1, aba.getLastRow() - 1, 1);
        const vals = rg.getValues(), forms = rg.getFormulas();
        let mudou = false;
        for (let i = 0; i < vals.length; i++) {
          const v = vals[i][0];
          if (forms[i][0] || typeof v !== 'string' || !v || /^(data:|https?:)/i.test(v)) { if (forms[i][0]) vals[i][0] = forms[i][0]; continue; }
          const up = v.toUpperCase();
          if (up !== v) { vals[i][0] = up; mudou = true; total++; }
        }
        if (mudou) rg.setValues(vals);
      });
    });
  } finally {
    lock.releaseLock();
  }
  try { _atualizarVisaoSeguro(); } catch (e) {}
  ui.alert(`Pronto: ${total} textos passaram para MAIÚSCULAS. Abra o app e puxe para atualizar.`);
}

// Elo obrigatório: todo local é de um setor, todo subgrupo é de um grupo
const PAI_CADASTRO = {
  Locais: { campo: 'setor_id', aba: 'Setores', rotulo: 'setor', filho: 'local', noBem: 'local_id' },
  Subgrupos: { campo: 'grupo_id', aba: 'Grupos', rotulo: 'grupo', filho: 'subgrupo', noBem: 'subgrupo_id' },
};

// O local mudou de setor (ou o subgrupo de grupo): os bens dele acompanham
function _bensSeguemPai(nomeAba, id, paiId) {
  const p = PAI_CADASTRO[nomeAba], aba = _planilha().getSheetByName('Bens');
  if (!aba || aba.getLastRow() <= 1) return 0;
  const vals = aba.getDataRange().getValues(), h = vals[0];
  const iF = h.indexOf(p.noBem), iP = h.indexOf(p.campo);
  let n = 0;
  const col = vals.slice(1).map(r => { if (r[iF] === id && r[iP] !== paiId) { n++; return [paiId]; } return [r[iP]]; });
  if (n) aba.getRange(2, iP + 1, col.length, 1).setValues(col);
  return n;
}

function salvarCadastroItem(nomeAba, dados, email) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const aba = _planilha().getSheetByName(nomeAba);
    const valores = aba.getDataRange().getValues();
    const header = valores[0];
    const iId = header.indexOf('id'), iNome = header.indexOf('nome'), iAtivo = header.indexOf('ativo');
    const ativo = v => !(v === false || String(v).toUpperCase() === 'FALSE');
    const nome = String(dados.nome || '').trim().replace(/\s+/g, ' ');
    if (!nome) return { ok: false, erro: 'Nome obrigatório' };
    const desativando = dados.ativo === false;
    // Pessoas: o mesmo nome pode existir em empresas diferentes
    const iEmp = nomeAba === 'Pessoas' ? header.indexOf('empresa_id') : -1;
    // Local e subgrupo: pai obrigatório, e o nome só não pode repetir dentro do mesmo pai
    const pai = PAI_CADASTRO[nomeAba], iPai = pai ? header.indexOf(pai.campo) : -1;
    let nomeDono = '';
    if (pai && !desativando) {
      const atual = valores.find((r, k) => k > 0 && r[iId] === dados.id);
      if (dados[pai.campo] === undefined && atual) dados[pai.campo] = atual[iPai];
      const dono = dados[pai.campo] && lerLinhaPorId(pai.aba, dados[pai.campo]);
      if (!dono) return { ok: false, erro: `Escolha o ${pai.rotulo} deste ${pai.filho}` };
      if (!ativo(dono.ativo)) return { ok: false, erro: `O ${pai.rotulo} "${dono.nome}" está desativado` };
      nomeDono = dono.nome;
    }
    const filhos = Object.keys(PAI_CADASTRO).find(k => PAI_CADASTRO[k].aba === nomeAba);
    if (filhos && desativando) {
      const f = PAI_CADASTRO[filhos];
      const n = _lerObjs(filhos).filter(o => o[f.campo] === dados.id && ativo(o.ativo)).length;
      if (n) return { ok: false, erro: `"${nome}" ainda tem ${n} ${f.filho}(s) ativo(s): mude ou desative antes` };
    }
    const outroPai = r => iPai >= 0 && valores[r][iPai] && valores[r][iPai] !== dados[pai.campo];
    const outraEmpresa = r => iEmp >= 0 && dados.empresa_id && valores[r][iEmp] && valores[r][iEmp] !== dados.empresa_id;

    if (!desativando) {
      for (let r = 1; r < valores.length; r++) {
        if (valores[r][iId] !== dados.id && !outraEmpresa(r) && !outroPai(r) && ativo(valores[r][iAtivo]) && _normNome(valores[r][iNome]) === _normNome(nome)) {
          return { ok: false, erro: `Já existe "${valores[r][iNome]}" com esse nome` };
        }
      }
    }
    // já existe esse id → atualiza (renomear, desativar, trocar pai)
    for (let r = 1; r < valores.length; r++) {
      if (valores[r][iId] === dados.id) {
        ['nome', 'ativo', 'setor_id', 'grupo_id'].forEach(k => {
          const c = header.indexOf(k);
          if (c >= 0 && dados[k] !== undefined) aba.getRange(r + 1, c + 1).setValue(k === 'nome' ? nome : dados[k]);
        });
        if (pai && !desativando) _bensSeguemPai(nomeAba, dados.id, dados[pai.campo]);
        if (dados.ativo !== undefined) { try { _organizarInativos(aba); } catch (e) {} }
        if (['Setores', 'Locais', 'Grupos', 'Subgrupos'].includes(nomeAba)) _atualizarVisaoSeguro();
        return { ok: true, id: dados.id, atualizado: true };
      }
    }
    // já entra com o nome do setor/grupo ao lado
    const res = salvarItem(nomeAba, { ...dados, nome, ...(pai ? { [VISAO[nomeAba].cols[0]]: nomeDono } : {}) }, email);
    try {
      // item novo sobe para cima dos desativados; sem nenhum desativado, basta a caixa de seleção
      if (iAtivo >= 0 && !valores.slice(1).some(r => !ativo(r[iAtivo]))) aba.getRange(aba.getLastRow(), iAtivo + 1).insertCheckboxes();
      else _organizarInativos(aba);
    } catch (e) {}
    SpreadsheetApp.flush();
    return res;
  } finally {
    lock.releaseLock();
  }
}

// ─── PROCESSAR FILA DE PENDÊNCIAS ─────────────────────────────────────────────

function processarFila(itens, email) {
  const resultados = [], mexidos = [], trocados = [];
  // Trava: dois envios ao mesmo tempo (toque duplo, dois aparelhos) não gravam em dobro
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  _MEMO_CAD = {};
  try {
    const abaEnv = _abaFilaEnviados();
    const enviados = _filaEnviadosMapa(abaEnv);
    const patsNoLote = {};
    for (const item of itens) {
      try {
        // Já foi enviado antes: não grava de novo, só confirma para o app tirar da fila
        if (item.id && enviados[item.id]) {
          resultados.push({ ...enviados[item.id], id: item.id, ok: true, repetido: true });
          continue;
        }
        if (item.data) COLS_PAT.forEach(k => { if (item.data[k]) item.data[k] = _pat(item.data[k]); });
        // Patrimônio igual dentro do mesmo envio (precaução)
        if (['INCORPORACAO', 'RASCUNHO'].includes(item.action) && item.data) {
          const nums = [item.data.patrimonio, item.data.patrimonio_alternativo].filter(Boolean);
          const rep = nums.find(n => patsNoLote[n] && patsNoLote[n] !== (item.data.id || item.id));
          if (rep) { resultados.push({ id: item.id, ok: false, erro: `Patrimônio ${rep} repetido neste envio` }); continue; }
          nums.forEach(n => { patsNoLote[n] = item.data.id || item.id; });
        }
        let res;
        if (_PERFIL !== 'ADMIN' && FILA_SO_ADMIN.includes(item.action)) { resultados.push({ id: item.id, ok: false, erro: `O perfil ${PERFIL_NOME[_PERFIL]} não pode desincorporar` }); continue; }
        switch (item.action) {
          case 'INCORPORACAO':   res = salvarIncorporacao(item.data, email); break;
          case 'ALTERACAO':      res = salvarAlteracao(item.data, email); break;
          case 'TRANSFERENCIA':  res = salvarTransferencia(item.data, email); break;
          case 'RETIRADA':       res = salvarRetirada(item.data, email); break;
          case 'RETORNO':        res = salvarRetorno(item.data, email); break;
          case 'BAIXA':          res = salvarBaixa(item.data, email); break;
          case 'DESINCORPORACAO': res = salvarDesincorporacao(item.data, email); break;
          case 'RASCUNHO':       res = salvarRascunho(item.data, email); break;
          case 'INVENTARIO':     res = salvarInventario(item.data, email); break;
          case 'INVENTARIO_ITEM': res = salvarInventarioItem(item.data, email); break;
          case 'COMPONENTE':     res = salvarComponente(item.data, email); break;
          case 'ETIQUETA':       res = salvarEtiqueta(item.data, email); break;
          case 'ANEXO':          res = prepararAnexo(item.data, email); break;
          case 'FOTO_RETIRADA':  res = prepararFotoRetirada(item.data); break;
          default:
            res = { ok: false, erro: `Ação desconhecida: ${item.action}` };
        }
        // id = item da fila (para o app tirar da lista); registro_id = o que foi gravado
        resultados.push({ ...res, id: item.id, registro_id: res && res.id });
        if (res && res.ok) {
          mexidos.push(item.data && (item.data.bem_id || item.data.id), res.id);
          if (['ALTERACAO', 'TRANSFERENCIA'].includes(item.action) || res.trocou) trocados.push(item.data.bem_id || item.data.id);
          if (item.id) {
            abaEnv.appendRow([item.id, item.action, res.id || '', res.pasta_drive || '', new Date().toISOString(), email]);
            enviados[item.id] = { registro_id: res.id || '', pasta_drive: res.pasta_drive || '' };
          }
        }
      } catch (err) {
        resultados.push({ id: item.id, ok: false, erro: err.message });
      }
    }
    // Bem novo já nasce com os nomes na linha; aqui, só os que mudaram de setor, local, grupo...
    if (_APP_ORGANIZA && trocados.length) try { _nomesNasLinhas(trocados); } catch (e) { Logger.log('Nomes: ' + e.message); }
    // App novo: ele mesmo chama organizarPlanilha em seguida, então a resposta sai antes
    if (!_APP_ORGANIZA) try { _atualizarVisaoInterno(mexidos.filter(Boolean)); } catch (e) { Logger.log('Visão no envio: ' + e.message); }
  } finally {
    _MEMO_CAD = null;
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
  _atualizarVisaoSeguro(mexidos);
  return { ok: true, resultados };
}

// Registro dos itens da fila já gravados (evita duplicar se o mesmo item chegar de novo)
// Nomes que ficam ao lado dos códigos na aba Bens
function _nomesBem(b) {
  const nome = (aba, id) => (id && (lerLinhaPorId(aba, id) || {}).nome) || '';
  return { SETOR: nome('Setores', b.setor_id), LOCAL: nome('Locais', b.local_id), GRUPO: nome('Grupos', b.grupo_id),
    SUBGRUPO: nome('Subgrupos', b.subgrupo_id), 'ORIGEM EMPRESA': nome('Empresas', b.aquisicao_empresa_id) };
}

function _nomesNasLinhas(ids) {
  const aba = _abaSS('Bens'), [h, ...rows] = aba.getDataRange().getValues(), iId = h.indexOf('id');
  rows.forEach((r, i) => {
    if (!ids.includes(r[iId])) return;
    const b = {}; h.forEach((k, j) => b[k] = r[j]);
    const n = _nomesBem(b);
    Object.keys(n).forEach(k => { const c = h.indexOf(k); if (c >= 0 && r[c] !== n[k]) aba.getRange(i + 2, c + 1).setValue(n[k]); });
  });
}

// Grava a linha completa (com os nomes) e mostra na planilha. Devolve o número da linha
function _gravarBemNovo(aba, header, bem) {
  Object.assign(bem, _nomesBem(bem));
  aba.appendRow(header.map(k => bem[k] !== undefined ? _celPat(k, bem[k]) : ''));
  const linha = aba.getLastRow();
  SpreadsheetApp.flush();
  return linha;
}

// A pasta do Drive é a parte lenta: vem depois da linha. Se faltar (queda no meio), o reenvio cria
function _pastaNaLinha(aba, header, linha, bem) {
  if (bem.pasta_drive) return bem.pasta_drive;
  const id = criarPastaBem(`${_pat(bem.patrimonio) || 'SEM NUMERO'} - ${bem.descricao || 'Rascunho'}`);
  if (id) aba.getRange(linha, header.indexOf('pasta_drive') + 1).setValue(id);
  return id;
}

function _abaFilaEnviados() {
  const ss = _planilha();
  let aba = ss.getSheetByName('FilaEnviados');
  if (!aba) {
    aba = ss.insertSheet('FilaEnviados');
    aba.appendRow(['fila_id', 'action', 'registro_id', 'pasta_drive', 'enviado_em', 'enviado_por']);
    aba.setFrozenRows(1);
  }
  return aba;
}

function _filaEnviadosMapa(aba) {
  const mapa = {};
  const n = aba.getLastRow();
  if (n <= 1) return mapa;
  aba.getRange(2, 1, n - 1, 4).getValues().forEach(r => {
    if (r[0]) mapa[r[0]] = { registro_id: r[2], pasta_drive: r[3] };
  });
  return mapa;
}

// ─── INCORPORAÇÃO ─────────────────────────────────────────────────────────────

// Campos obrigatórios de um bem ATIVO (incorporação e rascunho finalizado)
const ESTADOS_OK = ['ÓTIMO', 'BOM', 'REGULAR', 'RUIM', 'PÉSSIMO'];
function _validarObrigatorios(d) {
  if (!String(d.descricao || '').trim()) return 'Informe a descrição';
  if (!d.grupo_id || !lerLinhaPorId('Grupos', d.grupo_id)) return 'Grupo inválido ou não informado';
  const sg = d.subgrupo_id && lerLinhaPorId('Subgrupos', d.subgrupo_id);
  if (!sg) return 'Subgrupo inválido ou não informado';
  if (!sg.grupo_id) return `O subgrupo "${sg.nome}" está sem grupo: vincule em Cadastros`;
  if (sg.grupo_id !== d.grupo_id) return 'O subgrupo não pertence ao grupo escolhido';
  const loc = d.local_id && lerLinhaPorId('Locais', d.local_id);
  if (!loc) return 'Local inválido ou não informado';
  if (!loc.setor_id) return `O local "${loc.nome}" está sem setor: vincule em Cadastros`;
  if (d.setor_id !== loc.setor_id) return 'O local não pertence ao setor escolhido';
  if (!ESTADOS_OK.includes(d.estado_conservacao)) return 'Estado de conservação inválido';
  return null;
}

function salvarIncorporacao(dados, email) {
  const ss = _planilha();
  _garantirColunasAquisicao();
  const abaBens = ss.getSheetByName('Bens');
  const header = abaBens.getRange(1, 1, 1, abaBens.getLastColumn()).getValues()[0];

  // Já gravado antes (reenvio): só confirma
  if (dados.id) {
    const ja0 = encontrarBem(dados.id);
    if (ja0.bem && ja0.bem.status !== 'RASCUNHO') return { ok: true, id: dados.id, pasta_drive: _pastaNaLinha(abaBens, header, ja0.rowIndex, ja0.bem), repetido: true };
    // era rascunho na planilha: finaliza como rascunho → ATIVO (com as mesmas validações)
    if (ja0.bem) return salvarRascunho({ ...dados, status: 'ATIVO' }, email);
  }
  const erroObr = _validarObrigatorios(dados) || _validarAquisicao(dados);
  if (erroObr) return { ok: false, erro: erroObr };

  // Validações
  const erroNum = (dados.patrimonio ? validarNumeroPatrimonio(dados.patrimonio, dados.id) : dados.sem_numero ? null : ERRO_SEM_NUM)
    || _validarAlternativo(dados, dados.id);
  if (erroNum) return { ok: false, erro: erroNum };

  const agora = new Date().toISOString();
  const id = dados.id || Utilities.getUuid();

  const bem = {
    id,
    patrimonio: dados.patrimonio || '',
    patrimonio_alternativo: dados.patrimonio_alternativo || '',
    descricao: dados.descricao,
    grupo_id: dados.grupo_id,
    subgrupo_id: dados.subgrupo_id,
    setor_id: dados.setor_id,
    local_id: dados.local_id,
    estado_conservacao: dados.estado_conservacao,
    status: 'ATIVO',
    marca: dados.marca || '',
    modelo: dados.modelo || '',
    numero_serie: dados.numero_serie || '',
    valor: dados.valor || '',
    observacoes: dados.observacoes || '',
    aquisicao: dados.aquisicao || '',
    aquisicao_empresa_id: dados.aquisicao ? (dados.aquisicao_empresa_id || '') : '',
    lancado_wareline: false,
    pasta_drive: '',
    criado_em: dados.data || agora,
    criado_por: email,
  };

  const linha = _gravarBemNovo(abaBens, header, bem);

  // Registrar movimentação
  registrarMovimentacao({
    bem_id: id,
    tipo: 'INCORPORACAO',
    detalhes: JSON.stringify({ patrimonio: dados.patrimonio, local_id: dados.local_id, ...(dados.doacao_id ? { doacao_id: dados.doacao_id, codigo: dados.doacao_codigo } : {}) }),
    data_hora: dados.data || agora,
  }, email);

  return { ok: true, id, pasta_drive: _pastaNaLinha(abaBens, header, linha, bem) };
}

// ─── ALTERAÇÃO ────────────────────────────────────────────────────────────────

function salvarAlteracao(dados, email) {
  const ss = _planilha();
  const abaBens = ss.getSheetByName('Bens');
  const { rowIndex, bem } = encontrarBem(dados.bem_id);
  if (!bem) return { ok: false, erro: 'Bem não encontrado' };
  if (bem.status === 'BAIXADO') return { ok: false, erro: 'Bem baixado não pode ser alterado' };

  if (bem.status === 'RASCUNHO') return { ok: false, erro: 'Bem em rascunho: use Completar cadastro' };
  if (dados.aquisicao !== undefined) {
    const erroAq = _validarAquisicao(dados);
    if (erroAq) return { ok: false, erro: erroAq };
    _garantirColunasAquisicao();
    if (!dados.aquisicao) dados.aquisicao_empresa_id = '';
  }
  const header = abaBens.getRange(1, 1, 1, abaBens.getLastColumn()).getValues()[0];
  // Número: valida ANTES de gravar qualquer coisa (nada fica pela metade)
  const mudaNumero = dados.patrimonio && _pat(dados.patrimonio) !== _pat(bem.patrimonio);
  if (mudaNumero) {
    // colocar o número em um bem que não tinha não precisa de justificativa
    if (_pat(bem.patrimonio) && !String(dados.justificativa_numero || '').trim()) return { ok: false, erro: 'Alterar o número de patrimônio exige justificativa' };
    const erroNum = validarNumeroPatrimonio(dados.patrimonio, dados.bem_id);
    if (erroNum) return { ok: false, erro: erroNum };
  }
  const muda = k => dados[k] !== undefined && String(dados[k]) !== String(bem[k] ?? '');
  if (muda('estado_conservacao') && !ESTADOS_OK.includes(dados.estado_conservacao)) return { ok: false, erro: 'Estado de conservação inválido' };
  if (muda('descricao') && !String(dados.descricao).trim()) return { ok: false, erro: 'A descrição não pode ficar vazia' };
  const gNovo = dados.grupo_id !== undefined ? dados.grupo_id : bem.grupo_id;
  const sNovo = dados.subgrupo_id !== undefined ? dados.subgrupo_id : bem.subgrupo_id;
  if (muda('grupo_id') || muda('subgrupo_id')) {
    const sg = lerLinhaPorId('Subgrupos', sNovo);
    if (!lerLinhaPorId('Grupos', gNovo) || !sg) return { ok: false, erro: 'Grupo ou subgrupo inválido' };
    if (!sg.grupo_id) return { ok: false, erro: `O subgrupo "${sg.nome}" está sem grupo: vincule em Cadastros` };
    if (sg.grupo_id !== gNovo) return { ok: false, erro: 'O subgrupo não pertence ao grupo escolhido' };
  }
  const alteracoes = {};
  const camposEditaveis = [
    'descricao','grupo_id','subgrupo_id','estado_conservacao',
    'marca','modelo','numero_serie','valor','observacoes','lancado_wareline',
    'aquisicao','aquisicao_empresa_id'
  ];

  for (const campo of camposEditaveis) {
    if (muda(campo)) {
      alteracoes[campo] = { antes: bem[campo], depois: dados[campo] };
      const col = header.indexOf(campo) + 1;
      abaBens.getRange(rowIndex, col).setValue(_celPat(campo, dados[campo]));
    }
  }

  // Número de patrimônio (já validado acima)
  if (mudaNumero) {
    if (dados.justificativa_numero) alteracoes.justificativa_numero = String(dados.justificativa_numero).slice(0, 300);
    alteracoes.patrimonio = { antes: bem.patrimonio, depois: dados.patrimonio };
    const col = header.indexOf('patrimonio') + 1;
    abaBens.getRange(rowIndex, col).setValue(_celPat('patrimonio', dados.patrimonio));
    if (!_pat(bem.patrimonio)) _renomearPastaBem(bem.pasta_drive, dados.patrimonio, dados.descricao || bem.descricao);
  }

  if (!Object.keys(alteracoes).length) return { ok: true, id: dados.bem_id, sem_mudanca: true };
  registrarMovimentacao({
    bem_id: dados.bem_id,
    tipo: 'ALTERACAO',
    detalhes: JSON.stringify(alteracoes),
    data_hora: dados.data || new Date().toISOString(),
  }, email);

  return { ok: true };
}

// ─── TRANSFERÊNCIA ────────────────────────────────────────────────────────────

function salvarTransferencia(dados, email) {
  const ss = _planilha();
  const abaBens = ss.getSheetByName('Bens');
  const { rowIndex, bem } = encontrarBem(dados.bem_id);
  if (!bem) return { ok: false, erro: 'Bem não encontrado' };
  if (bem.status === 'FORA DO HOSPITAL') return { ok: false, erro: 'Bem está fora do hospital' };
  if (bem.status === 'BAIXADO') return { ok: false, erro: 'Bem baixado não pode ser transferido' };
  if (bem.status === 'RASCUNHO') return { ok: false, erro: 'Bem em rascunho: complete o cadastro antes' };
  if (bem.local_id === dados.local_destino_id) return { ok: false, erro: 'Bem já está neste local' };
  const locDest = dados.local_destino_id && lerLinhaPorId('Locais', dados.local_destino_id);
  if (!locDest) return { ok: false, erro: 'Local de destino inválido' };
  if (!locDest.setor_id) return { ok: false, erro: `O local "${locDest.nome}" está sem setor: vincule em Cadastros` };
  dados.setor_destino_id = locDest.setor_id;

  const header = abaBens.getRange(1, 1, 1, abaBens.getLastColumn()).getValues()[0];
  const colSetor = header.indexOf('setor_id') + 1;
  const colLocal = header.indexOf('local_id') + 1;
  abaBens.getRange(rowIndex, colSetor).setValue(dados.setor_destino_id);
  abaBens.getRange(rowIndex, colLocal).setValue(dados.local_destino_id);

  registrarMovimentacao({
    bem_id: dados.bem_id,
    tipo: 'TRANSFERENCIA',
    detalhes: JSON.stringify({
      setor_origem_id: bem.setor_id,
      local_origem_id: bem.local_id,
      setor_destino_id: dados.setor_destino_id,
      local_destino_id: dados.local_destino_id,
      motivo: dados.motivo || '',
      inventario_id: dados.inventario_id || '',
    }),
    data_hora: dados.data || new Date().toISOString(),
  }, email);

  return { ok: true };
}

// ─── RETIRADA ─────────────────────────────────────────────────────────────────

function salvarRetirada(dados, email) {
  const ss = _planilha();
  const abaRetiradas = ss.getSheetByName('Retiradas');
  const abaItens = ss.getSheetByName('RetiradaItens');
  const headerRet = abaRetiradas.getRange(1, 1, 1, abaRetiradas.getLastColumn()).getValues()[0];
  const headerItens = abaItens.getRange(1, 1, 1, abaItens.getLastColumn()).getValues()[0];
  const abaBens = ss.getSheetByName('Bens');
  const headerBens = abaBens.getRange(1, 1, 1, abaBens.getLastColumn()).getValues()[0];

  const agora = new Date().toISOString();
  const id = dados.id || Utilities.getUuid();

  // Já gravada (reenvio): não repete
  const jaRet = dados.id ? lerLinhaPorId('Retiradas', dados.id) : null;
  if (jaRet) return { ok: true, id, pasta_drive: jaRet.pasta_drive || '', repetido: true };

  dados.bens_ids = [...new Set(dados.bens_ids || [])];
  if (!dados.bens_ids.length) return { ok: false, erro: 'Nenhum bem na retirada' };
  if (!String(dados.retirado_por_nome || '').trim()) return { ok: false, erro: 'Informe quem está retirando' };
  // Só bens que existem, no hospital e não desincorporados
  for (const bemId of dados.bens_ids) {
    const { bem } = encontrarBem(bemId);
    if (!bem) return { ok: false, erro: 'Bem não encontrado na planilha' };
    if (bem.status === 'BAIXADO') return { ok: false, erro: `${_refBem(bem)} foi desincorporado: não pode ser retirado` };
    if (bem.status === 'FORA DO HOSPITAL') return { ok: false, erro: `${_refBem(bem)} já está fora do hospital` };
    if (bem.status === 'RASCUNHO') return { ok: false, erro: `${_refBem(bem)} ainda é rascunho: finalize o cadastro antes` };
  }

  // Retirada enviada pela fila (sem internet) chega sem código: o servidor gera
  if (!dados.codigo) dados.codigo = gerarCodigoRetirada(email).codigo;

  // Pasta Drive
  const pastaRet = criarPastaRetirada(dados.codigo, dados.destino_empresa_nome);

  const retirada = {
    id,
    codigo: dados.codigo,
    destino_empresa_id: dados.destino_empresa_id,
    motivo: dados.motivo,
    previsao_retorno: dados.previsao_retorno || '',
    retirado_por_nome: dados.retirado_por_nome,
    retirado_por_documento: dados.retirado_por_documento || '',
    transportadora_id: dados.transportadora_id || '',
    status: 'FORA',
    link_termo: dados.link_termo || '',
    pasta_drive: pastaRet,
    criado_em: dados.data || agora,
    criado_por: email,
  };

  const linhaRet = headerRet.map(k => retirada[k] !== undefined ? retirada[k] : '');
  abaRetiradas.appendRow(linhaRet);

  // Bem estava no hospital (status conferido acima): retirada antiga ainda "em aberto" é resto de retorno que
  // não ficou registrado. Fecha para não confundir qual é a retirada atual do bem.
  try {
    const cB = headerItens.indexOf('bem_id'), cV = headerItens.indexOf('retornou_em');
    const vals = abaItens.getDataRange().getValues();
    for (let r = 1; r < vals.length; r++) {
      if (dados.bens_ids.includes(vals[r][cB]) && !vals[r][cV]) abaItens.getRange(r + 1, cV + 1).setValue(agora);
    }
  } catch (e) {}

  // Itens da retirada + status dos bens
  for (const bemId of dados.bens_ids) {
    const itemId = Utilities.getUuid();
    const linhaItem = headerItens.map(k => {
      if (k === 'id') return itemId;
      if (k === 'retirada_id') return id;
      if (k === 'bem_id') return bemId;
      if (k === 'retornou_em') return '';
      if (k === 'criado_em') return agora;
      if (k === 'criado_por') return email;
      return '';
    });
    abaItens.appendRow(linhaItem);

    // Atualizar status do bem
    const { rowIndex } = encontrarBem(bemId);
    if (rowIndex) {
      const colStatus = headerBens.indexOf('status') + 1;
      abaBens.getRange(rowIndex, colStatus).setValue('FORA DO HOSPITAL');
      registrarMovimentacao({ bem_id: bemId, tipo: 'RETIRADA', detalhes: JSON.stringify({ retirada_id: id }), data_hora: dados.data || agora }, email);
    }
  }

  return { ok: true, id, pasta_drive: pastaRet };
}

// ─── RETORNO ──────────────────────────────────────────────────────────────────

function salvarRetorno(dados, email) {
  const ss = _planilha();
  const abaBens = ss.getSheetByName('Bens');
  const abaItens = ss.getSheetByName('RetiradaItens');
  const headerBens = abaBens.getRange(1, 1, 1, abaBens.getLastColumn()).getValues()[0];
  const headerItens = abaItens.getRange(1, 1, 1, abaItens.getLastColumn()).getValues()[0];
  const agora = new Date().toISOString();
  const cBem = headerItens.indexOf('bem_id'), cRet = headerItens.indexOf('retirada_id'), cVolta = headerItens.indexOf('retornou_em');
  // o app manda bem_id (um bem); aceita também bens_ids
  const ids = [...new Set([].concat(dados.bens_ids || [], dados.bem_id || []))];
  if (!ids.length) return { ok: false, erro: 'Nenhum bem informado' };
  let feitos = 0;
  const retiradasMexidas = new Set();

  for (const bemId of ids) {
    const { rowIndex, bem } = encontrarBem(bemId);
    if (!bem) return { ok: false, erro: 'Bem não encontrado' };
    // reenvio de um retorno que já entrou: não repete
    if (bem.status !== 'FORA DO HOSPITAL') {
      if (bem.status === 'ATIVO') continue;
      return { ok: false, erro: `${_refBem(bem)} não está fora do hospital (${bem.status})` };
    }
    // item em aberto desse bem (a retirada informada ou a mais recente)
    const rows = abaItens.getDataRange().getValues();
    let linha = -1;
    for (let i = rows.length - 1; i >= 1; i--) {
      if (rows[i][cBem] === bemId && !rows[i][cVolta] && (!dados.retirada_id || rows[i][cRet] === dados.retirada_id)) { linha = i; break; }
    }
    if (linha < 0) return { ok: false, erro: `${_refBem(bem)}: retirada em aberto não encontrada` };
    const retiradaId = rows[linha][cRet];
    abaItens.getRange(linha + 1, cVolta + 1).setValue(dados.data || agora);
    abaBens.getRange(rowIndex, headerBens.indexOf('status') + 1).setValue('ATIVO');
    registrarMovimentacao({ bem_id: bemId, tipo: 'RETORNO', detalhes: JSON.stringify({ retirada_id: retiradaId, observacoes: dados.observacoes || '' }), data_hora: dados.data || agora }, email);
    retiradasMexidas.add(retiradaId);
    feitos++;
  }

  // retirada com todos os bens de volta fica RETORNADA
  if (retiradasMexidas.size) {
    const rows = abaItens.getDataRange().getValues();
    retiradasMexidas.forEach(rid => {
      const abertos = rows.slice(1).filter(r => r[cRet] === rid && !r[cVolta]).length;
      atualizarLinhaPorId('Retiradas', rid, { status: abertos ? 'PARCIAL' : 'RETORNADA' });
    });
  }
  return { ok: true, id: ids[0], repetido: !feitos };
}

// ─── BAIXA ────────────────────────────────────────────────────────────────────

function salvarBaixa(dados, email) {
  return { ok: false, erro: 'Baixa antiga desativada: use Desincorporar na ficha do bem' };
  const ss = _planilha();
  const abaBens = ss.getSheetByName('Bens');
  const headerBens = abaBens.getRange(1, 1, 1, abaBens.getLastColumn()).getValues()[0];
  const { rowIndex, bem } = encontrarBem(dados.bem_id);
  if (!bem) return { ok: false, erro: 'Bem não encontrado' };
  if (bem.status === 'BAIXADO') return { ok: false, erro: 'Bem já baixado' };

  const colStatus = headerBens.indexOf('status') + 1;
  abaBens.getRange(rowIndex, colStatus).setValue('BAIXADO');

  registrarMovimentacao({
    bem_id: dados.bem_id,
    tipo: 'BAIXA',
    detalhes: JSON.stringify({ motivo: dados.motivo, documento: dados.documento || '' }),
    data_hora: dados.data || new Date().toISOString(),
  }, email);

  return { ok: true };
}

// ─── RASCUNHO ─────────────────────────────────────────────────────────────────

function salvarRascunho(dados, email) {
  const ss = _planilha();
  const erroAq = _validarAquisicao(dados);
  if (erroAq) return { ok: false, erro: erroAq };
  if (dados.aquisicao !== undefined) _garantirColunasAquisicao();
  const abaBens = ss.getSheetByName('Bens');
  const header = abaBens.getRange(1, 1, 1, abaBens.getLastColumn()).getValues()[0];

  const agora = new Date().toISOString();
  const id = dados.id || Utilities.getUuid();

  // Se já existe (atualização de rascunho), atualizar a linha
  const { rowIndex, bem: bemExistente } = encontrarBem(id);
  if (bemExistente) {
    if (bemExistente.status !== 'RASCUNHO') {
      // reenvio da finalização que já entrou: só confirma
      if (dados.status === 'ATIVO' && bemExistente.status === 'ATIVO') return { ok: true, id, pasta_drive: bemExistente.pasta_drive || '', repetido: true };
      return { ok: false, erro: 'Bem não está em rascunho' };
    }
    if (dados.status !== undefined && !['RASCUNHO', 'ATIVO'].includes(dados.status)) return { ok: false, erro: 'Status inválido' };
    if (dados.patrimonio !== undefined && !dados.patrimonio && bemExistente.patrimonio) return { ok: false, erro: 'Não é possível apagar o número do rascunho' };
    if (dados.patrimonio && _pat(dados.patrimonio) !== _pat(bemExistente.patrimonio)) {
      const erroN = validarNumeroPatrimonio(dados.patrimonio, id);
      if (erroN) return { ok: false, erro: erroN };
    }
    if (dados.patrimonio_alternativo !== undefined) {
      const erroA = _validarAlternativo({ patrimonio: dados.patrimonio || bemExistente.patrimonio, patrimonio_alternativo: dados.patrimonio_alternativo }, id);
      if (erroA) return { ok: false, erro: erroA };
    }
    if (dados.status === 'ATIVO') {
      const final = {};
      header.forEach(k => { final[k] = dados[k] !== undefined ? dados[k] : bemExistente[k]; });
      if (!/^\d{6}$/.test(_pat(final.patrimonio)) && !(dados.sem_numero && !_pat(final.patrimonio))) return { ok: false, erro: ERRO_SEM_NUM };
      const erroObr = _validarObrigatorios(final);
      if (erroObr) return { ok: false, erro: erroObr };
    }
    const camposAtualizaveis = ['descricao','grupo_id','subgrupo_id','setor_id','local_id','estado_conservacao','marca','modelo','numero_serie','valor','observacoes','status','patrimonio','patrimonio_alternativo','aquisicao','aquisicao_empresa_id'];
    for (const campo of camposAtualizaveis) {
      if (dados[campo] !== undefined) {
        const col = header.indexOf(campo) + 1;
        if (col > 0) abaBens.getRange(rowIndex, col).setValue(_celPat(campo, dados[campo]));
      }
    }
    if (dados.patrimonio && !_pat(bemExistente.patrimonio)) _renomearPastaBem(bemExistente.pasta_drive, dados.patrimonio, dados.descricao || bemExistente.descricao);
    if (dados.status === 'ATIVO') {
      registrarMovimentacao({ bem_id: id, tipo: 'INCORPORACAO', detalhes: JSON.stringify({ origem: 'rascunho' }), data_hora: agora }, email);
    }
    return { ok: true, id, trocou: true, pasta_drive: _pastaNaLinha(abaBens, header, rowIndex, bemExistente) };
  }

  if (dados.patrimonio) {
    const erroNum = validarNumeroPatrimonio(dados.patrimonio, id);
    if (erroNum) return { ok: false, erro: erroNum };
  }
  const erroAlt = _validarAlternativo(dados, id);
  if (erroAlt) return { ok: false, erro: erroAlt };
  // rascunho novo nasce sempre RASCUNHO; se vier "ATIVO", exige o cadastro completo
  if (dados.status === 'ATIVO') {
    if (!dados.patrimonio && !dados.sem_numero) return { ok: false, erro: ERRO_SEM_NUM };
    const erroObr = _validarObrigatorios(dados);
    if (erroObr) return { ok: false, erro: erroObr };
  }
  const bem = {
    id,
    patrimonio: dados.patrimonio || '',
    patrimonio_alternativo: dados.patrimonio_alternativo || '',
    descricao: dados.descricao || '',
    grupo_id: dados.grupo_id || '',
    subgrupo_id: dados.subgrupo_id || '',
    setor_id: dados.setor_id || '',
    local_id: dados.local_id || '',
    estado_conservacao: dados.estado_conservacao || '',
    status: 'RASCUNHO',
    marca: dados.marca || '', modelo: dados.modelo || '', numero_serie: dados.numero_serie || '',
    valor: dados.valor || '', observacoes: dados.observacoes || '',
    aquisicao: dados.aquisicao || '', aquisicao_empresa_id: dados.aquisicao ? (dados.aquisicao_empresa_id || '') : '',
    lancado_wareline: false,
    pasta_drive: '',
    criado_em: dados.data || agora,
    criado_por: email,
  };

  const linha = _gravarBemNovo(abaBens, header, bem);
  // Pasta no Drive já na hora do rascunho, para as fotos do levantamento subirem
  return { ok: true, id, pasta_drive: _pastaNaLinha(abaBens, header, linha, bem) };
}

// ─── INVENTÁRIO ───────────────────────────────────────────────────────────────

// Leitura do inventário: o mesmo id atualiza a linha (motivo, transferido, rascunho criado)
function salvarInventarioItem(dados, email) {
  return _upsertLinha('InventarioItens', dados, email);
}

// Inventário: criar, concluir ou reabrir (mesmo id atualiza)
function salvarInventario(dados, email) {
  ['escopo', 'totais'].forEach(k => { if (dados[k] && typeof dados[k] !== 'string') dados[k] = JSON.stringify(dados[k]); });
  return _upsertLinha('Inventarios', dados, email);
}

// Itens de um inventário (para abrir um concluído em outro celular)
function lerInventarioItens(dados) {
  return { ok: true, itens: _lerObjs('InventarioItens').filter(i => i.inventario_id === dados.inventario_id) };
}

// Atualiza a linha com o mesmo id (só as colunas enviadas); se não existir, cria
function _upsertLinha(nomeAba, dados, email) {
  const aba = _abaSS(nomeAba);
  const h = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  const iId = h.indexOf('id');
  if (dados.id && aba.getLastRow() > 1) {
    const ids = aba.getRange(2, iId + 1, aba.getLastRow() - 1, 1).getValues().flat();
    const k = ids.indexOf(dados.id);
    if (k >= 0) {
      const faixa = aba.getRange(k + 2, 1, 1, h.length);
      const atual = faixa.getValues()[0];
      faixa.setValues([h.map((c, i) => ['id', 'criado_em', 'criado_por'].includes(c) || dados[c] === undefined ? atual[i] : _celPat(c, dados[c]))]);
      return { ok: true, id: dados.id, atualizado: true };
    }
  }
  return salvarItem(nomeAba, dados, email);
}

// ─── CÓDIGO DE RETIRADA (sequencial por dia, do servidor) ────────────────────

function gerarCodigoRetirada(email) {
  const ss = _planilha();
  const aba = ss.getSheetByName('Retiradas');
  const hoje = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyMMdd');
  const prefixo = `RET-${hoje}-`;

  if (aba.getLastRow() <= 1) return { ok: true, codigo: `${prefixo}1` };

  const codigos = aba.getRange(2, 2, aba.getLastRow() - 1, 1).getValues().flat();
  const sequencias = codigos
    .filter(c => String(c).startsWith(prefixo))
    .map(c => parseInt(String(c).replace(prefixo, '')) || 0);

  const proximo = sequencias.length > 0 ? Math.max(...sequencias) + 1 : 1;
  return { ok: true, codigo: `${prefixo}${proximo}` };
}

// ─── LINK DE ASSINATURA ───────────────────────────────────────────────────────

function gerarLinkAssinatura(dados, email) {
  const ss = _planilha();
  const aba = ss.getSheetByName('Config');
  const rows = aba.getDataRange().getValues();
  let prazoHoras = 48;
  for (const row of rows) {
    if (row[0] === 'prazo_assinatura_horas') prazoHoras = parseInt(row[1]) || 48;
  }

  const id = Utilities.getUuid();
  const expira = new Date(Date.now() + prazoHoras * 3600 * 1000).toISOString();
  const urlApp = obterUrlApp();
  const link = `${urlApp}?assinar=${id}`;

  salvarItem('Assinaturas', {
    id,
    termo_tipo: dados.termo_tipo,
    termo_id: dados.termo_id,
    papel: dados.papel,
    nome: dados.nome,
    documento: dados.documento || '',
    assinado_em: '',
    link_unico: link,
    expira_em: expira,
    usado: false,
  }, email);

  return { ok: true, link, id, expira_em: expira };
}

function registrarAssinatura(dados) {
  const ss = _planilha();
  const aba = ss.getSheetByName('Assinaturas');
  const header = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  const rows = aba.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const id = row[header.indexOf('id')];
    if (id !== dados.assinatura_id) continue;

    const expira = new Date(row[header.indexOf('expira_em')]);
    if (new Date() > expira) return { ok: false, erro: 'Link expirado' };
    if (row[header.indexOf('usado')]) return { ok: false, erro: 'Link já utilizado' };

    aba.getRange(i + 1, header.indexOf('assinado_em') + 1).setValue(new Date().toISOString());
    aba.getRange(i + 1, header.indexOf('usado') + 1).setValue(true);
    return { ok: true, nome: row[header.indexOf('nome')], papel: row[header.indexOf('papel')] };
  }
  return { ok: false, erro: 'Assinatura não encontrada' };
}

function obterUrlApp() {
  const ss = _planilha();
  const aba = ss.getSheetByName('Config');
  const rows = aba.getDataRange().getValues();
  for (const row of rows) {
    if (row[0] === 'url_app') return row[1];
  }
  return '';
}

// ─── TERMO DE RETIRADA COM APROVAÇÃO POR WHATSAPP ────────────────────────────
// Setor e financeiro dão "de acordo" pelo link (sem login).
// Quem retira e o responsável pelo patrimônio assinam com o dedo no app.
// Com todos de acordo e assinados, o PDF vai para a pasta da retirada no Drive.

const PAPEIS_TERMO = {
  setor:      { rotulo: 'RESPONSÁVEL DO SETOR',        tipo: 'aprovacao',  ordem: 1 },
  financeiro: { rotulo: 'RESPONSÁVEL DO FINANCEIRO',   tipo: 'aprovacao',  ordem: 2 },
  retirante:  { rotulo: 'RESPONSÁVEL PELA RETIRADA',   tipo: 'assinatura', ordem: 3 },
  patrimonio: { rotulo: 'RESPONSÁVEL PELO PATRIMÔNIO', tipo: 'assinatura', ordem: 4 },
  ciencia:    { rotulo: 'CIÊNCIA DA ADMINISTRAÇÃO',    tipo: 'aprovacao',  ordem: 2 },
  // remoto: assina com o dedo pelo link do WhatsApp (ou no app, se estiver no hospital)
  doador:     { rotulo: 'RESPONSÁVEL PELA DOAÇÃO',     tipo: 'assinatura', ordem: 1, remoto: true },
};

// Rótulo de quem participa: na desincorporação vale o cargo digitado (ex.: Diretor administrativo)
function _rotuloPart(a) {
  return a.papel === 'ciencia' && a.cargo ? String(a.cargo).toUpperCase() : PAPEIS_TERMO[a.papel].rotulo;
}

// Um termo pode ser de retirada, de desincorporação ou de doação: acha o documento pelo id
function _docTermo(id) {
  const ret = lerLinhaPorId('Retiradas', id);
  if (ret) return { aba: 'Retiradas', abaItens: 'RetiradaItens', chave: 'retirada_id', tipo: 'RETIRADA', doc: ret };
  const ss = _planilha();
  const doa = ss.getSheetByName('Doacoes') && lerLinhaPorId('Doacoes', id);
  if (doa) return { aba: 'Doacoes', abaItens: 'DoacaoItens', chave: 'doacao_id', tipo: 'DOACAO', doc: doa };
  if (!ss.getSheetByName('Desincorporacoes')) return null;
  const des = lerLinhaPorId('Desincorporacoes', id);
  if (des) return { aba: 'Desincorporacoes', abaItens: 'DesincorporacaoItens', chave: 'desincorporacao_id', tipo: 'BAIXA', doc: des };
  return null;
}

const TERMO_NOME = { RETIRADA: 'termo de retirada', BAIXA: 'termo de desincorporação', DOACAO: 'termo de doação' };
const TERMO_TITULO = { RETIRADA: 'Termo de retirada de patrimônio', BAIXA: 'Termo de solicitação de baixa patrimonial', DOACAO: 'Termo de doação' };

function _bensDoTermo(info) {
  const bensMap = {}; _lerObjs('Bens').forEach(b => bensMap[b.id] = b);
  return _lerObjs(info.abaItens).filter(i => i[info.chave] === info.doc.id).map(i => bensMap[i.bem_id]).filter(Boolean);
}

function _garantirColunasTermo() {
  const cache = CacheService.getScriptCache();
  if (cache.get('cols_termo')) return; // conferido há pouco
  garantirColunas('Assinaturas', ['telefone', 'resposta', 'observacao', 'assinatura_arquivo', 'cargo']);
  garantirColunas('Retiradas', ['termo_dados', 'termo_status', 'termo_pdf']);
  garantirColunas('Setores', ['responsavel_nome', 'responsavel_whatsapp']);
  garantirColunas('ResponsaveisFinanceiro', ['whatsapp']);
  cache.put('cols_termo', '1', 21600);
}

// Origem do bem: COMPRA, DOACAO ou COMODATO (vazio = não informado) e a empresa de quem veio
const AQUISICAO_OK = ['', 'COMPRA', 'DOACAO', 'COMODATO'];
function _validarAquisicao(d) {
  if (d.aquisicao !== undefined && !AQUISICAO_OK.includes(d.aquisicao)) return 'Origem inválida (use Compra, Doação ou Comodato)';
  return null;
}
function _garantirColunasAquisicao() {
  const cache = CacheService.getScriptCache();
  if (cache.get('cols_aquisicao')) return;
  garantirColunas('Bens', ['aquisicao', 'aquisicao_empresa_id']);
  cache.put('cols_aquisicao', '1', 21600);
}

// ── Pessoas (quem retira, responsáveis): nome, cargo, WhatsApp, documento ──

function _abaPessoas() {
  const ss = _planilha();
  let aba = ss.getSheetByName('Pessoas');
  if (!aba) {
    aba = ss.insertSheet('Pessoas');
    aba.appendRow(['id', 'nome', 'cargo', 'whatsapp', 'documento', 'ativo', 'criado_em', 'criado_por']);
    aba.getRange(1, 1, 1, 8).setFontWeight('bold').setBackground('#0F6E56').setFontColor('#FFFFFF');
    aba.setFrozenRows(1);
  }
  return aba;
}

function salvarPessoa(dados, quem) {
  _abaPessoas();
  if (dados.empresa_id !== undefined) garantirColunas('Pessoas', ['empresa_id']);
  const r = salvarCadastroItem('Pessoas', dados, quem);
  if (!r || r.ok === false) return r;
  const id = r.id || dados.id;
  const campos = {};
  if (dados.cargo !== undefined) campos.cargo = String(dados.cargo || '').slice(0, 60);
  if (dados.whatsapp !== undefined) campos.whatsapp = _telTxt(dados.whatsapp);
  if (dados.documento !== undefined) campos.documento = String(dados.documento || '').slice(0, 40);
  if (dados.empresa_id !== undefined) campos.empresa_id = String(dados.empresa_id || '').slice(0, 60);
  if (Object.keys(campos).length) atualizarLinhaPorId('Pessoas', id, campos);
  return { ok: true, id };
}

// Guarda (ou completa) a pessoa digitada no termo, para aparecer na busca da próxima vez
function _lembrarPessoa(p, cargoPadrao, quem) {
  const nome = String(p && p.nome || '').trim().replace(/\s+/g, ' ');
  if (!nome) return;
  _abaPessoas();
  const todas = _lerObjs('Pessoas');
  let existe = p.pessoa_id ? todas.find(x => x.id === p.pessoa_id) : null;
  if (!existe) {
    const iguais = todas.filter(x => !(x.ativo === false || String(x.ativo).toUpperCase() === 'FALSE') && _normNome(x.nome) === _normNome(nome));
    if (iguais.length > 1) return; // mesmo nome em empresas diferentes: não dá para saber qual é
    existe = iguais[0];
  }
  if (!existe) {
    salvarPessoa({ id: Utilities.getUuid(), nome, ativo: true, cargo: p.cargo || cargoPadrao || '',
      whatsapp: p.whatsapp || p.telefone || '', documento: p.documento || '', ...(p.empresa_id ? { empresa_id: p.empresa_id } : {}) }, quem);
    return;
  }
  const campos = {};
  const tel = _soDigitos(p.whatsapp || p.telefone);
  if (tel && tel !== _soDigitos(existe.whatsapp)) campos.whatsapp = _telTxt(tel);
  if (p.documento && p.documento !== existe.documento) campos.documento = String(p.documento).slice(0, 40);
  // Cargo digitado na tela atualiza o cadastro (a pessoa pode ter mudado de cargo)
  if (p.cargo && String(p.cargo).trim() !== String(existe.cargo || '').trim()) campos.cargo = String(p.cargo).trim().slice(0, 60);
  else if (!existe.cargo && cargoPadrao) campos.cargo = cargoPadrao;
  if (Object.keys(campos).length) atualizarLinhaPorId('Pessoas', existe.id, campos);
}

function _soDigitos(v) { return String(v || '').replace(/\D/g, '').slice(0, 15); }
function _telTxt(v) { const d = _soDigitos(v); return d ? "'" + d : ''; } // texto, para a planilha não virar número

function _prazoLinkHoras() {
  const rows = _abaSS('Config').getDataRange().getValues();
  for (const r of rows) if (r[0] === 'prazo_assinatura_horas') return parseInt(r[1]) || 48;
  return 48;
}

function criarTermoRetirada(dados, quem) {
  _garantirColunasTermo();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let retId, codigo, ja = null;
  try {
    // Reenvio do app (a resposta anterior se perdeu): continua de onde parou, sem repetir
    ja = dados.rapido && dados.retirada.id ? lerLinhaPorId('Retiradas', dados.retirada.id) : null;
    if (ja) { retId = ja.id; codigo = ja.codigo; }
    else {
    // Bem já fora não sai de novo
    const bens = _lerObjs('Bens');
    for (const id of dados.retirada.bens_ids || []) {
      const b = bens.find(x => x.id === id);
      if (!b) return { ok: false, erro: 'Bem não encontrado na planilha' };
      if (b.status === 'FORA DO HOSPITAL') return { ok: false, erro: `${_refBem(b)} já está fora do hospital` };
      if (b.status === 'BAIXADO') return { ok: false, erro: `${_refBem(b)} foi desincorporado: não pode ser retirado` };
    }
    codigo = gerarCodigoRetirada(quem).codigo;
    const r = salvarRetirada({ ...dados.retirada, codigo }, quem);
    if (!r.ok) return r;
    retId = r.id;
    }
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  if (!ja || !ja.termo_status) atualizarLinhaPorId('Retiradas', retId, {
    termo_dados: JSON.stringify({ abertura: dados.termo?.abertura || '', encerramento: dados.termo?.encerramento || '' }),
    termo_status: 'AGUARDANDO',
  });

  // Lembrar contatos para as próximas retiradas
  const s = dados.setor || {};
  if (s.setor_id) atualizarLinhaPorId('Setores', s.setor_id, { responsavel_nome: s.nome || '', responsavel_whatsapp: _telTxt(s.whatsapp) });
  const f = dados.financeiro || {};
  if (f.nome) {
    let fid = f.id;
    if (!fid) {
      const existe = _lerObjs('ResponsaveisFinanceiro').find(x => _normNome(x.nome) === _normNome(f.nome));
      fid = existe ? existe.id : salvarCadastroItem('ResponsaveisFinanceiro', { id: Utilities.getUuid(), nome: f.nome, ativo: true }, quem).id;
    }
    if (fid) atualizarLinhaPorId('ResponsaveisFinanceiro', fid, { whatsapp: _telTxt(f.whatsapp) });
  }

  // App novo manda as pessoas depois (ação lembrarPessoas), para o termo sair mais rápido
  if (!dados.rapido) try {
    _lembrarPessoa(s, 'Responsável do setor', quem);
    _lembrarPessoa(f, 'Financeiro', quem);
    _lembrarPessoa({ nome: dados.retirada.retirado_por_nome, documento: dados.retirada.retirado_por_documento,
      whatsapp: dados.retirada.retirado_por_whatsapp, pessoa_id: dados.retirada.retirado_por_pessoa_id }, '', quem);
    if (dados.patrimonio?.nome) _lembrarPessoa({ nome: dados.patrimonio.nome }, 'Patrimônio', quem);
  } catch (e) {}
  // Ciência opcional: quantas pessoas o usuário adicionar (pode ser nenhuma)
  const ciencia = (dados.ciencia || []).filter(p => p && String(p.nome || '').trim());
  if (!dados.rapido) try { ciencia.forEach(p => _lembrarPessoa(p, p.cargo || '', quem)); } catch (e) {}

  const expira = new Date(Date.now() + _prazoLinkHoras() * 3600 * 1000).toISOString();
  const base = String(dados.base_url || obterUrlApp() || '');
  const pessoas = [
    { papel: 'setor', nome: s.nome, telefone: s.whatsapp },
    { papel: 'financeiro', nome: f.nome, telefone: f.whatsapp },
    ...ciencia.map(p => ({ papel: 'ciencia', nome: String(p.nome).trim(), telefone: p.whatsapp, cargo: p.cargo || '', id: p.assinatura_id })),
    { papel: 'retirante', id: dados.retirante_assinatura_id, nome: dados.retirada.retirado_por_nome, documento: dados.retirada.retirado_por_documento },
  ];
  if (dados.patrimonio?.nome) pessoas.push({ papel: 'patrimonio', nome: dados.patrimonio.nome, id: dados.patrimonio.assinatura_id });

  _gravarAssinaturas(pessoas, 'RETIRADA', retId, base, expira, quem);
  return _finalizarTermo(retId, codigo, dados.rapido);
}

// Todos os participantes de uma vez. O id pode vir do app; se já existe na planilha, não repete.
function _gravarAssinaturas(pessoas, tipo, termoId, base, expira, quem) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const aba = _abaSS('Assinaturas');
    const [header, ...rows] = aba.getDataRange().getValues();
    const tem = new Set(rows.map(r => r[header.indexOf('id')]));
    const agora = new Date().toISOString();
    const linhas = [];
    pessoas.forEach(p => {
      const nome = String(p.nome || '').trim();
      if (!nome) return;
      const id = _tokenLink(p.id) === '__invalido__' ? Utilities.getUuid() : p.id;
      if (tem.has(id)) return;
      const d = {
        id, termo_tipo: tipo, termo_id: termoId, papel: p.papel, nome,
        documento: p.documento || '', telefone: _telTxt(p.telefone), cargo: String(p.cargo || '').slice(0, 60),
        assinado_em: '', link_unico: base + (base.includes('?') ? '&' : '?') + 't=' + id,
        expira_em: expira, usado: false, resposta: '', observacao: '', assinatura_arquivo: '',
        criado_em: agora, criado_por: quem,
      };
      linhas.push(header.map(k => d[k] !== undefined ? _celPat(k, d[k]) : ''));
    });
    if (linhas.length) {
      const ini = aba.getLastRow() + 1, sobra = aba.getMaxRows() - (ini + linhas.length - 1);
      if (sobra < 0) aba.insertRowsAfter(aba.getMaxRows(), -sobra);
      aba.getRange(ini, 1, linhas.length, header.length).setValues(linhas);
    }
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
}

// Situação do termo novo + tudo que a tela precisa (o app não faz outra consulta)
function _finalizarTermo(id, codigo, rapido) {
  try { _atualizarStatusTermo(id); } catch (e) { Logger.log('Status do termo: ' + e); }
  if (!rapido) return { ok: true, id, codigo };
  return _soLeitura(() => {
    const st = _statusTermo({ termo_id: id });
    // deixa o link do WhatsApp (botões e documento) já pronto para abrir
    _aquecerLinks(id);
    return st;
  });
}

function lembrarPessoas(dados, quem) {
  (dados.pessoas || []).slice(0, 30).forEach(p => { try { _lembrarPessoa(p, p.cargo_padrao || '', quem); } catch (e) {} });
  // aproveita a chamada de segundo plano e deixa o documento do link já montado
  if (dados.termo_id) _aquecerLinks(dados.termo_id);
  return { ok: true };
}

function _assinaturasDoTermo(retId) {
  return _lerObjs('Assinaturas')
    .filter(a => a.termo_id === retId && PAPEIS_TERMO[a.papel])
    .sort((a, b) => PAPEIS_TERMO[a.papel].ordem - PAPEIS_TERMO[b.papel].ordem);
}

function _usado(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }

function statusTermo(dados) {
  _gravarPendentes();
  const st = _soLeitura(() => _statusTermo(dados));
  // resposta gravada cuja segunda parte (fecharTermo) se perdeu: acerta agora
  if (st.ok && st.participantes.length && !String(st.termo_status || '').startsWith('CANCELADO')
    && _situacaoTermo(st.participantes.map(p => ({ ...p, usado: p.feito }))) !== st.termo_status) {
    try { st.termo_status = _atualizarStatusTermo(st.id); } catch (e) { Logger.log('Status do termo: ' + e); }
  }
  return st;
}
function _statusTermo(dados) {
  const info = _docTermo(dados.termo_id || dados.retirada_id);
  if (!info) return { ok: false, erro: 'Termo não encontrado' };
  const ret = info.doc;
  const agora = new Date();
  const participantes = _assinaturasDoTermo(ret.id).map(a => ({
    id: a.id, papel: a.papel, rotulo: _rotuloPart(a), tipo: PAPEIS_TERMO[a.papel].tipo,
    nome: a.nome, documento: a.documento, telefone: String(a.telefone || ''), link: a.link_unico,
    resposta: a.resposta, observacao: a.observacao, feito: _usado(a.usado),
    assinado_em: a.assinado_em ? _fmtDataHora(a.assinado_em) : '',
    expirado: !_usado(a.usado) && a.expira_em && new Date(a.expira_em) < agora, remoto: !!PAPEIS_TERMO[a.papel].remoto,
  }));
  let destino = '';
  if (info.tipo === 'RETIRADA') { const empresa = lerLinhaPorId('Empresas', ret.destino_empresa_id); destino = empresa ? empresa.nome : ''; }
  else destino = info.tipo === 'DOACAO' ? '' : ret.destino || '';
  const bens = _bensDoTermo(info).map(b => ({ patrimonio: _numTxt(b.patrimonio), descricao: b.descricao }));
  return {
    ok: true, id: ret.id, tipo: info.tipo, codigo: ret.codigo, motivo: _motivoTermo(info), destino,
    titulo: TERMO_NOME[info.tipo],
    termo_status: ret.termo_status, link_termo: ret.link_termo, bens, participantes,
  };
}

function _motivoTermo(info) { return info.tipo === 'DOACAO' ? 'Doação de ' + (info.doc.empresa_nome || '') : info.doc.motivo || ''; }

// Respostas pelo link (de acordo, não concorda, assinatura do doador) desde a última olhada do app
function novidadesTermos(dados) {
  _gravarPendentes();
  const desde = String(dados.desde || '');
  const agora = new Date().toISOString();
  if (!desde) return { ok: true, agora, itens: [] };
  const todas = _lerObjs('Assinaturas').filter(a => PAPEIS_TERMO[a.papel]);
  const novas = todas.filter(a => (a.resposta === 'APROVADO' || a.resposta === 'RECUSADO' || (a.resposta === 'ASSINADO' && a.observacao === ASSINOU_LINK))
    && a.assinado_em && new Date(a.assinado_em).toISOString() > desde);
  if (!novas.length) return { ok: true, agora, itens: [] };
  const cod = {}, sit = {};
  ['Retiradas', 'Desincorporacoes', 'Doacoes'].forEach(n => { try { _lerObjs(n).forEach(r => { cod[r.id] = r.codigo; sit[r.id] = String(r.termo_status || ''); }); } catch (e) {} });
  // resposta gravada cuja segunda parte (fecharTermo) se perdeu: acerta agora
  [...new Set(novas.map(a => a.termo_id))].slice(0, 5).forEach(id => {
    if (!cod[id] || sit[id].startsWith('CANCELADO')) return;
    const lista = todas.filter(a => a.termo_id === id).sort((a, b) => PAPEIS_TERMO[a.papel].ordem - PAPEIS_TERMO[b.papel].ordem);
    if (_situacaoTermo(lista) !== sit[id]) try { _atualizarStatusTermo(id); } catch (e) { Logger.log('Status do termo: ' + e); }
  });
  return { ok: true, agora, itens: novas.slice(-20).map(a => ({
    termo_id: a.termo_id, codigo: cod[a.termo_id] || '', nome: a.nome, resposta: a.resposta,
    observacao: a.observacao || '', quando: _fmtDataHora(a.assinado_em),
  })) };
}

function novoLinkTermo(dados) {
  _gravarPendentes();
  const a = lerLinhaPorId('Assinaturas', dados.assinatura_id);
  if (!a) return { ok: false, erro: 'Participante não encontrado' };
  if (a.resposta === 'APROVADO' || a.resposta === 'ASSINADO') return { ok: false, erro: 'Já respondeu' };
  const infoN = _docTermo(a.termo_id);
  if (infoN && _termoCancelado(infoN)) return { ok: false, erro: 'Termo cancelado: a desincorporação foi estornada' };
  atualizarLinhaPorId('Assinaturas', a.id, {
    expira_em: new Date(Date.now() + _prazoLinkHoras() * 3600 * 1000).toISOString(),
    usado: false, resposta: '', observacao: '', assinado_em: '',
  });
  if (dados.telefone !== undefined) atualizarLinhaPorId('Assinaturas', a.id, { telefone: _telTxt(dados.telefone) });
  _atualizarStatusTermo(a.termo_id);
  return { ok: true };
}

// Pede a ciência de mais alguém num termo que já existe, ou cria o termo de um registro feito sem ele.
// Os ids vêm do app: repetir o envio não repete a pessoa.
function pedirCiencia(dados, quem) {
  _gravarPendentes();
  _garantirColunasTermo();
  const info = _docTermo(dados.termo_id);
  if (!info) return { ok: false, erro: 'Registro não encontrado na planilha' };
  if (_termoCancelado(info)) return { ok: false, erro: 'Termo cancelado: a desincorporação foi estornada' };
  const pessoas = (dados.ciencia || []).filter(p => p && String(p.nome || '').trim())
    .map(p => ({ papel: 'ciencia', nome: String(p.nome).trim(), telefone: p.whatsapp, cargo: p.cargo || '', id: p.assinatura_id }));
  if (!pessoas.length) return { ok: false, erro: 'Escolha quem vai dar ciência' };
  const novo = !info.doc.termo_status;
  if (novo && info.tipo === 'RETIRADA' && info.doc.retirado_por_nome) {
    pessoas.push({ papel: 'retirante', nome: info.doc.retirado_por_nome, documento: info.doc.retirado_por_documento, id: dados.retirante_assinatura_id });
  }
  if (novo && dados.patrimonio?.nome) pessoas.push({ papel: 'patrimonio', nome: dados.patrimonio.nome, id: dados.patrimonio.assinatura_id });
  const expira = new Date(Date.now() + _prazoLinkHoras() * 3600 * 1000).toISOString();
  _gravarAssinaturas(pessoas, info.tipo, info.doc.id, String(dados.base_url || obterUrlApp() || ''), expira, quem);
  // o PDF pronto não tem as pessoas novas: será gerado de novo
  atualizarLinhaPorId(info.aba, info.doc.id, { termo_pdf: '', termo_status: 'AGUARDANDO' });
  return _finalizarTermo(info.doc.id, info.doc.codigo, true);
}

function assinarTermo(dados, quem) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let termoId;
  try {
    const a = lerLinhaPorId('Assinaturas', dados.assinatura_id);
    // Repetição (o navegador ou o app reenviam quando a conexão cai): já entrou, vale a primeira
    if (a && _usado(a.usado) && a.resposta === 'ASSINADO') termoId = a.termo_id;
    else {
      const r = _assinarTermo(dados, quem);
      if (!r.ok) return r;
      termoId = r.termo_id;
      SpreadsheetApp.flush();
    }
  } finally { lock.releaseLock(); }
  const termo_status = _atualizarStatusTermo(termoId);
  _aquecerLinks(termoId); // a assinatura muda o documento: deixa o novo pronto para quem abrir o link
  return { ok: true, termo_status };
}
function _assinarTermo(dados, quem) {
  const a = lerLinhaPorId('Assinaturas', dados.assinatura_id);
  if (!a) return { ok: false, erro: 'Participante não encontrado' };
  if (PAPEIS_TERMO[a.papel]?.tipo !== 'assinatura') return { ok: false, erro: 'Este participante só dá o de acordo pelo link' };
  if (_usado(a.usado)) return { ok: false, erro: 'Já assinado' };
  const ret = (_docTermo(a.termo_id) || {}).doc;
  if (!ret) return { ok: false, erro: 'Termo não encontrado' };
  const b64 = String(dados.imagem || '').replace(/^data:image\/\w+;base64,/, '');
  if (!b64) return { ok: false, erro: 'Assinatura vazia' };
  const blob = Utilities.newBlob(Utilities.base64Decode(b64), 'image/png', `${ret.codigo} - assinatura ${a.papel}.png`);
  let pasta;
  try { pasta = DriveApp.getFolderById(ret.pasta_drive); } catch (e) { pasta = obterOuCriarPasta(CONFIG.DRIVE_ROOT_FOLDER); }
  const arq = pasta.createFile(blob);
  atualizarLinhaPorId('Assinaturas', a.id, {
    assinado_em: new Date().toISOString(), usado: true, resposta: 'ASSINADO', assinatura_arquivo: arq.getId(),
    documento: dados.documento !== undefined ? String(dados.documento).slice(0, 40) : a.documento,
    observacao: quem ? 'Assinado no app de ' + quem : ASSINOU_LINK,
  });
  return { ok: true, termo_id: a.termo_id };
}

// ── Público (link do WhatsApp, sem login) ──

const ASSINOU_LINK = 'Assinado pelo link do WhatsApp';

// Doador assina com o dedo na página do link: só este papel, uma vez, dentro do prazo
function assinarTermoLink(dados) {
  const t = _tokenLink(dados.t), imagem = String(dados.imagem || '');
  if (!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+\/=]+$/.test(imagem) || imagem.length > 600000) return { ok: false, erro: 'Assinatura inválida' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const a = lerLinhaPorId('Assinaturas', t);
    if (!a || !(PAPEIS_TERMO[a.papel] || {}).remoto) return { ok: false, erro: 'Link inválido' };
    if (_usado(a.usado)) return { ok: true, repetido: true }; // reenvio: vale a primeira
    if (a.expira_em && new Date(a.expira_em) < new Date()) return { ok: false, erro: 'Link vencido. Peça um novo link.' };
    const r = _assinarTermo({ assinatura_id: t, imagem }, '');
    if (!r.ok) return r;
    SpreadsheetApp.flush();
    _limparVerTermo([a]);
    return { ok: true };
  } finally { lock.releaseLock(); }
}

function _tokenLink(t) { t = String(t || ''); return /^[0-9a-f-]{36}$/i.test(t) ? t : '__invalido__'; }

// Termo de baixa estornado: o link não aceita mais resposta
function _termoCancelado(info) {
  return info.tipo === 'BAIXA' && (info.doc.status === 'ESTORNADA' || String(info.doc.termo_status || '').startsWith('CANCELADO'));
}

// Resumo guardado por até 6 h: o link abre sem ler a planilha. Responder sempre confere na planilha.
function verTermo(dados) {
  const k = 'vt_' + _tokenLink(dados.t);
  const cache = CacheService.getScriptCache();
  if (dados.so_resumo) {
    const g = cache.get(k);
    if (g) { const o = JSON.parse(g); if (!o.expira || Date.parse(o.expira) > Date.now()) return o.r; }
  }
  // resposta dada há instantes: põe na planilha antes de mostrar (não aparece botão de novo)
  if (!_MEMO && PropertiesService.getScriptProperties().getProperty('resp_' + _tokenLink(dados.t))) _gravarPendentes();
  return _soLeitura(() => {
    const r = _verTermo(dados);
    if (dados.so_resumo && r.ok && (r.pode_responder || r.pode_assinar)) {
      const a = lerLinhaPorId('Assinaturas', _tokenLink(dados.t));
      const expira = a.expira_em ? new Date(a.expira_em).toISOString() : '';
      try { cache.put(k, JSON.stringify({ expira, r }), 21600); } catch (e) {}
    }
    return r;
  });
}
function _limparVerTermo(lista) {
  if (lista.length) CacheService.getScriptCache().removeAll(lista.map(a => 'vt_' + a.id).concat('th_' + lista[0].termo_id + ':n'));
}
// Documento do link guardado por 6 h (apagado quando alguém responde ou assina)
function _htmlTermoGuardado(ret) {
  const k = 'th_' + ret.id, g = _cacheGet(k);
  if (g) return g;
  const h = _htmlTermo(ret);
  _cachePut(k, h, 21600);
  return h;
}
function _verTermo(dados) {
  const a = lerLinhaPorId('Assinaturas', _tokenLink(dados.t));
  if (!a || !PAPEIS_TERMO[a.papel]) return { ok: false, erro: 'Link inválido' };
  const info = _docTermo(a.termo_id);
  if (!info) return { ok: false, erro: 'Termo não encontrado' };
  const ret = info.doc;
  const tipo = PAPEIS_TERMO[a.papel].tipo;
  const expirado = !_usado(a.usado) && a.expira_em && new Date(a.expira_em) < new Date();
  const cancelado = _termoCancelado(info);
  const resumo = dados.so_resumo ? {
    bens: _bensDoTermo(info).map(b => ({ patrimonio: _numTxt(b.patrimonio), descricao: b.descricao })),
    motivo: _motivoTermo(info),
    destino: info.tipo === 'DOACAO' ? '' : info.tipo === 'RETIRADA' ? ((lerLinhaPorId('Empresas', ret.destino_empresa_id) || {}).nome || '') : (ret.destino || ''),
  } : null;
  return {
    cancelado, resumo,
    ok: true, html: dados.so_resumo ? '' : _htmlTermoGuardado(ret), codigo: ret.codigo, nome: a.nome, papel: a.papel,
    termo_tipo: info.tipo, titulo: TERMO_TITULO[info.tipo],
    rotulo: _rotuloPart(a), tipo, resposta: a.resposta, observacao: a.observacao,
    respondido_em: a.assinado_em ? _fmtDataHora(a.assinado_em) : '',
    pode_responder: tipo === 'aprovacao' && !_usado(a.usado) && !expirado && !cancelado, expirado: !!expirado,
    pode_assinar: !!PAPEIS_TERMO[a.papel].remoto && !_usado(a.usado) && !expirado && !cancelado,
    link_termo: ret.link_termo || '', completo: String(ret.termo_status || '') === 'COMPLETO',
  };
}

// A pessoa não espera a planilha: com o link já conferido (resumo guardado ao abrir), a resposta fica
// numa anotação permanente do servidor e vai para a planilha em seguida (_gravarPendentes).
function responderTermo(dados) {
  const t = _tokenLink(dados.t);
  const aprovado = dados.resposta === 'APROVADO', obs = String(dados.observacao || '').slice(0, 500);
  try {
    const cache = CacheService.getScriptCache(), g = JSON.parse(cache.get('vt_' + t) || 'null');
    if (g && g.r && g.r.pode_responder && (!g.expira || Date.parse(g.expira) > Date.now())) {
      if (!aprovado && !obs.trim()) return { ok: false, erro: 'Escreva o motivo' };
      const props = PropertiesService.getScriptProperties();
      if (!props.getProperty('resp_' + t)) {
        props.setProperty('resp_' + t, JSON.stringify({ t, resposta: aprovado ? 'APROVADO' : 'RECUSADO', observacao: obs, quando: new Date().toISOString() }));
        cache.remove('vt_' + t); // quem abrir o link agora já vê a resposta
        return { ok: true };
      }
    }
  } catch (e) { Logger.log('Resposta rápida: ' + e); }
  _gravarPendentes(); // a primeira resposta anotada vale
  return _gravarResposta(dados);
}

// Passa para a planilha as respostas anotadas. A anotação só sai depois de gravada.
function _gravarPendentes() {
  if (_EM_TESTE) return; // o teste de velocidade usa uma cópia: as respostas reais não podem ir para ela
  try {
    const props = PropertiesService.getScriptProperties(), tudo = props.getProperties();
    const termos = new Set();
    Object.keys(tudo).filter(k => k.startsWith('resp_')).forEach(k => {
      try {
        const r = _gravarResposta(JSON.parse(tudo[k]));
        if (!r.ok) Logger.log('Resposta não aceita: ' + r.erro + ' ' + tudo[k]);
        props.deleteProperty(k);
        if (r.termo_id) termos.add(r.termo_id);
      } catch (e) { Logger.log('Resposta pendente: ' + e); } // trava ocupada: fica para a próxima
    });
    termos.forEach(id => { try { _atualizarStatusTermo(id); } catch (e) { Logger.log('Status do termo: ' + e); } });
  } catch (e) { Logger.log('Respostas pendentes: ' + e); }
}

function _gravarResposta(dados) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const aba = _abaSS('Assinaturas');
    const [header, ...rows] = aba.getDataRange().getValues();
    const col = k => header.indexOf(k);
    const t = _tokenLink(dados.t);
    const i = rows.findIndex(r => r[col('id')] === t);
    const a = {};
    if (i >= 0) header.forEach((k, j) => a[k] = rows[i][j]);
    if (i < 0 || PAPEIS_TERMO[a.papel]?.tipo !== 'aprovacao') return { ok: false, erro: 'Link inválido' };
    const aprovado = dados.resposta === 'APROVADO';
    if (_usado(a.usado)) {
      // Reenvio da mesma resposta (a confirmação se perdeu no caminho): tudo certo
      if (a.resposta !== (aprovado ? 'APROVADO' : 'RECUSADO')) return { ok: false, erro: 'Este link já foi respondido' };
      return { ok: true, repetido: true, termo_id: a.termo_id };
    }
    // Só a desincorporação pode ser estornada: na retirada não precisa ler outra aba
    if (a.termo_tipo !== 'RETIRADA') {
      const infoT = _docTermo(a.termo_id);
      if (infoT && _termoCancelado(infoT)) return { ok: false, erro: 'Este termo foi cancelado (a desincorporação foi estornada)' };
    }
    if (a.expira_em && new Date(a.expira_em) < new Date()) return { ok: false, erro: 'Link vencido. Peça um novo link.' };
    const obs = String(dados.observacao || '').slice(0, 500);
    if (!aprovado && !obs.trim()) return { ok: false, erro: 'Escreva o motivo' };
    const campos = {
      assinado_em: dados.quando || new Date().toISOString(), usado: true, resposta: aprovado ? 'APROVADO' : 'RECUSADO',
      observacao: /^[=+]/.test(obs) ? "'" + obs : obs, // texto digitado nunca vira fórmula
    };
    Object.keys(campos).forEach(k => { if (col(k) >= 0) aba.getRange(i + 2, col(k) + 1).setValue(campos[k]); });
    SpreadsheetApp.flush();
    _limparVerTermo([a]);
    return { ok: true, termo_id: a.termo_id };
  } finally {
    lock.releaseLock();
  }
}

// Segunda parte da resposta: situação do termo, PDF e documento do link pronto para o próximo.
// Se esta chamada se perder, o app corrige sozinho (statusTermo e novidadesTermos).
function fecharTermo(dados) {
  _gravarPendentes();
  const a = lerLinhaPorId('Assinaturas', _tokenLink(dados.t));
  if (!a || !PAPEIS_TERMO[a.papel] || !_usado(a.usado)) return { ok: false, erro: 'Link inválido' };
  _atualizarStatusTermo(a.termo_id);
  _aquecerLinks(a.termo_id);
  return { ok: true };
}

// Deixa resumo e documento prontos para quem ainda vai abrir o link
function _aquecerLinks(termoId) {
  try {
    _soLeitura(() => {
      const faltam = _assinaturasDoTermo(termoId).filter(p => (PAPEIS_TERMO[p.papel].tipo === 'aprovacao' || PAPEIS_TERMO[p.papel].remoto) && !_usado(p.usado));
      faltam.forEach(p => verTermo({ t: p.id, so_resumo: true }));
      if (faltam.length) verTermo({ t: faltam[0].id });
    });
  } catch (e) { Logger.log('Link do termo: ' + e); }
}

function _situacaoTermo(lista) {
  const recusou = lista.filter(a => a.resposta === 'RECUSADO');
  const faltam = lista.filter(a => !_usado(a.usado));
  if (recusou.length) return 'RECUSADO: ' + recusou.map(a => a.nome).join(', ');
  return faltam.length ? 'AGUARDANDO: ' + faltam.map(a => a.nome).join(', ') : 'COMPLETO';
}

// ── Situação do termo e PDF final ──

function _atualizarStatusTermo(retId) {
  const lista = _assinaturasDoTermo(retId);
  _limparVerTermo(lista);
  const status = _situacaoTermo(lista);
  const faltam = lista.filter(a => !_usado(a.usado));
  const info = _docTermo(retId);
  if (!info) return status;
  if (_termoCancelado(info)) return info.doc.termo_status;
  atualizarLinhaPorId(info.aba, retId, { termo_status: status });
  // PDF: assim que quem retira (e o patrimônio) assinam; de novo quando todos responderem
  const assinaturasOk = lista.filter(a => PAPEIS_TERMO[a.papel].tipo === 'assinatura').every(a => _usado(a.usado));
  const finalizado = !faltam.length;
  if (assinaturasOk) {
    const ret = lerLinhaPorId(info.aba, retId);
    const fase = finalizado ? 'FINAL' : 'ASSINADO';
    if (ret.termo_pdf !== fase && !(ret.termo_pdf === 'FINAL')) {
      _adiarPdf(retId, fase);
    }
  }
  return status;
}

// Botão "Gerar PDF agora" no app (também serve para termos antigos)
function gerarPdfTermoAgora(dados) {
  _garantirColunasTermo();
  const info = _docTermo(dados.termo_id || dados.retirada_id);
  if (!info) return { ok: false, erro: 'Termo não encontrado' };
  const ret = info.doc;
  const faltam = _assinaturasDoTermo(ret.id).filter(a => !_usado(a.usado));
  const link = _gerarPdfTermo(ret, faltam.length ? 'PARCIAL' : 'FINAL');
  return { ok: true, link_termo: link };
}

function _gerarPdfTermo(ret, fase) {
  const info = _docTermo(ret.id);
  const nomeTipo = TERMO_NOME[info.tipo];
  const html = '<html><head><meta charset="utf-8"><style>@page{size:A4;margin:8mm}body{margin:0;padding:0}</style></head><body style="margin:0">' + _soLeitura(() => _htmlTermo(ret, true)) + '</body></html>';
  const sufixo = fase === 'FINAL' ? 'assinado' : fase === 'ASSINADO' ? 'assinado (aguardando de acordo)' : 'parcial';
  const pdf = Utilities.newBlob(html, 'text/html', 'termo.html').getAs('application/pdf')
    .setName(`${ret.codigo} - ${nomeTipo} ${sufixo}.pdf`);
  let pasta;
  try { pasta = DriveApp.getFolderById(ret.pasta_drive); } catch (e) { pasta = obterOuCriarPasta(CONFIG.DRIVE_ROOT_FOLDER); }
  const arq = pasta.createFile(pdf);
  arq.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const link = arq.getUrl();
  const antigo = ret.link_termo;
  atualizarLinhaPorId(info.aba, ret.id, { link_termo: link, termo_pdf: fase || '' });
  const bemIds = _lerObjs(info.abaItens).filter(i => i[info.chave] === ret.id).map(i => i.bem_id);
  // Documento do bem aponta sempre para a versão mais nova do termo
  const docs = antigo ? _lerObjs('Documentos').filter(d => d.link === antigo) : [];
  bemIds.forEach(bemId => {
    const d = docs.find(x => x.bem_id === bemId);
    if (d) atualizarLinhaPorId('Documentos', d.id, { link });
    else salvarItem('Documentos', { id: Utilities.getUuid(), bem_id: bemId, tipo: { BAIXA: 'termo de desincorporação', DOACAO: 'termo_doacao' }[info.tipo] || 'termo assinado', link, paginas: 1 }, 'termo ' + ret.codigo);
  });
  _atualizarVisaoSeguro(bemIds);
  return link;
}

function _tzPlanilha() {
  try { return _planilha().getSpreadsheetTimeZone(); } catch (e) { return 'America/Sao_Paulo'; }
}
function _fmtDataHora(v) {
  const d = new Date(v);
  return isNaN(d) ? String(v) : Utilities.formatDate(d, 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm');
}
function _fmtData(v) {
  if (!v) return '';
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(v);
  return isNaN(d) ? String(v) : Utilities.formatDate(d, _tzPlanilha(), 'dd/MM/yyyy');
}
function _esc(t) {
  return String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// ── Cache de imagens dos termos (deixa a abertura do link bem mais rápida) ──
// CacheService guarda até 100 KB por chave: imagens maiores vão em pedaços.
function _cacheGet(chave) {
  const c = CacheService.getScriptCache();
  const n = c.get(chave + ':n');
  if (!n) return null;
  const ks = []; for (let i = 0; i < +n; i++) ks.push(chave + ':' + i);
  const parts = c.getAll(ks);
  if (ks.some(k => parts[k] == null)) return null;
  return ks.map(k => parts[k]).join('');
}
function _cachePut(chave, valor, seg) {
  try {
    const c = CacheService.getScriptCache(), T = 90000, obj = {};
    const n = Math.ceil(valor.length / T);
    if (n > 40) return; // grande demais: não guarda
    for (let i = 0; i < n; i++) obj[chave + ':' + i] = valor.slice(i * T, (i + 1) * T);
    obj[chave + ':n'] = String(n);
    c.putAll(obj, seg || 21600);
  } catch (e) {}
}
// Arquivo do Drive → data URL (arquivo não muda: guarda por 6 h)
function _dataUrlArquivo(fileId) {
  const k = 'img_' + fileId;
  const ja = _cacheGet(k);
  if (ja) return ja;
  const bl = DriveApp.getFileById(fileId).getBlob();
  const url = 'data:' + bl.getContentType() + ';base64,' + Utilities.base64Encode(bl.getBytes());
  _cachePut(k, url);
  return url;
}

function _imagemCabecalho() {
  try {
    // id do arquivo guardado (procurar no Drive toda vez é lento)
    const props = PropertiesService.getScriptProperties();
    let id = props.getProperty('cabecalho_id');
    const pronta = id && _cacheGet('img_' + id);
    if (pronta) return pronta; // sem consultar o Drive
    if (id) { try { if (DriveApp.getFileById(id).isTrashed()) id = ''; } catch (e) { id = ''; } }
    if (!id) {
      const raiz = obterOuCriarPasta(CONFIG.DRIVE_ROOT_FOLDER);
      const it = obterOuCriarPasta('Retiradas', raiz).searchFiles("title contains 'cabecalho' and trashed = false");
      if (!it.hasNext()) return '';
      id = it.next().getId();
      props.setProperty('cabecalho_id', id);
    }
    return _dataUrlArquivo(id);
  } catch (e) { return ''; }
}

function textosPadraoTermo(motivo, qtd) {
  const varios = qtd > 1;
  return {
    abertura: `Para fins de ciência e controle patrimonial, informamos que ${varios ? 'os equipamentos abaixo identificados foram retirados' : 'o equipamento abaixo identificado foi retirado'} das dependências desta instituição para ${String(motivo || 'manutenção').toLowerCase()}, encontrando-se temporariamente fora da instituição.`,
    encerramento: `O presente comunicado tem como objetivo registrar a saída ${varios ? 'dos equipamentos' : 'do equipamento'} e manter a instituição ciente de sua localização externa durante o período necessário para a realização dos serviços.`,
  };
}

function _htmlTermo(ret, paraPdf) {
  if (String(ret.codigo || '').startsWith('DES-')) return _htmlTermoBaixa(ret, paraPdf);
  if (String(ret.codigo || '').startsWith('DOA-')) return _htmlTermoDoacao(ret, paraPdf);
  const itens = _lerObjs('RetiradaItens').filter(i => i.retirada_id === ret.id);
  const bensMap = {}; _lerObjs('Bens').forEach(b => bensMap[b.id] = b);
  const setores = _mapaNomes('Setores');
  const bens = itens.map(i => bensMap[i.bem_id]).filter(Boolean);
  const empresa = lerLinhaPorId('Empresas', ret.destino_empresa_id) || {};
  let td = {};
  try { td = JSON.parse(ret.termo_dados || '{}'); } catch (e) {}
  const padrao = textosPadraoTermo(ret.motivo, bens.length);
  const abertura = td.abertura || padrao.abertura;
  const encerramento = td.encerramento || padrao.encerramento;
  const cab = _imagemCabecalho();
  const lista = _assinaturasDoTermo(ret.id);

  const linhasBens = bens.map(b => `<tr>
    <td>${_esc(b.descricao)}</td><td>${_esc([b.marca, b.modelo].filter(Boolean).join(' / '))}</td>
    <td>${_esc(b.numero_serie)}</td><td>${_esc(setores[b.setor_id] || '')}</td><td><b>${_esc(_numTxt(b.patrimonio))}</b></td></tr>`).join('');

  const { linhasAss, blocoAprov } = _blocosAssinatura(lista);
  const transp = ret.transportadora_id ? (lerLinhaPorId('Transportadoras', ret.transportadora_id) || {}).nome : '';

  const prev = ret.previsao_retorno ? _fmtData(ret.previsao_retorno) : 'não informada';
  const css = _cssTermo(paraPdf);

  return `<div class="termo-doc"><style>${css}</style>
    ${cab ? `<div class="t-cab"><img src="${cab}"></div>` : ''}
    <h1>TERMO DE RETIRADA DE PATRIMÔNIO</h1>
    <div class="t-cod">Nº ${_esc(ret.codigo)}</div>
    <p>${_esc(abertura)}</p>
    <table class="t-bens"><tr><th>DESCRIÇÃO</th><th>MARCA/MODELO</th><th>Nº SÉRIE</th><th>SETOR</th><th>PATRIMÔNIO</th></tr>${linhasBens}</table>
    <div class="t-dados">
      <div><b>Motivo:</b> ${_esc(ret.motivo)}</div>
      <div><b>Destino (empresa):</b> ${_esc(empresa.nome || '')}${empresa.cnpj ? ' · CNPJ ' + _esc(empresa.cnpj) : ''}${empresa.telefone ? ' · Tel. ' + _esc(empresa.telefone) : ''}</div>
      <div><b>Data da retirada:</b> ${_esc(_fmtData(ret.criado_em))}</div>
      <div><b>Previsão de retorno:</b> ${_esc(prev)}</div>
      <div><b>Retirado por:</b> ${_esc(ret.retirado_por_nome)}${ret.retirado_por_documento ? ', documento ' + _esc(ret.retirado_por_documento) : ''}${transp ? ' · Transportadora: ' + _esc(transp) : ''}</div>
    </div>
    ${(() => { const b = _blocoFotosTermo(ret, paraPdf); return b ? `<div style="margin-top:10px"><b>Fotos na saída</b></div>${b}` : ''; })()}
    <p>${_esc(encerramento)}</p>
    <table class="t-assin">${linhasAss}</table>
    ${blocoAprov}
    <div class="t-rod">${_esc(ret.codigo)} · gerado em ${_esc(_fmtDataHora(new Date()))}</div>
  </div>`;
}

function _cssTermo(paraPdf) {
  return `
    .termo-doc{font-family:Arial,Helvetica,sans-serif;color:#111;font-size:${paraPdf ? '11pt' : '14px'};line-height:1.45;background:#fff;border:1px solid #444;box-sizing:border-box;max-width:100%;overflow-wrap:break-word;padding:${paraPdf ? '18px 22px;min-height:279mm' : '12px 10px'}}
    .termo-doc table.t-fotos{width:100%;border-collapse:collapse;margin:8px 0 4px}
    .termo-doc .t-fotos td{text-align:center;vertical-align:top;padding:4px}
    .termo-doc .t-fotos img{max-width:100%;max-height:${paraPdf ? '300px' : '320px'};border:1px solid #999}
    .termo-doc .t-fotos div{font-size:80%;color:#555}
    .termo-doc .t-local{text-align:right;margin:18px 0 6px}
    .termo-doc .t-bens td.c{text-align:center}.termo-doc .t-bens th.c{text-align:center}
    .termo-doc .t-cab{text-align:center;margin-bottom:10px}.termo-doc .t-cab img{max-width:100%;max-height:120px}
    .termo-doc h1{text-align:center;font-size:${paraPdf ? '14pt' : '18px'};margin:6px 0 2px}
    .termo-doc .t-cod{text-align:center;color:#777;margin-bottom:14px}
    .termo-doc p{text-align:justify;margin:10px 0}
    .termo-doc table.t-bens{width:100%;border-collapse:collapse;margin:10px 0;table-layout:fixed;font-size:${paraPdf ? '9.5pt' : '11px'}}
    .termo-doc .t-bens th,.termo-doc .t-bens td{word-break:break-word;hyphens:auto}
    .termo-doc img{max-width:100%;height:auto}
    .termo-doc .t-bens th{background:#e9e9e9;text-align:left}
    .termo-doc .t-bens th,.termo-doc .t-bens td{border:1px solid #999;padding:5px 6px;vertical-align:top}
    .termo-doc .t-dados div{margin:3px 0}
    .termo-doc table.t-assin{width:100%;border-collapse:collapse;margin-top:26px}
    .termo-doc .t-ass{width:50%;text-align:center;vertical-align:bottom;padding:14px 12px}
    .termo-doc .t-topo{min-height:74px;display:block}
    .termo-doc .t-linha{border-top:1px solid #111;margin:4px 8px}
    .termo-doc .t-nome{font-weight:bold}.termo-doc .t-doc{font-size:85%;color:#555}
    .termo-doc .t-papel{font-size:80%;letter-spacing:.3px}
    .termo-doc .t-ok{color:#0a6b3d;font-weight:bold;padding-top:30px}.termo-doc .t-nao{color:#b42318;font-weight:bold;padding-top:30px}
    .termo-doc .t-pend{color:#999;padding-top:40px;font-style:italic}
    .termo-doc .t-ok small,.termo-doc .t-nao small{font-weight:normal}
    .termo-doc .t-aprov{margin-top:18px;padding:8px 10px;border:1px solid #ccc;font-size:90%}.termo-doc .t-aprov div{margin-top:3px}
    .termo-doc .t-ok2{color:#0a6b3d;font-weight:bold}.termo-doc .t-nao2{color:#b42318;font-weight:bold}.termo-doc .t-pend2{color:#999;font-style:italic}
    .termo-doc .t-rod{margin-top:24px;text-align:center;color:#888;font-size:80%}`;
}

// Caixas de assinatura (lado a lado) e o bloco "Ciência dos responsáveis"
function _blocosAssinatura(lista) {
  const caixa = a => {
    const tipo = PAPEIS_TERMO[a.papel].tipo;
    let topo;
    if (tipo === 'assinatura') {
      let img = '';
      if (a.assinatura_arquivo) {
        try {
          img = `<img src="${_dataUrlArquivo(a.assinatura_arquivo)}" style="height:70px;max-width:100%">`;
        } catch (e) {}
      }
      topo = img || `<div class="t-pend">${_usado(a.usado) ? 'Assinado' : 'Aguardando assinatura'}</div>`;
    } else if (a.resposta === 'APROVADO') {
      topo = `<div class="t-ok">DE ACORDO<br><small>aprovado pelo link em ${_esc(_fmtDataHora(a.assinado_em))}</small></div>`;
    } else if (a.resposta === 'RECUSADO') {
      topo = `<div class="t-nao">NÃO CONCORDA<br><small>${_esc(a.observacao)}</small></div>`;
    } else {
      topo = `<div class="t-pend">Aguardando de acordo</div>`;
    }
    const quando = tipo === 'assinatura' && a.assinado_em ? `<div class="t-doc">assinado em ${_esc(_fmtDataHora(a.assinado_em))}</div>` : '';
    return `<td class="t-ass"><div class="t-topo">${topo}</div><div class="t-linha"></div>
      <div class="t-nome">${_esc(a.nome)}</div>${a.documento ? `<div class="t-doc">Doc.: ${_esc(a.documento)}</div>` : ''}
      <div class="t-papel">${_esc(_rotuloPart(a))}</div>${quando}</td>`;
  };
  const assinam = lista.filter(a => PAPEIS_TERMO[a.papel].tipo === 'assinatura');
  const aprovam = lista.filter(a => PAPEIS_TERMO[a.papel].tipo === 'aprovacao');
  let linhasAss = '';
  for (let i = 0; i < assinam.length; i += 2) linhasAss += `<tr>${caixa(assinam[i])}${assinam[i + 1] ? caixa(assinam[i + 1]) : '<td></td>'}</tr>`;
  const situacao = a => a.resposta === 'APROVADO' ? `<span class="t-ok2">De acordo</span> em ${_esc(_fmtDataHora(a.assinado_em))} (pelo WhatsApp)`
    : a.resposta === 'RECUSADO' ? `<span class="t-nao2">Não concorda</span>: ${_esc(a.observacao)}`
    : '<span class="t-pend2">aguardando resposta</span>';
  const blocoAprov = aprovam.length ? `<div class="t-aprov"><b>Ciência dos responsáveis</b>${aprovam.map(a =>
    `<div>${a.papel === 'ciencia' ? _esc(a.cargo || 'Ciente') : PAPEIS_TERMO[a.papel].rotulo.replace('RESPONSÁVEL', 'Responsável').replace(' DO ', ' do ').replace('SETOR', 'setor').replace('FINANCEIRO', 'financeiro')}: <b>${_esc(a.nome)}</b> · ${situacao(a)}</div>`).join('')}</div>` : '';
  return { linhasAss, blocoAprov };
}

// ─── TERMO DE DESINCORPORAÇÃO ─────────────────────────────────────────────────

// Uma linha de assinatura por pessoa escolhida no termo (à direita, como no modelo do hospital):
// quem dá ciência pelo WhatsApp aparece com "DE ACORDO" acima da linha; o patrimônio assina com o dedo.
function _assinaturasBaixa(lista) {
  return lista.map(a => {
    let topo;
    if (PAPEIS_TERMO[a.papel].tipo === 'assinatura') {
      topo = '';
      if (a.assinatura_arquivo) {
        try {
          topo = `<img src="${_dataUrlArquivo(a.assinatura_arquivo)}" style="height:70px;max-width:100%">`;
        } catch (e) {}
      }
      if (!topo) topo = `<div class="t-pend">${_usado(a.usado) ? 'Assinado' : 'Aguardando assinatura'}</div>`;
      else if (a.assinado_em) topo += `<div class="t-doc">assinado em ${_esc(_fmtDataHora(a.assinado_em))}</div>`;
    } else if (a.resposta === 'APROVADO') {
      topo = `<div class="t-ok">DE ACORDO<br><small>pelo WhatsApp em ${_esc(_fmtDataHora(a.assinado_em))}</small></div>`;
    } else if (a.resposta === 'RECUSADO') {
      topo = `<div class="t-nao">NÃO CONCORDA<br><small>${_esc(a.observacao)}</small></div>`;
    } else {
      topo = `<div class="t-pend">Aguardando ciência</div>`;
    }
    const cargo = a.papel === 'patrimonio' ? 'RESP. DE REGISTROS PATRIMONIAIS' : _rotuloPart(a);
    return `<table class="t-assin" style="margin-top:14px"><tr><td style="width:40%"></td>
      <td class="t-ass" style="width:60%"><div class="t-topo">${topo}</div><div class="t-linha"></div>
      <div class="t-nome">${_esc(a.nome)}</div><div class="t-papel">${_esc(cargo)}</div></td></tr></table>`;
  }).join('');
}

function textosPadraoBaixa(motivo, qtd) {
  const varios = qtd > 1;
  return {
    abertura: `Solicitamos a Baixa Patrimonial ${varios ? 'dos bens abaixo discriminados' : 'do bem abaixo discriminado'}:`,
    encerramento: 'Assumo inteira responsabilidade pelas informações dadas acima.',
  };
}

function _htmlTermoBaixa(des, paraPdf) {
  const info = { abaItens: 'DesincorporacaoItens', chave: 'desincorporacao_id', doc: des };
  const bens = _bensDoTermo(info);
  const setores = _mapaNomes('Setores');
  let td = {};
  try { td = JSON.parse(des.termo_dados || '{}'); } catch (e) {}
  const padrao = textosPadraoBaixa(des.motivo, bens.length);
  const abertura = td.abertura || padrao.abertura;
  const encerramento = td.encerramento || padrao.encerramento;
  const cab = _imagemCabecalho();
  const assinantes = _assinaturasDoTermo(des.id).filter(a => PAPEIS_TERMO[a.papel]);
  const motivoTxt = [des.motivo, des.observacoes].filter(Boolean).join(' · ');
  const linhasBens = bens.map(b => `<tr>
    <td class="c"><b>${_esc(_numTxt(b.patrimonio))}</b></td>
    <td>${_esc(String(b.descricao || '').toUpperCase())}
      <div>MARCA: ${_esc(b.marca || '- - -')} &nbsp; MODELO: ${_esc(b.modelo || '- - -')}</div>
      <div>S/N: ${_esc(b.numero_serie || '- - -')}</div>
      ${setores[b.setor_id] ? `<div>SETOR: ${_esc(setores[b.setor_id])}</div>` : ''}</td>
    <td class="c">${_esc(b.estado_conservacao || '')}</td>
    <td>${_esc(String(motivoTxt).toUpperCase())}</td></tr>`).join('');
  const blocoFotos = _blocoFotosTermo(des, paraPdf);
  const meses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const dt = _fmtData(des.data || des.criado_em).split('/');
  const dataExt = dt.length === 3 ? `${+dt[0]} de ${meses[+dt[1] - 1]} de ${dt[2]}` : '';
  return _htmlTermoBaixaCorpo(des, paraPdf, { cab, abertura, encerramento, linhasBens, blocoFotos, dataExt, assinantes });
}

function _blocoFotosTermo(doc, paraPdf) {
  const fotos = _fotosTermoBaixa(doc, paraPdf);
  let blocoFotos = '';
  if (fotos.length) {
    const porLinha = fotos.length === 1 ? 1 : 2;
    let linhas = '';
    for (let i = 0; i < fotos.length; i += porLinha) {
      linhas += '<tr>' + fotos.slice(i, i + porLinha).map(f => `<td style="width:${100 / porLinha}%"><img src="${f}"></td>`).join('') + '</tr>';
    }
    blocoFotos = `<table class="t-fotos">${linhas}</table>`;
  }
  return blocoFotos;
}

function _htmlTermoBaixaCorpo(des, paraPdf, x) {
  const { cab, abertura, encerramento, linhasBens, blocoFotos, dataExt, assinantes } = x;
  return `<div class="termo-doc"><style>${_cssTermo(paraPdf)}</style>
    ${cab ? `<div class="t-cab"><img src="${cab}"></div>` : ''}
    <h1>TERMO DE SOLICITAÇÃO DE BAIXA PATRIMONIAL</h1>
    <div class="t-cod">Nº ${_esc(des.codigo)}</div>
    <p style="text-align:center">${_esc(abertura)}</p>
    ${blocoFotos}
    <table class="t-bens"><tr><th class="c">PATRIMÔNIO</th><th class="c">DESCRIÇÃO DO BEM</th><th class="c">ESTADO</th><th class="c">MOTIVO</th></tr>${linhasBens}</table>
    ${des.destino ? `<div class="t-dados"><div><b>Destino:</b> ${_esc(des.destino)}</div></div>` : ''}
    <p>${_esc(encerramento)}</p>
    ${dataExt ? `<div class="t-local">Presidente Venceslau – SP, ${_esc(dataExt)}.</div>` : ''}
    ${_assinaturasBaixa(assinantes)}
    <div class="t-rod">${_esc(des.codigo)} · gerado em ${_esc(_fmtDataHora(new Date()))}</div>
  </div>`;
}

// Fotos do termo de baixa (ids no Drive, coluna "fotos" em JSON) → data URLs para o HTML/PDF
function _fotosTermoBaixa(des, paraPdf) {
  let ids = [];
  try { ids = JSON.parse(des.fotos || '[]'); } catch (e) {}
  // Na tela (link do WhatsApp): miniatura do Drive, o celular baixa direto e em paralelo (rápido).
  // No PDF: a imagem vai embutida.
  if (!paraPdf) return ids.map(id => `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w900`);
  const out = [];
  ids.forEach(id => { try { out.push(_dataUrlArquivo(id)); } catch (e) {} });
  return out;
}

function _salvarFotoBaixa(desId, b64, nome, uploadId, aba) {
  aba = aba || 'Desincorporacoes';
  garantirColunas(aba, ['fotos']);
  const des = lerLinhaPorId(aba, desId);
  if (!des) return { ok: false, erro: aba === 'Retiradas' ? 'Retirada não encontrada' : 'Desincorporação não encontrada' };
  let pasta;
  try { pasta = DriveApp.getFolderById(des.pasta_drive); } catch (e) { pasta = obterOuCriarPasta(CONFIG.DRIVE_ROOT_FOLDER); }
  pasta = obterOuCriarPasta('fotos', pasta);
  const nomeArq = (uploadId ? uploadId + '_' : '') + (nome || 'foto.jpg');
  if (uploadId) {
    const it = pasta.searchFiles(`title contains '${String(uploadId).replace(/'/g, '')}' and trashed = false`);
    if (it.hasNext()) return { ok: true, repetido: true, link: it.next().getUrl() };
  }
  const arq = pasta.createFile(Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg', nomeArq));
  arq.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  // a lista é uma célula só: lê e grava com trava, para duas fotos juntas não apagarem uma à outra
  const lock = LockService.getScriptLock();
  lock.waitLock(45000);
  try {
    let ids = [];
    try { ids = JSON.parse((lerLinhaPorId(aba, desId) || {}).fotos || '[]'); } catch (e) {}
    ids.push(arq.getId());
    atualizarLinhaPorId(aba, desId, { fotos: JSON.stringify(ids) });
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
  return { ok: true, link: arq.getUrl() };
}

// Fotos na saída: só sobem depois que a retirada existe no servidor
function prepararFotoRetirada(dados) {
  const ret = lerLinhaPorId('Retiradas', dados.retirada_id);
  if (!ret) return { ok: false, erro: 'A retirada ainda não chegou à planilha. Envie a retirada e toque em Tentar de novo' };
  let pasta = ret.pasta_drive;
  try { DriveApp.getFolderById(pasta); } catch (e) { pasta = obterOuCriarPasta(CONFIG.DRIVE_ROOT_FOLDER).getId(); }
  return { ok: true, id: ret.id, pasta_drive: pasta };
}

// Laudo e outros documentos: direto na pasta da desincorporação, e na ficha de cada bem dela
function _salvarDocumentoBaixa(desId, dados, email, doacao) {
  const ABA = doacao ? 'Doacoes' : 'Desincorporacoes', ITENS = doacao ? 'DoacaoItens' : 'DesincorporacaoItens', CHAVE = doacao ? 'doacao_id' : 'desincorporacao_id';
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    garantirColunas('Documentos', ['link_projeto', 'projeto_id', 'substituido_por', 'upload_id']);
    const des = lerLinhaPorId(ABA, desId);
    if (!des) return { ok: false, erro: doacao ? 'Doação não encontrada' : 'Desincorporação não encontrada' };
    const ja = dados.upload_id && _lerObjs('Documentos').find(x => x.upload_id === dados.upload_id);
    if (ja) return { ok: true, repetido: true, link: ja.link };
    let pasta;
    try { pasta = DriveApp.getFolderById(des.pasta_drive); }
    catch (e) {
      const novaId = doacao ? _pastaDoacao(des.codigo, des.empresa_nome) : _pastaDesincorporacao(des.codigo, des.motivo);
      if (!novaId) return { ok: false, erro: 'Não foi possível abrir a pasta no Drive' };
      pasta = DriveApp.getFolderById(novaId);
      atualizarLinhaPorId(ABA, desId, { pasta_drive: novaId });
    }
    const gravar = (b64, nome, mime) => {
      const arq = pasta.createFile(Utilities.newBlob(Utilities.base64Decode(b64), mime, nome));
      arq.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      return arq;
    };
    const nome = `${des.codigo} - ${dados.nome_arquivo || 'documento.pdf'}`;
    const link = gravar(dados.base64, nome, 'application/pdf').getUrl();
    let linkProjeto = '', projetoId = '';
    if (dados.projeto_base64) {
      const prj = gravar(dados.projeto_base64, nome.replace(/\.[^.]+$/, '') + '.projeto.json', 'application/json');
      linkProjeto = prj.getUrl(); projetoId = prj.getId();
    }
    const bemIds = _lerObjs(ITENS).filter(i => i[CHAVE] === desId).map(i => i.bem_id);
    bemIds.forEach(id => salvarItem('Documentos', {
      bem_id: id, tipo: dados.subtipo || 'outro', link, paginas: dados.paginas || 1,
      link_projeto: linkProjeto, projeto_id: projetoId, upload_id: dados.upload_id || '',
    }, email));
    _atualizarVisaoSeguro(bemIds);
    return { ok: true, link };
  } finally { lock.releaseLock(); }
}

// ─── DOAÇÃO RECEBIDA ──────────────────────────────────────────────────────────

function _abasDoacao() {
  const ss = _planilha();
  const criar = (nome, cols) => {
    if (ss.getSheetByName(nome)) return;
    const aba = ss.insertSheet(nome, ss.getSheets().length);
    aba.appendRow(cols);
    aba.getRange(1, 1, 1, cols.length).setFontWeight('bold').setBackground('#0F6E56').setFontColor('#FFFFFF');
    aba.setFrozenRows(1);
  };
  criar('Doacoes', ['id', 'codigo', 'empresa_id', 'empresa_nome', 'cnpj', 'responsavel_nome', 'responsavel_cargo', 'data', 'observacoes', 'status',
    'link_termo', 'pasta_drive', 'termo_dados', 'termo_status', 'termo_pdf', 'criado_em', 'criado_por']);
  criar('DoacaoItens', ['id', 'doacao_id', 'bem_id', 'criado_em', 'criado_por']);
}

function _gerarCodigoDoacao() {
  const prefixo = 'DOA-' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyMMdd') + '-';
  const seqs = _lerObjs('Doacoes').map(d => String(d.codigo)).filter(c => c.startsWith(prefixo)).map(c => parseInt(c.slice(prefixo.length)) || 0);
  return prefixo + (seqs.length ? Math.max(...seqs) + 1 : 1);
}

function _pastaDoacao(codigo, empresa) {
  try { return _pastaDoMes('Doacoes').createFolder(`${codigo} · ${empresa || ''}`).getId(); }
  catch (e) { Logger.log('Pasta da doação: ' + e.message); return ''; }
}

function _cnpjCpf(v) {
  const d = String(v || '').replace(/\D/g, '');
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  return '';
}

// Confere tudo antes de gravar: ou a doação entra inteira, ou nada entra
function _validarDoacao(d) {
  if (!d.empresa_id || !lerLinhaPorId('Empresas', d.empresa_id)) return 'Informe quem está doando';
  if (d.cnpj && !_cnpjCpf(d.cnpj)) return 'CNPJ ou CPF incompleto';
  if (!String(d.responsavel_nome || '').trim()) return 'Informe o responsável pela doação';
  const itens = d.itens || [], nums = new Set(), ids = new Set();
  if (!itens.length) return 'Nenhum item informado';
  if (itens.length > 40) return 'Use até 40 itens por termo';
  const bens = _lerObjs('Bens'), usados = {};
  bens.forEach(b => [b.patrimonio, b.patrimonio_alternativo].forEach(n => { if (_pat(n)) usados[_pat(n)] = b; }));
  for (let i = 0; i < itens.length; i++) {
    const it = itens[i], onde = `Item ${i + 1}: `;
    if (_tokenLink(it.id) === '__invalido__' || ids.has(it.id) || bens.some(b => b.id === it.id)) return onde + 'identificação inválida';
    ids.add(it.id);
    const erro = _validarObrigatorios(it);
    if (erro) return onde + erro;
    const n = _pat(it.patrimonio);
    if (!n) { if (!it.sem_numero) return onde + ERRO_SEM_NUM; continue; }
    if (!/^\d{6}$/.test(n)) return onde + 'o número de patrimônio deve ter 6 dígitos';
    if (nums.has(n)) return onde + `o número ${n} está repetido nesta doação`;
    if (usados[n]) return onde + (usados[n].status === 'BAIXADO' ? `o número ${n} é de um bem DESINCORPORADO e nunca pode ser reutilizado` : `o número ${n} já existe: ${usados[n].descricao}`);
    nums.add(n);
  }
  return null;
}

// Grava a doação e incorpora os itens. Pode ser repetida: continua de onde parou, sem duplicar
function salvarDoacao(d, quem) {
  _abasDoacao();
  _garantirColunasAquisicao();
  if (_tokenLink(d.id) === '__invalido__') return { ok: false, erro: 'Doação inválida' };
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  _MEMO_CAD = {};
  try {
    let doa = lerLinhaPorId('Doacoes', d.id);
    if (!doa) {
      const erro = _validarDoacao(d);
      if (erro) return { ok: false, erro };
      const emp = lerLinhaPorId('Empresas', d.empresa_id), codigo = _gerarCodigoDoacao(), cnpj = _cnpjCpf(d.cnpj);
      doa = {
        id: d.id, codigo, empresa_id: d.empresa_id, empresa_nome: emp.nome, cnpj: cnpj ? "'" + cnpj : '',
        responsavel_nome: _semFormula(String(d.responsavel_nome).trim().slice(0, 80)), responsavel_cargo: _semFormula(String(d.responsavel_cargo || '').trim().slice(0, 60)),
        data: d.data || '', observacoes: d.observacoes || '', status: 'RECEBIDA', link_termo: '', pasta_drive: _pastaDoacao(codigo, emp.nome),
        termo_dados: '', termo_status: '', termo_pdf: '',
      };
      salvarItem('Doacoes', doa, quem);
      if (cnpj && cnpj !== String(emp.cnpj || '')) atualizarLinhaPorId('Empresas', emp.id, { cnpj: "'" + cnpj });
    }
    const ids = [];
    for (const it of d.itens || []) {
      const r = salvarIncorporacao({
        id: it.id, patrimonio: it.patrimonio || '', sem_numero: !it.patrimonio, descricao: it.descricao, grupo_id: it.grupo_id, subgrupo_id: it.subgrupo_id,
        setor_id: it.setor_id, local_id: it.local_id, estado_conservacao: it.estado_conservacao, marca: it.marca, modelo: it.modelo,
        numero_serie: it.numero_serie, valor: it.valor, observacoes: it.observacoes, aquisicao: 'DOACAO', aquisicao_empresa_id: doa.empresa_id,
        data: d.data || '', doacao_id: doa.id, doacao_codigo: doa.codigo,
      }, quem);
      if (!r.ok) return { ok: false, erro: `${it.descricao || 'Item'}: ${r.erro}` };
      salvarItem('DoacaoItens', { id: it.id, doacao_id: doa.id, bem_id: it.id }, quem);
      ids.push(it.id);
    }
    SpreadsheetApp.flush();
    _atualizarVisaoSeguro(ids);
    return { ok: true, id: doa.id, codigo: doa.codigo, tem_termo: !!doa.termo_status };
  } finally {
    _MEMO_CAD = null;
    lock.releaseLock();
  }
}

function criarTermoDoacao(dados, quem) {
  _garantirColunasTermo();
  const d = dados.doacao || {};
  const r = salvarDoacao(d, quem);
  if (!r.ok) return r;
  if (!r.tem_termo) atualizarLinhaPorId('Doacoes', r.id, {
    termo_dados: JSON.stringify({ abertura: dados.termo?.abertura || '', encerramento: dados.termo?.encerramento || '' }),
    termo_status: 'AGUARDANDO',
  });
  const expira = new Date(Date.now() + _prazoLinkHoras() * 3600 * 1000).toISOString();
  const pessoas = [
    { papel: 'doador', nome: d.responsavel_nome, telefone: d.responsavel_whatsapp, cargo: d.responsavel_cargo || '', id: dados.doador_assinatura_id },
    ...(dados.ciencia || []).map(p => ({ papel: 'ciencia', nome: p.nome, telefone: p.whatsapp, cargo: p.cargo || '', id: p.assinatura_id })),
  ];
  if (dados.patrimonio?.nome) pessoas.push({ papel: 'patrimonio', nome: dados.patrimonio.nome, id: dados.patrimonio.assinatura_id });
  _gravarAssinaturas(pessoas, 'DOACAO', r.id, String(dados.base_url || obterUrlApp() || ''), expira, quem);
  return _finalizarTermo(r.id, r.codigo, true);
}

// Texto do modelo do hospital (TERMO DE DOAÇÃO). Os espaços {…} são preenchidos com os dados da doação
function textosPadraoDoacao(qtd) {
  const v = qtd > 1;
  return {
    abertura: 'Pelo presente instrumento particular de DOAÇÃO, de um lado, como Outorgante Doador(a), {DOADOR}, e de outro lado, como Outorgante Receptor, IRMANDADE DA SANTA CASA DE PRESIDENTE VENCESLAU, ajustam entre si a transferência de bens móveis sob a forma de DOAÇÃO, nos seguintes termos:\n\n'
      + `O primeiro qualificado, denominado simplesmente DOADOR, declara que é legítimo possuidor ${v ? 'dos bens doados, que são estes' : 'do bem doado, que é este'}:`,
    encerramento: `O DOADOR, por sua livre e espontânea vontade, a título gratuito, sem quaisquer condições ou encargos, faz DOAÇÃO ${v ? 'dos bens móveis descritos' : 'do bem móvel descrito'} acima ao DONATÁRIO, transferindo-lhe irrevogavelmente toda posse, jus, ação e domínio que exercia sobre ${v ? 'os referidos bens' : 'o referido bem'};\n\n`
      + `O DONATÁRIO declara que aceita ${v ? 'os bens doados' : 'o bem doado'} pelo DOADOR, livre de qualquer condição, conforme estipulado no presente termo;\n\n`
      + `O DONATÁRIO declara que realizará a manutenção e conservação ${v ? 'dos equipamentos, e irá alocar onde necessitem dos bens' : 'do equipamento, e irá alocar onde necessitem do bem'}.\n\n`
      + 'E, assim, como justos e contratados, assinam o presente instrumento particular de DOAÇÃO, em duas vias de igual teor, na presença de testemunhas que assistiram a tudo.',
  };
}

function _dataExtenso(v) {
  const meses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const dt = _fmtData(v).split('/');
  return dt.length === 3 ? `${+dt[0]} de ${meses[+dt[1] - 1]} de ${dt[2]}` : '';
}

function _htmlTermoDoacao(doa, paraPdf) {
  const bens = _bensDoTermo({ abaItens: 'DoacaoItens', chave: 'doacao_id', doc: doa });
  let td = {};
  try { td = JSON.parse(doa.termo_dados || '{}'); } catch (e) {}
  const padrao = textosPadraoDoacao(bens.length), cab = _imagemCabecalho();
  const doc = String(doa.cnpj || ''), doador = doa.empresa_nome + (doc ? `, ${doc.replace(/\D/g, '').length === 11 ? 'CPF' : 'CNPJ'} nº ${doc}` : '');
  const paragrafos = t => String(t).split(/\n\s*\n/).map(p => `<p>${_esc(p.trim()).replace(/\n/g, '<br>').split('{DOADOR}').join(`<b>${_esc(doador)}</b>`)}</p>`).join('');
  const linhas = bens.map(b => {
    const extra = [[b.marca, b.modelo].filter(Boolean).join(' / '), b.numero_serie ? 'Nº de série: ' + b.numero_serie : ''].filter(Boolean).join(' · ');
    return `<tr><td>${_esc(String(b.descricao || '').toUpperCase())}${extra ? `<div>${_esc(extra)}</div>` : ''}</td><td class="c"><b>${_esc(_pat(b.patrimonio) || '- - -')}</b></td></tr>`;
  }).join('');
  return `<div class="termo-doc"><style>${_cssTermo(paraPdf)}</style>
    ${cab ? `<div class="t-cab"><img src="${cab}"></div>` : ''}
    <h1>TERMO DE DOAÇÃO DE EQUIPAMENTOS OU MÓVEIS</h1>
    <div class="t-cod">Nº ${_esc(doa.codigo)}</div>
    ${paragrafos(td.abertura || padrao.abertura)}
    <table class="t-bens"><tr><th style="width:70%">DESCRIÇÃO</th><th class="c" style="width:30%">Nº DE PATRIMÔNIO</th></tr>${linhas}</table>
    ${bens.some(b => !_pat(b.patrimonio)) ? '<p style="font-size:90%">Observação: os itens sem constar o número de patrimônio são de baixo valor, portanto, não foi atribuído número de identificação aos mesmos.</p>' : ''}
    ${doa.observacoes ? `<p><b>Observações:</b> ${_esc(doa.observacoes)}</p>` : ''}
    ${paragrafos(td.encerramento || padrao.encerramento)}
    <div class="t-local">Presidente Venceslau – SP, ${_esc(_dataExtenso(doa.data || doa.criado_em))}.</div>
    ${_assinaturasDoacao(_assinaturasDoTermo(doa.id), doa)}
    <div class="t-rod">${_esc(doa.codigo)} · gerado em ${_esc(_fmtDataHora(new Date()))}</div>
  </div>`;
}

// Como no modelo: doador à esquerda, hospital à direita, duas pessoas por linha
function _assinaturasDoacao(lista, doa) {
  const celula = a => {
    if (!a) return '<td></td>';
    let topo = '';
    if (a.assinatura_arquivo) try { topo = `<img src="${_dataUrlArquivo(a.assinatura_arquivo)}" style="height:70px;max-width:100%">`; } catch (e) {}
    if (!topo) topo = a.resposta === 'APROVADO' ? `<div class="t-ok">DE ACORDO<br><small>pelo WhatsApp em ${_esc(_fmtDataHora(a.assinado_em))}</small></div>`
      : a.resposta === 'RECUSADO' ? `<div class="t-nao">NÃO CONCORDA<br><small>${_esc(a.observacao)}</small></div>`
      : `<div class="t-pend">${_usado(a.usado) ? 'Assinado' : PAPEIS_TERMO[a.papel].tipo === 'assinatura' ? 'Aguardando assinatura' : 'Aguardando ciência'}</div>`;
    const papel = a.papel === 'doador' ? [a.cargo, doa.empresa_nome, 'DOADOR'].filter(Boolean).map(_esc).join('<br>')
      : _esc(a.papel === 'patrimonio' ? 'RESPONSÁVEL BENS PATRIMONIAIS' : _rotuloPart(a));
    return `<td class="t-ass" style="vertical-align:top"><div class="t-topo">${topo}</div><div class="t-linha"></div><div class="t-nome">${_esc(a.nome)}</div><div class="t-papel">${papel}</div>${
      a.resposta === 'ASSINADO' && a.assinado_em ? `<div class="t-doc">assinado em ${_esc(_fmtDataHora(a.assinado_em))}</div>` : ''}</td>`;
  };
  let h = '';
  for (let i = 0; i < lista.length; i += 2) h += `<tr>${celula(lista[i])}${celula(lista[i + 1])}</tr>`;
  return `<table class="t-assin">${h}</table>`;
}

// ─── DESINCORPORAÇÃO: ABAS E REGISTRO ─────────────────────────────────────────

function _abasDesincorporacao() {
  const ss = _planilha();
  const criar = (nome, cols) => {
    if (ss.getSheetByName(nome)) return;
    const aba = ss.insertSheet(nome);
    aba.appendRow(cols);
    aba.getRange(1, 1, 1, cols.length).setFontWeight('bold').setBackground('#0F6E56').setFontColor('#FFFFFF');
    aba.setFrozenRows(1);
  };
  criar('Desincorporacoes', ['id', 'codigo', 'motivo', 'destino', 'data', 'observacoes', 'status', 'link_termo', 'pasta_drive',
    'termo_dados', 'termo_status', 'termo_pdf', 'fotos', 'criado_em', 'criado_por']);
  criar('DesincorporacaoItens', ['id', 'desincorporacao_id', 'bem_id', 'criado_em', 'criado_por']);
}

function gerarCodigoDesincorporacao() {
  _abasDesincorporacao();
  const prefixo = 'DES-' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyMMdd') + '-';
  const seqs = _lerObjs('Desincorporacoes').map(d => String(d.codigo))
    .filter(c => c.startsWith(prefixo)).map(c => parseInt(c.replace(prefixo, '')) || 0);
  return prefixo + (seqs.length ? Math.max(...seqs) + 1 : 1);
}

function _pastaDesincorporacao(codigo, motivo) {
  try {
    const pastaMes = _pastaDoMes('Desincorporacoes');
    return pastaMes.createFolder(`${codigo} · ${String(motivo || '').split(':')[0]}`).getId();
  } catch (e) {
    Logger.log('Erro ao criar pasta de desincorporação: ' + e.message);
    return '';
  }
}

// Registra a desincorporação: só de bens que já existem e não estão baixados. O bem vira BAIXADO na hora.
function salvarDesincorporacao(dados, email) {
  _abasDesincorporacao();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ja = lerLinhaPorId('Desincorporacoes', dados.id || '');
    if (ja) return { ok: true, duplicado: true, id: dados.id, pasta_drive: ja.pasta_drive || '' };
    const ids = [...new Set(dados.bens_ids || [])];
    if (!ids.length) return { ok: false, erro: 'Nenhum bem informado' };
    const bens = _lerObjs('Bens');
    for (const id of ids) {
      const b = bens.find(x => x.id === id);
      if (!b) return { ok: false, erro: 'Bem não encontrado na planilha: só é possível desincorporar bem já cadastrado' };
      if (b.status === 'BAIXADO') return { ok: false, erro: `${_refBem(b)} já está baixado` };
      if (b.status === 'FORA DO HOSPITAL') return { ok: false, erro: `${_refBem(b)} está fora do hospital: registre o retorno antes de desincorporar` };
      if (b.status === 'RASCUNHO') return { ok: false, erro: `${_refBem(b)} ainda é rascunho: complete o cadastro antes` };
      if (!_pat(b.patrimonio)) return { ok: false, erro: `${_refBem(b)}: coloque o número antes de desincorporar` };
    }
    if (!String(dados.motivo || '').trim()) return { ok: false, erro: 'Informe o motivo' };
    const id = dados.id || Utilities.getUuid();
    const codigo = gerarCodigoDesincorporacao();
    const pasta = _pastaDesincorporacao(codigo, dados.motivo);
    salvarItem('Desincorporacoes', {
      id, codigo, motivo: dados.motivo, destino: dados.destino || '', data: dados.data || '',
      observacoes: dados.observacoes || '', status: 'BAIXADO', link_termo: '', pasta_drive: pasta,
      termo_dados: '', termo_status: '', termo_pdf: '',
    }, email);
    const abaBens = _abaSS('Bens');
    const colStatus = abaBens.getRange(1, 1, 1, abaBens.getLastColumn()).getValues()[0].indexOf('status') + 1;
    for (const bemId of ids) {
      salvarItem('DesincorporacaoItens', { id: Utilities.getUuid(), desincorporacao_id: id, bem_id: bemId }, email);
      const { rowIndex } = encontrarBem(bemId);
      if (rowIndex) abaBens.getRange(rowIndex, colStatus).setValue('BAIXADO');
      registrarMovimentacao({ bem_id: bemId, tipo: 'BAIXA',
        detalhes: JSON.stringify({ desincorporacao_id: id, codigo, motivo: dados.motivo, destino: dados.destino || '' }),
        data_hora: dados.data || new Date().toISOString() }, email);
    }
    _atualizarVisaoSeguro(ids);
    return { ok: true, id, codigo, pasta_drive: pasta };
  } finally {
    lock.releaseLock();
  }
}

// Estorno: desfaz uma desincorporação feita por engano. O bem volta a ATIVO com o MESMO número;
// a baixa continua no histórico, seguida do estorno com a justificativa (nada é apagado).
function estornarDesincorporacao(dados, quem) {
  _gravarPendentes();
  const just = String(dados.justificativa || '').trim();
  if (just.length < 10) return { ok: false, erro: 'Escreva a justificativa do estorno (pelo menos 10 letras)' };
  _abasDesincorporacao();
  garantirColunas('DesincorporacaoItens', ['estornado_em', 'estornado_por', 'estorno_justificativa']);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const { rowIndex, bem } = encontrarBem(dados.bem_id);
    if (!bem) return { ok: false, erro: 'Bem não encontrado' };
    if (bem.status !== 'BAIXADO') return { ok: false, erro: 'Este bem não está desincorporado' };
    const agora = new Date().toISOString();
    const item = _lerObjs('DesincorporacaoItens')
      .filter(i => i.bem_id === bem.id && !i.estornado_em)
      .sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)))[0];
    let des = null;
    if (item) {
      atualizarLinhaPorId('DesincorporacaoItens', item.id, { estornado_em: agora, estornado_por: quem, estorno_justificativa: just.slice(0, 500) });
      des = lerLinhaPorId('Desincorporacoes', item.desincorporacao_id);
      if (des) {
        const restantes = _lerObjs('DesincorporacaoItens').filter(i => i.desincorporacao_id === des.id && !i.estornado_em && i.id !== item.id);
        atualizarLinhaPorId('Desincorporacoes', des.id, restantes.length ? { status: 'BAIXADO (estorno parcial)' }
          : { status: 'ESTORNADA', termo_status: 'CANCELADO: desincorporação estornada' });
      }
    }
    const abaBens = _abaSS('Bens');
    const colStatus = abaBens.getRange(1, 1, 1, abaBens.getLastColumn()).getValues()[0].indexOf('status') + 1;
    // se foi baixado enquanto estava fora (retirada ainda aberta), volta para FORA DO HOSPITAL
    const aindaFora = _lerObjs('RetiradaItens').some(i => i.bem_id === bem.id && !i.retornou_em);
    abaBens.getRange(rowIndex, colStatus).setValue(aindaFora ? 'FORA DO HOSPITAL' : 'ATIVO');
    registrarMovimentacao({ bem_id: bem.id, tipo: 'ESTORNO_BAIXA',
      detalhes: JSON.stringify({ desincorporacao_id: des ? des.id : '', codigo: des ? des.codigo : '', justificativa: just }),
      data_hora: agora }, quem);
    if (des) _limparVerTermo(_assinaturasDoTermo(des.id));
    _atualizarVisaoSeguro([bem.id]);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function criarTermoDesincorporacao(dados, quem) {
  _garantirColunasTermo();
  const r = salvarDesincorporacao(dados.desincorporacao || {}, quem);
  if (r.ok && r.duplicado && dados.rapido) r.codigo = (lerLinhaPorId('Desincorporacoes', r.id) || {}).codigo;
  else if (!r.ok || r.duplicado) return r.ok ? { ok: false, erro: 'Esta desincorporação já foi registrada' } : r;
  const jaD = r.duplicado ? lerLinhaPorId('Desincorporacoes', r.id) : null;
  if (!jaD || !jaD.termo_status) atualizarLinhaPorId('Desincorporacoes', r.id, {
    termo_dados: JSON.stringify({ abertura: dados.termo?.abertura || '', encerramento: dados.termo?.encerramento || '' }),
    termo_status: 'AGUARDANDO',
  });
  (dados.fotos || []).forEach((f, i) => {
    try { _salvarFotoBaixa(r.id, f.base64, f.nome || `foto_${i + 1}.jpg`, f.upload_id || ''); } catch (e) { Logger.log('Foto do termo: ' + e.message); }
  });
  const ciencia = (dados.ciencia || []).filter(p => p && String(p.nome || '').trim());
  if (!dados.rapido) try {
    ciencia.forEach(p => _lembrarPessoa(p, p.cargo || 'Administração', quem));
    if (dados.patrimonio?.nome) _lembrarPessoa({ nome: dados.patrimonio.nome }, 'Patrimônio', quem);
  } catch (e) {}
  const expira = new Date(Date.now() + _prazoLinkHoras() * 3600 * 1000).toISOString();
  const base = String(dados.base_url || obterUrlApp() || '');
  const pessoas = ciencia.map(p => ({ papel: 'ciencia', nome: p.nome, telefone: p.whatsapp, cargo: p.cargo || '', id: p.assinatura_id }));
  if (dados.patrimonio?.nome) pessoas.push({ papel: 'patrimonio', nome: dados.patrimonio.nome, id: dados.patrimonio.assinatura_id });
  _gravarAssinaturas(pessoas, 'BAIXA', r.id, base, expira, quem);
  // sem ninguém para dar ciência nem assinar: o termo já nasce completo (e o PDF é gerado)
  return _finalizarTermo(r.id, r.codigo, dados.rapido);
}

// ─── UPLOAD DE ARQUIVO ────────────────────────────────────────────────────────

// Link da foto na aba Bens assim que ela chega. Se a planilha estiver ocupada, a organização do fim põe
function _fotosNaLinha(bemId) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    const aba = _abaSS('Bens'), h = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
    const cF = h.indexOf('FOTOS') + 1, cId = h.indexOf('id') + 1, n = aba.getLastRow() - 1;
    if (!cF || n < 1) return;
    const i = aba.getRange(2, cId, n, 1).getValues().findIndex(r => r[0] === bemId);
    if (i < 0) return;
    const links = _lerObjs('Fotos').filter(f => f.bem_id === bemId).sort((a, b) => (a.ordem || 0) - (b.ordem || 0))
      .map(f => f.link_editada || f.link_original).filter(Boolean);
    aba.getRange(i + 2, cF).setRichTextValue(_richLinks('FOTO', links));
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
}

// Subpasta do bem: guarda o id por 6 h (procurar no Drive a cada foto custa caro)
function _subpastaBem(pastaId, nome) {
  if (!nome) return DriveApp.getFolderById(pastaId);
  const cache = CacheService.getScriptCache(), k = 'sub_' + nome + '_' + pastaId, ja = cache.get(k);
  if (ja) try { const p = DriveApp.getFolderById(ja); if (!p.isTrashed()) return p; } catch (e) {}
  const p = obterOuCriarPasta(nome, DriveApp.getFolderById(pastaId));
  cache.put(k, p.getId(), 21600);
  return p;
}

// Procura só na coluna upload_id, sem ler a aba inteira
function _arquivoRecebido(nomeAba, uploadId) {
  const aba = _abaSS(nomeAba), n = aba.getLastRow();
  if (n <= 1) return null;
  const h = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0], c = h.indexOf('upload_id') + 1;
  if (!c) return null;
  const i = aba.getRange(2, c, n - 1, 1).getValues().findIndex(r => r[0] === uploadId);
  if (i < 0) return null;
  const v = aba.getRange(i + 2, 1, 1, h.length).getValues()[0], o = {};
  h.forEach((k, j) => o[k] = v[j]);
  return o;
}

function uploadArquivo(dados, email) {
  if (dados.tipo_doc === 'documento_doacao') return _salvarDocumentoBaixa(dados.bem_id, dados, email, true);
  // Foto de item doado: o app ainda não sabe a pasta do bem, que acabou de nascer
  if (!dados.pasta_id && dados.bem_id && dados.tipo_doc === 'foto') {
    const p = prepararAnexo({ bem_id: dados.bem_id }, email);
    if (!p.ok) return p;
    dados.pasta_id = p.pasta_drive;
  }
  const { pasta_id, nome_arquivo, tipo_mime, base64, bem_id, tipo_doc } = dados;

  // Foto do termo de desincorporação (enviada pela fila de Pendências)
  if (tipo_doc === 'foto_baixa') return _salvarFotoBaixa(bem_id, dados.base64_editada || base64, nome_arquivo, dados.upload_id || '');
  if (tipo_doc === 'foto_retirada') return _salvarFotoBaixa(bem_id, dados.base64_editada || base64, nome_arquivo, dados.upload_id || '', 'Retiradas');

  if (tipo_doc === 'documento_baixa') return _salvarDocumentoBaixa(bem_id, dados, email);

  // Arquivo já recebido antes (reenvio depois de queda de internet): não grava de novo
  if (dados.upload_id) {
    const abaUp = tipo_doc === 'foto' ? 'Fotos' : tipo_doc === 'documento' ? 'Documentos' : '';
    if (abaUp) {
      garantirColunas(abaUp, abaUp === 'Fotos' ? ['upload_id', 'marcacoes'] : ['upload_id']);
      const ja = _arquivoRecebido(abaUp, dados.upload_id);
      if (ja) return { ok: true, repetido: true, link: ja.link_original || ja.link || '' };
    }
  }

  // Dentro da pasta do bem: fotos/ e documentos/
  let pasta;
  try { pasta = _subpastaBem(pasta_id, { foto: 'fotos', documento: 'documentos' }[tipo_doc]); }
  catch (e) { return { ok: false, erro: 'Pasta não encontrada no Drive' }; }

  const criar = (b64, nome, mime) => {
    const blob = Utilities.newBlob(Utilities.base64Decode(b64), mime || tipo_mime, nome);
    const arq = pasta.createFile(blob);
    arq.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return arq;
  };
  const semExt = String(nome_arquivo).replace(/\.[^.]+$/, '');

  // ── FOTO ──
  if (tipo_doc === 'foto') {
    let linkEditada = '';
    if (dados.base64_editada) linkEditada = criar(dados.base64_editada, semExt + '_editada.jpg').getUrl();

    // Reedição de foto já enviada: a original fica; troca só a versão editada
    if (dados.foto_id) {
      const atual = lerLinhaPorId('Fotos', dados.foto_id);
      if (!atual) return { ok: false, erro: 'Foto não encontrada' };
      if (atual.link_editada) moverParaLixeira(atual.link_editada);
      atualizarLinhaPorId('Fotos', dados.foto_id, { link_editada: linkEditada, marcacoes: dados.marcacoes || '' });
      _atualizarVisaoSeguro([atual.bem_id]);
      return { ok: true, link: linkEditada };
    }

    const arquivo = criar(base64, nome_arquivo);
    const link = arquivo.getUrl();
    if (bem_id) {
      salvarItem('Fotos', {
        bem_id, link_original: link, link_editada: linkEditada,
        legenda: dados.legenda || '', ordem: dados.ordem || 0,
        marcacoes: dados.marcacoes || '', upload_id: dados.upload_id || '',
      }, email);
      _atualizarVisaoSeguro([bem_id]);
      if (_APP_ORGANIZA) try { _fotosNaLinha(bem_id); } catch (e) { Logger.log('Link da foto: ' + e.message); }
    }
    return { ok: true, link, arquivo_id: arquivo.getId() };
  }

  // ── DOCUMENTO (PDF + projeto editável .json) ──
  const arquivo = criar(base64, nome_arquivo);
  const link = arquivo.getUrl();
  if (tipo_doc === 'documento' && bem_id) {
    garantirColunas('Documentos', ['link_projeto', 'projeto_id', 'substituido_por']);
    let linkProjeto = '', projetoId = '';
    if (dados.projeto_base64) {
      const prj = criar(dados.projeto_base64, semExt + '.projeto.json', 'application/json');
      linkProjeto = prj.getUrl(); projetoId = prj.getId();
    }
    const novo = salvarItem('Documentos', {
      bem_id, tipo: dados.subtipo || 'outro', link, paginas: dados.paginas || 1,
      link_projeto: linkProjeto, projeto_id: projetoId, upload_id: dados.upload_id || '',
    }, email);
    // nova versão de um documento: a antiga fica guardada, marcada como substituída
    if (dados.substitui && novo.id) atualizarLinhaPorId('Documentos', dados.substitui, { substituido_por: novo.id });
    _atualizarVisaoSeguro([bem_id]);
  }
  return { ok: true, link, arquivo_id: arquivo.getId() };
}

// Baixa um arquivo do Drive (para reeditar fotos e documentos)
function baixarArquivo(dados) {
  try {
    const fid = String(dados.arquivo_id || '');
    if (!/^[\w-]{20,}$/.test(fid)) return { ok: false, erro: 'Arquivo inválido' };
    // só arquivos que pertencem ao app (Fotos ou Documentos da planilha)
    const doApp = ['Fotos', 'Documentos'].some(n => {
      const aba = _abaSS(n); if (!aba || aba.getLastRow() <= 1) return false;
      return aba.createTextFinder(fid).matchEntireCell(false).findNext() !== null;
    });
    if (!doApp) return { ok: false, erro: 'Arquivo não pertence ao app' };
    const arq = DriveApp.getFileById(fid);
    const blob = arq.getBlob();
    return { ok: true, base64: Utilities.base64Encode(blob.getBytes()), mime: blob.getContentType(), nome: arq.getName() };
  } catch (e) {
    return { ok: false, erro: 'Arquivo não encontrado no Drive' };
  }
}

// Cria colunas que faltam no fim do cabeçalho (atualiza planilhas antigas)
function garantirColunas(nomeAba, colunas) {
  const aba = _planilha().getSheetByName(nomeAba);
  const header = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  const faltam = colunas.filter(c => !header.includes(c));
  if (faltam.length) aba.getRange(1, header.length + 1, 1, faltam.length).setValues([faltam]);
}

// Dentro de _soLeitura cada aba é lida uma vez só. Usar apenas em função que NÃO grava na planilha.
let _MEMO = null;
function _soLeitura(fn) {
  const antes = _MEMO;
  _MEMO = antes || {};
  try { return fn(); } finally { _MEMO = antes; }
}
// Durante um envio, as listas de cadastro (que o envio nunca grava) são lidas uma vez só
let _MEMO_CAD = null;
const _CAD_FIXOS = ['Setores', 'Locais', 'Grupos', 'Subgrupos', 'Empresas'];
function _valoresAba(nome) {
  if (_MEMO && _MEMO[nome]) return _MEMO[nome];
  const fixo = _MEMO_CAD && _CAD_FIXOS.includes(nome);
  if (fixo && _MEMO_CAD[nome]) return _MEMO_CAD[nome];
  const v = _planilha().getSheetByName(nome).getDataRange().getValues();
  if (fixo) _MEMO_CAD[nome] = v;
  if (_MEMO) _MEMO[nome] = v;
  return v;
}

function lerLinhaPorId(nomeAba, id) {
  const [header, ...rows] = _valoresAba(nomeAba);
  const iId = header.indexOf('id');
  const row = rows.find(r => r[iId] === id);
  if (!row) return null;
  const o = {}; header.forEach((k, j) => o[k] = row[j]);
  return o;
}

function atualizarLinhaPorId(nomeAba, id, campos) {
  const aba = _planilha().getSheetByName(nomeAba);
  const [header, ...rows] = aba.getDataRange().getValues();
  const iId = header.indexOf('id');
  const i = rows.findIndex(r => r[iId] === id);
  if (i < 0) return false;
  Object.keys(campos).forEach(k => {
    const c = header.indexOf(k);
    if (c >= 0) aba.getRange(i + 2, c + 1).setValue(campos[k]);
  });
  return true;
}

function moverParaLixeira(link) {
  const m = String(link).match(/\/d\/([\w-]+)|[?&]id=([\w-]+)/);
  if (!m) return;
  try { DriveApp.getFileById(m[1] || m[2]).setTrashed(true); } catch (e) {}
}

// Anexar fotos/documentos a um bem já cadastrado: garante a pasta do bem no Drive
function prepararAnexo(dados, email) {
  const { rowIndex, bem } = encontrarBem(dados.bem_id);
  if (!bem) return { ok: false, erro: 'Bem não encontrado' };
  let pastaId = bem.pasta_drive;
  if (pastaId) {
    try { DriveApp.getFolderById(pastaId); } catch (e) { pastaId = ''; }
  }
  if (!pastaId) {
    pastaId = criarPastaBem(`${bem.patrimonio || 'SEM NUMERO'} - ${bem.descricao}`);
    if (!pastaId) return { ok: false, erro: 'Não foi possível criar a pasta do bem' };
    const aba = _planilha().getSheetByName('Bens');
    const header = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
    aba.getRange(rowIndex, header.indexOf('pasta_drive') + 1).setValue(pastaId);
  }
  return { ok: true, id: bem.id, pasta_drive: pastaId };
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function encontrarBem(bemId) {
  const ss = _planilha();
  const aba = ss.getSheetByName('Bens');
  if (aba.getLastRow() <= 1) return { rowIndex: null, bem: null };

  const [header, ...rows] = aba.getDataRange().getValues();
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row[header.indexOf('id')] === bemId) {
      const bem = {};
      header.forEach((k, j) => bem[k] = row[j]);
      return { rowIndex: i + 2, bem };
    }
  }
  return { rowIndex: null, bem: null };
}

// Número de patrimônio sempre com 6 dígitos, como texto (1792 → 001792)
function _pat(v) {
  const s = String(v === null || v === undefined ? '' : v).trim();
  return /^\d{1,6}$/.test(s) ? ('000000' + s).slice(-6) : s;
}
// Bem sem número: a célula fica vazia na planilha e o texto aparece nos termos, buscas e avisos
const SEM_NUM = 'Sem Nº de Patrimônio';
function _numTxt(v) { return _pat(v) || SEM_NUM; }
function _refBem(b) { return _pat(b.patrimonio) ? 'Patrimônio ' + _pat(b.patrimonio) : `${SEM_NUM} (${b.descricao || 'sem descrição'})`; }
const ERRO_SEM_NUM = 'Informe o número de patrimônio ou marque "Sem Nº de Patrimônio"';
// O número chegou depois: acerta o nome da pasta do bem no Drive
function _renomearPastaBem(pastaId, num, descricao) {
  if (!pastaId) return;
  try { DriveApp.getFolderById(pastaId).setName(`${_pat(num)} - ${descricao || ''}`); } catch (e) {}
}
const COLS_PAT = ['patrimonio', 'patrimonio_alternativo', 'patrimonio_lido'];
// O apóstrofo faz o Sheets guardar como texto e não comer os zeros
function _celPat(k, v) { return COLS_PAT.includes(k) && v !== '' && v !== null && v !== undefined ? "'" + _pat(v) : _celTxt(k, v); }
// Nº de série, modelo etc.: o Sheets transformava "00123" em 123, "10-12" em data e "=x" em fórmula
const COLS_TXT = ['numero_serie', 'modelo', 'marca', 'descricao', 'observacoes'];
function _celTxt(k, v) { return COLS_TXT.includes(k) && typeof v === 'string' && /^\s*[\d=+\-@.,']/.test(v) ? "'" + v : v; }

// Corrige a coluna inteira (formato texto + 6 dígitos)
function _normalizarNumerosBens(aba) {
  if (!aba || aba.getLastRow() <= 1) return;
  const h = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  COLS_PAT.forEach(k => {
    const c = h.indexOf(k);
    if (c < 0) return;
    const r = aba.getRange(2, c + 1, aba.getMaxRows() - 1, 1);
    r.setNumberFormat('@');
    const n = aba.getLastRow() - 1;
    const rv = aba.getRange(2, c + 1, n, 1);
    const vals = rv.getValues();
    if (vals.some(([v]) => v !== '' && String(v) !== _pat(v))) rv.setValues(vals.map(([v]) => [v === '' ? '' : _pat(v)]));
  });
}

// Digitou na planilha? Completa com zeros na hora
function onEdit(e) {
  try {
    if (e.source) _PLANILHA = e.source; // gatilho simples não pode usar openById
    const aba = e.range.getSheet();
    if (aba.getName() === 'Consulta') {
      const cel = e.range.getA1Notation();
      if (!CONSULTA_ENTRADAS.includes(cel) && cel !== 'B3:F3') return;
      if (cel === 'B4') { aba.getRange('D4').setValue('Todos'); _consultaListaLocais(aba); }
      _consultaAtualizar(aba);
      return;
    }
    if (e.range.getRow() < 2) return;
    // Cadastro: mudou a coluna ativo → desativado desce e fica vermelho; reativado sobe
    if (aba.getName() in USOS_CADASTRO) {
      const hc = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
      const iA = hc.indexOf('ativo') + 1, c1 = e.range.getColumn();
      if (iA >= c1 && iA < c1 + e.range.getNumColumns()) _organizarInativos(aba);
      return;
    }
    if (aba.getName() !== 'Bens') return;
    const h = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
    const c0 = e.range.getColumn();
    for (let j = 0; j < e.range.getNumColumns(); j++) {
      if (!COLS_PAT.includes(h[c0 - 1 + j])) continue;
      const cel = e.range.offset(0, j, e.range.getNumRows(), 1);
      cel.setNumberFormat('@');
      const vals = cel.getValues();
      cel.setValues(vals.map(([v]) => [v === '' ? '' : _pat(v)]));
    }
  } catch (err) {}
}

// Patrimônio alternativo: diferente do principal e nunca de outro bem (nem desincorporado)
function _validarAlternativo(dados, exemptId) {
  if (!dados.patrimonio_alternativo) return null;
  if (_pat(dados.patrimonio_alternativo) === _pat(dados.patrimonio)) return 'O patrimônio alternativo não pode ser igual ao principal';
  return validarNumeroPatrimonio(dados.patrimonio_alternativo, exemptId);
}

function validarNumeroPatrimonio(numero, exemptId) {
  numero = _pat(numero);
  if (!numero || String(numero).length !== 6 || !/^\d{6}$/.test(String(numero))) {
    return 'Número de patrimônio deve ter exatamente 6 dígitos numéricos';
  }
  const ss = _planilha();
  const aba = ss.getSheetByName('Bens');
  if (aba.getLastRow() <= 1) return null;

  const [header, ...rows] = aba.getDataRange().getValues();
  const colPatrimonio = header.indexOf('patrimonio');
  const colAlt = header.indexOf('patrimonio_alternativo');
  const colId = header.indexOf('id');
  const colStatus = header.indexOf('status');

  for (const row of rows) {
    if (row[colId] === exemptId) continue;
    if (_pat(row[colPatrimonio]) === numero || (row[colAlt] !== '' && _pat(row[colAlt]) === numero)) {
      if (row[colStatus] === 'BAIXADO') {
        return `Número ${numero} pertence a um bem DESINCORPORADO (${row[header.indexOf('descricao')]}) e nunca pode ser reutilizado`;
      }
      return `Número ${numero} já existe: ${row[header.indexOf('descricao')]}`;
    }
  }
  return null;
}

function registrarMovimentacao(dados, email) {
  salvarItem('Movimentacoes', {
    bem_id: dados.bem_id,
    tipo: dados.tipo,
    detalhes: dados.detalhes || '',
    data_hora: dados.data_hora || new Date().toISOString(),
  }, email);
}

function criarPastaBem(nomePasta) {
  try {
    // a pasta "Bens" é sempre a mesma: guarda o id em vez de procurar duas pastas por cadastro
    const cache = CacheService.getScriptCache(), id = cache.get('pasta_bens');
    let pasta = null;
    if (id) try { pasta = DriveApp.getFolderById(id); if (pasta.isTrashed()) pasta = null; } catch (e) { pasta = null; }
    if (!pasta) {
      pasta = obterOuCriarPasta('Bens', obterOuCriarPasta(CONFIG.DRIVE_ROOT_FOLDER));
      cache.put('pasta_bens', pasta.getId(), 21600);
    }
    const pastaBem = pasta.createFolder(nomePasta);
    pastaBem.createFolder('fotos');
    // 'documentos' nasce com o primeiro documento
    return pastaBem.getId();
  } catch (e) {
    Logger.log('Erro ao criar pasta: ' + e.message);
    return '';
  }
}

function criarPastaRetirada(codigo, nomeEmpresa) {
  try {
    const pastaMes = _pastaDoMes('Retiradas');
    const nomePasta = `${codigo} · ${nomeEmpresa}`;
    const pastaRet = pastaMes.createFolder(nomePasta);
    return pastaRet.getId();
  } catch (e) {
    Logger.log('Erro ao criar pasta de retirada: ' + e.message);
    return '';
  }
}

// Pasta <tipo>/<ano>/<mês>: guarda o id (procurar pasta por pasta no Drive leva segundos)
function _pastaDoMes(tipo) {
  const [ano, mes] = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM').split('-');
  const props = PropertiesService.getScriptProperties(), k = `pasta_${tipo}_${ano}_${mes}`;
  const id = props.getProperty(k);
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const base = obterOuCriarPasta(tipo, obterOuCriarPasta(CONFIG.DRIVE_ROOT_FOLDER));
  const f = obterOuCriarPasta(mes, obterOuCriarPasta(ano, base));
  props.setProperty(k, f.getId());
  return f;
}

function obterOuCriarPasta(nome, pai) {
  const iterador = pai
    ? pai.getFoldersByName(nome)
    : DriveApp.getFoldersByName(nome);
  if (iterador.hasNext()) return iterador.next();
  return pai ? pai.createFolder(nome) : DriveApp.createFolder(nome);
}

// ─── IMPORTAÇÃO DA PLANILHA ANTIGA ───────────────────────────────────────────

function analisarImportacao() {
  const ui = SpreadsheetApp.getUi();
  const resp = ui.prompt(
    'Importação — Planilha Antiga',
    'Cole o ID da planilha antiga (Controle_Patrimonial) ou deixe em branco se já importou o arquivo:',
    ui.ButtonSet.OK_CANCEL
  );
  if (resp.getSelectedButton() !== ui.Button.OK) return;

  const idAntiga = resp.getResponseText().trim();
  if (!idAntiga) {
    ui.alert('Por favor, forneça o ID da planilha antiga.');
    return;
  }

  try {
    const ssAntiga = SpreadsheetApp.openById(idAntiga);
    const abaAntiga = ssAntiga.getSheetByName('Bens') || ssAntiga.getSheets()[0];
    const [headerAntigo, ...rows] = abaAntiga.getDataRange().getValues();

    const relatorio = {
      total: rows.length,
      semNumero: [],
      numerosRepetidos: [],
      locaisNovos: new Set(),
      problemas: [],
    };

    const numerosVistos = {};
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const linha = i + 2;
      const obj = {};
      headerAntigo.forEach((k, j) => obj[k.toLowerCase().replace(/\s+/g, '_')] = row[j]);

      const num = String(obj['patrimônio'] || obj['patrimonio'] || '').trim();
      if (!num || !/^\d{6}$/.test(num)) {
        relatorio.semNumero.push({ linha, num, desc: obj['descricao'] || '' });
      } else if (numerosVistos[num]) {
        relatorio.numerosRepetidos.push({ num, linhas: [numerosVistos[num], linha] });
      } else {
        numerosVistos[num] = linha;
      }

      const local = String(obj['localização'] || obj['local'] || obj['setor'] || '').trim();
      if (local) relatorio.locaisNovos.add(local);
    }

    const msgRelatorio =
      `Total de bens: ${relatorio.total}\n` +
      `Sem número válido: ${relatorio.semNumero.length}\n` +
      `Números repetidos: ${relatorio.numerosRepetidos.length} grupos\n` +
      `Locais encontrados: ${relatorio.locaisNovos.size} (precisam ser mapeados)\n\n` +
      `Revise o relatório no log e confirme a importação com confirmarImportacao().`;

    Logger.log('=== RELATÓRIO DE IMPORTAÇÃO ===');
    Logger.log(JSON.stringify(relatorio, (k, v) => v instanceof Set ? [...v] : v, 2));
    ui.alert('Relatório de importação:\n\n' + msgRelatorio);
  } catch (e) {
    ui.alert('Erro ao abrir a planilha antiga: ' + e.message);
  }
}

// ─── VISÃO LEGÍVEL DA PLANILHA ────────────────────────────────────────────────
// Os *_id continuam sendo a ligação real (renomear não quebra nada), mas ficam
// ocultos. Ao lado aparecem os nomes e os links FOTO / DOCUMENTO.

const VISAO = {
  Bens: { apos: 'descricao', cols: ['FOTOS', 'DOCUMENTOS'], apos2: 'local_id', cols2: ['SETOR', 'LOCAL', 'GRUPO', 'SUBGRUPO'],
          apos3: 'aquisicao_empresa_id', cols3: ['ORIGEM EMPRESA'],
          ocultar: ['id', 'grupo_id', 'subgrupo_id', 'setor_id', 'local_id', 'pasta_drive', 'aquisicao_empresa_id'] },
  Locais: { apos: 'setor_id', cols: ['SETOR'], ocultar: ['id', 'setor_id'] },
  Subgrupos: { apos: 'grupo_id', cols: ['GRUPO'], ocultar: ['id', 'grupo_id'] },
};

function _abaSS(nome) { return _planilha().getSheetByName(nome); }

function _lerObjs(nome) {
  if (!(_MEMO && _MEMO[nome])) {
    const aba = _abaSS(nome);
    if (!aba || aba.getLastRow() <= 1) return [];
  }
  const [h, ...rows] = _valoresAba(nome);
  return rows.map(r => { const o = {}; h.forEach((k, i) => o[k] = r[i]); return o; });
}

function _mapaNomes(nome) {
  const m = {}; _lerObjs(nome).forEach(o => m[o.id] = o.nome); return m;
}

// Insere as colunas de visão (se faltarem) logo depois da coluna indicada
function _garantirColunasVisao(aba, apos, cols) {
  let header = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  const faltam = cols.filter(c => !header.includes(c));
  if (!faltam.length) return;
  const pos = header.indexOf(apos) + 1 || header.length;
  aba.insertColumnsAfter(pos, faltam.length);
  aba.getRange(1, pos + 1, 1, faltam.length).setValues([faltam])
    .setFontWeight('bold').setBackground('#e8f0fe');
}

function _ocultarColunas(aba, nomes) {
  const header = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  nomes.forEach(n => { const c = header.indexOf(n); if (c >= 0) aba.hideColumns(c + 1); });
}

// Texto com vários links numa célula: "FOTO 1 · FOTO 2"
function _richLinks(rotulo, links) {
  if (!links.length) return SpreadsheetApp.newRichTextValue().setText('').build();
  const partes = links.map((l, i) => links.length > 1 ? `${rotulo} ${i + 1}` : rotulo);
  const texto = partes.join('  ·  ');
  const b = SpreadsheetApp.newRichTextValue().setText(texto);
  let p = 0;
  partes.forEach((t, i) => { b.setLinkUrl(p, p + t.length, links[i]); p += t.length + 5; });
  return b.build();
}

function _textoLinks(rotulo, qtd) {
  return Array.from({ length: qtd }, (_, i) => qtd > 1 ? `${rotulo} ${i + 1}` : rotulo).join('  ·  ');
}

// Links das fotos e dos documentos de cada bem. Durante uma organização, são lidos uma vez só
let _LINKS = null;
function _linksBens() {
  if (_LINKS) return _LINKS;
  const fotos = {}, docs = {};
  _lerObjs('Fotos').sort((a, b) => (a.ordem || 0) - (b.ordem || 0)).forEach(f => {
    const l = f.link_editada || f.link_original;
    if (l) (fotos[f.bem_id] = fotos[f.bem_id] || []).push(l);
  });
  _lerObjs('Documentos').forEach(d => {
    if (d.link && !d.substituido_por) (docs[d.bem_id] = docs[d.bem_id] || []).push(d.link);
  });
  return { fotos, docs };
}

// Junta índices vizinhos em trechos [início, quantidade]: grava só o que mudou, em poucas chamadas.
// Com trechos demais, um único trecho do primeiro ao último sai mais rápido.
function _trechos(idx, max) {
  const t = [];
  idx.forEach(i => { const u = t[t.length - 1]; if (u && u[0] + u[1] === i) u[1]++; else t.push([i, 1]); });
  return max && t.length > max ? [[idx[0], idx[idx.length - 1] - idx[0] + 1]] : t;
}

// Comparar textos em português (um comparador só: criar um a cada comparação é lento)
let _COLLATOR = null;
function _cmpTexto(a, b) {
  if (!_COLLATOR) _COLLATOR = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'accent' });
  return _COLLATOR.compare(a, b);
}

// Tempo de cada etapa, só para o teste de velocidade
let _ETAPAS = null;
function _etapa(nome, fn) {
  if (!_ETAPAS) return fn();
  const t = Date.now();
  try { return fn(); } finally { SpreadsheetApp.flush(); _ETAPAS.push(nome + ' ' + ((Date.now() - t) / 1000).toFixed(1).replace('.', ',')); }
}

// bemIds: atualiza só essas linhas (sem: confere todas e grava as diferentes; forcar: regrava todas). Depois deixa a aba Bens ordenada por setor → local → número.
// Com trava: ordenar muda as linhas de lugar, então nada pode gravar na aba Bens ao mesmo tempo.
function atualizarVisaoPlanilha(bemIds, forcar) {
  if (!Array.isArray(bemIds)) bemIds = null; // o gatilho de hora em hora manda um evento, não uma lista
  forcar = forcar === true;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) { // ocupado (um envio gravando): tenta de novo daqui a pouco
    try { PropertiesService.getScriptProperties().setProperty('pend_visao_ALL', '1'); _agendarPendentes(); } catch (e) {}
    return;
  }
  try {
    _LINKS = _linksBens();
    _etapa('nomes e links', () => _atualizarVisaoInterno(bemIds, forcar));
    _etapa('ordem', () => _ordenarBensPorSetor(forcar));
    SpreadsheetApp.flush(); // mostra a aba Bens já pronta, sem esperar as outras
    try { _etapa('Por setor', () => _porSetorAtualizar(false)); SpreadsheetApp.flush(); } catch (e) { Logger.log('Por setor: ' + e.message); if (_ETAPAS) _ETAPAS.push(e.message); }
    try { _etapa('Consulta', () => _consultaAtualizar()); } catch (e) { Logger.log('Consulta: ' + e.message); if (_ETAPAS) _ETAPAS.push(e.message); }
    if (bemIds) _etapa('números', () => _normalizarNumerosBens(_abaSS('Bens')));
    SpreadsheetApp.flush();
  } finally {
    _LINKS = null;
    lock.releaseLock();
  }
}

// Ordena a aba Bens por SETOR → LOCAL → patrimônio (bens sem setor ficam no fim) e pinta faixas alternadas por setor
function _ordenarBensPorSetor(forcarCores) {
  const aba = _abaSS('Bens');
  const ult = aba.getLastRow(), ultC = aba.getLastColumn();
  if (ult < 3) return;
  const h = aba.getRange(1, 1, 1, ultC).getValues()[0];
  const cS = h.indexOf('SETOR'), cL = h.indexOf('LOCAL'), cP = h.indexOf('patrimonio');
  if (cS < 0 || cL < 0 || cP < 0) return;
  // Vazio fica no fim, como a própria planilha ordena
  const cmpV = (a, b) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0) || _cmpTexto(a, b);
  const cmp = (a, b) => cmpV(String(a[cS]), String(b[cS])) || cmpV(String(a[cL]), String(b[cL])) || cmpV(String(a[cP]), String(b[cP]));
  let vals = aba.getRange(2, 1, ult - 1, ultC).getValues();
  let fora = false;
  for (let i = 1; i < vals.length && !fora; i++) if (cmp(vals[i - 1], vals[i]) > 0) fora = true;
  if (fora) {
    aba.getRange(2, 1, ult - 1, ultC).sort([{ column: cS + 1, ascending: true }, { column: cL + 1, ascending: true }, { column: cP + 1, ascending: true }]);
    vals = aba.getRange(2, cS + 1, ult - 1, 1).getValues();
  } else vals = vals.map(r => [r[cS]]);
  // Faixas: cada setor numa cor (alternando), para separar visualmente. Pinta só as linhas com a cor errada
  let faixa = 0, ant = null;
  const atual = aba.getRange(2, 1, ult - 1, 1).getBackgrounds(), mudar = { '#ffffff': [], '#eef5f2': [] };
  vals.forEach(([setor], i) => {
    if (setor !== ant) { faixa = 1 - faixa; ant = setor; }
    const cor = setor !== '' && faixa ? '#eef5f2' : '#ffffff';
    if (forcarCores || String(atual[i][0]).toLowerCase() !== cor) mudar[cor].push(i);
  });
  Object.keys(mudar).forEach(cor => _trechos(mudar[cor]).forEach(([i, n]) => aba.getRange(i + 2, 1, n, ultC).setBackground(cor)));
}

function _atualizarVisaoInterno(bemIds, forcar) {
  const filtro = bemIds ? new Set(bemIds.filter(Boolean)) : null;
  if (filtro && !filtro.size) return;

  // Bens
  const abaBens = _abaSS('Bens');
  _garantirColunasAquisicao();
  _garantirColunasVisao(abaBens, VISAO.Bens.apos, VISAO.Bens.cols);
  _garantirColunasVisao(abaBens, VISAO.Bens.apos2, VISAO.Bens.cols2);
  _garantirColunasVisao(abaBens, VISAO.Bens.apos3, VISAO.Bens.cols3);
  if (!filtro) { _ocultarColunas(abaBens, VISAO.Bens.ocultar); _normalizarNumerosBens(abaBens); }

  if (abaBens.getLastRow() > 1) {
    const setores = _mapaNomes('Setores'), locais = _mapaNomes('Locais');
    const grupos = _mapaNomes('Grupos'), subgrupos = _mapaNomes('Subgrupos'), empresas = _mapaNomes('Empresas');
    const { fotos, docs } = _linksBens();

    const valores = abaBens.getDataRange().getValues();
    const h = valores[0];
    const c = n => h.indexOf(n);
    const n = valores.length - 1;
    const cI = c('id'), cN = c('SETOR'), cE = c('ORIGEM EMPRESA'), cF = c('FOTOS'), cD = c('DOCUMENTOS');
    const nomes = [], emp = [], mN = [], mE = [], mF = [], mD = [];
    for (let r = 1; r <= n; r++) {
      const b = valores[r], i = r - 1, id = b[cI];
      nomes.push([setores[b[c('setor_id')]] || '', locais[b[c('local_id')]] || '',
                  grupos[b[c('grupo_id')]] || '', subgrupos[b[c('subgrupo_id')]] || '']);
      emp.push([empresas[b[c('aquisicao_empresa_id')]] || '']);
      if (filtro && !filtro.has(id)) continue;
      const tudo = filtro || forcar;
      if (tudo || nomes[i].some((v, k) => String(v) !== String(b[cN + k]))) mN.push(i);
      if (tudo || String(emp[i][0]) !== String(b[cE])) mE.push(i);
      if (tudo || _textoLinks('FOTO', (fotos[id] || []).length) !== String(b[cF])) mF.push(i);
      if (tudo || _textoLinks('DOCUMENTO', (docs[id] || []).length) !== String(b[cD])) mD.push(i);
    }
    const ricos = (rot, mapa) => (i, q) => Array.from({ length: q }, (_, k) => [_richLinks(rot, mapa[valores[i + k + 1][cI]] || [])]);
    const ricosF = ricos('FOTO', fotos), ricosD = ricos('DOCUMENTO', docs);
    _trechos(mN, 40).forEach(([i, q]) => abaBens.getRange(i + 2, cN + 1, q, 4).setValues(nomes.slice(i, i + q)));
    _trechos(mE, 40).forEach(([i, q]) => abaBens.getRange(i + 2, cE + 1, q, 1).setValues(emp.slice(i, i + q)));
    _trechos(mF, 40).forEach(([i, q]) => abaBens.getRange(i + 2, cF + 1, q, 1).setRichTextValues(ricosF(i, q)));
    _trechos(mD, 40).forEach(([i, q]) => abaBens.getRange(i + 2, cD + 1, q, 1).setRichTextValues(ricosD(i, q)));
  }
  if (filtro) return;

  // Locais e Subgrupos: nome do pai
  [['Locais', 'setor_id', 'Setores'], ['Subgrupos', 'grupo_id', 'Grupos']].forEach(([nome, chave, pai]) => {
    const aba = _abaSS(nome), v = VISAO[nome];
    if (!aba) return;
    _garantirColunasVisao(aba, v.apos, v.cols);
    _ocultarColunas(aba, v.ocultar);
    if (aba.getLastRow() <= 1) return;
    const nomesPai = _mapaNomes(pai);
    const vals = aba.getDataRange().getValues();
    const h = vals[0];
    aba.getRange(2, h.indexOf(v.cols[0]) + 1, vals.length - 1, 1)
      .setValues(vals.slice(1).map(r => [nomesPai[r[h.indexOf(chave)]] || '']));
  });
}

// O app avisa que vai chamar organizarPlanilha logo depois: só anota, sem esperar o agendador do Google (1 min ou mais)
let _APP_ORGANIZA = false;

// Nomes, links das fotos, ordem, Por setor e Consulta na hora, para o que ficou anotado
function organizarPlanilha() {
  const props = PropertiesService.getScriptProperties();
  const visao = Object.keys(props.getProperties()).filter(k => k.startsWith('pend_visao_'));
  if (!visao.length) return { ok: true, nada: true };
  visao.forEach(k => props.deleteProperty(k));
  try {
    atualizarVisaoPlanilha(visao.includes('pend_visao_ALL') ? null : visao.map(k => k.slice('pend_visao_'.length)));
  } catch (e) {
    const volta = {}; visao.forEach(k => volta[k] = '1'); props.setProperties(volta); // não perde a anotação
    throw e;
  }
  return { ok: true };
}

function _atualizarVisaoSeguro(bemIds) {
  // Não segura o usuário: anota e faz em segundo plano (alguns segundos depois)
  try {
    const props = PropertiesService.getScriptProperties();
    if (!bemIds) props.setProperty('pend_visao_ALL', '1');
    else { const o = {}; bemIds.filter(Boolean).forEach(id => o['pend_visao_' + id] = '1'); if (!Object.keys(o).length) return; props.setProperties(o); }
    if (_APP_ORGANIZA) return;
    if (!_agendarPendentes()) atualizarVisaoPlanilha(bemIds);
  } catch (e) { Logger.log('Visão: ' + e.message); }
}

// Gatilho único que roda em segundo plano o que ficou anotado (PDFs dos termos e visão da planilha)
function _agendarPendentes() {
  try {
    const props = PropertiesService.getScriptProperties();
    const ts = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'processarPendentes');
    const quando = Number(props.getProperty('agenda_pendentes_em') || 0);
    if (ts.length && Date.now() - quando < 10 * 60 * 1000) return true;
    ts.forEach(t => ScriptApp.deleteTrigger(t)); // ficou parado (erro ou tempo esgotado): agenda de novo
    ScriptApp.newTrigger('processarPendentes').timeBased().after(3000).create();
    props.setProperty('agenda_pendentes_em', String(Date.now()));
    return true;
  } catch (e) { Logger.log('Gatilho: ' + e.message); return false; }
}

function _adiarPdf(termoId, fase) {
  try {
    PropertiesService.getScriptProperties().setProperty('pend_pdf_' + termoId, fase);
    if (_agendarPendentes()) return;
  } catch (e) {}
  const ret = (_docTermo(termoId) || {}).doc;
  if (ret) try { _gerarPdfTermo(ret, fase); } catch (e) { Logger.log('PDF do termo: ' + e); }
}

function processarPendentes() {
  _gravarPendentes();
  // tira o próprio gatilho antes (pendências novas criam outro)
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'processarPendentes').forEach(t => ScriptApp.deleteTrigger(t));
  const props = PropertiesService.getScriptProperties();
  const tudo = props.getProperties();
  const visao = Object.keys(tudo).filter(k => k.startsWith('pend_visao_'));
  const pdfs = Object.keys(tudo).filter(k => k.startsWith('pend_pdf_'));
  visao.concat(pdfs).forEach(k => props.deleteProperty(k));
  pdfs.forEach(k => {
    const id = k.slice('pend_pdf_'.length);
    const info = _docTermo(id);
    if (!info) return;
    // fase atual de novo (pode ter mudado desde que foi anotado)
    const faltam = _assinaturasDoTermo(id).filter(a => !_usado(a.usado));
    const fase = faltam.length ? 'ASSINADO' : 'FINAL';
    if (info.doc.termo_pdf === 'FINAL') return;
    try { _gerarPdfTermo(info.doc, fase); } catch (e) { Logger.log('PDF do termo: ' + e); }
  });
  if (visao.length) {
    try {
      if (visao.includes('pend_visao_ALL')) atualizarVisaoPlanilha();
      else atualizarVisaoPlanilha(visao.map(k => k.slice('pend_visao_'.length)));
    } catch (e) { Logger.log('Visão: ' + e.message); }
  }
}

function menuAtualizarVisao() {
  atualizarVisaoPlanilha(null, true);
  SpreadsheetApp.getUi().alert('Planilha atualizada: nomes, FOTOS e DOCUMENTOS.');
}

function menuAtivarAtualizacaoAutomatica() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'atualizarVisaoPlanilha')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('atualizarVisaoPlanilha').timeBased().everyHours(1).create();
  SpreadsheetApp.getUi().alert('Pronto: a planilha se atualiza sozinha a cada hora.');
}

// ─── ABAS DE CONSULTA NA PLANILHA (só fórmulas: se atualizam sozinhas) ───────────
// Consulta: os mesmos filtros do app (setor, local, grupo, estado, origem, situação) e busca por palavras
// em qualquer ordem, sem diferenciar maiúsculas nem acentos. Por setor: bens em cascata, setor → local → bem.
const CONSULTA_COLS = [['patrimonio', 'PATRIMÔNIO'], ['patrimonio_alternativo', 'PLACA ANTIGA'], ['descricao', 'DESCRIÇÃO'],
  ['SETOR', 'SETOR'], ['LOCAL', 'LOCAL'], ['GRUPO', 'GRUPO'], ['SUBGRUPO', 'SUBGRUPO'], ['estado_conservacao', 'ESTADO'],
  ['status', 'SITUAÇÃO'], ['_mov', 'MOVIMENTAÇÃO'], ['marca', 'MARCA'], ['modelo', 'MODELO'], ['numero_serie', 'Nº SÉRIE'], ['aquisicao', 'ORIGEM'],
  ['ORIGEM EMPRESA', 'EMPRESA DE ORIGEM'], ['observacoes', 'OBSERVAÇÕES']];
const CONSULTA_BUSCA_EM = ['patrimonio', 'patrimonio_alternativo', 'descricao', 'SETOR', 'LOCAL', 'GRUPO', 'SUBGRUPO',
  'marca', 'modelo', 'numero_serie', 'observacoes', 'ORIGEM EMPRESA'];

const CONSULTA_ENTRADAS = ['B3', 'B4', 'D4', 'F4', 'B5', 'D5', 'F5', 'B6', 'D6', 'F6'];
// Opções de "Movimentação" na Consulta: [tipos, precisa ter todos?]
const CONSULTA_MOVS = {
  'Incorporação': [['INCORPORACAO']], 'Desincorporação': [['BAIXA']],
  'Incorporação ou desincorporação': [['INCORPORACAO', 'BAIXA']], 'Incorporação e desincorporação': [['INCORPORACAO', 'BAIXA'], true],
  'Retirada': [['RETIRADA']], 'Retorno': [['RETORNO']], 'Retirada ou retorno': [['RETIRADA', 'RETORNO']], 'Transferência': [['TRANSFERENCIA']],
};
const MOV_COM_DATA = ['INCORPORACAO', 'BAIXA', 'RETIRADA', 'RETORNO', 'TRANSFERENCIA'];

// Qualquer data → 'AAAA-MM-DD' no horário de Brasília ('' se não for data)
function _diaISO(v) {
  if (!v) return '';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const d = new Date(v);
  return isNaN(d) ? '' : new Date(d.getTime() - 10800000).toISOString().slice(0, 10);
}

// { bem_id: [[tipo, dia], ...] } do mais antigo ao mais novo. Desincorporação estornada não conta.
// Bem sem registro de incorporação usa a data do cadastro.
function _eventosDosBens(bens) {
  const ms = v => { const n = v ? new Date(v).getTime() : 0; return isNaN(n) ? 0 : n; };
  const ev = {};
  _lerObjs('Movimentacoes').filter(m => m.bem_id && (m.tipo === 'ESTORNO_BAIXA' || MOV_COM_DATA.includes(m.tipo)))
    .map(m => ({ m, q: ms(m.criado_em || m.data_hora) })).sort((a, b) => a.q - b.q)
    .forEach(({ m }) => {
      const l = ev[m.bem_id] = ev[m.bem_id] || [];
      if (m.tipo === 'ESTORNO_BAIXA') {
        const i = l.map(x => x[0]).lastIndexOf('BAIXA');
        if (i >= 0) l.splice(i, 1);
        return;
      }
      const dia = _diaISO(m.data_hora || m.criado_em);
      if (dia) l.push([m.tipo, dia]);
    });
  bens.forEach(b => {
    const l = ev[b.id] = ev[b.id] || [], dia = _diaISO(b.criado_em);
    if (b.status !== 'RASCUNHO' && dia && !l.some(x => x[0] === 'INCORPORACAO')) l.unshift(['INCORPORACAO', dia]);
    l.sort((x, y) => x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0);
  });
  return ev;
}

// Eventos do bem que atendem ao filtro; null = o bem não entra na lista
function _eventosNoFiltro(evs, tipos, todosOsTipos, de, ate) {
  const r = (evs || []).filter(([t, d]) => (!tipos.length || tipos.includes(t)) && (!de || d >= de) && (!ate || d <= ate));
  return !r.length || (todosOsTipos && tipos.some(t => !r.some(x => x[0] === t))) ? null : r;
}
const AQ_NOME_PLAN = { COMPRA: 'Compra', DOACAO: 'Doação', COMODATO: 'Comodato' };
function _semAcento(t) { return String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }

function _nomesAtivos(nomeAba, filtro) {
  return _lerObjs(nomeAba).filter(o => o.nome && o.ativo !== false && String(o.ativo).toUpperCase() !== 'FALSE' && (!filtro || filtro(o)))
    .map(o => String(o.nome)).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
function _validacaoLista(rng, valores) {
  rng.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(valores.slice(0, 500), true).setAllowInvalid(true).build());
}
// Menu de Local só com os locais do setor escolhido
function _consultaListaLocais(aba) {
  const setorNome = String(aba.getRange('B4').getValue() || 'Todos');
  const setor = _lerObjs('Setores').find(o => o.nome === setorNome);
  _validacaoLista(aba.getRange('D4'), ['Todos'].concat(_nomesAtivos('Locais', setor ? (o => o.setor_id === setor.id) : null)));
}

// Script faz a busca (não usa fórmulas: funciona em qualquer idioma da planilha)
// ─── BUSCA EM TEMPO REAL (janela larga ou barra lateral da planilha) ─────────────────────────
// Carrega tudo uma vez; a busca e os filtros acontecem no próprio painel, a cada letra.

// Janela: o Google fixa a barra lateral em 300 px. O mesmo HTML se ajusta à largura (@media).
function abrirBuscaRapida() {
  SpreadsheetApp.getUi().showModelessDialog(HtmlService.createHtmlOutput(BUSCA_HTML).setWidth(1100).setHeight(560), 'Buscar bem');
}
function abrirBuscaLateral() {
  SpreadsheetApp.getUi().showSidebar(HtmlService.createHtmlOutput(BUSCA_HTML).setTitle('Buscar bem'));
}

function dadosBuscaRapida() {
  const nomes = {};
  ['Setores', 'Locais', 'Grupos', 'Subgrupos', 'Empresas'].forEach(a => { try { nomes[a] = _mapaNomes(a); } catch (e) { nomes[a] = {}; } });
  const locSetor = {};
  try { _lerObjs('Locais').forEach(l => locSetor[l.id] = l.setor_id); } catch (e) {}
  const foto = {};
  try {
    _lerObjs('Fotos').forEach(f => {
      if (!f.bem_id) return;
      const o = Number(f.ordem) || 0;
      if (!foto[f.bem_id] || o < foto[f.bem_id].o) foto[f.bem_id] = { o, l: String(f.link_editada || f.link_original || '') };
    });
  } catch (e) {}
  const linhas = _lerObjs('Bens').filter(b => b.id);
  const ev = _eventosDosBens(linhas);
  const txt = v => (v === null || v === undefined) ? '' : String(v);
  const bens = linhas.map(b => {
    const setorId = b.setor_id || locSetor[b.local_id] || '';
    const idFoto = ((foto[b.id] || {}).l || '').match(/[-\w]{25,}/);
    return {
      id: b.id, n: _pat(b.patrimonio), alt: b.patrimonio_alternativo ? _pat(b.patrimonio_alternativo) : '',
      d: txt(b.descricao), st: txt(b.status) || 'ATIVO', e: txt(b.estado_conservacao),
      se: nomes.Setores[setorId] || '', lo: nomes.Locais[b.local_id] || '',
      gr: nomes.Grupos[b.grupo_id] || '', sg: nomes.Subgrupos[b.subgrupo_id] || '',
      ma: txt(b.marca), mo: txt(b.modelo), ns: txt(b.numero_serie), ob: txt(b.observacoes),
      aq: txt(b.aquisicao), em: nomes.Empresas[b.aquisicao_empresa_id] || '',
      wl: _usado(b.lancado_wareline), f: idFoto ? idFoto[0] : '', mv: ev[b.id] || [],
      c: b.criado_em instanceof Date ? Utilities.formatDate(b.criado_em, 'America/Sao_Paulo', 'yyyy-MM-dd') : txt(b.criado_em).slice(0, 10),
    };
  });
  return { bens, em: Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm') };
}

// Histórico de um bem (só quando o usuário abre o cartão), com os mesmos textos da ficha do app
const MOV_NOMES = {
  INCORPORACAO: 'Incorporação', ALTERACAO: 'Alteração', TRANSFERENCIA: 'Transferência', RETIRADA: 'Retirada', RETORNO: 'Retorno',
  BAIXA: 'Desincorporação', ESTORNO_BAIXA: 'Estorno da desincorporação', ETIQUETA: 'Etiqueta impressa', REIMPRESSAO: 'Etiqueta reimpressa',
};
const MOV_CAMPOS = {
  descricao: 'Descrição', grupo_id: 'Grupo', subgrupo_id: 'Subgrupo', estado_conservacao: 'Estado', marca: 'Marca', modelo: 'Modelo',
  numero_serie: 'Nº série', valor: 'Valor', observacoes: 'Observações', lancado_wareline: 'Lançado no Wareline', patrimonio: 'Patrimônio',
  patrimonio_alternativo: 'Placa antiga', aquisicao: 'Origem', aquisicao_empresa_id: 'Empresa de origem',
};

// Detalhes da movimentação em texto, com nomes no lugar dos códigos internos. ler(aba) devolve { id: linha }
function _textoMovBusca(tipo, detalhes, ler) {
  let d;
  try { d = JSON.parse(detalhes || '{}'); } catch (e) { return String(detalhes || ''); }
  if (!d || typeof d !== 'object') return '';
  const nome = (aba, id) => String((ler(aba)[id] || {}).nome || '');
  const lugar = (setorId, localId) => [nome('Setores', setorId || (ler('Locais')[localId] || {}).setor_id), nome('Locais', localId)].filter(Boolean).join(' · ');
  const p = [];
  if (tipo === 'INCORPORACAO') {
    if (d.origem === 'rascunho') p.push('Cadastro finalizado a partir do rascunho');
    if (d.doacao_id) p.push('Recebido em doação ' + (d.codigo || ''), (ler('Doacoes')[d.doacao_id] || {}).empresa_nome);
    const l = lugar('', d.local_id);
    if (l) p.push('Local: ' + l);
  } else if (tipo === 'TRANSFERENCIA') {
    const de = lugar(d.setor_origem_id, d.local_origem_id), para = lugar(d.setor_destino_id, d.local_destino_id);
    if (de || para) p.push((de || '?') + ' → ' + (para || '?'));
    if (d.motivo) p.push('Motivo: ' + d.motivo);
    if (d.inventario_id) p.push('Feita no inventário');
  } else if (tipo === 'RETIRADA' || tipo === 'RETORNO') {
    const r = ler('Retiradas')[d.retirada_id];
    if (r) {
      p.push(r.codigo, nome('Empresas', r.destino_empresa_id));
      if (tipo === 'RETIRADA' && r.motivo) p.push('Motivo: ' + r.motivo);
    }
    if (d.observacoes) p.push(d.observacoes);
  } else if (tipo === 'BAIXA' || tipo === 'ESTORNO_BAIXA') {
    p.push(d.codigo || (ler('Desincorporacoes')[d.desincorporacao_id] || {}).codigo);
    if (d.motivo) p.push('Motivo: ' + d.motivo);
    if (d.destino) p.push('Destino: ' + d.destino);
    if (d.justificativa) p.push('Justificativa: ' + d.justificativa);
  } else if (tipo === 'ALTERACAO') {
    const abas = { grupo_id: 'Grupos', subgrupo_id: 'Subgrupos', aquisicao_empresa_id: 'Empresas' };
    Object.keys(d).forEach(k => {
      const v = d[k];
      if (k === 'justificativa_numero') { if (v) p.push('Justificativa: ' + v); return; }
      if (!MOV_CAMPOS[k] || !v || typeof v !== 'object') return;
      const fmt = x => {
        if (abas[k]) return nome(abas[k], x) || '—';
        if (k === 'lancado_wareline') return _usado(x) ? 'sim' : 'não';
        if (k === 'aquisicao') return AQ_NOME_PLAN[x] || '—';
        return (x === '' || x === null || x === undefined) ? '—' : String(x);
      };
      p.push(MOV_CAMPOS[k] + ': ' + fmt(v.antes) + ' → ' + fmt(v.depois));
    });
  } else if (tipo === 'ETIQUETA' || tipo === 'REIMPRESSAO') {
    (d.itens || []).forEach(i => p.push((i.componente || 'Etiqueta do bem') + ': ' + i.copias + (i.copias > 1 ? ' cópias' : ' cópia')));
  } else {
    if (d.motivo) p.push('Motivo: ' + d.motivo);
    if (d.observacao) p.push(d.observacao);
  }
  return p.filter(Boolean).join(' · ');
}

function historicoBuscaRapida(bemId) {
  // Só lê as abas de que o histórico deste bem precisa, uma vez cada
  const abas = {};
  const ler = nome => {
    if (!abas[nome]) { abas[nome] = {}; try { _lerObjs(nome).forEach(o => abas[nome][o.id] = o); } catch (e) {} }
    return abas[nome];
  };
  // Registro só com o dia (sem hora) não mostra 00:00
  const fmt = v => {
    const so = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (so) return so[3] + '/' + so[2] + '/' + so[1];
    const dt = v instanceof Date ? v : new Date(v);
    if (!v || isNaN(dt)) return String(v || '');
    return Utilities.formatDate(dt, 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm').replace(' 00:00', '');
  };
  const ms = v => { const n = v ? new Date(v).getTime() : 0; return isNaN(n) ? 0 : n; };
  return _lerObjs('Movimentacoes').filter(m => m.bem_id === bemId)
    .map(m => ({ m, q: ms(m.data_hora || m.criado_em), c: ms(m.criado_em) }))
    .sort((a, b) => b.q - a.q || b.c - a.c)
    .map(({ m }) => ({
      t: MOV_NOMES[m.tipo] || String(m.tipo || ''), d: fmt(m.data_hora || m.criado_em),
      x: _textoMovBusca(String(m.tipo || ''), m.detalhes, ler), u: String(m.usuario || m.criado_por || '').replace(/\s*\(.*\)$/, ''),
    }));
}

// Painel → planilha: abre a aba Bens na linha do bem
function irParaBemBusca(num) {
  const aba = _abaSS('Bens');
  if (!aba) return false;
  const h = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  const c = h.indexOf('patrimonio') + 1;
  if (!c || aba.getLastRow() < 2) return false;
  // bem sem número: o painel manda o id
  const linhaId = /^\d{1,6}$/.test(String(num)) ? 0 : encontrarBem(num).rowIndex;
  const cel = linhaId > 0 ? aba.getRange(linhaId, c)
    : aba.getRange(2, c, aba.getLastRow() - 1, 1).createTextFinder(String(num)).matchEntireCell(true).findNext();
  if (!cel) return false;
  if (aba.isRowHiddenByFilter(cel.getRow()) || aba.isRowHiddenByUser(cel.getRow())) { try { aba.showRows(cel.getRow()); } catch (e) {} }
  aba.activate();
  aba.setActiveRange(aba.getRange(cel.getRow(), 1, 1, aba.getLastColumn()));
  return true;
}

const BUSCA_HTML = String.raw`<!DOCTYPE html>
<html><head><base target="_top"><meta charset="utf-8">
<style>
  body { font-family: Arial, sans-serif; font-size: 13px; margin: 0; padding: 0 10px 10px; color: #1c2a2a; }
  .topo { position: sticky; top: 0; background: #fff; padding: 10px 0 6px; z-index: 2; border-bottom: 1px solid #e3e8e6; }
  #q { width: 100%; box-sizing: border-box; font-size: 15px; padding: 9px; border: 2px solid #0F6E56; border-radius: 6px; outline: none; }
  .filtros { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; margin-top: 7px; }
  .filtros select { width: 100%; font-size: 12px; padding: 4px; border: 1px solid #cfd8d5; border-radius: 4px; background: #fff; }
  .seg { display: flex; gap: 4px; margin-top: 7px; }
  .seg button { flex: 1; font-size: 12px; padding: 5px 0; border: 1px solid #cfd8d5; background: #fff; border-radius: 4px; cursor: pointer; }
  .seg button.on { background: #0F6E56; color: #fff; border-color: #0F6E56; }
  .info { color: #6b7a77; font-size: 11px; margin-top: 6px; display: flex; justify-content: space-between; gap: 6px; }
  .info a { color: #0F6E56; cursor: pointer; text-decoration: underline; white-space: nowrap; }
  .filtros select.larga { grid-column: 1 / -1; }
  .datas { display: flex; gap: 5px; margin-top: 5px; align-items: center; font-size: 11px; color: #6b7a77; }
  .datas input { flex: 1; min-width: 0; font-size: 12px; padding: 3px; border: 1px solid #cfd8d5; border-radius: 4px; }
  .movs { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 7px; }
  .movs button { font-size: 11px; padding: 4px 8px; border: 1px solid #cfd8d5; background: #fff; border-radius: 12px; cursor: pointer; }
  .movs button.on { background: #0F6E56; color: #fff; border-color: #0F6E56; }
  .juntas { display: block; font-size: 11px; margin-top: 5px; color: #334; }
  .some { display: none !important; }
  .mv { font-size: 11px; margin-top: 3px; color: #334; font-weight: bold; }
  .bem { border: 2px solid #9dbfb5; border-radius: 6px; margin: 6px 0; padding: 7px; cursor: pointer; display: flex; gap: 8px; }
  .bem:hover { border-color: #0F6E56; }
  .bem.baix { background: #fdecea; border-color: #d93025; } .bem.fora { background: #fff4e0; border-color: #e69138; } .bem.rasc { background: #fffbe0; border-color: #d9c25a; }
  .bem img { width: 46px; height: 46px; object-fit: cover; border-radius: 4px; flex: none; background: #eee; }
  .corpo { flex: 1; min-width: 0; }
  .n { font-weight: bold; color: #0F6E56; } .n mark { background: #ffe58a; color: inherit; }
  .d { margin-top: 1px; } .s { font-size: 11px; color: #6b7a77; margin-top: 2px; }
  .tag { display: inline-block; font-size: 10px; padding: 1px 5px; border-radius: 8px; margin-left: 4px; vertical-align: 1px; }
  .t-ATIVO { background: #e1f3ec; color: #0F6E56; } .t-BAIXADO { background: #f9d6d2; color: #a3271c; }
  .t-FORA { background: #ffe2b8; color: #8a4b00; } .t-RASCUNHO { background: #fff0a8; color: #6b5800; }
  .det { margin-top: 6px; border-top: 1px dashed #c4ceca; padding-top: 5px; font-size: 12px; }
  .det div { margin: 2px 0; } .det b { color: #334; }
  .hist { margin: 6px 0 0; padding: 0; list-style: none; }
  .hist li { padding: 4px 0; border-bottom: 1px solid #eef2f0; }
  .hist li b { color: #0F6E56; }
  .acoes a { color: #0F6E56; text-decoration: underline; cursor: pointer; margin-right: 10px; font-size: 12px; }
  .dica { color: #7b8a87; margin-top: 12px; line-height: 1.5; }
  #mais { width: 100%; margin: 8px 0; padding: 7px; border: 1px solid #cfd8d5; background: #f6f8f7; border-radius: 6px; cursor: pointer; }
  /* Janela larga: busca em cima, filtros à esquerda, resultados em colunas à direita */
  @media (min-width: 700px) {
    html, body { height: 100%; }
    body { box-sizing: border-box; padding: 4px 4px 0; display: grid; grid-template-columns: 310px minmax(0, 1fr) auto; grid-template-rows: auto minmax(0, 1fr); gap: 10px 16px; }
    .topo { display: contents; }
    #q { grid-column: 1 / 3; grid-row: 1; font-size: 16px; }
    .info { grid-column: 3; grid-row: 1; margin: 0; font-size: 12px; align-items: center; gap: 14px; }
    #painel { grid-column: 1; grid-row: 2; overflow-y: auto; padding: 0 12px 8px 0; border-right: 1px solid #e3e8e6; }
    .seg { margin-top: 0; }
    .movs { gap: 6px; margin-top: 10px; } .movs button { font-size: 12px; padding: 5px 10px; }
    .filtros { grid-template-columns: minmax(0, 1fr); gap: 6px; margin-top: 10px; }
    .filtros select { font-size: 13px; padding: 6px; }
    .datas, .juntas { font-size: 12px; }
    #res { grid-column: 2 / 4; grid-row: 2; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); gap: 8px; align-content: start; align-items: start; padding: 0 4px 10px 0; }
    .bem { margin: 0; } .bem img { width: 64px; height: 64px; }
    .s, .mv { font-size: 12px; }
    #mais, .dica { grid-column: 1 / -1; margin: 4px 0; }
  }
</style></head>
<body>
  <div class="topo">
    <input id="q" placeholder="Nº (4 últimos dígitos), descrição, marca, local…" autocomplete="off" autofocus>
    <div id="painel">
    <div class="seg" id="seg">
      <button data-v="" class="on">Todos</button><button data-v="ATIVOS">Ativos</button><button data-v="FORA">Fora</button>
      <button data-v="BAIXADO">Baixados</button><button data-v="RASCUNHO">Rascun.</button>
    </div>
    <div class="movs" id="movs">
      <button data-m="INCORPORACAO">Incorporação</button><button data-m="BAIXA">Desincorporação</button>
      <button data-m="RETIRADA">Retirada</button><button data-m="RETORNO">Retorno</button><button data-m="TRANSFERENCIA">Transferência</button>
    </div>
    <label class="juntas some" id="juntas-l"><input type="checkbox" id="juntas"> Só bens que têm todas as marcadas</label>
    <div class="filtros">
      <select id="f-se"></select><select id="f-lo"></select>
      <select id="f-gr"></select><select id="f-sg"></select>
      <select id="f-e"></select><select id="f-aq"></select>
      <select id="f-wl"></select><select id="f-ord"></select>
      <select id="f-per" class="larga">
        <option value="">Data da movimentação: qualquer</option><option value="dia">Data específica</option><option value="periodo">Período (de … até)</option>
        <option value="hoje">Hoje</option><option value="7">Últimos 7 dias</option><option value="mes">Este mês</option>
        <option value="mesp">Mês passado</option><option value="ano">Este ano</option>
      </select>
    </div>
    <div class="datas some" id="datas"><span id="de-r">De</span><input type="date" id="f-de"><span id="ate-r">até</span><input type="date" id="f-ate"></div>
    </div>
    <div class="info"><span id="cont">Carregando…</span><span><a id="limpar">Limpar filtros</a> · <a id="atu">Atualizar</a></span></div>
  </div>
  <div id="res"></div>
<script>
  var D = null, lista = [], aberto = {}, mostrar = 30, status = '', movs = [], t;
  var $ = function (id) { return document.getElementById(id); };
  function sa(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var FILTROS = [
    ['f-se', 'se', 'Setor: todos'], ['f-lo', 'lo', 'Local: todos'], ['f-gr', 'gr', 'Grupo: todos'], ['f-sg', 'sg', 'Subgrupo: todos'],
    ['f-e', 'e', 'Estado: todos'], ['f-aq', 'aq', 'Origem: todas']
  ];
  function opcoes(sel, valores, rotulo, atual) {
    sel.innerHTML = '<option value="">' + rotulo + '</option>' + valores.map(function (v) {
      return '<option' + (v === atual ? ' selected' : '') + ' value="' + esc(v) + '">' + esc(v) + '</option>';
    }).join('');
  }
  var MOV = { INCORPORACAO: 'Incorporação', BAIXA: 'Desincorporação', RETIRADA: 'Retirada', RETORNO: 'Retorno', TRANSFERENCIA: 'Transferência' };
  function iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function br(d) { return d.split('-').reverse().join('/'); }
  // Período escolhido: [de, até] em AAAA-MM-DD ('' = sem limite)
  function periodo() {
    var p = $('f-per').value, h = new Date(), a = h.getFullYear(), m = h.getMonth(), de = $('f-de').value, ate = $('f-ate').value;
    if (p === 'dia') return [de, de];
    if (p === 'periodo') return de && ate && de > ate ? [ate, de] : [de, ate];
    if (p === 'hoje') return [iso(h), iso(h)];
    if (p === '7') return [iso(new Date(a, m, h.getDate() - 6)), iso(h)];
    if (p === 'mes') return [iso(new Date(a, m, 1)), iso(new Date(a, m + 1, 0))];
    if (p === 'mesp') return [iso(new Date(a, m - 1, 1)), iso(new Date(a, m, 0))];
    if (p === 'ano') return [a + '-01-01', a + '-12-31'];
    return ['', ''];
  }
  function situacao(v) {
    status = v;
    [].slice.call(document.querySelectorAll('#seg button')).forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-v') === v); });
  }
  function mostrarMovs() {
    [].slice.call(document.querySelectorAll('#movs button')).forEach(function (x) { x.classList.toggle('on', movs.indexOf(x.getAttribute('data-m')) >= 0); });
    $('juntas-l').classList.toggle('some', movs.length < 2);
    var p = $('f-per').value;
    $('datas').classList.toggle('some', p !== 'dia' && p !== 'periodo');
    $('de-r').textContent = p === 'dia' ? 'Dia' : 'De';
    $('ate-r').classList.toggle('some', p === 'dia'); $('f-ate').classList.toggle('some', p === 'dia');
  }
  function base() { // status escolhido
    var num = /^\d+$/.test($('q').value.trim()); // busca por número acha o bem em qualquer situação
    return D.bens.filter(function (b) {
      if (num) return true;
      if (status === 'ATIVOS') return b.st === 'ATIVO';
      if (status === 'FORA') return b.st === 'FORA DO HOSPITAL';
      return !status || b.st === status;
    });
  }
  // Listas dos filtros dependem do que já foi escolhido (local mostra só os do setor, etc.)
  function montarFiltros() {
    var b = base(), v = valoresFiltro();
    FILTROS.forEach(function (f) {
      var outros = b.filter(function (x) { return FILTROS.every(function (g) { return g[1] === f[1] || !v[g[1]] || x[g[1]] === v[g[1]]; }); });
      var set = {}; outros.forEach(function (x) { if (x[f[1]]) set[x[f[1]]] = 1; });
      opcoes($(f[0]), Object.keys(set).sort(function (a, c) { return a.localeCompare(c, 'pt'); }), f[2], v[f[1]]);
    });
    if (!$('f-wl').options.length) {
      $('f-wl').innerHTML = '<option value="">Wareline: todos</option><option value="n">Pendente de lançar</option><option value="s">Já lançado</option>';
      $('f-ord').innerHTML = '<option value="n">Ordem: nº</option><option value="d">Ordem: descrição</option><option value="l">Ordem: setor e local</option><option value="c">Ordem: mais recentes</option>';
    }
  }
  function valoresFiltro() { var v = {}; FILTROS.forEach(function (f) { v[f[1]] = $(f[0]).value; }); return v; }

  // Nº: "00…" = começo do nº completo; senão procura nos 4 últimos (começo > meio > fim)
  function rankNum(b, q) {
    var best = 9;
    [b.n, b.alt].forEach(function (n) {
      if (!n) return;
      var r = 9;
      if (/^00/.test(q)) { if (q.length >= 3 && n.indexOf(q) === 0) r = n === q ? 0 : 1; }
      else {
        var u = n.slice(-4), p = u.indexOf(q);
        if (u === q || n === q) r = 0; else if (p === 0) r = 1; else if (p > 0 && p + q.length < 4) r = 2; else if (p > 0) r = 3;
      }
      if (r < best) best = r;
    });
    return best;
  }
  function filtrar() {
    if (!D) return;
    var qRaw = $('q').value.trim(), q = sa(qRaw), v = valoresFiltro(), wl = $('f-wl').value;
    var soNum = /^\d+$/.test(qRaw), palavras = q.split(/\s+/).filter(Boolean);
    var r = base().filter(function (b) {
      for (var k in v) if (v[k] && b[k] !== v[k]) return false;
      if (wl === 'n' && b.wl) return false;
      if (wl === 's' && !b.wl) return false;
      return true;
    });
    var per = periodo(), comMov = movs.length || per[0] || per[1], juntas = movs.length > 1 && $('juntas').checked;
    r = r.filter(function (b) {
      b._m = null;
      if (!comMov) return true;
      var l = b.mv.filter(function (x) { return (!movs.length || movs.indexOf(x[0]) >= 0) && (!per[0] || x[1] >= per[0]) && (!per[1] || x[1] <= per[1]); });
      if (!l.length || (juntas && movs.some(function (m) { return !l.some(function (x) { return x[0] === m; }); }))) return false;
      b._m = l; return true;
    });
    if (soNum && /^0{1,2}$/.test(qRaw)) r = [];
    else if (soNum) {
      r = r.map(function (b) { b._r = rankNum(b, qRaw); return b; }).filter(function (b) { return b._r < 9; });
    } else if (palavras.length) {
      r = r.filter(function (b) {
        var alvo = b._t || (b._t = sa([b.n || 'Sem Nº de Patrimônio', b.alt, b.d, b.se, b.lo, b.gr, b.sg, b.ma, b.mo, b.ns, b.ob, b.e, b.st, b.aq, b.em].join(' ')));
        return palavras.every(function (p) { return alvo.indexOf(p) >= 0; });
      });
    }
    var ord = $('f-ord').value || 'n';
    r.sort(function (a, b) {
      if (soNum && a._r !== b._r) return a._r - b._r;
      if (ord === 'd') return a.d.localeCompare(b.d, 'pt');
      if (ord === 'l') return (a.se + a.lo).localeCompare(b.se + b.lo, 'pt') || a.n.localeCompare(b.n);
      if (ord === 'c') return b.c.localeCompare(a.c);
      return (a.n || '~') < (b.n || '~') ? -1 : 1; // sem número no fim
    });
    lista = r; mostrar = 30;
    $('cont').textContent = r.length + ' bem(ns) · dados de ' + D.em;
    desenhar(soNum ? qRaw : '');
  }
  function marcar(n, q) {
    if (!q) return esc(n);
    var p = n.slice(-4).indexOf(q), i = /^00/.test(q) ? (n.indexOf(q) === 0 ? 0 : -1) : (p < 0 ? -1 : n.length - 4 + p);
    if (i < 0) return esc(n);
    return esc(n.slice(0, i)) + '<mark>' + esc(q) + '</mark>' + esc(n.slice(i + q.length));
  }
  var CLS = { 'BAIXADO': 'baix', 'FORA DO HOSPITAL': 'fora', 'RASCUNHO': 'rasc' };
  var TAG = { 'ATIVO': 'ATIVO', 'BAIXADO': 'BAIXADO', 'FORA DO HOSPITAL': 'FORA', 'RASCUNHO': 'RASCUNHO' };
  function desenhar(qn) {
    var h = lista.slice(0, mostrar).map(function (b, i) {
      var det = aberto[b.id] ? detalhe(b) : '';
      return '<div class="bem ' + (CLS[b.st] || '') + '" data-i="' + i + '">' +
        (b.f ? '<img loading="lazy" src="https://drive.google.com/thumbnail?id=' + b.f + '&sz=w160">' : '') +
        '<div class="corpo"><span class="n">' + (b.n ? marcar(b.n, qn) : 'Sem Nº de Patrimônio') + '</span>' +
        (b.alt ? ' <span class="s">(antigo ' + marcar(b.alt, qn) + ')</span>' : '') +
        '<span class="tag t-' + (TAG[b.st] || 'ATIVO') + '">' + esc(b.st) + '</span>' +
        '<div class="d">' + esc(b.d) + '</div>' +
        '<div class="s">' + esc([b.se, b.lo].filter(Boolean).join(' · ')) + (b.e ? ' · ' + esc(b.e) : '') + '</div>' +
        (b._m ? '<div class="mv">' + b._m.map(function (x) { return esc(MOV[x[0]] + ' ' + br(x[1])); }).join(' · ') + '</div>' : '') + det + '</div></div>';
    }).join('');
    if (lista.length > mostrar) h += '<button id="mais">Mostrar mais (' + (lista.length - mostrar) + ')</button>';
    if (!lista.length) h = D && D.bens.length ? '<div class="dica">Nenhum patrimônio encontrado.</div>'
      : '<div class="dica">Digite os 4 últimos dígitos do nº, ou palavras da descrição, marca, local… em qualquer ordem. Os resultados aparecem enquanto você digita.</div>';
    $('res').innerHTML = h;
    var m = $('mais'); if (m) m.onclick = function () { mostrar += 50; desenhar(qn); };
  }
  function detalhe(b) {
    var linha = function (r, v) { return v ? '<div><b>' + r + ':</b> ' + esc(v) + '</div>' : ''; };
    var hist = aberto[b.id] === 1 ? '<div class="s">Carregando histórico…</div>'
      : (aberto[b.id].length ? '<ul class="hist">' + aberto[b.id].map(function (m) {
          return '<li><b>' + esc(m.t) + '</b> · ' + esc(m.d) + (m.u ? ' · ' + esc(m.u) : '') + (m.x ? '<div class="s">' + esc(m.x) + '</div>' : '') + '</li>';
        }).join('') + '</ul>' : '<div class="s">Sem histórico.</div>');
    return '<div class="det">' + linha('Grupo', [b.gr, b.sg].filter(Boolean).join(' · ')) + linha('Marca/modelo', [b.ma, b.mo].filter(Boolean).join(' · ')) +
      linha('Nº de série', b.ns) + linha('Origem', [b.aq, b.em].filter(Boolean).join(' · ')) + linha('Observações', b.ob) +
      linha('Wareline', b.wl ? 'lançado' : 'pendente') +
      '<div class="acoes" style="margin-top:5px"><a data-ir="' + esc(b.n || b.id) + '">Ir para a linha na aba Bens</a></div>' + hist + '</div>';
  }
  $('res').addEventListener('click', function (ev) {
    var ir = ev.target.getAttribute && ev.target.getAttribute('data-ir');
    if (ir) { ev.stopPropagation(); google.script.run.withSuccessHandler(function (ok) {
      if (!ok) alert('Não achei este bem na aba Bens.');
      else if (window.innerWidth >= 700) google.script.host.close(); // a janela cobriria a linha
    }).irParaBemBusca(ir); return; }
    var el = ev.target.closest ? ev.target.closest('.bem') : null;
    if (!el || (ev.target.closest('.det'))) return;
    var b = lista[+el.getAttribute('data-i')];
    if (aberto[b.id]) { delete aberto[b.id]; desenhar(qAtual()); return; }
    aberto[b.id] = 1; desenhar(qAtual());
    google.script.run.withSuccessHandler(function (h) { if (aberto[b.id]) { aberto[b.id] = h || []; desenhar(qAtual()); } })
      .withFailureHandler(function () { aberto[b.id] = []; desenhar(qAtual()); }).historicoBuscaRapida(b.id);
  });
  function qAtual() { var q = $('q').value.trim(); return /^\d+$/.test(q) ? q : ''; }
  $('q').addEventListener('input', function () { clearTimeout(t); t = setTimeout(filtrar, 80); });
  FILTROS.forEach(function (f) { $(f[0]).addEventListener('change', function () { montarFiltros(); filtrar(); }); });
  $('f-wl').addEventListener('change', filtrar); $('f-ord').addEventListener('change', filtrar);
  [].slice.call(document.querySelectorAll('#seg button')).forEach(function (bt) {
    bt.onclick = function () {
      situacao(bt.getAttribute('data-v')); montarFiltros(); filtrar();
    };
  });
  // Escolher uma movimentação mostra os bens de todas as situações
  [].slice.call(document.querySelectorAll('#movs button')).forEach(function (bt) {
    bt.onclick = function () {
      if (!D) return;
      var m = bt.getAttribute('data-m'), i = movs.indexOf(m);
      if (i >= 0) movs.splice(i, 1); else { movs.push(m); situacao(''); montarFiltros(); }
      mostrarMovs(); filtrar();
    };
  });
  $('f-per').addEventListener('change', function () { mostrarMovs(); filtrar(); });
  ['juntas', 'f-de', 'f-ate'].forEach(function (id) { $(id).addEventListener('change', filtrar); });
  $('limpar').onclick = function () { FILTROS.forEach(function (f) { $(f[0]).value = ''; }); $('f-wl').value = ''; $('q').value = '';
    movs = []; ['f-per', 'f-de', 'f-ate'].forEach(function (id) { $(id).value = ''; }); $('juntas').checked = false; mostrarMovs(); situacao(''); montarFiltros(); filtrar(); $('q').focus(); };
  function carregar() {
    $('cont').textContent = 'Carregando…';
    google.script.run.withSuccessHandler(function (d) { D = d; aberto = {}; montarFiltros(); filtrar(); })
      .withFailureHandler(function (e) { $('cont').textContent = 'Erro ao carregar: ' + e.message; }).dadosBuscaRapida();
  }
  $('atu').onclick = carregar;
  carregar();
</script></body></html>`;

function menuCriarConsulta() {
  const ui = SpreadsheetApp.getUi();
  atualizarVisaoPlanilha(); // nomes de SETOR, LOCAL... na aba Bens e ordem por setor
  const ss = _planilha();
  let aba = ss.getSheetByName('Consulta');
  if (aba) ss.deleteSheet(aba);
  aba = ss.insertSheet('Consulta', 0);
  aba.getRange('A1').setValue('🔎 CONSULTA DE BENS').setFontSize(14).setFontWeight('bold').setFontColor('#0F6E56');
  aba.getRange('A2').setFontColor('#666666').setFontStyle('italic');
  aba.getRange('A3:F5').setValues([
    ['Buscar:', '', '', '', '', ''],
    ['Setor:', 'Todos', 'Local:', 'Todos', 'Grupo:', 'Todos'],
    ['Estado:', 'Todos', 'Origem:', 'Todas', 'Situação:', 'Todas']]);
  aba.getRange('B3:F3').merge();
  ['A3', 'A4', 'C4', 'E4', 'A5', 'C5', 'E5'].forEach(c => aba.getRange(c).setFontWeight('bold').setHorizontalAlignment('right'));
  ['B3:F3', 'B4', 'D4', 'F4', 'B5', 'D5', 'F5'].forEach(c => aba.getRange(c).setBackground('#FFF8DC'));
  _validacaoLista(aba.getRange('B4'), ['Todos'].concat(_nomesAtivos('Setores')));
  _validacaoLista(aba.getRange('F4'), ['Todos'].concat(_nomesAtivos('Grupos')));
  _validacaoLista(aba.getRange('B5'), ['Todos'].concat(ESTADOS_OK));
  _validacaoLista(aba.getRange('D5'), ['Todas', 'Compra', 'Doação', 'Comodato', 'Não informada']);
  _validacaoLista(aba.getRange('F5'), ['Todas', 'ATIVO', 'FORA DO HOSPITAL', 'RASCUNHO', 'BAIXADO']);
  _consultaListaLocais(aba);
  aba.setFrozenRows(8);
  aba.setColumnWidth(1, 90); aba.setColumnWidth(2, 120); aba.setColumnWidth(3, 260); aba.setColumnWidths(4, 4, 150);
  aba.protect().setDescription('Lista automática da Consulta').setWarningOnly(true);
  _consultaFiltroMov(aba);
  _consultaAtualizar(aba);
  _porSetorAtualizar(true);
  ss.setActiveSheet(aba);
  ui.alert('Pronto ✓', 'Consulta: preencha as células amarelas (busca e filtros, iguais aos do app).\n' +
    'Por setor: bens em cascata, setor → local → bem.\nA aba Bens fica sempre ordenada por setor → local → número.', ui.ButtonSet.OK);
}

// Linha 6 da Consulta: movimentação e datas. Também atualiza uma Consulta criada antes deste filtro.
function _consultaFiltroMov(aba) {
  if (aba.getRange('A6').getValue() === 'Movimentação:') return;
  const pt = /^pt/i.test(_planilha().getSpreadsheetLocale() || '');
  aba.getRange('A2').setValue('Preencha as células amarelas: a lista se refaz sozinha. Busca: palavras em qualquer ordem, sem acentos. ' +
    'Datas: dia/mês/ano; para um dia só, repita a mesma data em De e Até.');
  aba.getRange('A6:F6').clearContent().setFontWeight('normal');
  ['A6', 'C6', 'E6'].forEach(c => aba.getRange(c).setFontWeight('bold').setHorizontalAlignment('right'));
  ['B6', 'D6', 'F6'].forEach(c => aba.getRange(c).setBackground('#FFF8DC').setHorizontalAlignment('left'));
  _validacaoLista(aba.getRange('B6'), ['Todas'].concat(Object.keys(CONSULTA_MOVS)));
  // Planilha em outro idioma trocaria dia e mês: ali a data fica como texto
  ['D6', 'F6'].forEach(c => {
    aba.getRange(c).setNumberFormat(pt ? 'dd/MM/yyyy' : '@');
    if (pt) aba.getRange(c).setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(true).build());
  });
  if (aba.getRange('F5').getValue() === 'ATIVO') aba.getRange('F5').setValue('Todas'); // retirados e desincorporados também aparecem
  aba.getRange(8, 1, 1, CONSULTA_COLS.length).setValues([CONSULTA_COLS.map(c => c[1])])
    .setFontWeight('bold').setBackground('#0F6E56').setFontColor('#FFFFFF').setWrap(true);
  aba.setColumnWidth(10, 230); aba.setColumnWidth(15, 150); aba.setColumnWidth(16, 220);
  try {
    aba.getProtections(SpreadsheetApp.ProtectionType.SHEET).forEach(p =>
      p.setUnprotectedRanges(['B3:F3'].concat(CONSULTA_ENTRADAS.slice(1)).map(c => aba.getRange(c))));
  } catch (e) {}
  // Por último: marca que terminou
  aba.getRange('A6:F6').setValues([['Movimentação:', 'Todas', 'De:', '', 'Até:', '']]);
}

// Data digitada na Consulta → 'AAAA-MM-DD'; '' vazia; null se não der para entender
function _consultaDia(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return Utilities.formatDate(v, _planilha().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  const t = String(v || '').trim();
  if (!t) return '';
  const m = t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})$/);
  if (!m) return null;
  const a = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]), d = new Date(Date.UTC(a, m[2] - 1, m[1]));
  return d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === Number(m[1]) ? d.toISOString().slice(0, 10) : null;
}

// Contorno vermelho nos desincorporados da lista
function _consultaBordas(aba, lin, antes) {
  const nc = CONSULTA_COLS.length, cS = CONSULTA_COLS.findIndex(c => c[0] === 'status');
  aba.getRange(9, 1, Math.max(lin.length, antes, 1), nc).setBorder(false, false, false, false, false, false);
  const idx = [];
  lin.forEach((l, i) => { if (l[cS] === 'BAIXADO') idx.push(i); });
  if (!idx.length) return;
  const letra = aba.getRange(1, nc).getA1Notation().replace(/\d/g, '');
  aba.getRangeList(_trechos(idx).map(([i, q]) => 'A' + (9 + i) + ':' + letra + (8 + i + q)))
    .setBorder(true, true, true, true, null, true, '#D93025', SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
}

// Refaz a lista da Consulta com os filtros escolhidos
function _consultaAtualizar(aba) {
  aba = aba || _abaSS('Consulta');
  if (!aba) return;
  _consultaFiltroMov(aba);
  const [[busca], [setor, , local, , grupo], [estado, , origem, , situacao], [mov, , deTxt, , ateTxt]] =
    [aba.getRange('B3').getValues()[0], ...aba.getRange('B4:F6').getValues()];
  const todos = v => !v || v === 'Todos' || v === 'Todas';
  const origemCod = { 'Compra': 'COMPRA', 'Doação': 'DOACAO', 'Comodato': 'COMODATO', 'Não informada': '' }[origem];
  const palavras = _semAcento(busca).split(/\s+/).filter(Boolean);
  const bens = _lerObjs('Bens').filter(b => b.id);
  bens.forEach(b => COLS_PAT.forEach(k => { if (b[k] !== '' && b[k] != null) b[k] = _pat(b[k]); }));
  const [tipos, juntas] = CONSULTA_MOVS[mov] || [[]];
  let de = _consultaDia(deTxt), ate = _consultaDia(ateTxt);
  const dataRuim = de === null || ate === null;
  if (de && ate && de > ate) [de, ate] = [ate, de];
  const evs = _eventosDosBens(bens), comMov = tipos.length || de || ate;
  bens.forEach(b => {
    const l = comMov ? _eventosNoFiltro(evs[b.id], tipos, juntas, de, ate) : evs[b.id].slice(-1); // sem filtro: a última
    b._mov = l && l.map(([t, d]) => MOV_NOMES[t] + ' ' + d.split('-').reverse().join('/')).join(' · ');
  });
  const lin = bens.filter(b => b._mov !== null &&
    (todos(setor) || b.SETOR === setor) && (todos(local) || b.LOCAL === local) && (todos(grupo) || b.GRUPO === grupo) &&
    (todos(estado) || b.estado_conservacao === estado) && (todos(situacao) || b.status === situacao) &&
    (todos(origem) || String(b.aquisicao || '') === origemCod) &&
    (!palavras.length || (txt => palavras.every(p => txt.includes(p)))(_semAcento(CONSULTA_BUSCA_EM.map(k => k === 'patrimonio' ? (b[k] || SEM_NUM) : b[k]).join(' ')))))
    .sort((a, b) => (a.SETOR ? 0 : 1) - (b.SETOR ? 0 : 1) || _cmpTexto(String(a.SETOR), String(b.SETOR)) ||
      _cmpTexto(String(a.LOCAL), String(b.LOCAL)) || _cmpTexto(String(a.patrimonio), String(b.patrimonio)))
    .map(b => CONSULTA_COLS.map(([k]) => k === 'aquisicao' ? (AQ_NOME_PLAN[b[k]] || '')
      : (b[k] == null || b[k] === '') ? (k === 'patrimonio' ? SEM_NUM : '') : COLS_PAT.includes(k) ? _pat(b[k]) : String(b[k])));
  const nc = CONSULTA_COLS.length, antes = Math.max(aba.getLastRow() - 8, 0);
  aba.getRange('A7').setValue('Encontrados: ' + lin.length + (dataRuim ? ' — ⚠ data não entendida: use dia/mês/ano (ex.: 01/07/2026)' : '')).setFontWeight('bold');
  if (!lin.length) {
    if (antes) aba.getRange(9, 1, antes, nc).clearContent();
    _consultaBordas(aba, lin, antes);
    aba.getRange('A9').setValue('Nenhum bem encontrado');
    return;
  }
  // Grava só do primeiro ao último bem diferente do que já está na tela
  const velho = antes ? aba.getRange(9, 1, antes, nc).getValues() : [];
  const igual = (i, j) => velho[i] && velho[i].every((v, k) => String(v) === String(lin[j][k]));
  let ini = 0, fim = lin.length;
  while (ini < fim && igual(ini, ini)) ini++;
  if (antes === lin.length) while (fim > ini && igual(fim - 1, fim - 1)) fim--;
  if (antes > lin.length) aba.getRange(9 + lin.length, 1, antes - lin.length, nc).clearContent();
  if (ini === fim && antes === lin.length) return;
  _garantirLinhas(aba, lin.length + 8);
  _consultaBordas(aba, lin, antes);
  if (ini === fim) return;
  aba.getRange(9 + ini, 1, fim - ini, 2).setNumberFormat('@');
  aba.getRange(9 + ini, 1, fim - ini, nc).setValues(lin.slice(ini, fim));
}

// Aba "Por setor": cascata setor → local → bens, com todas as colunas do bem (ativos e fora do hospital).
// Setores e locais em ordem alfabética; dentro do local, por número (os sem número ficam no fim).
const POR_SETOR_COLS = [ // [título, campo, largura]
  ['SETOR', '', 190], ['LOCAL', '', 190], ['PATRIMÔNIO', 'patrimonio', 150], ['PATRIMÔNIO ALT.', 'patrimonio_alternativo', 135],
  ['DESCRIÇÃO', 'descricao', 280], ['GRUPO', 'GRUPO', 160], ['SUBGRUPO', 'SUBGRUPO', 160], ['ESTADO', 'estado_conservacao', 90],
  ['SITUAÇÃO', 'status', 140], ['MARCA', 'marca', 120], ['MODELO', 'modelo', 120], ['Nº SÉRIE', 'numero_serie', 130],
  ['VALOR (R$)', 'valor', 100], ['ORIGEM', 'aquisicao', 100], ['EMPRESA DE ORIGEM', 'ORIGEM EMPRESA', 170],
  ['WARELINE', 'lancado_wareline', 100], ['CADASTRADO EM', 'criado_em', 135], ['OBSERVAÇÕES', 'observacoes', 260],
  ['FOTOS', 'FOTOS', 120], ['DOCUMENTOS', 'DOCUMENTOS', 150]];

function _porSetorTexto(b, campo) {
  const v = b[campo];
  if (campo === 'patrimonio') return _numTxt(v);
  if (campo === 'lancado_wareline') return _usado(v) ? 'LANÇADO' : 'PENDENTE';
  if (v === null || v === undefined || v === '') return '';
  if (campo === 'patrimonio_alternativo') return _pat(v);
  if (campo === 'aquisicao') return (AQ_NOME_PLAN[v] || String(v)).toUpperCase();
  if (campo === 'valor' && typeof v === 'number') return v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (v instanceof Date || (campo === 'criado_em' && String(v).length > 10)) {
    const d = new Date(v);
    // Horário de Brasília (UTC-3) na conta: chamar o Google a cada bem é lento
    return isNaN(d) ? String(v) : new Date(d.getTime() - 10800000).toISOString().slice(0, 10).split('-').reverse().join('/');
  }
  if (campo === 'criado_em') return String(v).split('-').reverse().join('/');
  return String(v);
}

// Monta as linhas da cascata: { tipo: 'setor' | 'local' | 'bem' | 'faixa', quem (identifica a linha), vals, bem }
function _porSetorLinhas(bens) {
  const nc = POR_SETOR_COLS.length, vazia = () => new Array(nc).fill('');
  const ord = (a, b) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0) || _cmpTexto(a, b);
  const qtd = n => n + (n === 1 ? ' bem' : ' bens');
  const arv = {};
  bens.forEach(b => {
    const s = String(b.SETOR || ''), l = String(b.LOCAL || '');
    ((arv[s] = arv[s] || {})[l] = arv[s][l] || []).push(b);
  });
  const linhas = [];
  Object.keys(arv).sort(ord).forEach((s, i) => {
    if (i) linhas.push({ tipo: 'faixa', quem: 'F:' + s, vals: vazia() });
    const locais = Object.keys(arv[s]).sort(ord), cabS = vazia();
    cabS[0] = s || '(SEM SETOR)';
    cabS[2] = qtd(locais.reduce((t, l) => t + arv[s][l].length, 0));
    linhas.push({ tipo: 'setor', quem: 'S:' + s, vals: cabS });
    locais.forEach(l => {
      const cabL = vazia();
      cabL[1] = l || '(SEM LOCAL)'; cabL[2] = qtd(arv[s][l].length);
      linhas.push({ tipo: 'local', quem: 'L:' + s + '/' + l, vals: cabL });
      arv[s][l].sort((x, y) => ord(_pat(x.patrimonio), _pat(y.patrimonio)) || ord(String(x.descricao || ''), String(y.descricao || '')))
        .forEach(b => linhas.push({ tipo: 'bem', quem: 'B:' + b.id, bem: b, vals: POR_SETOR_COLS.map(([, k]) => k && k !== 'FOTOS' && k !== 'DOCUMENTOS' ? _porSetorTexto(b, k) : '') }));
    });
  });
  return linhas;
}

function _garantirLinhas(aba, n) { if (aba.getMaxRows() < n) aba.insertRowsAfter(aba.getMaxRows(), n - aba.getMaxRows()); }

// Resumo curto do conteúdo de uma linha (para saber se mudou)
function _resumo(t) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < t.length; i++) { const k = t.charCodeAt(i); a = Math.imul(a ^ k, 2654435761); b = Math.imul(b ^ k, 1597334677); }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

// Quais linhas já na aba podem ficar onde estão: a maior sequência na mesma ordem da lista nova.
// velhas e novas: identificação de cada linha. Devolve { indiceVelho: indiceNovo }
function _linhasQueFicam(velhas, novas) {
  const pos = {}, visto = {}, pontas = [], antes = {};
  novas.forEach((q, i) => pos[q] = i);
  const p = velhas.map(q => { if (!q || pos[q] === undefined || visto[q]) return -1; visto[q] = 1; return pos[q]; });
  p.forEach((v, i) => {
    if (v < 0) return;
    let a = 0, b = pontas.length;
    while (a < b) { const m = (a + b) >> 1; if (p[pontas[m]] < v) a = m + 1; else b = m; }
    antes[i] = a ? pontas[a - 1] : -1;
    pontas[a] = i;
  });
  const fica = {};
  for (let i = pontas.length ? pontas[pontas.length - 1] : -1; i >= 0; i = antes[i]) fica[i] = p[i];
  return fica;
}

// A última coluna (oculta) guarda quem é cada linha e um resumo dela. Assim, um envio insere, apaga ou
// regrava só as linhas que mudaram. A aba inteira só é refeita na primeira vez ou quando muda quase tudo.
function _porSetorAtualizar(criar) {
  const ss = _planilha();
  let aba = ss.getSheetByName('Por setor');
  if (!aba) { if (!criar) return; aba = ss.insertSheet('Por setor', 1); }

  const { fotos, docs } = _linksBens();
  const bens = _lerObjs('Bens').filter(b => b.id && (b.status === 'ATIVO' || b.status === 'FORA DO HOSPITAL'));
  const linhas = _porSetorLinhas(bens), nc = POR_SETOR_COLS.length;
  linhas.forEach(l => {
    l.links = l.bem ? [fotos[l.bem.id] || [], docs[l.bem.id] || []] : [[], []];
    l.chave = l.quem + '#' + _resumo(JSON.stringify([l.vals, l.links]));
  });

  if (aba.getMaxColumns() < nc + 1) aba.insertColumnsAfter(aba.getMaxColumns(), nc + 1 - aba.getMaxColumns());
  const titulos = POR_SETOR_COLS.map(c => c[0]).concat('chave');
  const pronta = aba.getRange(1, 1, 1, nc + 1).getValues()[0].join('|') === titulos.join('|');

  if (pronta && !criar && linhas.length && aba.getLastRow() > 1) {
    const velhas = aba.getRange(2, nc + 1, aba.getLastRow() - 1, 1).getValues().map(r => String(r[0]));
    const quem = velhas.map(k => k.slice(0, Math.max(k.lastIndexOf('#'), 0)));
    const fica = _linhasQueFicam(quem, linhas.map(l => l.quem));
    const chaveNova = {}; // linha nova → chave que já está na aba
    Object.keys(fica).forEach(i => chaveNova[fica[i]] = velhas[i]);
    const todas = linhas.map((l, i) => i);
    const apagar = _trechos(velhas.map((k, i) => i).filter(i => fica[i] === undefined));
    const inserir = _trechos(todas.filter(i => chaveNova[i] === undefined));
    const gravar = _trechos(todas.filter(i => chaveNova[i] !== linhas[i].chave));
    if (Object.keys(fica).length && apagar.length + inserir.length + gravar.length <= 80) {
      apagar.reverse().forEach(([i, n]) => aba.deleteRows(i + 2, n));
      inserir.forEach(([i, n]) => {
        const max = aba.getMaxRows();
        if (i + 2 > max) aba.insertRowsAfter(max, n); else aba.insertRowsBefore(i + 2, n);
      });
      gravar.forEach(([i, n]) => _porSetorGravar(aba, linhas, i, n));
      return;
    }
  }

  aba.clear();
  aba.getRange(1, 1, 1, nc + 1).setValues([titulos])
    .setFontWeight('bold').setBackground('#263238').setFontColor('#FFFFFF').setHorizontalAlignment('center').setVerticalAlignment('middle');
  if (!pronta || criar) { // larguras e linha fixa só na primeira vez
    aba.setHiddenGridlines(true);
    aba.setFrozenRows(1);
    aba.setRowHeight(1, 30);
    POR_SETOR_COLS.forEach((c, i) => aba.setColumnWidth(i + 1, c[2]));
    aba.hideColumns(nc + 1);
  }
  if (!aba.getProtections(SpreadsheetApp.ProtectionType.SHEET).length) aba.protect().setDescription('Lista automática Por setor').setWarningOnly(true);
  if (!linhas.length) { aba.getRange('A2').setValue('Nenhum bem cadastrado ainda'); return; }
  _garantirLinhas(aba, linhas.length + 1);
  _porSetorGravar(aba, linhas, 0, linhas.length);
}

// Grava as linhas i até i+n (já existentes na aba), com cores e links
function _porSetorGravar(aba, linhas, i, n) {
  // Em partes: se o tempo do Google acabar no meio, a próxima vez continua de onde parou
  if (n > 1500) { for (let k = 0; k < n; k += 1500) { _porSetorGravar(aba, linhas, i + k, Math.min(1500, n - k)); SpreadsheetApp.flush(); } return; }
  const nc = POR_SETOR_COLS.length, parte = linhas.slice(i, i + n), l0 = i + 2;
  aba.getRange(l0, 1, n, nc).setNumberFormat('@').setValues(parte.map(l => l.vals))
    .setBackground('#FFFFFF').setFontColor('#202124').setFontWeight('normal').setVerticalAlignment('middle')
    .setBorder(true, true, true, true, null, true, '#D0D7D4', SpreadsheetApp.BorderStyle.SOLID);

  const cS = POR_SETOR_COLS.findIndex(c => c[1] === 'status') + 1, ultima = String.fromCharCode(64 + nc);
  const onde = teste => parte.map((l, k) => teste(l) ? l0 + k : 0).filter(Boolean);
  const lista = (nums, a1, fn) => { if (nums.length) fn(aba.getRangeList(nums.map(a1))); };
  const linha = r => `A${r}:${ultima}${r}`;
  lista(onde(l => l.tipo === 'setor'), linha, x => x.setBackground('#0F6E56').setFontColor('#FFFFFF').setFontWeight('bold'));
  lista(onde(l => l.tipo === 'local'), linha, x => x.setBackground('#D5EAE2').setFontColor('#0B4A3A').setFontWeight('bold'));
  lista(onde(l => l.tipo === 'faixa'), linha, x => x.setBackground('#B7B7B7').setFontColor('#B7B7B7'));
  lista(onde(l => l.bem && l.bem.status === 'FORA DO HOSPITAL'), r => String.fromCharCode(64 + cS) + r, x => x.setFontColor('#C2410C'));
  lista(onde(l => l.bem && !_pat(l.bem.patrimonio)), r => 'C' + r, x => x.setFontColor('#B3261E'));

  if (parte.some(l => l.links[0].length || l.links[1].length)) {
    const vazio = _richLinks('', []);
    aba.getRange(l0, nc - 1, n, 2).setRichTextValues(parte.map(l => [l.links[0].length ? _richLinks('FOTO', l.links[0]) : vazio,
      l.links[1].length ? _richLinks('DOCUMENTO', l.links[1]) : vazio]));
  }
  aba.getRange(l0, nc + 1, n, 1).setNumberFormat('@').setValues(parte.map(l => [l.chave])); // por último: marca a linha como pronta
}

function menuPorSetor() {
  atualizarVisaoPlanilha();
  _porSetorAtualizar(true);
  const ss = _planilha();
  ss.setActiveSheet(ss.getSheetByName('Por setor'));
  ss.toast('Aba Por setor atualizada ✓');
}

// ─── LANÇAMENTOS NO WARELINE ──────────────────────────────────────────────────

// marcas = { id da movimentação: true (lançado) | false }
function marcarLancamentos(dados, quem) {
  const marcas = (dados && dados.marcas) || {};
  if (!Object.keys(marcas).length) return { ok: true, feitos: 0 };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    garantirColunas('Movimentacoes', ['lancado_em', 'lancado_por']);
    const aba = _abaSS('Movimentacoes'), n = aba.getLastRow() - 1;
    if (n < 1) return { ok: true, feitos: 0 };
    const v = aba.getRange(1, 1, n + 1, aba.getLastColumn()).getValues(), h = v[0];
    const cId = h.indexOf('id'), cBem = h.indexOf('bem_id'), cTipo = h.indexOf('tipo'), cEm = h.indexOf('lancado_em'), cPor = h.indexOf('lancado_por');
    const agora = new Date().toISOString(), colEm = [], colPor = [], bens = {};
    let feitos = 0;
    for (let r = 1; r <= n; r++) {
      const id = v[r][cId];
      if (Object.prototype.hasOwnProperty.call(marcas, id)) {
        const sim = marcas[id] === true;
        colEm.push([sim ? (v[r][cEm] || agora) : '']); colPor.push([sim ? (v[r][cPor] || quem) : '']);
        if (v[r][cTipo] === 'INCORPORACAO') bens[v[r][cBem]] = sim;
        feitos++;
      } else { colEm.push([v[r][cEm]]); colPor.push([v[r][cPor]]); }
    }
    aba.getRange(2, cEm + 1, n, 1).setValues(colEm);
    aba.getRange(2, cPor + 1, n, 1).setValues(colPor);
    // Coluna "lancado_wareline" da aba Bens acompanha a incorporação
    if (Object.keys(bens).length) {
      const ab = _abaSS('Bens'), hb = ab.getRange(1, 1, 1, ab.getLastColumn()).getValues()[0];
      const cL = hb.indexOf('lancado_wareline') + 1, nb = ab.getLastRow() - 1;
      const ids = ab.getRange(2, hb.indexOf('id') + 1, nb, 1).getValues().flat();
      const col = ab.getRange(2, cL, nb, 1).getValues();
      ids.forEach((id, i) => { if (Object.prototype.hasOwnProperty.call(bens, id)) col[i][0] = bens[id]; });
      ab.getRange(2, cL, nb, 1).setValues(col);
    }
    return { ok: true, feitos };
  } finally { lock.releaseLock(); }
}

// ─── COMPONENTES E ETIQUETAS ──────────────────────────────────────────────────

function salvarComponente(dados, email) {
  if (!encontrarBem(dados.bem_id).bem) return { ok: false, erro: 'Bem não encontrado' };
  if (!String(dados.nome || '').trim()) return { ok: false, erro: 'Informe o nome do componente' };
  garantirColunas('Componentes', ['ativo']);
  return _upsertLinha('Componentes', { id: dados.id, bem_id: dados.bem_id, nome: String(dados.nome).trim().slice(0, 60), ativo: dados.ativo !== false }, email);
}

// Impressão de etiquetas: uma linha por componente na aba Etiquetas + histórico do bem
function salvarEtiqueta(dados, email) {
  if (!encontrarBem(dados.bem_id).bem) return { ok: false, erro: 'Bem não encontrado' };
  if (lerLinhaPorId('Etiquetas', dados.id + '-0')) return { ok: true, duplicado: true, id: dados.id }; // reenvio
  const ja = _lerObjs('Etiquetas').filter(e => e.bem_id === dados.bem_id).map(e => String(e.componente_id || ''));
  const quando = dados.data || new Date().toISOString();
  const grupos = { ETIQUETA: [], REIMPRESSAO: [] };
  (dados.itens || []).forEach(i => grupos[ja.includes(String(i.componente_id || '')) ? 'REIMPRESSAO' : 'ETIQUETA'].push(i));
  (dados.itens || []).forEach((i, k) => salvarItem('Etiquetas', {
    id: dados.id + '-' + k, bem_id: dados.bem_id, componente_id: i.componente_id || '', copias: Number(i.copias) || 1,
    impresso_em: quando, impresso_por: email, tamanho: dados.tamanho || '45x20', impressora: '',
  }, email));
  Object.keys(grupos).forEach(tipo => {
    if (grupos[tipo].length) registrarMovimentacao({ bem_id: dados.bem_id, tipo,
      detalhes: JSON.stringify({ itens: grupos[tipo].map(i => ({ componente: i.componente || '', copias: Number(i.copias) || 1 })) }), data_hora: quando }, email);
  });
  return { ok: true, id: dados.id };
}

// ─── CÓPIA DE SEGURANÇA DA PLANILHA ───────────────────────────────────────────
// Todo dia às 3h: copia a planilha para Patrimônio SC/Backups. Ficam as 30 últimas diárias
// (as mais velhas vão para a lixeira do Drive) e a primeira cópia de cada mês, que não é apagada.

const BACKUP_DIARIO = 'Backup diário ', BACKUP_MENSAL = 'Backup mensal ', BACKUP_GUARDAR = 30;

function _backupInfo() {
  const p = PropertiesService.getScriptProperties().getProperties();
  return { ativo: p.backup_ativo === '1', ultimo: p.backup_ultimo || '', erro: p.backup_erro || '',
    pasta_url: p.backup_pasta ? 'https://drive.google.com/drive/folders/' + p.backup_pasta : '' };
}

function fazerBackup() {
  const props = PropertiesService.getScriptProperties();
  try {
    const pasta = obterOuCriarPasta('Backups', obterOuCriarPasta(CONFIG.DRIVE_ROOT_FOLDER));
    const arq = DriveApp.getFileById(CONFIG.SPREADSHEET_ID), agora = new Date(), tz = 'America/Sao_Paulo';
    arq.makeCopy(BACKUP_DIARIO + Utilities.formatDate(agora, tz, 'yyyy-MM-dd HH-mm'), pasta);
    const mes = BACKUP_MENSAL + Utilities.formatDate(agora, tz, 'yyyy-MM');
    if (!pasta.getFilesByName(mes).hasNext()) arq.makeCopy(mes, pasta);
    props.setProperties({ backup_ultimo: agora.toISOString(), backup_pasta: pasta.getId(), backup_erro: '' });
    // só mexe em cópias diárias feitas por aqui
    const diarias = [], it = pasta.getFiles();
    while (it.hasNext()) { const f = it.next(); if (f.getName().indexOf(BACKUP_DIARIO) === 0) diarias.push(f); }
    diarias.sort((a, b) => b.getName().localeCompare(a.getName())).slice(BACKUP_GUARDAR).forEach(f => f.setTrashed(true));
  } catch (e) {
    props.setProperty('backup_erro', 'A última cópia falhou: ' + e.message);
    throw e;
  }
  return _backupInfo();
}

function backupDiario() { fazerBackup(); }

function configurarBackup(ativo) {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'backupDiario').forEach(t => ScriptApp.deleteTrigger(t));
  if (ativo) ScriptApp.newTrigger('backupDiario').timeBased().everyDays(1).atHour(3).create();
  PropertiesService.getScriptProperties().setProperty('backup_ativo', ativo ? '1' : '');
  return _backupInfo();
}

function menuBackupAgora() {
  fazerBackup();
  SpreadsheetApp.getUi().alert('Cópia feita na pasta "' + CONFIG.DRIVE_ROOT_FOLDER + '/Backups" do Drive.');
}
function menuBackupDiario() {
  configurarBackup(true);
  SpreadsheetApp.getUi().alert('Pronto: todo dia, por volta das 3h, a planilha é copiada para a pasta Backups.');
}

// ─── EXCLUSÃO (só pela planilha) ──────────────────────────────────────────────

// O que cada cadastro bloqueia: [aba, coluna] que apontam para ele
const USOS_CADASTRO = {
  Setores: [['Bens', 'setor_id'], ['Locais', 'setor_id']],
  Locais: [['Bens', 'local_id']],
  Grupos: [['Bens', 'grupo_id'], ['Subgrupos', 'grupo_id']],
  Subgrupos: [['Bens', 'subgrupo_id']],
  Empresas: [['Retiradas', 'destino_empresa_id'], ['Pessoas', 'empresa_id'], ['Bens', 'aquisicao_empresa_id'], ['Doacoes', 'empresa_id']],
  Transportadoras: [['Retiradas', 'transportadora_id'], ['Pessoas', 'empresa_id']],
  ResponsaveisFinanceiro: [],
  Pessoas: [],
};

// ─── DESATIVAR / REATIVAR (só pela planilha; nada é apagado) ───────────────────

const COR_INATIVO = '#f4c7c3';
// Filhos que podem ser desativados junto com o pai
const FILHOS_CADASTRO = { Setores: ['Locais', 'setor_id', 'local(is)'], Grupos: ['Subgrupos', 'grupo_id', 'subgrupo(s)'] };

function _ehInativo(v) { return v === false || String(v).toUpperCase() === 'FALSE'; }

// Organiza a aba: ativo vira caixa de seleção, desativados vão para baixo de todos os ativos
// (moveRows leva a linha inteira, sem reescrever dados) e ficam pintados de vermelho
function _organizarInativos(aba) {
  if (!aba || aba.getLastRow() <= 1) return;
  const vals = aba.getDataRange().getValues();
  const iA = vals[0].indexOf('ativo');
  if (iA < 0) return;
  const n = vals.length - 1;
  const col = aba.getRange(2, iA + 1, n, 1);
  // texto "TRUE"/"FALSE" vira booleano (só nessa coluna) e aplica a caixa de seleção
  const bools = vals.slice(1).map(r => [!_ehInativo(r[iA])]);
  if (vals.slice(1).some(r => typeof r[iA] !== 'boolean')) col.setValues(bools);
  col.setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
  // desativados que têm algum ativo abaixo → vão para o fim, na mesma ordem
  let ultimoAtivo = -1;
  bools.forEach(([a], k) => { if (a) ultimoAtivo = k; });
  const mover = [];
  bools.forEach(([a], k) => { if (!a && k < ultimoAtivo) mover.push(k + 2); });
  if (mover.length && aba.getLastRow() >= aba.getMaxRows()) aba.insertRowsAfter(aba.getMaxRows(), 1);
  const fim = aba.getLastRow() + 1;
  mover.forEach((linha, j) => aba.moveRows(aba.getRange(linha - j, 1), fim));
  _pintarInativos(aba);
  return { linhas: n, coluna: _letraCol(iA + 1), desativados: bools.filter(([a]) => !a).length, movidos: mover.length };
}

function _letraCol(c) { let s = ''; while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = (c - m - 1) / 26; } return s; }

// Pinta de vermelho as linhas com ativo = FALSE e limpa as outras
function _pintarInativos(aba) {
  if (!aba || aba.getLastRow() <= 1) return;
  const vals = aba.getDataRange().getValues();
  const iA = vals[0].indexOf('ativo');
  if (iA < 0) return;
  const cores = vals.slice(1).map(r => Array(vals[0].length).fill(_ehInativo(r[iA]) ? COR_INATIVO : null));
  aba.getRange(2, 1, cores.length, vals[0].length).setBackgrounds(cores);
}

function _mudarAtivoSelecionados(ativar) {
  const ui = SpreadsheetApp.getUi();
  const aba = SpreadsheetApp.getActiveSheet();
  const nome = aba.getName();
  if (!(nome in USOS_CADASTRO)) {
    return ui.alert('Abra a aba de um cadastro (Setores, Locais, Grupos, Subgrupos, Empresas, Transportadoras, Responsáveis ou Pessoas) e selecione as linhas.');
  }
  const linhas = _linhasSelecionadas(aba);
  if (!linhas.length) return ui.alert('Selecione a(s) linha(s) (não o cabeçalho).');
  const h = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  const iA = h.indexOf('ativo'), iId = h.indexOf('id'), iN = h.indexOf('nome');
  const itens = linhas.map(r => { const v = aba.getRange(r, 1, 1, h.length).getValues()[0]; return { r, id: v[iId], nome: v[iN] }; });
  const ids = new Set(itens.map(i => i.id));
  const lista = itens.slice(0, 10).map(i => '• ' + i.nome).join('\n') + (itens.length > 10 ? `\n… e mais ${itens.length - 10}` : '');

  let msg = lista;
  if (!ativar) {
    const usos = (USOS_CADASTRO[nome] || []).filter(([outra]) => outra === 'Bens' || outra === 'Retiradas')
      .map(([outra, col]) => {
        const q = _lerObjs(outra).filter(o => ids.has(o[col]) && (outra !== 'Bens' || o.status !== 'BAIXADO')).length;
        return q ? `${q} ${outra === 'Bens' ? 'bem(ns)' : 'retirada(s)'}` : '';
      }).filter(Boolean);
    if (usos.length) {
      msg += `\n\nLigados a ele(s): ${usos.join(' e ')}.\nEles NÃO mudam: continuam com o mesmo nome na ficha e na planilha.` +
        '\nO item só deixa de aparecer nas buscas do app para bens novos.' +
        '\nPara tirar os bens daí, use Transferir (local/setor) ou Alterar (grupo/subgrupo) no app.';
    }
  }
  const resp = ui.alert(`${ativar ? 'Reativar' : 'Desativar'} ${itens.length} item(ns) de ${nome}?`, msg, ui.ButtonSet.YES_NO);
  if (resp !== ui.Button.YES) return;

  itens.forEach(i => aba.getRange(i.r, iA + 1).setValue(!!ativar));
  _organizarInativos(aba);

  // Setor → locais / Grupo → subgrupos: oferece fazer o mesmo nos filhos
  const filho = FILHOS_CADASTRO[nome];
  if (filho) {
    const abaF = _abaSS(filho[0]);
    const vf = abaF && abaF.getLastRow() > 1 ? abaF.getDataRange().getValues() : [];
    if (vf.length) {
      const iP = vf[0].indexOf(filho[1]), iAF = vf[0].indexOf('ativo');
      const alvo = [];
      for (let r = 1; r < vf.length; r++) if (ids.has(vf[r][iP]) && _ehInativo(vf[r][iAF]) === !!ativar) alvo.push(r + 1);
      if (alvo.length && ui.alert(`${ativar ? 'Reativar' : 'Desativar'} também os ${alvo.length} ${filho[2]} dele(s)?`,
          ui.ButtonSet.YES_NO) === ui.Button.YES) {
        alvo.forEach(r => abaF.getRange(r, iAF + 1).setValue(!!ativar));
        _organizarInativos(abaF);
      }
    }
  }
  _atualizarVisaoSeguro();
  ui.alert(ativar ? 'Reativado.' : 'Desativado. As linhas ficaram em vermelho.');
}

function desativarSelecionados() { _mudarAtivoSelecionados(false); }
function reativarSelecionados() { _mudarAtivoSelecionados(true); }

function menuPintarInativos() {
  const ss = SpreadsheetApp.getActive();
  const linhas = Object.keys(USOS_CADASTRO).map(n => {
    try {
      const aba = ss.getSheetByName(n);
      if (!aba) return `${n}: aba não encontrada`;
      if (aba.getLastRow() <= 1) return `${n}: vazia`;
      const r = _organizarInativos(aba);
      if (!r) return `${n}: sem coluna "ativo" no cabeçalho`;
      return `${n}: ${r.linhas} linha(s), caixa na coluna ${r.coluna}, ${r.desativados} desativado(s), ${r.movidos} movido(s) p/ o fim`;
    } catch (e) { return `${n}: ERRO ${e.message}`; }
  });
  SpreadsheetApp.getUi().alert('Organizar desativados',
    linhas.join('\n') + '\n\nCaixa marcada = ativo; desmarcada = desativado (desce e fica vermelho).',
    SpreadsheetApp.getUi().ButtonSet.OK);
}

function _linhasSelecionadas(aba) {
  const set = new Set();
  aba.getActiveRangeList().getRanges().forEach(r => {
    for (let i = r.getRow(); i < r.getRow() + r.getNumRows(); i++) if (i > 1 && i <= aba.getLastRow()) set.add(i);
  });
  return [...set].sort((a, b) => b - a); // de baixo para cima
}

function _apagarLinhasPorBem(nomeAba, bemIds, aoApagar) {
  const aba = _abaSS(nomeAba);
  if (!aba || aba.getLastRow() <= 1) return 0;
  const vals = aba.getDataRange().getValues();
  const h = vals[0], iB = h.indexOf('bem_id');
  let n = 0;
  for (let r = vals.length - 1; r >= 1; r--) {
    if (bemIds.has(vals[r][iB])) {
      if (aoApagar) { const o = {}; h.forEach((k, j) => o[k] = vals[r][j]); aoApagar(o); }
      aba.deleteRow(r + 1); n++;
    }
  }
  return n;
}

function _lixeiraBem(bem, fotosDocs) {
  fotosDocs.forEach(l => moverParaLixeira(l));
  if (bem.pasta_drive) { try { DriveApp.getFolderById(bem.pasta_drive).setTrashed(true); } catch (e) {} }
}

function excluirSelecionados() {
  const ui = SpreadsheetApp.getUi();
  const aba = SpreadsheetApp.getActiveSheet();
  const nome = aba.getName();
  const linhas = _linhasSelecionadas(aba);
  if (!linhas.length) return ui.alert('Selecione a(s) linha(s) a excluir (não o cabeçalho).');

  const h = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  const ler = r => { const v = aba.getRange(r, 1, 1, h.length).getValues()[0]; const o = {}; h.forEach((k, j) => o[k] = v[j]); return o; };
  const itens = linhas.map(r => ({ r, o: ler(r) }));

  // ── BENS: apaga também fotos, documentos e a pasta no Drive ──
  if (nome === 'Bens') {
    const lista = itens.slice(0, 8).map(i => `• ${i.o.patrimonio || SEM_NUM} - ${i.o.descricao || ''}`).join('\n');
    const resp = ui.alert('Excluir ' + itens.length + ' bem(ns)?',
      lista + (itens.length > 8 ? `\n… e mais ${itens.length - 8}` : '') +
      '\n\nVai apagar também as fotos, documentos, componentes, etiquetas e o histórico de movimentações.' +
      '\nOs arquivos e a pasta do bem vão para a Lixeira do Drive (dá para recuperar por 30 dias).',
      ui.ButtonSet.YES_NO);
    if (resp !== ui.Button.YES) return;
    const ids = new Set(itens.map(i => i.o.id));
    const arquivos = {};
    const junta = o => { (arquivos[o.bem_id] = arquivos[o.bem_id] || []).push(o.link_original, o.link_editada, o.link, o.link_projeto); };
    _apagarLinhasPorBem('Fotos', ids, junta);
    _apagarLinhasPorBem('Documentos', ids, junta);
    ['Componentes', 'Etiquetas', 'Movimentacoes'].forEach(a => _apagarLinhasPorBem(a, ids));
    itens.forEach(i => _lixeiraBem(i.o, (arquivos[i.o.id] || []).filter(Boolean)));
    linhas.forEach(r => aba.deleteRow(r));
    return ui.alert(`${itens.length} bem(ns) excluído(s).`);
  }

  // ── CADASTROS: só se ninguém usa ──
  if (USOS_CADASTRO[nome]) {
    const emUso = [];
    USOS_CADASTRO[nome].forEach(([outra, col]) => {
      const objs = _lerObjs(outra);
      itens.forEach(i => {
        const q = objs.filter(o => o[col] === i.o.id).length;
        if (q) emUso.push(`• ${i.o.nome}: usado em ${q} linha(s) de ${outra}`);
      });
    });
    if (emUso.length) {
      return ui.alert('Não dá para excluir',
        emUso.slice(0, 12).join('\n') + '\n\nTroque esses registros antes, ou só desative (coluna ativo = FALSE).',
        ui.ButtonSet.OK);
    }
    const resp = ui.alert(`Excluir ${itens.length} item(ns) de ${nome}?`,
      itens.slice(0, 10).map(i => '• ' + i.o.nome).join('\n'), ui.ButtonSet.YES_NO);
    if (resp !== ui.Button.YES) return;
    linhas.forEach(r => aba.deleteRow(r));
    return ui.alert('Excluído.');
  }

  ui.alert('Por este menu só se excluem Bens e cadastros (Setores, Locais, Grupos, Subgrupos, Empresas, Transportadoras, Responsáveis).');
}

// Se alguém apagar a linha de um bem "na mão": manda para a Lixeira o que sobrou
function limparOrfaos() {
  const ui = SpreadsheetApp.getUi();
  const bens = _lerObjs('Bens');
  const ids = new Set(bens.map(b => b.id));
  const pastas = new Set(bens.map(b => b.pasta_drive).filter(Boolean));

  const orfFotos = _lerObjs('Fotos').filter(o => !ids.has(o.bem_id)).length;
  const orfDocs = _lerObjs('Documentos').filter(o => !ids.has(o.bem_id)).length;
  let pastasOrf = [];
  try {
    const raiz = obterOuCriarPasta(CONFIG.DRIVE_ROOT_FOLDER);
    const it = obterOuCriarPasta('Bens', raiz).getFolders();
    while (it.hasNext()) { const p = it.next(); if (!pastas.has(p.getId())) pastasOrf.push(p); }
  } catch (e) {}

  if (!orfFotos && !orfDocs && !pastasOrf.length) return ui.alert('Nada para limpar.');
  const resp = ui.alert('Limpar sobras de bens apagados?',
    `Pastas de bens sem linha na planilha: ${pastasOrf.length}\nFotos sem bem: ${orfFotos}\nDocumentos sem bem: ${orfDocs}` +
    '\n\nTudo vai para a Lixeira do Drive (recuperável por 30 dias).', ui.ButtonSet.YES_NO);
  if (resp !== ui.Button.YES) return;

  const lixo = o => [o.link_original, o.link_editada, o.link, o.link_projeto].filter(Boolean).forEach(moverParaLixeira);
  ['Fotos', 'Documentos'].forEach(nome => {
    const aba = _abaSS(nome);
    if (!aba || aba.getLastRow() <= 1) return;
    const vals = aba.getDataRange().getValues(), h = vals[0], iB = h.indexOf('bem_id');
    for (let r = vals.length - 1; r >= 1; r--) {
      if (!ids.has(vals[r][iB])) { const o = {}; h.forEach((k, j) => o[k] = vals[r][j]); lixo(o); aba.deleteRow(r + 1); }
    }
  });
  pastasOrf.forEach(p => { try { p.setTrashed(true); } catch (e) {} });
  ui.alert('Limpeza feita.');
}

// ─── MENU PERSONALIZADO ───────────────────────────────────────────────────────

// ─── ABAS VISÍVEIS (escolher, esconder, mostrar; com senha opcional) ─────────────
// A senha só protege estas opções do menu. Quem pode editar a planilha ainda consegue
// reexibir uma aba por Ver → Abas ocultas: a proteção de verdade é não dar acesso de edição.
const ABAS_PRINCIPAIS = ['Consulta', 'Por setor', 'Bens', 'Movimentacoes', 'Retiradas', 'Desincorporacoes', 'Doacoes', 'Inventarios',
  'Setores', 'Locais', 'Grupos', 'Subgrupos', 'Empresas', 'Pessoas'];

function _hashSenha(t) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'psc:' + t, Utilities.Charset.UTF_8));
}
// true = pode seguir (sem senha definida, ou senha certa)
function _pedirSenhaAbas(titulo) {
  const salva = PropertiesService.getScriptProperties().getProperty('senha_abas');
  if (!salva) return true;
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt(titulo, 'Digite a senha das abas:', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return false;
  if (_hashSenha(r.getResponseText().trim()) === salva) return true;
  ui.alert('Senha incorreta.');
  return false;
}

function menuEscolherAbas() {
  if (!_pedirSenhaAbas('🗂️ Escolher abas visíveis')) return;
  // Caixa de texto simples (a janela HTML falha com várias contas Google abertas no navegador)
  const ui = SpreadsheetApp.getUi(), ss = SpreadsheetApp.getActiveSpreadsheet();
  const salvas = JSON.parse(PropertiesService.getScriptProperties().getProperty('abas_visiveis') || 'null');
  const abas = ss.getSheets().map(a => ({ nome: a.getName(), visivel: salvas ? salvas.includes(a.getName()) : !a.isSheetHidden() }));
  const lista = abas.map((a, i) => `${i + 1}. ${a.visivel ? '✅' : '⬜'} ${a.nome}`).join('\n');
  const r = ui.prompt('🗂️ Escolher abas visíveis',
    `✅ = aparece agora   ⬜ = escondida\n\n${lista}\n\n` +
    'Digite os NÚMEROS das abas que devem APARECER, separados por vírgula (ex.: 1, 2, 3, 7).\n' +
    'Ou digite S para a sugestão (só as principais), ou T para mostrar todas.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const txt = r.getResponseText().trim().toUpperCase();
  let v;
  if (txt === 'S') v = abas.map(a => a.nome).filter(n => ABAS_PRINCIPAIS.includes(n));
  else if (txt === 'T') v = abas.map(a => a.nome);
  else {
    const nums = txt.split(/[^0-9]+/).filter(Boolean).map(Number);
    const ruins = nums.filter(n => n < 1 || n > abas.length);
    if (ruins.length) return ui.alert('Número inválido: ' + ruins.join(', ') + '. Nada mudou.');
    v = [...new Set(nums)].map(n => abas[n - 1].nome);
  }
  if (!v.length) return ui.alert('Deixe pelo menos uma aba visível. Nada mudou.');
  salvarAbasVisiveis(v);
  ui.alert('Pronto ✓', `${v.length} abas visíveis, ${abas.length - v.length} escondidas.\n` +
    'Para ver as escondidas: ⚙️ Patrimônio SC → 🗂️ Abas → Mostrar todas.', ui.ButtonSet.OK);
}

function salvarAbasVisiveis(visiveis) {
  if (!Array.isArray(visiveis) || !visiveis.length) throw new Error('Deixe pelo menos uma aba visível');
  PropertiesService.getScriptProperties().setProperty('abas_visiveis', JSON.stringify(visiveis));
  _aplicarAbasVisiveis(visiveis);
}

function _aplicarAbasVisiveis(visiveis) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const abas = ss.getSheets();
  const primeira = abas.find(a => visiveis.includes(a.getName()));
  if (!primeira) return;
  primeira.showSheet(); ss.setActiveSheet(primeira); // a aba aberta não pode ser escondida
  abas.forEach(a => { if (visiveis.includes(a.getName())) a.showSheet(); else if (!a.isSheetHidden()) a.hideSheet(); });
}

function menuMostrarTodasAbas() {
  if (!_pedirSenhaAbas('👁️ Mostrar todas as abas')) return;
  SpreadsheetApp.getActiveSpreadsheet().getSheets().forEach(a => a.showSheet());
}

function menuEsconderAbas() {
  const salvas = JSON.parse(PropertiesService.getScriptProperties().getProperty('abas_visiveis') || 'null');
  if (!salvas) return SpreadsheetApp.getUi().alert('Escolha antes quais abas ficam visíveis (🗂️ Escolher abas visíveis).');
  _aplicarAbasVisiveis(salvas);
}

function menuSenhaAbas() {
  const ui = SpreadsheetApp.getUi(), props = PropertiesService.getScriptProperties();
  if (props.getProperty('senha_abas') && !_pedirSenhaAbas('🔒 Trocar senha das abas')) return;
  const r = ui.prompt('🔒 Senha das abas', 'Nova senha (deixe vazio para tirar a senha):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const nova = r.getResponseText().trim();
  if (!nova) { props.deleteProperty('senha_abas'); return ui.alert('Senha removida.'); }
  const c = ui.prompt('🔒 Senha das abas', 'Digite a nova senha de novo:', ui.ButtonSet.OK_CANCEL);
  if (c.getSelectedButton() !== ui.Button.OK) return;
  if (c.getResponseText().trim() !== nova) return ui.alert('As senhas não conferem. Nada mudou.');
  props.setProperty('senha_abas', _hashSenha(nova));
  ui.alert('Senha definida ✓', 'Ela será pedida para escolher as abas e para mostrar todas.\n' +
    'Atenção: quem tem permissão de EDITAR a planilha ainda consegue reexibir abas por Ver → Abas ocultas. ' +
    'Para impedir de verdade, compartilhe a planilha só como leitor com quem não deve mexer.', ui.ButtonSet.OK);
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('⚙️ Patrimônio SC')
    .addItem('🔍 Buscar bem (resultados enquanto digita)', 'abrirBuscaRapida')
    .addItem('🔍 Buscar bem na barra lateral (estreita)', 'abrirBuscaLateral')
    .addSeparator()
    .addSubMenu(SpreadsheetApp.getUi().createMenu('🗂️ Abas')
      .addItem('🙈 Esconder as abas que não uso', 'menuEsconderAbas')
      .addItem('👁️ Mostrar todas as abas', 'menuMostrarTodasAbas')
      .addItem('🗂️ Escolher abas visíveis', 'menuEscolherAbas')
      .addItem('🔒 Definir ou trocar a senha', 'menuSenhaAbas'))
    .addSeparator()
    .addItem('1. Criar abas da planilha', 'criarPlanilha')
    .addItem('2. Proteger cabeçalhos', 'protegerCabecalhos')
    .addSeparator()
    .addItem('3. Analisar importação (planilha antiga)', 'analisarImportacao')
    .addSeparator()
    .addItem('🔄 Atualizar planilha (nºs 6 dígitos, nomes, FOTOS, DOCUMENTOS)', 'menuAtualizarVisao')
    .addItem('⏱️ Atualizar sozinho a cada hora', 'menuAtivarAtualizacaoAutomatica')
    .addItem('🔎 Criar abas Consulta e Por setor', 'menuCriarConsulta')
    .addItem('📊 Atualizar aba Por setor', 'menuPorSetor')
    .addSeparator()
    .addItem('💾 Fazer cópia de segurança agora', 'menuBackupAgora')
    .addItem('💾 Ligar cópia de segurança diária', 'menuBackupDiario')
    .addSeparator()
    .addItem('🗑️ Excluir linhas selecionadas', 'excluirSelecionados')
    .addItem('🧹 Limpar arquivos de bens apagados', 'limparOrfaos')
    .addItem('🧪 Teste de velocidade (numa cópia)', 'menuTesteVolume')
    .addItem('🧪 Criar bens de exemplo', 'criarDadosExemplo')
    .addItem('🧪 Apagar bens de exemplo', 'apagarDadosExemplo')
    .addItem('⚠️ Zerar dados (começar do zero)', 'zerarDados')
    .addItem('🔤 Corrigir acentos quebrados (├┤ ├º)', 'corrigirTextosQuebrados')
    .addItem('🔠 Passar textos para MAIÚSCULAS', 'menuConverterMaiusculas')
    .addSeparator()
    .addSubMenu(SpreadsheetApp.getUi().createMenu('📋 Cadastros (desativar)')
      .addItem('🚫 Desativar selecionados', 'desativarSelecionados')
      .addItem('✅ Reativar selecionados', 'reativarSelecionados')
      .addItem('🎨 Organizar desativados (caixa, fim da lista e vermelho)', 'menuPintarInativos'))
    .addToUi();
  // Ao abrir: garante a caixa de seleção e a ordem nas abas de cadastro
  const ss = SpreadsheetApp.getActive();
  Object.keys(USOS_CADASTRO).forEach(n => { try { _organizarInativos(ss.getSheetByName(n)); } catch (e) {} });
}

// ─── TESTE DE VELOCIDADE ──────────────────────────────────────────────────────
// Enche uma CÓPIA da planilha com bens falsos, mede e apaga a cópia. A planilha real não é alterada.

let _EM_TESTE = false;
function menuTesteVolume() {
  const ui = SpreadsheetApp.getUi();
  const p = ui.prompt('🧪 Teste de velocidade', 'Faz uma cópia da planilha, coloca bens falsos nela, mede os tempos e apaga a cópia. A planilha real não muda.\n' +
    'Leva alguns minutos, e nesse tempo os envios do app podem esperar: rode quando ninguém estiver usando.\n\nQuantos bens? (100 a 8000)', ui.ButtonSet.OK_CANCEL);
  if (p.getSelectedButton() !== ui.Button.OK) return;
  const n = Math.min(8000, Math.max(100, parseInt(p.getResponseText(), 10) || 3000));
  // Um teste que passou do tempo do Google é interrompido sem apagar a cópia: apaga agora
  const NOME = 'TESTE DE VELOCIDADE (pode apagar)', inicio = Date.now();
  const sobras = DriveApp.getFilesByName(NOME);
  while (sobras.hasNext()) { const f = sobras.next(); if (f.getId() !== CONFIG.SPREADSHEET_ID) f.setTrashed(true); }
  const copia = DriveApp.getFileById(CONFIG.SPREADSHEET_ID).makeCopy(NOME);
  const tempos = [];
  const medir = (nome, fn) => {
    if (Date.now() - inicio > 240000) return tempos.push(nome + ': não medido (o limite do Google é 6 minutos)');
    const t = Date.now(); _ETAPAS = [];
    fn(); SpreadsheetApp.flush();
    tempos.push(nome + ': ' + ((Date.now() - t) / 1000).toFixed(1).replace('.', ',') + ' s' + (_ETAPAS.length ? '\n     (' + _ETAPAS.join(' · ') + ')' : ''));
  };
  try {
    _EM_TESTE = true;
    _PLANILHA = SpreadsheetApp.openById(copia.getId());
    const ids = _testeEncher(n);
    medir('Sincronizar (ler tudo)', () => JSON.stringify(carregarTudo('teste')));
    medir('Conferir número repetido', () => validarNumeroPatrimonio('999998', ''));
    medir('Organizar tudo pela primeira vez', () => atualizarVisaoPlanilha());
    const aba = _abaSS('Bens'), h = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
    const ult = aba.getRange(2, h.indexOf('id') + 1, 1, 1).getValue() || ids[0];
    aba.getRange(2, h.indexOf('descricao') + 1).setValue('BEM ALTERADO NO TESTE');
    SpreadsheetApp.flush();
    medir('Organizar depois de enviar 1 bem', () => atualizarVisaoPlanilha([ult]));
  } catch (e) {
    tempos.push('Parou com erro: ' + e.message);
  } finally {
    _PLANILHA = null; _EM_TESTE = false; _ETAPAS = null;
    copia.setTrashed(true);
  }
  ui.alert('🧪 Resultado com ' + n + ' bens a mais', tempos.join('\n'), ui.ButtonSet.OK);
}

function _testeEncher(n) {
  const agora = new Date().toISOString(), doPai = (aba, campo) => _lerObjs(aba).filter(o => o.id && o[campo]);
  const locais = doPai('Locais', 'setor_id'), subs = doPai('Subgrupos', 'grupo_id');
  const bens = [], fotos = [], movs = [], link = 'https://drive.google.com/file/d/1aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/view';
  for (let i = 0; i < n; i++) {
    const id = Utilities.getUuid(), l = locais[i % (locais.length || 1)] || {}, s = subs[i % (subs.length || 1)] || {};
    bens.push({ id, patrimonio: String(900000 - i), descricao: 'BEM DE TESTE ' + i, grupo_id: s.grupo_id || '', subgrupo_id: s.id || '', setor_id: l.setor_id || '', local_id: l.id || '',
      estado_conservacao: ESTADOS_OK[0], status: 'ATIVO', marca: 'MARCA', modelo: 'MODELO', criado_em: agora, criado_por: 'teste' });
    fotos.push({ id: Utilities.getUuid(), bem_id: id, link_original: link, ordem: 0, criado_em: agora, criado_por: 'teste' });
    for (let j = 0; j < 2; j++) movs.push({ id: Utilities.getUuid(), bem_id: id, tipo: 'INCORPORACAO', detalhes: '{}', data_hora: agora, criado_em: agora, criado_por: 'teste' });
  }
  [['Bens', bens], ['Fotos', fotos], ['Movimentacoes', movs]].forEach(([nome, objs]) => {
    const aba = _abaSS(nome), h = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0], ini = aba.getLastRow() + 1;
    _garantirLinhas(aba, ini + objs.length);
    aba.getRange(ini, 1, objs.length, h.length).setValues(objs.map(o => h.map(k => o[k] !== undefined ? o[k] : '')));
  });
  SpreadsheetApp.flush();
  return bens.map(b => b.id);
}

// ─── ZERAR DADOS (só pela planilha) ───────────────────────────────────────────

const ABAS_ZERAR = ['Bens', 'Fotos', 'Documentos', 'Movimentacoes', 'Retiradas', 'RetiradaItens', 'Desincorporacoes',
  'DesincorporacaoItens', 'Doacoes', 'DoacaoItens', 'Assinaturas', 'Inventarios', 'InventarioItens', 'Componentes', 'Etiquetas'];

// Copia a planilha para Backups e só então apaga bens e movimentações. Usuarios e Config nunca são apagados.
// FilaEnviados fica: impede que um envio antigo, repetido por um celular, volte a ser gravado.
function zerarDados() {
  const ui = SpreadsheetApp.getUi();
  const p = ui.prompt('⚠️ Zerar dados',
    'Apaga TODOS os bens, fotos, documentos, retiradas, desincorporações, termos, inventários, etiquetas e o histórico.\n' +
    'Antes, uma cópia da planilha é guardada na pasta Backups.\n\n' +
    'Digite ZERAR para apagar e MANTER os cadastros (setores, locais, grupos, empresas, pessoas).\n' +
    'Digite ZERAR TUDO para apagar também os cadastros.', ui.ButtonSet.OK_CANCEL);
  if (p.getSelectedButton() !== ui.Button.OK) return;
  const txt = p.getResponseText().trim().toUpperCase();
  if (txt !== 'ZERAR' && txt !== 'ZERAR TUDO') return ui.alert('Nada foi apagado: a palavra digitada não confere.');

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const quando = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd HH-mm');
    const raiz = obterOuCriarPasta(CONFIG.DRIVE_ROOT_FOLDER);
    SpreadsheetApp.flush();
    // Se a cópia falhar, o erro interrompe aqui e nada é apagado
    const copia = DriveApp.getFileById(CONFIG.SPREADSHEET_ID)
      .makeCopy('Antes de zerar ' + quando, obterOuCriarPasta('Backups', raiz)).getName();

    const ss = _planilha();
    ABAS_ZERAR.concat(txt === 'ZERAR TUDO' ? Object.keys(USOS_CADASTRO) : []).forEach(n => {
      const aba = ss.getSheetByName(n);
      const ult = aba ? aba.getLastRow() : 0;
      if (ult < 2) return;
      if (aba.getMaxRows() === ult) aba.insertRowAfter(ult); // a planilha não deixa apagar todas as linhas
      aba.deleteRows(2, ult - 1);
    });

    // Anotações de segundo plano que apontam para o que foi apagado
    const props = PropertiesService.getScriptProperties();
    Object.keys(props.getProperties()).filter(k => /^(resp_|pend_)/.test(k)).forEach(k => props.deleteProperty(k));

    // Fotos antigas ficam guardadas em outra pasta (a cópia continua abrindo); os bens novos começam em uma limpa
    const bens = raiz.getFoldersByName('Bens');
    if (bens.hasNext()) bens.next().setName('Bens (antes de ' + quando + ')');

    SpreadsheetApp.flush();
    _registrarAcao('zerarDados', { descricao: 'Pelo menu da planilha. ' + txt }, { ok: true }, Session.getActiveUser().getEmail() || 'planilha');
    ui.alert('Dados zerados ✓', 'Cópia guardada em Backups: "' + copia + '".\n\nAgora, no app, toque em Sincronizar.', ui.ButtonSet.OK);
  } finally {
    lock.releaseLock();
  }
}

// ─── DADOS DE EXEMPLO (teste) ─────────────────────────────────────────────────
// Menu ⚙️ Patrimônio SC → 🧪 Criar bens de exemplo. Números 009901 a 009911,
// observação "EXEMPLO". Fotos do Unsplash (uso livre). Apagar: 🧪 Apagar bens de exemplo.

const EXEMPLO_MARCA = 'EXEMPLO (dado fictício para teste)';
const _UNS = id => `https://images.unsplash.com/photo-${id}?w=1280&q=80&fm=jpg&fit=max`;

function _exCadastro(nomeAba, nome, extra, email) {
  const extraK = Object.keys(extra || {});
  const achado = _lerObjs(nomeAba).find(x => !_ehInativo(x.ativo) && _normNome(x.nome) === _normNome(nome)
    && extraK.every(k => x[k] === extra[k]));
  if (achado) return achado.id;
  return salvarItem(nomeAba, { nome, ativo: true, ...(extra || {}) }, email).id;
}

function criarDadosExemplo() {
  const email = Session.getActiveUser().getEmail() || 'exemplo';
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  const feitos = [], pulados = [];
  try {
    // Setores e locais
    const S = {}, L = {};
    const estrutura = {
      'UTI Adulto': ['Leito 01', 'Leito 02', 'Posto de enfermagem'],
      'Pronto Socorro': ['Recepção', 'Triagem', 'Sala de medicação'],
      'Internação': ['Quarto 101', 'Quarto 102'],
      'Administração': ['Financeiro', 'Faturamento', 'Recursos Humanos'],
      'Farmácia': ['Farmácia central'],
    };
    Object.keys(estrutura).forEach(s => {
      S[s] = _exCadastro('Setores', s, null, email);
      estrutura[s].forEach(l => { L[s + '|' + l] = _exCadastro('Locais', l, { setor_id: S[s] }, email); });
    });
    // Grupos e subgrupos
    const G = {}, SG = {};
    const grupos = {
      'Equipamentos Hospitalares': ['Monitor Multiparâmetro', 'Bomba de Infusão', 'Cadeira de Rodas'],
      'Mobiliário Hospitalar': ['Cama Hospitalar'],
      'Móveis': ['Cadeira', 'Mesa'],
      'Informática': ['Computador', 'Impressora'],
      'Climatização': ['Ar-condicionado Split'],
      'Eletrodomésticos': ['Refrigerador'],
    };
    Object.keys(grupos).forEach(g => {
      G[g] = _exCadastro('Grupos', g, null, email);
      grupos[g].forEach(sg => { SG[sg] = _exCadastro('Subgrupos', sg, { grupo_id: G[g] }, email); });
    });
    // Pessoas (sem WhatsApp)
    _abaPessoas();
    [['Ana Paula Ribeiro', 'Diretora Administrativa'], ['Carlos Eduardo Mendes', 'Gerente Financeiro'],
     ['Juliana Ferreira', 'Enfermeira Chefe da UTI'], ['Marcos Vinícius Souza', 'Coordenador do Pronto Socorro'],
     ['Fernanda Lima', 'Supervisora de Enfermagem'], ['Roberto Almeida', 'Técnico de Informática']]
      .forEach(([nome, cargo]) => _exCadastro('Pessoas', nome, null, email) && atualizarLinhaPorId('Pessoas',
        _lerObjs('Pessoas').find(p => _normNome(p.nome) === _normNome(nome)).id, { cargo }));

    // Bens: [nº, descrição, grupo, subgrupo, setor, local, estado, marca, modelo, série, valor, foto]
    const bens = [
      ['009901', 'Monitor multiparamétrico 12"', 'Equipamentos Hospitalares', 'Monitor Multiparâmetro', 'UTI Adulto', 'Leito 01', 'BOM', 'Mindray', 'iMEC 12', 'MR12A3345', '18500', '1513224502586-d1e602410265'],
      ['009902', 'Monitor multiparamétrico de leito', 'Equipamentos Hospitalares', 'Monitor Multiparâmetro', 'UTI Adulto', 'Leito 02', 'ÓTIMO', 'Philips', 'IntelliVue MX450', 'PH450-7781', '32000', '1614101062781-09a8dfb90dce'],
      ['009903', 'Bomba de infusão volumétrica', 'Equipamentos Hospitalares', 'Bomba de Infusão', 'UTI Adulto', 'Posto de enfermagem', 'BOM', 'B. Braun', 'Infusomat Space', 'BB-55120', '9800', '1585960691786-a593e76d3847'],
      ['009904', 'Cama hospitalar elétrica 3 movimentos', 'Mobiliário Hospitalar', 'Cama Hospitalar', 'Internação', 'Quarto 101', 'REGULAR', 'Linet', 'Eleganza 1', 'LN-90231', '14500', '1710074213379-2a9c2653046a'],
      ['009905', 'Cadeira de rodas adulto', 'Equipamentos Hospitalares', 'Cadeira de Rodas', 'Pronto Socorro', 'Recepção', 'RUIM', 'Jaguaribe', 'Fit', '', '1200', '1565615833231-e8c91a38a012'],
      ['009906', 'Computador desktop com monitor 24"', 'Informática', 'Computador', 'Administração', 'Financeiro', 'BOM', 'Dell', 'OptiPlex 3000', 'DL3000-88412', '4800', '1614624533048-a9c2f9cb5a96'],
      ['009907', 'Impressora multifuncional laser', 'Informática', 'Impressora', 'Administração', 'Recursos Humanos', 'BOM', 'HP', 'LaserJet MFP M428', 'HPM428-1190', '3200', '1612815154858-60aa4c59eaa6'],
      ['009908', 'Ar-condicionado split 12.000 BTU', 'Climatização', 'Ar-condicionado Split', 'Pronto Socorro', 'Triagem', 'REGULAR', 'LG', 'Dual Inverter', 'LG12K-5521', '2900', '1718203862467-c33159fdc504'],
      ['009909', 'Cadeira de escritório giratória', 'Móveis', 'Cadeira', 'Administração', 'Faturamento', 'BOM', 'Cavaletti', 'Start', '', '650', '1579487785973-74d2ca7abdd5'],
      ['009910', 'Mesa de escritório 1,20 m', 'Móveis', 'Mesa', 'Administração', 'Faturamento', 'ÓTIMO', '', '', '', '780', '1497215728101-856f4ea42174'],
      ['009911', 'Refrigerador para medicamentos', 'Eletrodomésticos', 'Refrigerador', 'Farmácia', 'Farmácia central', 'PÉSSIMO', 'Consul', 'CRB39', 'CS39-4410', '2400', '1721613877687-c9099b698faa'],
    ];
    const abaBens = _abaSS('Bens');
    const header = abaBens.getRange(1, 1, 1, abaBens.getLastColumn()).getValues()[0];
    for (const [num, desc, g, sg, s, l, estado, marca, modelo, serie, valor, foto] of bens) {
      if (validarNumeroPatrimonio(num, null)) { pulados.push(num); continue; }
      const id = Utilities.getUuid();
      const pastaId = criarPastaBem(`${num} - ${desc}`);
      const bem = {
        id, patrimonio: num, patrimonio_alternativo: '', descricao: desc,
        grupo_id: G[g], subgrupo_id: SG[sg], setor_id: S[s], local_id: L[s + '|' + l],
        estado_conservacao: estado, status: 'ATIVO', marca, modelo, numero_serie: serie, valor,
        observacoes: EXEMPLO_MARCA, lancado_wareline: false, pasta_drive: pastaId,
        criado_em: new Date().toISOString(), criado_por: email,
      };
      abaBens.appendRow(header.map(k => bem[k] !== undefined ? _celPat(k, bem[k]) : ''));
      registrarMovimentacao({ bem_id: id, tipo: 'INCORPORACAO', detalhes: JSON.stringify({ patrimonio: num, local_id: bem.local_id }) }, email);
      try {
        const resp = UrlFetchApp.fetch(_UNS(foto), { muteHttpExceptions: true });
        if (resp.getResponseCode() === 200) {
          const pastaFotos = obterOuCriarPasta('fotos', DriveApp.getFolderById(pastaId));
          const arq = pastaFotos.createFile(resp.getBlob().setName(`${num} - foto 1.jpg`));
          arq.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
          salvarItem('Fotos', { bem_id: id, link_original: arq.getUrl(), link_editada: '', legenda: 'Foto ilustrativa (Unsplash)', ordem: 0 }, email);
        }
      } catch (e) { Logger.log('Foto ' + num + ': ' + e.message); }
      feitos.push(num);
    }
  } finally {
    lock.releaseLock();
  }
  _atualizarVisaoSeguro();
  const msg = `Bens de exemplo criados: ${feitos.join(', ') || 'nenhum'}` + (pulados.length ? `\nJá existiam (pulados): ${pulados.join(', ')}` : '');
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); }
}

function apagarDadosExemplo() {
  const bens = _lerObjs('Bens').filter(b => String(b.observacoes).startsWith('EXEMPLO (dado'));
  const ids = new Set(bens.map(b => b.id));
  if (!ids.size) { try { SpreadsheetApp.getUi().alert('Nenhum bem de exemplo encontrado.'); } catch (e) {} return; }
  const links = [];
  ['Fotos', 'Documentos', 'Movimentacoes', 'InventarioItens', 'RetiradaItens', 'DesincorporacaoItens', 'DoacaoItens']
    .forEach(n => { try { _apagarLinhasPorBem(n, ids, o => { if (o.link_original) links.push(o.link_original); if (o.link_editada) links.push(o.link_editada); if (o.link) links.push(o.link); }); } catch (e) {} });
  bens.forEach(b => _lixeiraBem(b, []));
  links.forEach(l => moverParaLixeira(l));
  _apagarLinhasPorIdSet('Bens', ids);
  _atualizarVisaoSeguro();
  try { SpreadsheetApp.getUi().alert(`${ids.size} bens de exemplo apagados (pastas na lixeira do Drive). Setores, grupos e pessoas ficam.`); } catch (e) {}
}

function _apagarLinhasPorIdSet(nomeAba, ids) {
  const aba = _abaSS(nomeAba);
  const vals = aba.getDataRange().getValues();
  const iId = vals[0].indexOf('id');
  for (let r = vals.length - 1; r >= 1; r--) if (ids.has(vals[r][iId])) aba.deleteRow(r + 1);
}

// ─── REPARO DE ACENTOS ────────────────────────────────────────────────────────
// Texto UTF-8 lido como página de código 850 (ex.: "Patrim├┤nio" → "Patrimônio").
// Só troca a célula quando a conversão dá um texto válido; texto certo não é tocado.
const _CP850 = "\u00c7\u00fc\u00e9\u00e2\u00e4\u00e0\u00e5\u00e7\u00ea\u00eb\u00e8\u00ef\u00ee\u00ec\u00c4\u00c5\u00c9\u00e6\u00c6\u00f4\u00f6\u00f2\u00fb\u00f9\u00ff\u00d6\u00dc\u00f8\u00a3\u00d8\u00d7\u0192\u00e1\u00ed\u00f3\u00fa\u00f1\u00d1\u00aa\u00ba\u00bf\u00ae\u00ac\u00bd\u00bc\u00a1\u00ab\u00bb\u2591\u2592\u2593\u2502\u2524\u00c1\u00c2\u00c0\u00a9\u2563\u2551\u2557\u255d\u00a2\u00a5\u2510\u2514\u2534\u252c\u251c\u2500\u253c\u00e3\u00c3\u255a\u2554\u2569\u2566\u2560\u2550\u256c\u00a4\u00f0\u00d0\u00ca\u00cb\u00c8\u0131\u00cd\u00ce\u00cf\u2518\u250c\u2588\u2584\u00a6\u00cc\u2580\u00d3\u00df\u00d4\u00d2\u00f5\u00d5\u00b5\u00fe\u00de\u00da\u00db\u00d9\u00fd\u00dd\u00af\u00b4\u00ad\u00b1\u2017\u00be\u00b6\u00a7\u00f7\u00b8\u00b0\u00a8\u00b7\u00b9\u00b3\u00b2\u25a0\u00a0";
function _desfazerCp850(t) {
  if (typeof t !== 'string' || !/[─-╿▀-■]/.test(t)) return null;
  const bytes = [];
  for (const ch of t) {
    const c = ch.charCodeAt(0);
    if (c < 128) { bytes.push(c); continue; }
    const i = _CP850.indexOf(ch);
    if (i < 0) return null;
    bytes.push(128 + i);
  }
  const out = Utilities.newBlob(bytes.map(b => b > 127 ? b - 256 : b)).getDataAsString('UTF-8');
  return out.includes('�') || out === t ? null : out;
}

function corrigirTextosQuebrados() {
  const ss = _planilha();
  let n = 0;
  ss.getSheets().forEach(aba => {
    if (aba.getLastRow() < 1 || aba.getLastColumn() < 1) return;
    const rg = aba.getDataRange();
    const vals = rg.getValues();
    vals.forEach((linha, r) => linha.forEach((v, c) => {
      const novo = _desfazerCp850(v);
      if (novo !== null) { aba.getRange(r + 1, c + 1).setValue(novo); n++; }
    }));
  });
  _atualizarVisaoSeguro();
  const msg = n ? `${n} células corrigidas.` : 'Nenhum texto quebrado encontrado.';
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); }
}
