// patrimonio-sc — Doação recebida
// Um termo com um ou mais itens. Ao gerar, os bens já são incorporados (origem Doação) e o termo fica
// pronto: o doador assina com o dedo pelo link do WhatsApp e o hospital dá ciência.

const _doa = { id: '', itens: [], textos: null, editando: -1 };
const _DOA_VERSAO = '2026-12-16b';
const _doaVal = id => document.getElementById(id)?.value.trim() || '';
const _doaPor = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };

// ── FORMULÁRIO ──────────────────────────────────────────────────

function iniciarDoacao() {
  if (!_servidorTem(_DOA_VERSAO)) { mostrarToast('Para receber doações, atualize o Codigo.gs e toque em Sincronizar', 'erro'); return false; }
  _doaLiberarFotos();
  Object.assign(_doa, { id: crypto.randomUUID(), itens: [], textos: null, editando: -1 });
  navegar('doacao');
  document.getElementById('tela-doacao').innerHTML = _htmlFormDoacao();
  docsInit('doa-docs');
  _doaRenderizarItens();
  return true;
}

function _doaLiberarFotos() { _doa.itens.forEach(i => i.fotos.forEach(_liberarFoto)); }

// Setor e local, usados no destino geral (doa) e no destino só de um item (doi)
function _doaCamposLocal(px) {
  return `<div class="form-grade2">
    <div class="campo-grupo">
      <label class="campo-label">Setor *</label>
      <input type="text" id="${px}-setor" class="campo-input" placeholder="Buscar..." autocomplete="off"
        oninput="_doaPor('${px}-setor-id','');buscaCadastroGenerico('setor',this.value,'${px}-setor-lista',(id,nome)=>_doaSetor('${px}',id,nome))">
      <input type="hidden" id="${px}-setor-id">
      <div id="${px}-setor-lista" class="lista-sugestoes"></div>
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Local *</label>
      <input type="text" id="${px}-local" class="campo-input" placeholder="Buscar..." autocomplete="off"
        oninput="_doaPor('${px}-local-id','');buscaCadastroGenerico('local',this.value,'${px}-local-lista',(id,nome,item)=>_doaLocal('${px}',id,nome,item))">
      <input type="hidden" id="${px}-local-id">
      <div id="${px}-local-lista" class="lista-sugestoes"></div>
    </div>
  </div>`;
}
function _doaSetor(px, id, nome) {
  const atual = _locaisCached.find(l => l.id === _doaVal(px + '-local-id'));
  if (!atual || atual.setor_id !== id) { _doaPor(px + '-local-id', ''); _doaPor(px + '-local', ''); }
  _doaPor(px + '-setor-id', id); _doaPor(px + '-setor', nome);
  document.getElementById(px + '-setor-lista').innerHTML = '';
}
function _doaLocal(px, id, nome, item) {
  if (item?.setor_id) _doaSetor(px, item.setor_id, item._setorNome || (_setoresCached.find(s => s.id === item.setor_id) || {}).nome || '');
  _doaPor(px + '-local-id', id); _doaPor(px + '-local', nome);
  document.getElementById(px + '-local-lista').innerHTML = '';
}

function _doaMascaraDoc(inp) {
  const d = inp.value.replace(/\D/g, '').slice(0, 14);
  inp.value = d.length <= 11
    ? d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, '$1-$2')
    : d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{0,2})$/, '$1.$2.$3/$4-$5').replace(/-$/, '');
}

function _doaEmpresa(id, nome, item) {
  _doaPor('doa-empresa', nome); _doaPor('doa-empresa-id', id);
  document.getElementById('doa-empresa-lista').innerHTML = '';
  _doaPor('doa-cnpj', String(item?.cnpj || ''));
  _doaMascaraDoc(document.getElementById('doa-cnpj'));
}

