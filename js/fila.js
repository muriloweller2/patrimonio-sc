// patrimonio-sc — Fila de envio (regra 3.3)
// Tudo o que se salva fica guardado no celular e sobe sozinho para a planilha alguns segundos depois
// (o tempo do Desfazer). A tela Pendências só aparece quando algo não conseguiu subir.

let _enviando = false;
const ESPERA_ENVIO = 7000;
const _ACOES_INV = ['INVENTARIO', 'INVENTARIO_ITEM'];

// Adicionar operação à fila
let _ultimoEnf = null; // toque duplo no botão: o mesmo registro em menos de 2 s não entra duas vezes
async function enfileirar(action, dados, opcoesExtra = {}) {
  const chave = JSON.stringify([action, { ...dados, id: '' }, (opcoesExtra.docs || []).map(d => d.id), (opcoesExtra.fotos || []).map(f => f.nome)]);
  if (_ultimoEnf && _ultimoEnf.chave === chave && Date.now() - _ultimoEnf.em < 2000) return;
  _ultimoEnf = { chave, em: Date.now() };
  const espera = _ACOES_INV.includes(action) ? 10000 : ESPERA_ENVIO; // leituras do inventário sobem juntas
  const item = await filaAdicionar({
    action,
    bem_id: dados.id || dados.bem_id || '',
    data:   dados,
    fotos:  opcoesExtra.fotos || [],
    docs:   opcoesExtra.docs  || [],
    apos:   Date.now() + espera,
  });
  if (rascunhoGuardado(item)) { navigator.storage?.persist?.().catch(() => {}); _filaRedesenhar(); return item; } // pede ao navegador para não apagar
  await _atualizarBadgePendencias();
  if (!_ACOES_INV.includes(action)) _filaRedesenhar();
  if (!opcoesExtra.silencioso) _mostrarDesfazer(item.id);
  _autoAgendar(espera + 50);
  return item;
}

// Listas e contadores refletem a fila na hora
function _filaRedesenhar() { rascAgendar(); carregarCacheBusca().then(_atualizarContadoresTela).catch(() => {}); }

// ── ENVIO AUTOMÁTICO ──────────────────────────────────────────

let _autoTimer = null, _autoQuando = 0;
function _autoAgendar(ms) {
  const q = Date.now() + ms;
  if (_autoTimer && _autoQuando <= q && _autoQuando > Date.now()) return; // já vai olhar antes disso
  clearTimeout(_autoTimer);
  _autoQuando = q;
  _autoTimer = setTimeout(() => { _autoTimer = null; autoEnviar().catch(e => { console.warn('Envio:', e); _autoAgendar(15000); }); }, Math.max(50, ms));
}

// O que o item usa: dois itens com algo em comum sobem na ordem em que foram feitos
function _filaRefs(i) {
  const d = i.data || {};
  if (i.action === 'INVENTARIO_ITEM') return [d.inventario_id].filter(Boolean);
  return [...new Set([d.id, d.bem_id, d.retirada_id, i.bem_id, ...(d.bens_ids || [])].filter(Boolean))];
}

// Quais podem subir agora. forcar: não espera o tempo do Desfazer e tenta de novo os que deram erro
function _filaProntos(itens, forcar, pular = new Set()) {
  const agora = Date.now(), presos = new Set(), ids = [];
  let espera = Infinity;
  for (const i of itens.sort((a, b) => a.quando.localeCompare(b.quando))) {
    if (rascunhoGuardado(i)) continue;
    const refs = _filaRefs(i), hora = Math.max(i.apos || 0, i.proxima || 0);
    const parado = !!i.parado || pular.has(i.id) || (!forcar && i.estado === 'erro');
    const cedo = !forcar && hora > agora;
    if (parado || cedo || refs.some(r => presos.has(r))) {
      if (cedo && !parado) espera = Math.min(espera, hora - agora);
      if (i.action !== 'INVENTARIO_ITEM') refs.forEach(r => presos.add(r));
      continue;
    }
    if (ids.length === 20) break; // o resto vai na próxima leva
    ids.push(i.id);
  }
  return { ids, espera };
}

const _soWifiAgora = () => ajuste('so_wifi') && tipoConexao().tipo === 'movel';

