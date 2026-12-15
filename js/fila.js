// patrimonio-sc — Fila de pendências (regra 3.3)

let _enviando = false;

// Adicionar operação à fila
let _ultimoEnf = null; // toque duplo no botão: o mesmo registro em menos de 2 s não entra duas vezes
async function enfileirar(action, dados, opcoesExtra = {}) {
  const chave = JSON.stringify([action, { ...dados, id: '' }, (opcoesExtra.docs || []).map(d => d.id), (opcoesExtra.fotos || []).map(f => f.nome)]);
  if (_ultimoEnf && _ultimoEnf.chave === chave && Date.now() - _ultimoEnf.em < 2000) return;
  _ultimoEnf = { chave, em: Date.now() };
  const item = await filaAdicionar({
    action,
    bem_id: dados.id || dados.bem_id || '',
    data:   dados,
    fotos:  opcoesExtra.fotos || [],
    docs:   opcoesExtra.docs  || [],
  });
  await _atualizarBadgePendencias();
  if (['RETORNO', 'RETIRADA', 'DESINCORPORACAO'].includes(action)) _filaRedesenhar();
  if (!opcoesExtra.silencioso) mostrarToast(`Salvo ✓ · aguardando envio`, 'ok');
  return item;
}

// Listas e contadores refletem a fila na hora
function _filaRedesenhar() { carregarCacheBusca().then(_atualizarContadoresTela).catch(() => {}); }

// Envio que o usuário já tinha mandado e a página recarregou no meio: continua sozinho
async function retomarEnvios() {
  const ids = (await filaListar()).filter(i => ['enviando', 'arquivos'].includes(i.estado)).map(i => i.id);
  if (ids.length && navigator.onLine) await _processarEnvio(ids);
}

// Operação pendente de algum destes bens (o termo vai direto à planilha e passaria na frente dela)
async function bemComPendencia(ids) {
  return (await filaListar()).some(i => i.action !== 'ETIQUETA' && i.action !== 'INVENTARIO_ITEM'
    && [].concat(i.data?.bens_ids || [], i.data?.bem_id || [], i.data?.id || []).some(x => ids.includes(x)));
}

// Renderizar lista de pendências
async function renderizarPendencias() {
  const lista = document.getElementById('lista-pendencias');
  if (!lista) return;

  const marcar = document.getElementById('btn-marcar-todos');
  if (marcar) marcar.innerHTML = `${ic('check')} Marcar todos`;
  const itens = await filaListar();
  if (itens.length === 0) {
    lista.innerHTML = `<div class="form-vazio pend-vazio">${ic('check')}<span>Nada aguardando envio</span></div>`;
    _esconder('btn-marcar-todos');
    _esconder('btn-enviar-selecionados');
    return;
  }

  _mostrar('btn-marcar-todos');
  _mostrar('btn-enviar-selecionados');

  // Agrupar por dia
  const porDia = {};
  for (const item of itens.sort((a, b) => a.quando.localeCompare(b.quando))) {
    const dia = diaLocal(item.quando);
    if (!porDia[dia]) porDia[dia] = [];
    porDia[dia].push(item);
  }

  const hoje = diaLocal();
  let html = '';
  for (const [dia, grupo] of Object.entries(porDia).sort().reverse()) {
    const antigo = dia < hoje;
    const titulo = (dia === hoje ? 'Hoje' : formatarData(dia)) + (antigo ? ' · ainda não enviado' : '');
    html += `<div class="pendencias-dia ${antigo ? 'pendencias-dia-antiga' : ''}">` +
      formCard(titulo, antigo ? 'alerta' : 'relogio', antigo ? 'laranja' : 'azul',
        grupo.map(itemPendenciaHTML).join(''), `${grupo.length}`) + '</div>';
  }
  lista.innerHTML = html;
  _atualizarBotaoEnviar();
}