function _htmlFormDoacao() {
  const hoje = diaLocal();
  return `
    ${cabForm("voltarTela('inicio')", 'Receber doação', 'Entrada com termo')}
    <button class="btn-link" style="margin-bottom:10px" onclick="iniciarListaDoacoes()">Ver doações recebidas</button>

    ${formCard('Quem doa', 'usuario', 'azul', `
    <div class="campo-grupo">
      <label class="campo-label">Empresa ou pessoa *</label>
      <input type="text" id="doa-empresa" class="campo-input" placeholder="Buscar ou adicionar..." autocomplete="off"
        oninput="_doaPor('doa-empresa-id','');buscaCadastroGenerico('empresa',this.value,'doa-empresa-lista',_doaEmpresa)">
      <input type="hidden" id="doa-empresa-id">
      <div id="doa-empresa-lista" class="lista-sugestoes"></div>
    </div>
    <div class="campo-grupo">
      <label class="campo-label">CNPJ ou CPF <span class="form-opc">sai no termo</span></label>
      <input type="text" id="doa-cnpj" class="campo-input" inputmode="numeric" placeholder="00.000.000/0000-00" oninput="_doaMascaraDoc(this)">
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Responsável pela doação * <span class="form-opc">quem assina</span></label>
      <input type="text" id="doa-resp-nome" class="campo-input" placeholder="Digite o nome para buscar" autocomplete="off"
        oninput="pessoaDigitou('doa-resp')" onfocus="pessoaBuscar('doa-resp')" onblur="pessoaCompletar('doa-resp')">
      <input type="hidden" id="doa-resp-pid">
      <div id="doa-resp-lista" class="lista-sugestoes"></div>
      <input type="text" id="doa-resp-cargo" class="campo-input" style="margin-top:6px" placeholder="Cargo (ex.: Gerente)">
      <input type="tel" id="doa-resp-tel" class="campo-input" style="margin-top:6px" placeholder="WhatsApp com DDD">
    </div>`)}

    ${formCard('Destino no hospital', 'local', 'roxo', `${_doaCamposLocal('doa')}
    <p class="form-dica">Vale para todos os itens. Dá para mudar em um item só.</p>`)}

    ${formCard('Itens doados', 'caixa', 'verde', `
    <div id="doa-itens"></div>
    <button type="button" class="btn-primario w100 btn-anexo" onclick="_doaItemForm(-1)">${ic('mais')} Adicionar item</button>`)}

    ${cardDocs('doa-docs', 'Nota fiscal, carta de doação... Ficam na pasta da doação e na ficha de cada item.')}

    ${formCard('Detalhes', 'lapis', 'azul', `
    <div class="campo-grupo">
      <label class="campo-label">Data da doação</label>
      <input type="date" id="doa-data" class="campo-input" value="${hoje}" max="${hoje}" onchange="verificarDataRetroativa(this,'btn-doa-termo')">
    </div>
    <div class="campo-grupo">
      <label class="campo-label">Observações <span class="form-opc">opcional, sai no termo</span></label>
      <textarea id="doa-obs" class="campo-input" rows="2"></textarea>
    </div>`)}

    ${formCard('Termo', 'termo', 'verde', htmlTermoPadrao('doa', '_doaEditarTextos()', 'O <b>responsável pela doação</b> assina com o dedo, pelo link do WhatsApp ou aqui no celular.'))}

    <button id="btn-doa-termo" class="btn-primario btn-incorporar w100" onclick="_doaGerarTermo()">${ic('termo')} Incorporar e gerar termo</button>
    <div style="height:20px"></div>`;
}

// ── ITENS ───────────────────────────────────────────────────────

function _doaRenderizarItens() {
  const lista = document.getElementById('doa-itens');
  if (!lista) return;
  if (!_doa.itens.length) { lista.innerHTML = '<div class="form-vazio">Nenhum item adicionado</div>'; return; }
  const bt = (icone, titulo, js) => `<button type="button" class="btn-quadrado" title="${titulo}" onclick="${js}">${ic(icone)}</button>`;
  lista.innerHTML = _doa.itens.map((it, i) => {
    const loc = it.local_id ? [it.setor_nome, it.local_nome].filter(Boolean).join(' · ') : '';
    const det = [it.grupo_nome, it.subgrupo_nome, it.estado_conservacao].filter(Boolean).join(' · ');
    return `<div class="doa-item">
      <div class="bem-mini-num">${escHTML(numOuSem(it.patrimonio))}</div>
      <div class="bem-mini-desc">${escHTML(it.descricao)}</div>
      <div class="bem-mini-desc">${escHTML(det)}${loc ? `<br>Destino: ${escHTML(loc)}` : ''}</div>
      ${it.fotos.length ? `<div class="doa-fotos">${it.fotos.map((f, j) => `<img src="${f.url_editada || f.url_local}" alt="Foto ${j + 1}" onclick="_doaApagarFoto(${i},${j})">`).join('')}</div>` : ''}
      <div class="doa-acoes">
        <button type="button" class="btn-primario btn-anexo" style="flex:1" onclick="_doaFoto(${i})">${ic('camera')} Foto</button>
        ${bt('lapis', 'Alterar', `_doaItemForm(${i})`)}${bt('mais', 'Copiar para outro item', `_doaItemForm(-1,${i})`)}${bt('lixeira', 'Tirar', `_doaRemover(${i})`)}
      </div></div>`;
  }).join('');
}