async function autoEnviar() {
  if (_enviando) return; // ao terminar, olha a fila de novo
  if (!navigator.onLine || !APP_CONFIG.BACKEND_URL || !(await authLer())) { await _atualizarBadgePendencias(); return; }
  if (_soWifiAgora()) { await _atualizarBadgePendencias(); if ((await filaPendentes()).length) _autoAgendar(60000); return; }
  const { ids, espera } = _filaProntos(await filaListar(), false);
  if (ids.length) { await _processarEnvio(ids, true); return; }
  await _atualizarBadgePendencias();
  if (espera < Infinity) _autoAgendar(espera + 50);
}

// Sobe tudo agora, uma leva por vez, e só volta quando acabar. Devolve quantos ficaram na fila.
async function enviarTudo() {
  const tentados = new Set();
  for (let volta = 0; volta < 60 && navigator.onLine && !_soWifiAgora(); volta++) {
    for (let i = 0; _enviando && i < 900; i++) await new Promise(ok => setTimeout(ok, 200));
    if (_enviando) break;
    const { ids } = _filaProntos(await filaListar(), true, tentados);
    if (!ids.length) break;
    ids.forEach(id => tentados.add(id));
    await _processarEnvio(ids, true);
  }
  return (await filaPendentes()).length;
}

// Antes de um termo: o que falta destes bens precisa chegar à planilha primeiro
async function esperarPendencias(bensIds) {
  if (!(await bemComPendencia(bensIds))) return true;
  mostrarToast('Enviando antes o que falta deste bem…', 'info');
  _esconderDesfazer();
  await enviarTudo();
  if (await bemComPendencia(bensIds)) return false;
  await carregarTudo().catch(() => {});
  return true;
}

window.addEventListener('online', () => _autoAgendar(1500));
window.addEventListener('offline', () => _atualizarBadgePendencias().catch(() => {}));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') _autoAgendar(500); });

// Ao abrir o app: o que ficou para trás continua sozinho
async function retomarEnvios() {
  for (const i of await filaListar()) if (i.parado === 'editando' && _incFila?.id !== i.id) await filaAtualizar(i.id, { parado: '' });
  await autoEnviar();
}

// ── DESFAZER ──────────────────────────────────────────────────

let _desfazerTimer = null;
function _mostrarDesfazer(id) {
  let el = document.getElementById('desfazer');
  if (!el) {
    document.body.insertAdjacentHTML('beforeend', '<div id="desfazer" class="desfazer oculto" role="status"></div>');
    el = document.getElementById('desfazer');
  }
  el.innerHTML = `<span>Salvo ✓ · ${navigator.onLine ? 'enviando sozinho' : 'sobe quando a internet voltar'}</span><button onclick="desfazerEnvio('${id}')">${ic('desfazer')} Desfazer</button>`;
  el.classList.remove('oculto');
  document.body.classList.add('com-desfazer');
  clearTimeout(_desfazerTimer);
  _desfazerTimer = setTimeout(_esconderDesfazer, ESPERA_ENVIO - 300);
}
function _esconderDesfazer() {
  clearTimeout(_desfazerTimer);
  document.getElementById('desfazer')?.classList.add('oculto');
  document.body.classList.remove('com-desfazer');
}