function itemPendenciaHTML(item) {
  const [icone, cor, nomeTipo] = {
    INCORPORACAO: ['mais', 'verde', 'Incorporação'], ALTERACAO: ['lapis', 'azul', 'Alteração'],
    TRANSFERENCIA: ['transferir', 'roxo', 'Transferência'], RETIRADA: ['caminhao', 'laranja', 'Retirada'],
    RETORNO: ['desfazer', 'verde', 'Retorno'], BAIXA: ['lixeira', 'vermelho', 'Baixa'],
    DESINCORPORACAO: ['lixeira', 'vermelho', 'Desincorporação'], RASCUNHO: ['documento', 'amarelo', 'Rascunho'],
    INVENTARIO_ITEM: ['prancheta', 'azul', 'Inventário'], ANEXO: ['clipe', 'azul', 'Anexo'],
    INVENTARIO: ['prancheta', 'azul', 'Inventário'], COMPONENTE: ['etiqueta', 'azul', 'Componente'], ETIQUETA: ['etiqueta', 'azul', 'Etiqueta impressa'],
    FOTO_RETIRADA: ['camera', 'laranja', 'Fotos da retirada'],
  }[item.action] || ['documento', 'azul', item.action];
  const hora = new Date(item.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const d = item.data || {};
  const desc = [d.patrimonio, d.descricao].filter(Boolean).join(' · ') || item.id.slice(0, 8);
  const editavel = ['RASCUNHO', 'INCORPORACAO'].includes(item.action);
  const nomeAcao = item.action === 'RASCUNHO' ? 'Rascunho · toque para completar' : nomeTipo;
  const foto = (item.fotos || [])[0];
  // A caminho da planilha: aparece na lista, mas sem botões (evita tocar de novo e enviar repetido)
  if (_enviando && ['enviando', 'arquivos'].includes(item.estado)) {
    const nArq = (item.fotos || []).length + (item.docs || []).length;
    return `
  <div class="item-pendencia pend-indo" data-id="${item.id}">
    ${foto?.base64 ? `<img class="pend-foto" src="data:image/jpeg;base64,${foto.base64_editada || foto.base64}">` : `<span class="pend-ic c-${cor}">${ic(icone)}</span>`}
    <div class="item-pendencia-info">
      <div class="item-pendencia-tipo">${nomeTipo}</div>
      <div class="item-pendencia-desc">${escHTML(desc)}</div>
      <div class="item-pendencia-status pend-indo-txt">${item.estado === 'enviando' ? 'Enviando os dados…'
        : `${ic('check')} Dados na planilha${nArq ? ` · enviando ${nArq} arquivo${nArq > 1 ? 's' : ''}…` : ''}`}</div>
    </div>
  </div>`;
  }

  return `
  <div class="item-pendencia ${item.estado === 'erro' ? 'pend-com-erro' : ''}" data-id="${item.id}">
    <input type="checkbox" class="item-pendencia-check" data-id="${item.id}"
      onchange="_atualizarBotaoEnviar()" ${item.estado === 'erro' ? '' : ''}>
    ${foto?.base64 ? `<img class="pend-foto" src="data:image/jpeg;base64,${foto.base64_editada || foto.base64}" ${editavel ? `onclick="abrirItemFila('${item.id}')"` : ''}>`
      : `<span class="pend-ic c-${cor}">${ic(icone)}</span>`}
    <div class="item-pendencia-info" ${editavel ? `onclick="abrirItemFila('${item.id}')" style="cursor:pointer"` : ''}>
      <div class="item-pendencia-tipo">${nomeAcao}</div>
      <div class="item-pendencia-desc">${escHTML(desc)}</div>
      <div class="item-pendencia-hora">${ic('relogio')} ${hora}${item.estado === 'arquivos' ? ` · ${ic('ampulheta')} registro enviado, fotos ainda subindo` : ''}</div>
      ${item.estado === 'erro' ? `<div class="item-pendencia-status pend-erro">${ic('alerta')} ${escHTML(item.erro)}</div>
        <button class="pend-retentar" onclick="tentarNovamente('${item.id}')">${ic('sincronizar')} Tentar de novo</button>` : ''}
    </div>
    ${editavel ? `<span class="pend-editar" onclick="abrirItemFila('${item.id}')">${ic('lapis')}</span>` : ''}
    <button onclick="cancelarItemFila('${item.id}')" class="btn-icone pend-cancelar" title="Cancelar">${ic('fechar')}</button>
  </div>`;
}

function _atualizarBotaoEnviar() {
  const checks = document.querySelectorAll('.item-pendencia-check:checked');
  const btn = document.getElementById('btn-enviar-selecionados');
  if (btn && _enviando) { btn.disabled = true; btn.textContent = 'Enviando…'; return; }
  if (btn) {
    btn.innerHTML = `${ic('enviar')} ` + (checks.length > 0 ? `Enviar ${checks.length} selecionado${checks.length > 1 ? 's' : ''}` : 'Enviar selecionados');
    btn.disabled = checks.length === 0;
  }
}

function marcarTodos() {
  document.querySelectorAll('.item-pendencia-check').forEach(c => c.checked = true);
  _atualizarBotaoEnviar();
}

async function enviarSelecionados() {
  if (_enviando) return;
  const ids = [...document.querySelectorAll('.item-pendencia-check:checked')].map(c => c.dataset.id);
  if (ids.length === 0) return;
  await _processarEnvio(ids);
}

async function tentarNovamente(id) {
  await _processarEnvio([id]);
}

async function _processarEnvio(ids) {
  if (_enviando || !podeEnviarAgora()) return;
  _enviando = true;
  _atualizarStatusConexao('enviando');
  const btn = document.getElementById('btn-enviar-selecionados');
  if (btn) { btn.disabled = true; btn.textContent = 'Enviando…'; }

  try {
    // Setor, local, grupo... criados agora há pouco precisam chegar antes do bem
    const falta = await cadastrosProntos((await filaListar()).filter(i => ids.includes(i.id)).map(i => i.data));
    if (falta) { mostrarToast(`O cadastro "${falta}" ainda não chegou à planilha. Confira a internet e envie de novo`, 'erro'); _atualizarStatusConexao('erro'); return; }
    const todos = await filaListar();
    let itensParaEnviar = ids.map(id => todos.find(i => i.id === id)).filter(Boolean);
    itensParaEnviar.sort((a, b) => a.quando.localeCompare(b.quando));

    // Precaução: patrimônio repetido (no envio ou já cadastrado em outro bem)
    const bloqueados = await _verificarPatrimonioRepetido(itensParaEnviar);
    for (const [id, erro] of Object.entries(bloqueados)) await filaAtualizar(id, { estado: 'erro', erro });
    itensParaEnviar = itensParaEnviar.filter(i => !bloqueados[i.id]);
    const nBloq = Object.keys(bloqueados).length;

    if (itensParaEnviar.length === 0) {
      if (nBloq) { mostrarToast(`${nBloq} item(s) com patrimônio repetido — veja a lista`, 'erro'); _atualizarStatusConexao('erro'); }
      return;
    }

    mostrarToast('Enviando em segundo plano: pode continuar usando o app', 'info');

    for (const i of itensParaEnviar) await filaAtualizar(i.id, { estado: 'enviando', erro: '' });
    await renderizarPendencias();

    // Preparar payload (sem fotos/docs ainda — serão enviados por arquivo separado)
    const payload = itensParaEnviar.map(i => ({ id: i.id, action: i.action, data: i.data }));

    try {
      const res = await enviarFila(payload);
      let erros = nBloq;
      const resultados = res.resultados || [];
      const enviadosPorTipo = {};

      // A linha já nasce completa. Organizar (ordem, Por setor) trava a planilha e a foto ficava esperando:
      // com fotos ou documentos, organiza uma vez só, depois deles. A marca garante que não fique esquecido.
      const gravados = resultados.filter(r => r && r.ok).length;
      const temArquivos = itensParaEnviar.some(i => (i.fotos || []).length || (i.docs || []).length);
      if (gravados && temArquivos && _appOrganiza()) localStorage.setItem('organizar_planilha', '1');
      else if (gravados) organizarPlanilha();
      _arqProg.feitos = 0;
      _arqProg.total = itensParaEnviar.reduce((t, i) => t + (i.fotos || []).length + (i.docs || []).length, 0);
      let fechando = Promise.resolve(); // tirar da fila é um por vez

      await Promise.all(itensParaEnviar.map(async (item, n) => {
        // Casa pelo id do item da fila; se não achar, pela posição
        const resultado = resultados.find(r => r.id === item.id) || resultados[n];
        if (!resultado) { await filaAtualizar(item.id, { estado: 'pendente' }); return; }
        if (resultado.ok) {
          // Registro gravado. Agora as fotos/documentos, um por um; só sai da fila quando todos subirem.
          // (Mesmo se o servidor disser "repetido", sobe o que faltou: o servidor ignora arquivo já recebido.)
          await filaAtualizar(item.id, { estado: 'arquivos', erro: '', registro_id: resultado.registro_id || '', pasta_drive: resultado.pasta_drive || '' });
          await renderizarPendencias();
          const falta = await _enviarArquivosFila(item, resultado);
          if (falta) {
            await filaAtualizar(item.id, { estado: 'erro', erro: `Registro enviado, mas ${falta} arquivo(s) não subiram. Toque em Tentar de novo` });
            erros++;
          } else {
            // mantém na tela o resultado até a próxima sincronização
            await (fechando = fechando.then(async () => {
              await filaAtualizar(item.id, { estado: 'arquivos' });
              await cacheSalvar('bens', (await cacheLer('bens')) || []);
              await filaRemover(item.id);
            }));
            enviadosPorTipo[item.action] = (enviadosPorTipo[item.action] || 0) + 1;
          }
          await _atualizarBadgePendencias();
        } else {
          await filaAtualizar(item.id, { estado: 'erro', erro: resultado.erro });
          erros++;
          const d = item.data || {};
          if (typeof registrarNotificacao === 'function')
            registrarNotificacao(`⚠️ Não foi enviado (${_NOME_ACAO_NOT[item.action] || item.action}${d.patrimonio ? ' ' + d.patrimonio : ''}): ${resultado.erro}`, 'erro', { tela: 'pendencias' });
        }
      }));
      if (gravados && temArquivos) organizarPlanilha();

      const resumo = Object.entries(enviadosPorTipo).map(([a, n]) => `${n} ${_NOME_ACAO_NOT[a] || a}`).join(', ');
      if (resumo && typeof registrarNotificacao === 'function') registrarNotificacao(`📤 Enviado para a planilha: ${resumo}`, 'info');
      if (erros === 0) {
        mostrarToast(`${payload.length} item(s) enviado(s) com sucesso`, 'ok');
        _atualizarStatusConexao('ok');
      } else {
        mostrarToast(`${erros} item(s) com erro — veja a lista`, 'erro');
        _atualizarStatusConexao('erro');
      }
      if (typeof carregarTudo === 'function') carregarTudo().then(() => _atualizarContadoresTela()).catch(() => {});
    } catch (err) {
      mostrarToast('Erro de conexão: ' + err.message, 'erro');
      _atualizarStatusConexao('erro');
      for (const item of itensParaEnviar) {
        await filaAtualizar(item.id, { estado: 'erro', erro: err.message });
      }
    }
  } finally {
    _enviando = false;
    await renderizarPendencias();
    await _atualizarBadgePendencias();
  }
}

// Devolve { id_do_item: 'motivo' } dos itens com patrimônio repetido
async function _verificarPatrimonioRepetido(itens) {
  const bloq = {};
  let bens = [];
  try { bens = (await cacheLer('bens')) || []; } catch (e) {}
  const pat = v => String(v || '').replace(/\D/g, '').padStart(6, '0');
  const visto = {};
  for (const item of itens) {
    if (!['INCORPORACAO', 'RASCUNHO'].includes(item.action)) continue;
    const d = item.data || {};
    const meuId = d.id || item.id;
    const nums = [d.patrimonio, d.patrimonio_alternativo].filter(Boolean).map(pat);
    for (const n of nums) {
      if (visto[n] && visto[n] !== meuId) { bloq[item.id] = `Patrimônio ${n} repetido em outro item deste envio`; break; }
      const outro = bens.find(b => b.id !== meuId &&
        (pat(b.patrimonio) === n || (b.patrimonio_alternativo && pat(b.patrimonio_alternativo) === n)));
      if (outro) { bloq[item.id] = `Patrimônio ${n} já existe: ${outro.descricao || ''}`; break; }
      visto[n] = meuId;
    }
  }
  return bloq;
}

// Sobe fotos e documentos do item, um por vez. Cada um que sobe sai do item guardado no celular,
// e leva um código único (upload_id) para o servidor não gravar o mesmo arquivo duas vezes.
// Devolve quantos arquivos ficaram faltando.
const _arqProg = { feitos: 0, total: 0 };
async function _enviarArquivosFila(item, resultado) {
  const fotos = (item.fotos || []).map((f, i) => ({ ...f, _up: f._up || `${item.id}-f${i}` }));
  const docs = (item.docs || []).map((d, i) => ({ ...d, _up: d._up || `${item.id}-d${i}` }));
  if (!fotos.length && !docs.length) return 0;
  const pastaId = resultado.pasta_drive;
  if (!pastaId) return fotos.length + docs.length;
  await filaAtualizar(item.id, { fotos, docs });
  const restoF = [...fotos], restoD = [...docs];
  const progresso = () => { if (++_arqProg.feitos < _arqProg.total) mostrarToast(`Arquivos enviados: ${_arqProg.feitos} de ${_arqProg.total}…`, 'info'); };

  const enviarFoto = async foto => {
    try {
      await uploadNaVez({
        upload_id: foto._up,
        pasta_id: pastaId, nome_arquivo: foto.nome,
        tipo_mime: 'image/jpeg', base64: foto.base64,
        base64_editada: foto.base64_editada || '',
        foto_id: foto.foto_id || '', marcacoes: foto.marcacoes || '',
        bem_id: item.action === 'FOTO_RETIRADA' ? (resultado.id || item.data?.retirada_id) : (resultado.registro_id || item.bem_id),
        tipo_doc: item.action === 'DESINCORPORACAO' ? 'foto_baixa' : item.action === 'FOTO_RETIRADA' ? 'foto_retirada' : 'foto',
        legenda: foto.legenda, ordem: foto.ordem,
      });
      restoF.splice(restoF.indexOf(foto), 1);
      await filaAtualizar(item.id, { fotos: restoF });
      progresso();
    } catch (e) {
      console.warn('Erro ao enviar foto:', e);
    }
  };
  // Fotos do bem: várias juntas. Retirada e desincorporação guardam a lista numa célula só: uma por vez
  if (['DESINCORPORACAO', 'FOTO_RETIRADA'].includes(item.action)) for (const foto of fotos) await enviarFoto(foto);
  else await Promise.all(fotos.map(enviarFoto));

  for (const doc of docs) {
    try {
      await uploadNaVez({
        upload_id: doc._up,
        pasta_id: pastaId, nome_arquivo: doc.nome,
        tipo_mime: 'application/pdf', base64: doc.base64,
        bem_id: resultado.registro_id || item.bem_id, tipo_doc: item.action === 'DESINCORPORACAO' ? 'documento_baixa' : 'documento',
        subtipo: doc.tipo, paginas: doc.paginas,
        projeto_base64: doc.projeto_json ? await textoParaBase64(doc.projeto_json) : '',
        substitui: doc.substitui || '',
      });
      restoD.splice(restoD.indexOf(doc), 1);
      await filaAtualizar(item.id, { docs: restoD });
      progresso();
    } catch (e) {
      console.warn('Erro ao enviar doc:', e);
    }
  }
  return restoF.length + restoD.length;
}

async function cancelarItemFila(id) {
  const todos = await filaListar();
  const item = todos.find(i => i.id === id);
  if (!item) return;

  // Verificar itens posteriores do mesmo bem
  const posteriores = todos.filter(i =>
    i.bem_id === item.bem_id && i.id !== id &&
    i.quando > item.quando && i.estado === 'pendente'
  );

  const d = item.data || {}, nFotos = (item.fotos || []).length;
  const nome = [d.patrimonio, d.descricao].filter(Boolean).join(' · ');
  const ok = confirm(`Apagar este registro que ainda não foi enviado?${nome ? `\n\n${nome}` : ''}`
    + (nFotos ? `\n${nFotos === 1 ? '1 foto será perdida.' : `${nFotos} fotos serão perdidas.`}` : '')
    + (posteriores.length ? `\n\nTambém serão apagadas ${posteriores.length} operação(ões) posterior(es) do mesmo bem.` : ''));
  if (!ok) return;
  for (const p of posteriores) await filaRemover(p.id);

  await filaRemover(id);
  await renderizarPendencias();
  await _atualizarBadgePendencias();
}

async function _atualizarBadgePendencias() {
  const itens = await filaListar();
  const n = itens.length;
  ['badge-pendencias', 'badge-pendencias-lateral'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (n > 0) { el.textContent = n; el.classList.remove('oculto'); }
    else el.classList.add('oculto');
  });

  // Aviso de itens antigos na tela inicial
  const hoje = diaLocal();
  const antigos = itens.filter(i => diaLocal(i.quando) < hoje);
  const alertas = document.getElementById('alertas-inicio');
  if (alertas) {
    const alerta = document.getElementById('alerta-fila-antiga');
    if (antigos.length > 0) {
      if (!alerta) alertas.insertAdjacentHTML('afterbegin',
        `<div id="alerta-fila-antiga" class="alerta-banner alerta-banner-aviso" onclick="navegar('pendencias')">
          <span class="alerta-banner-ic">${ic('nuvem')}</span><span class="alerta-banner-txt">${antigos.length === 1 ? '1 item de dias anteriores' : antigos.length + ' itens de dias anteriores'} aguardando envio</span>
        </div>`);
    } else if (alerta) alerta.remove();
  }
}

// ── HELPERS ───────────────────────────────────────────────────

function _mostrar(id) { document.getElementById(id)?.classList.remove('oculto'); }
function _esconder(id) { document.getElementById(id)?.classList.add('oculto'); }

// _atualizarStatusConexao → app.js

function formatarData(iso) {
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

// Nomes curtos das ações para as notificações
const _NOME_ACAO_NOT = { INCORPORACAO: 'incorporação', ALTERACAO: 'alteração', TRANSFERENCIA: 'transferência', RETIRADA: 'retirada',
  RETORNO: 'retorno', DESINCORPORACAO: 'desincorporação', BAIXA: 'baixa', RASCUNHO: 'rascunho', INVENTARIO: 'inventário',
  INVENTARIO_ITEM: 'leitura de inventário', ANEXO: 'anexo', COMPONENTE: 'componente', ETIQUETA: 'etiqueta', FOTO_RETIRADA: 'fotos da retirada' };