function _doaRemover(i) {
  if (!confirm(`Tirar "${_doa.itens[i].descricao}" da doação?`)) return;
  _doa.itens[i].fotos.forEach(_liberarFoto);
  _doa.itens.splice(i, 1);
  _doaRenderizarItens();
}

function _doaFoto(i) {
  abrirModal(`
    ${cabModal('Foto do item', 'camera', 'laranja', _doa.itens[i].descricao)}
    <div style="display:flex;flex-direction:column;gap:10px">
      <button class="btn-primario" onclick="fecharModal();_doaPegarFoto(${i},true)">${ic('camera')} Câmera do celular</button>
      <button class="btn-secundario" onclick="fecharModal();_doaPegarFoto(${i},false)">${ic('imagem')} Escolher da galeria</button>
    </div>`);
}
function _doaPegarFoto(i, camera) {
  const it = _doa.itens[i];
  escolherImagens(camera, async files => {
    for (const file of files) {
      try {
        const f = await _novaFoto(file);
        if (camera) await recortarFotoNova(f, it.descricao);
        it.fotos.push(f);
      } catch (e) { mostrarToast('Erro na foto: ' + e.message, 'erro'); }
    }
    _doaRenderizarItens();
  });
}
function _doaApagarFoto(i, j) {
  if (!confirm('Apagar esta foto?')) return;
  _liberarFoto(_doa.itens[i].fotos.splice(j, 1)[0]);
  _doaRenderizarItens();
}

// i = item a alterar (-1 = novo); copiaDe = item que serve de modelo (sem número nem série)
function _doaItemForm(i, copiaDe) {
  const base = i >= 0 ? _doa.itens[i] : copiaDe >= 0 ? { ..._doa.itens[copiaDe], patrimonio: '', sem_numero: false, numero_serie: '' } : {};
  _doa.editando = i;
  const campo = (id, rot, v, extra = '') => `<div class="campo-grupo"><label class="campo-label">${rot}</label>
    <input type="text" id="${id}" class="campo-input" value="${escHTML(v || '')}" ${extra}></div>`;
  const busca = (tipo, rot) => `<div class="campo-grupo"><label class="campo-label">${rot} *</label>
    <input type="text" id="doi-${tipo}" class="campo-input" placeholder="Buscar..." autocomplete="off" value="${escHTML(base[tipo + '_nome'] || '')}"
      oninput="_doaPor('doi-${tipo}-id','');buscaCadastroGenerico('${tipo}',this.value,'doi-${tipo}-lista',(id,nome,item)=>_doaClasse('${tipo}',id,nome,item))">
    <input type="hidden" id="doi-${tipo}-id" value="${escHTML(base[tipo + '_id'] || '')}">
    <div id="doi-${tipo}-lista" class="lista-sugestoes"></div></div>`;
  abrirModal(`
    ${cabModal(i >= 0 ? 'Alterar item' : 'Novo item', 'caixa', 'verde', copiaDe >= 0 ? 'Cópia: informe o número' : 'Doação')}
    <div class="campo-grupo">
      <label class="campo-label">Nº de Patrimônio *</label>
      <div class="form-campo-linha">
        <input type="text" id="doi-num" class="campo-input campo-numero" placeholder="000000" maxlength="6" inputmode="numeric" value="${escHTML(base.patrimonio || '')}"
          oninput="validarPatrimonioInput(this);_doaConferirNumero()">
        <button type="button" class="btn-quadrado form-btn-cam" title="Escanear"
          onclick="abrirCamera({modo:'plaqueta',onLeitura:n=>{_doaPor('doi-num',numPat(n));_doaConferirNumero()}})">${ic('camera')}</button>
      </div>
      <span id="doi-num-erro" class="campo-erro oculto"></span>
      <label class="filtro-check" style="margin-top:8px"><input type="checkbox" id="doi-sem" ${base.sem_numero ? 'checked' : ''}
        onchange="if(this.checked){_doaPor('doi-num','');_doaConferirNumero()}"> Sem Nº de Patrimônio</label>
    </div>
    ${campo('doi-desc', 'Descrição *', base.descricao, 'placeholder="Ex.: Bebedouro de água"')}
    <div class="form-grade2">${busca('grupo', 'Grupo')}${busca('subgrupo', 'Subgrupo')}</div>
    <div class="campo-grupo"><label class="campo-label">Estado de conservação *</label>
      <div class="botoes-estado">${['ÓTIMO', 'BOM', 'REGULAR', 'RUIM', 'PÉSSIMO'].map(e =>
        `<button type="button" class="btn-estado chip-${e} ${base.estado_conservacao === e ? 'selecionado' : ''}" onclick="selecionarEstado('${e}',this,'doi-estado')">${e}</button>`).join('')}</div>
      <input type="hidden" id="doi-estado" value="${escHTML(base.estado_conservacao || '')}"></div>
    <div class="form-grade2">${campo('doi-marca', 'Marca', base.marca)}${campo('doi-modelo', 'Modelo', base.modelo)}</div>
    <div class="form-grade2">${campo('doi-serie', 'Nº de série', base.numero_serie)}${campo('doi-valor', 'Valor (R$)', base.valor, 'inputmode="decimal"')}</div>
    <label class="filtro-check" style="margin-bottom:10px"><input type="checkbox" id="doi-outro" ${base.local_id ? 'checked' : ''}
      onchange="document.getElementById('doi-destino').style.display=this.checked?'':'none'"> Este item vai para outro local</label>
    <div id="doi-destino" style="${base.local_id ? '' : 'display:none'}">${_doaCamposLocal('doi')}</div>
    <div class="modal-botoes">
      <button class="btn-secundario" style="flex:1" onclick="fecharModal()">Cancelar</button>
      <button id="doi-ok" class="btn-primario btn-incorporar" style="flex:1" onclick="_doaItemSalvar()">${i >= 0 ? 'Salvar' : 'Adicionar'}</button>
    </div>`);
  if (base.local_id) {
    _doaPor('doi-setor', base.setor_nome); _doaPor('doi-setor-id', base.setor_id);
    _doaPor('doi-local', base.local_nome); _doaPor('doi-local-id', base.local_id);
  }
}