async function desfazerEnvio(id) {
  _esconderDesfazer();
  const item = (await filaListar()).find(i => i.id === id);
  const novo = item && ['INCORPORACAO', 'RASCUNHO'].includes(item.action);
  // Cadastro: não joga fora o que foi digitado, reabre para corrigir. O resto sai da fila.
  const ok = item && await filaMudarSeParado(id, novo ? { parado: 'desfeito' } : null);
  if (!ok) { mostrarToast('Já foi para a planilha: corrija pela ficha do bem', 'info'); return; }
  if (!novo) {
    // Fotos e documentos do mesmo registro entraram logo depois dele
    const refs = _filaRefs(item);
    for (const i of await filaListar()) if (i.quando >= item.quando && _filaRefs(i).some(r => refs.includes(r))) await filaMudarSeParado(i.id, null);
  }
  await _atualizarBadgePendencias();
  _filaRedesenhar();
  if (novo) { await abrirItemFila(id); mostrarToast('Não foi enviado: corrija e salve de novo', 'info'); }
  else mostrarToast('Desfeito ✓', 'ok');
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

  const itens = await filaPendentes();
  const motivo = document.getElementById('pend-motivo');
  if (motivo) motivo.textContent = !itens.length ? '' : !navigator.onLine ? 'Sem internet. Está tudo guardado no celular e sobe sozinho quando a conexão voltar.'
    : _soWifiAgora() ? 'Em Ajustes está marcado para enviar só no Wi-Fi.'
    : _saidaAvisouLogin ? 'Sua sessão venceu. Está tudo guardado: saia e entre de novo para enviar.'
    : 'O app envia sozinho. Aqui fica só o que ainda não subiu.';
  if (itens.length === 0) {
    lista.innerHTML = `<div class="form-vazio pend-vazio">${ic('check')}<span>Tudo enviado para a planilha</span></div>`;
    _esconder('btn-enviar-selecionados');
    return;
  }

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
    ${foto?.base64 ? `<img class="pend-foto" src="data:image/jpeg;base64,${foto.base64_editada || foto.base64}" ${editavel ? `onclick="abrirItemFila('${item.id}')"` : ''}>`
      : `<span class="pend-ic c-${cor}">${ic(icone)}</span>`}
    <div class="item-pendencia-info" ${editavel ? `onclick="abrirItemFila('${item.id}')" style="cursor:pointer"` : ''}>
      <div class="item-pendencia-tipo">${nomeAcao}</div>
      <div class="item-pendencia-desc">${escHTML(desc)}</div>
      <div class="item-pendencia-hora">${ic('relogio')} ${hora}${item.estado === 'arquivos' ? ` · ${ic('ampulheta')} registro enviado, fotos ainda subindo` : ''}</div>
      ${item.parado ? '<div class="item-pendencia-status">Parado por você: toque para corrigir e salvar</div>' : ''}
      ${item.estado !== 'erro' && item.erro ? `<div class="item-pendencia-status pend-indo-txt">${escHTML(item.erro)} · tentando de novo sozinho</div>` : ''}
      ${item.estado === 'erro' ? `<div class="item-pendencia-status pend-erro">${ic('alerta')} ${escHTML(item.erro)}</div>
        <button class="pend-retentar" onclick="tentarNovamente('${item.id}')">${ic('sincronizar')} Tentar de novo</button>` : ''}
    </div>
    ${editavel ? `<span class="pend-editar" onclick="abrirItemFila('${item.id}')">${ic('lapis')}</span>` : ''}
    <button onclick="cancelarItemFila('${item.id}')" class="btn-icone pend-cancelar" title="Cancelar">${ic('fechar')}</button>
  </div>`;
}

function _atualizarBotaoEnviar() {
  const btn = document.getElementById('btn-enviar-selecionados');
  if (!btn) return;
  btn.disabled = _enviando;
  btn.innerHTML = _enviando ? 'Enviando…' : `${ic('enviar')} Enviar agora`;
}

async function enviarAgora() {
  if (_enviando || !podeEnviarAgora()) return;
  if (!navigator.onLine) { mostrarToast('Sem internet: sobe sozinho quando a conexão voltar', 'info'); return; }
  const n = await enviarTudo();
  if (!n) mostrarToast('Tudo enviado ✓', 'ok');
}

async function tentarNovamente(id) {
  if (podeEnviarAgora()) await _processarEnvio([id]);
}

// Falha passageira (internet, Google fora do ar): guarda e tenta de novo sozinho, cada vez com mais folga
async function _filaAdiar(itens, motivo, minimo = 0) {
  for (const i of itens) {
    const tent = (i.tent || 0) + 1;
    await filaAtualizar(i.id, { estado: 'pendente', erro: motivo, tent, proxima: Date.now() + Math.max(minimo, Math.min(300000, 5000 * 2 ** Math.min(tent, 6))) });
  }
}

// auto: em segundo plano, sem avisos a cada passo
async function _processarEnvio(ids, auto = false) {
  if (_enviando) return;
  _enviando = true;
  _atualizarStatusConexao('enviando');
  const btn = document.getElementById('btn-enviar-selecionados');
  if (btn) { btn.disabled = true; btn.textContent = 'Enviando…'; }

  try {
    const daVez = (await filaListar()).filter(i => ids.includes(i.id));
    // Setor, local, grupo... criados agora há pouco precisam chegar antes do bem
    const falta = await cadastrosProntos(daVez.map(i => i.data), auto ? 20000 : 60000);
    if (falta && auto) { await _filaAdiar(daVez.filter(i => i.estado !== 'erro'), `Esperando o cadastro "${falta}" chegar à planilha`); return; }
    if (falta) { mostrarToast(`O cadastro "${falta}" ainda não chegou à planilha. Confira a internet e envie de novo`, 'erro'); _atualizarStatusConexao('erro'); return; }
    const todos = await filaListar();
    let itensParaEnviar = ids.map(id => todos.find(i => i.id === id)).filter(Boolean);
    itensParaEnviar.sort((a, b) => a.quando.localeCompare(b.quando));

    // Precaução: patrimônio repetido (no envio ou já cadastrado em outro bem)
    const bloqueados = await _verificarPatrimonioRepetido(itensParaEnviar);
    for (const [id, erro] of Object.entries(bloqueados)) {
      await filaAtualizar(id, { estado: 'erro', erro });
      if (typeof registrarNotificacao === 'function') registrarNotificacao(`⚠️ Não foi enviado: ${erro}`, 'erro', { tela: 'pendencias' });
    }
    itensParaEnviar = itensParaEnviar.filter(i => !bloqueados[i.id]);
    const nBloq = Object.keys(bloqueados).length;

    if (itensParaEnviar.length === 0) {
      if (nBloq) { mostrarToast(`${nBloq} item(s) com patrimônio repetido — veja a lista`, 'erro'); _atualizarStatusConexao('erro'); }
      return;
    }

    // Só segue o que continua na fila: o Desfazer pode ter tirado algum neste instante
    const vai = [];
    for (const i of itensParaEnviar) if (i.estado === 'enviando' || i.estado === 'arquivos' || await filaMudarSeParado(i.id, { estado: 'enviando', erro: '' })) vai.push(i);
    itensParaEnviar = vai;
    if (!vai.length) return;
    const soInv = vai.every(i => _ACOES_INV.includes(i.action)); // leituras do inventário: não precisa reler tudo a cada uma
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
      else if (gravados && !soInv) organizarPlanilha();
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
            if ((item.tent || 0) < 6) await _filaAdiar([item], `Registro enviado, falta(m) ${falta} arquivo(s)`);
            else { await filaAtualizar(item.id, { estado: 'erro', erro: `Registro enviado, mas ${falta} arquivo(s) não subiram. Toque em Tentar de novo` }); erros++; }
          } else {
            // mantém na tela o resultado até a próxima sincronização
            await (fechando = fechando.then(async () => {
              await filaAtualizar(item.id, { estado: 'arquivos' });
              const bens = (await cacheLer('bens')) || [];
              bens.forEach(b => { if (b.id === item.data?.id) delete b._soFila; }); // já está na planilha
              await cacheSalvar('bens', bens.filter(b => !b._soFila));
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
      if (erros === 0) {
        if (!soInv && resumo) mostrarToast(`Na planilha ✓ ${resumo}`, 'ok');
        _atualizarStatusConexao('ok');
      } else {
        mostrarToast(`${erros === 1 ? '1 registro não foi aceito' : erros + ' registros não foram aceitos'}: veja em Pendências`, 'erro');
        _atualizarStatusConexao('erro');
      }
      if (!soInv) sincronizarDepois();
      _saidaAvisouLogin = false;
    } catch (err) {
      const sessao = /^Não aut(orizado|enticado)/.test(err.message);
      if (err.definitivo && !sessao) {
        for (const i of itensParaEnviar) await filaAtualizar(i.id, { estado: 'erro', erro: err.message });
        mostrarToast('Não foi aceito: ' + err.message, 'erro');
      } else {
        await _filaAdiar(itensParaEnviar, sessao ? 'Sessão vencida: saia e entre de novo' : err.message, sessao ? 60000 : 0);
        if (sessao && !_saidaAvisouLogin) {
          _saidaAvisouLogin = true;
          mostrarToast('Sua sessão venceu. Está tudo guardado: saia e entre de novo para enviar.', 'erro');
          registrarNotificacao('🔑 Sessão vencida: há registros guardados esperando você entrar de novo', 'aviso', { tela: 'pendencias' });
        } else if (!auto) mostrarToast('Sem conexão com a planilha: o app tenta de novo sozinho', 'erro');
      }
      _atualizarStatusConexao('erro');
    }
  } finally {
    _enviando = false;
    await renderizarPendencias();
    await _atualizarBadgePendencias();
    _autoAgendar(300); // o que entrou enquanto enviava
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
    i.quando > item.quando && !['enviando', 'arquivos'].includes(i.estado)
  );

  const d = item.data || {}, nFotos = (item.fotos || []).length;
  const nome = [d.patrimonio, d.descricao].filter(Boolean).join(' · ');
  const ok = confirm(`Apagar este registro que ainda não foi enviado?${nome ? `\n\n${nome}` : ''}`
    + (nFotos ? `\n${nFotos === 1 ? '1 foto será perdida.' : `${nFotos} fotos serão perdidas.`}` : '')
    + (posteriores.length ? `\n\nTambém serão apagadas ${posteriores.length} operação(ões) posterior(es) do mesmo bem.` : ''));
  if (!ok) return;
  if (!(await filaMudarSeParado(id, null))) { mostrarToast('Já está indo para a planilha', 'info'); return; }
  for (const p of posteriores) await filaMudarSeParado(p.id, null);
  _filaRedesenhar();
  if (_telaAtual() === 'rascunhos') await iniciarRascunhos();
  await renderizarPendencias();
  await _atualizarBadgePendencias();
}

// Só chama a atenção para o que não subiu sozinho: recusado, desfeito, sem internet ou demorando mais que o normal
let _badgeTimer = null;
async function _atualizarBadgePendencias() {
  const itens = await filaPendentes();
  const lento = i => i.estado !== 'enviando' && i.estado !== 'arquivos' && Date.now() - Math.max(new Date(i.quando).getTime(), i.apos || 0) > 90000;
  const erros = itens.filter(i => i.estado === 'erro'), desfeitos = itens.filter(i => i.parado === 'desfeito');
  const presos = !navigator.onLine ? itens : itens.filter(i => i.estado === 'erro' || i.parado === 'desfeito' || lento(i));
  const n = presos.length;
  ['badge-pendencias', 'badge-pendencias-lateral', 'mais-cont-pend'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (n > 0) { el.textContent = n; el.classList.remove('oculto'); }
    else el.classList.add('oculto');
  });
  ['menu-pendencias', 'mais-pendencias'].forEach(id => document.getElementById(id)?.classList.toggle('oculto', !itens.length));

  document.getElementById('alerta-fila-antiga')?.remove();
  rascAvisar().catch(() => {});
  if (n) {
    const um = (q, s, p) => q === 1 ? '1 registro ' + s : `${q} registros ${p}`;
    const txt = erros.length ? `${um(erros.length, 'não foi aceito', 'não foram aceitos')} pela planilha: toque para ver`
      : !navigator.onLine ? `Sem internet: ${um(n, 'guardado, sobe', 'guardados, sobem')} quando a conexão voltar`
      : _saidaAvisouLogin ? `Sessão vencida: saia e entre de novo para enviar ${um(n, '', '').trim()}`
      : desfeitos.length === n ? `${um(n, 'desfeito', 'desfeitos')}: falta corrigir e salvar`
      : `${um(n, 'ainda não subiu', 'ainda não subiram')}: o app continua tentando`;
    document.getElementById('alertas-inicio')?.insertAdjacentHTML('afterbegin',
      `<div id="alerta-fila-antiga" class="alerta-banner ${erros.length ? 'alerta-banner-erro' : 'alerta-banner-aviso'}" onclick="navegar('pendencias')">
        <span class="alerta-banner-ic">${ic('nuvem')}</span><span class="alerta-banner-txt">${txt}</span>
      </div>`);
  }
  clearTimeout(_badgeTimer);
  if (itens.length > n) _badgeTimer = setTimeout(() => _atualizarBadgePendencias().catch(() => {}), 95000);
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