// Grupo e subgrupo do item: o grupo acompanha o subgrupo escolhido
function _doaClasse(tipo, id, nome, item) {
  if (tipo === 'grupo') {
    const s = _subgruposCached.find(x => x.id === _doaVal('doi-subgrupo-id'));
    if (!s || s.grupo_id !== id) { _doaPor('doi-subgrupo', ''); _doaPor('doi-subgrupo-id', ''); }
  } else if (item?.grupo_id) {
    _doaPor('doi-grupo-id', item.grupo_id);
    _doaPor('doi-grupo', item._grupoNome || (_gruposCached.find(g => g.id === item.grupo_id) || {}).nome);
  }
  _doaPor(`doi-${tipo}`, nome); _doaPor(`doi-${tipo}-id`, id);
  document.getElementById(`doi-${tipo}-lista`).innerHTML = '';
}

// Número já usado: em outro item desta doação, em outra doação ainda subindo, na fila ou na planilha
async function _doaNumeroRepetido(num, pular) {
  if (_doa.itens.some((x, j) => j !== pular && x.patrimonio === num)) return `${num} já está em outro item desta doação`;
  const subindo = (await saidaListar()).some(o => o.action === 'criarTermoDoacao' && o.termo !== _doa.id && o.dados.doacao.itens.some(x => x.patrimonio === num));
  if (subindo) return `${num} já está em outra doação que está sendo enviada`;
  const rep = await procurarPatrimonioRepetido(num);
  return rep ? `${num}: ${[rep.texto, rep.descricao].filter(Boolean).join(' · ')}` : '';
}
async function _doaConferirNumero() {
  const num = _doaVal('doi-num'), el = document.getElementById('doi-num-erro');
  if (num) document.getElementById('doi-sem').checked = false;
  const txt = /^\d{6}$/.test(num) ? await _doaNumeroRepetido(num, _doa.editando) : '';
  if (!el || _doaVal('doi-num') !== num) return;
  el.textContent = txt; el.classList.toggle('oculto', !txt);
}

async function _doaItemSalvar() {
  const erro = m => mostrarToast(m, 'erro');
  const i = _doa.editando, num = _doaVal('doi-num'), outro = document.getElementById('doi-outro').checked;
  const it = {
    patrimonio: num, sem_numero: !num && document.getElementById('doi-sem').checked, descricao: _doaVal('doi-desc').toUpperCase(),
    grupo_id: _doaVal('doi-grupo-id'), grupo_nome: _doaVal('doi-grupo'), subgrupo_id: _doaVal('doi-subgrupo-id'), subgrupo_nome: _doaVal('doi-subgrupo'),
    estado_conservacao: _doaVal('doi-estado'), marca: _doaVal('doi-marca'), modelo: _doaVal('doi-modelo'), numero_serie: _doaVal('doi-serie'), valor: _doaVal('doi-valor'),
    setor_id: outro ? _doaVal('doi-setor-id') : '', setor_nome: outro ? _doaVal('doi-setor') : '', local_id: outro ? _doaVal('doi-local-id') : '', local_nome: outro ? _doaVal('doi-local') : '',
  };
  if (!num && !it.sem_numero) return erro('Informe o número ou marque "Sem Nº de Patrimônio"');
  if (num && !/^\d{6}$/.test(num)) return erro('Patrimônio deve ter 6 dígitos');
  if (!it.descricao) return erro('Informe a descrição');
  if (!it.grupo_id) return erro('Escolha o grupo na lista');
  if (!it.subgrupo_id) return erro('Escolha o subgrupo na lista');
  if (!it.estado_conservacao) return erro('Escolha o estado de conservação');
  if (outro && (!it.setor_id || !it.local_id)) return erro('Escolha o setor e o local deste item');
  const btn = document.getElementById('doi-ok');
  if (btn.disabled) return;
  btn.disabled = true;
  const rep = num ? await _doaNumeroRepetido(num, i) : '';
  if (rep) { btn.disabled = false; return erro(rep); }
  if (i >= 0) Object.assign(_doa.itens[i], it);
  else {
    if (_doa.itens.length >= 40) { btn.disabled = false; return erro('Use até 40 itens por termo'); }
    _doa.itens.push({ id: crypto.randomUUID(), fotos: [], ...it });
  }
  fecharModal();
  _doaRenderizarItens();
}

// ── TEXTO DO TERMO (modelo do hospital; igual ao do Codigo.gs) ──

function _doaTextosPadrao() {
  const v = _doa.itens.length > 1;
  return {
    abertura: 'Pelo presente instrumento particular de DOAÇÃO, de um lado, como Outorgante Doador(a), {DOADOR}, e de outro lado, como Outorgante Receptor, IRMANDADE DA SANTA CASA DE PRESIDENTE VENCESLAU, ajustam entre si a transferência de bens móveis sob a forma de DOAÇÃO, nos seguintes termos:\n\n'
      + `O primeiro qualificado, denominado simplesmente DOADOR, declara que é legítimo possuidor ${v ? 'dos bens doados, que são estes' : 'do bem doado, que é este'}:`,
    encerramento: `O DOADOR, por sua livre e espontânea vontade, a título gratuito, sem quaisquer condições ou encargos, faz DOAÇÃO ${v ? 'dos bens móveis descritos' : 'do bem móvel descrito'} acima ao DONATÁRIO, transferindo-lhe irrevogavelmente toda posse, jus, ação e domínio que exercia sobre ${v ? 'os referidos bens' : 'o referido bem'};\n\n`
      + `O DONATÁRIO declara que aceita ${v ? 'os bens doados' : 'o bem doado'} pelo DOADOR, livre de qualquer condição, conforme estipulado no presente termo;\n\n`
      + `O DONATÁRIO declara que realizará a manutenção e conservação ${v ? 'dos equipamentos, e irá alocar onde necessitem dos bens' : 'do equipamento, e irá alocar onde necessitem do bem'}.\n\n`
      + 'E, assim, como justos e contratados, assinam o presente instrumento particular de DOAÇÃO, em duas vias de igual teor, na presença de testemunhas que assistiram a tudo.',
  };
}
function _doaEditarTextos() {
  const t = _doa.textos || _doaTextosPadrao();
  abrirModal(`
    ${cabModal('Texto do termo', 'lapis', 'verde', 'Doação')}
    <p class="form-intro" style="margin-top:0">Onde está <b>{DOADOR}</b> entram o nome e o CNPJ. A tabela dos itens fica entre os dois textos.</p>
    <div class="campo-grupo"><label class="campo-label">Antes dos itens</label>
      <textarea id="doa-txt-abertura" class="campo-input" rows="8">${escHTML(t.abertura)}</textarea></div>
    <div class="campo-grupo"><label class="campo-label">Depois dos itens</label>
      <textarea id="doa-txt-encerramento" class="campo-input" rows="10">${escHTML(t.encerramento)}</textarea></div>
    <div class="modal-botoes">
      <button class="btn-secundario" style="flex:1" onclick="_doa.textos=null;fecharModal();mostrarToast('Texto padrão','info')">Voltar ao padrão</button>
      <button class="btn-primario" style="flex:1" onclick="_doaSalvarTextos()">Usar este texto</button>
    </div>`);
}
function _doaSalvarTextos() {
  _doa.textos = { abertura: _doaVal('doa-txt-abertura'), encerramento: _doaVal('doa-txt-encerramento') };
  fecharModal();
  mostrarToast('Texto do termo alterado ✓', 'ok');
}

// ── GERAR ───────────────────────────────────────────────────────

async function _doaGerarTermo() {
  const erro = m => { mostrarToast(m, 'erro'); };
  const empresaId = _doaVal('doa-empresa-id'), empresaTxt = _doaVal('doa-empresa'), doc = _doaVal('doa-cnpj').replace(/\D/g, '');
  if (document.getElementById('doa-empresa-lista')?.dataset.salvando) return erro('Aguarde: a empresa ainda está sendo salva');
  if (!empresaId) return erro(empresaTxt ? `"${empresaTxt}": escolha na lista ou toque em Adicionar` : 'Informe quem está doando');
  if (doc && ![11, 14].includes(doc.length)) return erro('CNPJ ou CPF incompleto');
  const respNome = _doaVal('doa-resp-nome');
  if (!respNome) return erro('Informe o responsável pela doação');
  if (!_doa.itens.length) return erro('Adicione pelo menos um item');
  const setorId = _doaVal('doa-setor-id'), localId = _doaVal('doa-local-id');
  if (_doa.itens.some(i => !i.local_id) && (!setorId || !localId)) return erro('Escolha o setor e o local de destino');
  const semFoto = _doa.itens.find(i => i.sem_numero && !i.fotos.length);
  if (semFoto) return erro(`"${semFoto.descricao}" está sem número: adicione uma foto`);
  const euAssino = document.getElementById('doa-eu-assino')?.checked, euNome = _doaVal('doa-eu-nome');
  if (euAssino && !euNome) return erro('Informe o nome do responsável pelo patrimônio');
  if (!navigator.onLine) return erro('Precisa de internet para gerar o termo');
  for (let i = 0; i < _doa.itens.length; i++) {
    const rep = _doa.itens[i].patrimonio && await _doaNumeroRepetido(_doa.itens[i].patrimonio, i);
    if (rep) return erro(rep);
  }
  const ciencia = cienciaColetar('doa-ci');
  if (!ciencia.length && !confirm('Ninguém do hospital foi escolhido para dar ciência.\n\nVocê pode adicionar depois.\n\nGerar o termo mesmo assim?')) {
    document.getElementById('doa-ci')?.scrollIntoView({ block: 'center' });
    return;
  }
  const n = _doa.itens.length;
  if (!confirm(`Incorporar ${n === 1 ? 'este item' : `estes ${n} itens`} e gerar o termo de doação?`)) return;
  const btn = document.getElementById('btn-doa-termo');
  if (btn.disabled) return;
  btn.disabled = true;
  if (euAssino && euNome !== ajuste('nome')) salvarAjuste('nome', euNome);

  const id = _doa.id, doadorId = crypto.randomUUID(), patId = crypto.randomUUID(), docs = obterDocsForm();
  ciencia.forEach(p => { p.assinatura_id = crypto.randomUUID(); });
  const resp = { nome: respNome, cargo: _doaVal('doa-resp-cargo'), whatsapp: _trTelCompleto(_doaVal('doa-resp-tel')), pessoa_id: _doaVal('doa-resp-pid'), empresa_id: empresaId };
  const itens = _doa.itens.map(({ fotos, ...i }) => ({ ...i, proprio: !!i.local_id, setor_id: i.setor_id || setorId, local_id: i.local_id || localId }));
  const data = _doaVal('doa-data') || diaLocal();
  // Arquivos por último, cada um com código próprio: reenviar não repete
  const arquivos = [];
  for (const it of _doa.itens) it.fotos.forEach((f, j) => arquivos.push({
    upload_id: f.id, tipo_doc: 'foto', bem_id: it.id, pasta_id: '', nome_arquivo: f.nome, tipo_mime: 'image/jpeg', base64: f.base64,
    base64_editada: f.base64_editada || '', marcacoes: f.estado ? JSON.stringify(f.estado) : '', legenda: f.legenda || '', ordem: j,
  }));
  for (const d of docs) arquivos.push({
    upload_id: d.id, tipo_doc: 'documento_doacao', bem_id: id, nome_arquivo: d.nome, tipo_mime: 'application/pdf',
    base64: d.base64, subtipo: d.tipo, paginas: d.paginas, projeto_base64: d.projeto_json ? await textoParaBase64(d.projeto_json) : '',
  });
  try {
    await _termoCriarNaHora({
      action: 'criarTermoDoacao', id, tipo: 'DOACAO', motivo: 'Doação de ' + empresaTxt, destino: '',
      bens: itens.map(i => ({ ...i, status: 'ATIVO', aquisicao: 'DOACAO', aquisicao_empresa_id: empresaId, lancado_wareline: false, criado_em: data })),
      participantes: [
        _trParticipante(doadorId, 'doador', resp.nome, resp),
        ...ciencia.map(p => _trParticipante(p.assinatura_id, 'ciencia', p.nome, p)),
        ...(euAssino ? [_trParticipante(patId, 'patrimonio', euNome)] : []),
      ],
      dados: {
        doacao: {
          id, empresa_id: empresaId, empresa_nome: empresaTxt, cnpj: doc, responsavel_nome: resp.nome, responsavel_cargo: resp.cargo,
          responsavel_whatsapp: resp.whatsapp, responsavel_pessoa_id: resp.pessoa_id, data, observacoes: _doaVal('doa-obs'), itens,
        },
        termo: _doa.textos || {}, ciencia, doador_assinatura_id: doadorId,
        patrimonio: euAssino ? { nome: euNome, assinatura_id: patId } : null,
      },
      pessoas: [resp, ...ciencia.map(p => ({ ...p, cargo_padrao: 'Administração' })), ...(euAssino ? [{ nome: euNome, cargo_padrao: 'Patrimônio' }] : [])],
      extra: { organiza: true },
    });
    for (const a of arquivos) await saidaAdicionar('uploadArquivo', id, a, { organiza: true });
  } catch (e) {
    erro('Erro: ' + e.message);
    btn.disabled = false;
    return;
  }
  _doaLiberarFotos();
  _doa.itens = [];
  docsInit('doa-docs');
}

// A planilha não aceitou (ex.: número já usado): volta ao formulário com tudo preenchido
async function doacaoCorrigir(termoId) {
  const ops = (await saidaListar()).filter(o => o.termo === termoId);
  const op = ops.find(o => o.action === 'criarTermoDoacao');
  if (!op) { mostrarToast('Esta doação já foi registrada', 'info'); return; }
  if (!iniciarDoacao()) return;
  const d = op.dados.doacao, nome = (l, id) => (l.find(x => x.id === id) || {}).nome || '';
  _doa.id = d.id;
  _doa.textos = op.dados.termo?.abertura ? op.dados.termo : null;
  _doa.itens = d.itens.map(({ proprio, ...i }) => {
    const fotos = ops.filter(o => o.action === 'uploadArquivo' && o.dados.tipo_doc === 'foto' && o.dados.bem_id === i.id).map(o => {
      const x = o.dados, url = b => b ? URL.createObjectURL(base64ParaBlob(b, 'image/jpeg')) : '';
      return { id: x.upload_id, nome: x.nome_arquivo, base64: x.base64, base64_editada: x.base64_editada, url_local: url(x.base64), url_editada: url(x.base64_editada),
        estado: x.marcacoes ? JSON.parse(x.marcacoes) : null, legenda: x.legenda, ordem: x.ordem };
    });
    return { ...i, ...(proprio ? {} : { setor_id: '', local_id: '' }), fotos };
  });
  const geral = d.itens.find(i => !i.proprio);
  if (geral) {
    _doaPor('doa-setor-id', geral.setor_id); _doaPor('doa-setor', nome(_setoresCached, geral.setor_id));
    _doaPor('doa-local-id', geral.local_id); _doaPor('doa-local', nome(_locaisCached, geral.local_id));
  }
  for (const [k, v] of Object.entries({ 'doa-empresa': d.empresa_nome, 'doa-empresa-id': d.empresa_id, 'doa-cnpj': d.cnpj, 'doa-resp-nome': d.responsavel_nome,
    'doa-resp-cargo': d.responsavel_cargo, 'doa-resp-tel': _trTelVisivel(d.responsavel_whatsapp), 'doa-resp-pid': d.responsavel_pessoa_id, 'doa-data': d.data, 'doa-obs': d.observacoes })) _doaPor(k, v);
  _doaMascaraDoc(document.getElementById('doa-cnpj'));
  (op.dados.ciencia || []).forEach(p => cienciaAdd('doa-ci', p, false));
  for (const o of ops.filter(x => x.action === 'uploadArquivo' && x.dados.tipo_doc === 'documento_doacao')) {
    const x = o.dados;
    _docsForm.push({ id: x.upload_id, nome: x.nome_arquivo, base64: x.base64, tipo: x.subtipo, paginas: x.paginas, projeto: null,
      url_local: URL.createObjectURL(base64ParaBlob(x.base64, 'application/pdf')) });
  }
  _renderDocs();
  _doaRenderizarItens();
  // só agora sai da caixa de saída: está tudo de volta na tela
  for (const o of ops) await _saidaRemover(o.id);
  await cacheSalvar('termo:' + termoId, null);
  const ids = new Set(d.itens.map(i => i.id));
  await cacheSalvar('bens', ((await cacheLer('bens')) || []).filter(b => !ids.has(b.id)));
  carregarCacheBusca().then(_atualizarContadoresTela).catch(() => {});
  mostrarToast('Corrija e gere o termo de novo', 'info');
}

// ── LISTA ───────────────────────────────────────────────────────

async function iniciarListaDoacoes() {
  navegar('doacao');
  const doas = ((await cacheLer('doacoes')) || []).slice().sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)));
  const itens = (await cacheLer('doacaoItens')) || [], porId = {};
  ((await cacheLer('bens')) || []).forEach(b => { porId[b.id] = b; });
  const subindo = (await saidaListar()).filter(o => o.action === 'criarTermoDoacao' && !doas.some(d => d.id === o.termo));
  const chip = st => st === 'COMPLETO' ? `<span class="tr-ok">${ic('check')} termo completo</span>`
    : st.startsWith('RECUSADO') ? `<span class="tr-nao">${ic('erro')} alguém não concordou</span>`
    : `<span class="tr-pend">${ic('ampulheta')} ${escHTML(st.replace('AGUARDANDO', 'aguardando') || 'sem termo')}</span>`;
  const dia = v => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
  const cartao = (id, titulo, data, empresa, bens, st) => `<div class="doa-item" role="button" onclick="abrirTermo('${escHTML(id)}')">
    <div><b>${escHTML(titulo)}</b> <span class="texto-suave">${dia(data)}</span></div>
    <div>${escHTML(empresa || '')}</div>
    <div class="bem-mini-desc">${escHTML(bens.map(b => `${numOuSem(b.patrimonio)} ${b.descricao || ''}`).join(' · '))}</div>
    <div style="margin-top:6px;font-size:calc(13px * var(--ft, 1))">${st}</div></div>`;
  document.getElementById('tela-doacao').innerHTML = `
    ${cabForm("voltarTela('inicio')", 'Doações recebidas', `${doas.length + subindo.length} no total`)}
    <button class="btn-primario w100 btn-anexo" style="margin-bottom:14px" onclick="iniciarDoacao()">${ic('mais')} Receber doação</button>
    ${subindo.map(o => cartao(o.termo, 'Nova', o.dados.doacao.data, o.dados.doacao.empresa_nome, o.dados.doacao.itens,
      o.erro ? `<span class="tr-nao">${ic('alerta')} não foi aceita: toque para corrigir</span>` : `<span class="tr-pend">${ic('nuvem')} enviando para a planilha</span>`)).join('')}
    ${doas.map(d => cartao(d.id, d.codigo, d.data || d.criado_em, d.empresa_nome, itens.filter(i => i.doacao_id === d.id).map(i => porId[i.bem_id]).filter(Boolean), chip(String(d.termo_status || '')))).join('')}
    ${!doas.length && !subindo.length ? '<p class="texto-suave texto-centro" style="padding:40px">Nenhuma doação ainda</p>' : ''}`;
}
