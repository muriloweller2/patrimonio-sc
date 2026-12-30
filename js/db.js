// patrimonio-sc — IndexedDB (cache local + fila de pendências)

const DB_NOME = 'patrimonio-sc';
const DB_VERSAO = 1;

let _db = null;

function abrirDB() {
  return new Promise((resolve, reject) => {
    if (_db) return resolve(_db);
    const req = indexedDB.open(DB_NOME, DB_VERSAO);

    req.onupgradeneeded = (e) => {
      const db = e.target.result;

      // Cache de dados (bens, cadastros)
      if (!db.objectStoreNames.contains('cache')) {
        const store = db.createObjectStore('cache', { keyPath: 'chave' });
      }

      // Fila de pendências (operações aguardando envio)
      if (!db.objectStoreNames.contains('fila')) {
        const fila = db.createObjectStore('fila', { keyPath: 'id' });
        fila.createIndex('por_estado', 'estado');
        fila.createIndex('por_bem', 'bem_id');
        fila.createIndex('por_data', 'quando');
      }

      // Usuário autenticado
      if (!db.objectStoreNames.contains('auth')) {
        db.createObjectStore('auth', { keyPath: 'chave' });
      }
    };

    req.onsuccess = (e) => { _db = e.target.result; resolve(_db); };
    req.onerror   = () => reject(req.error);
  });
}

// ── CACHE ────────────────────────────────────────────────────

async function cacheSalvar(chave, valor) {
  if (chave === 'bens' && valor) valor = valor.filter(b => !b._soFila); // o que só existe no celular vem da fila a cada leitura
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('cache', 'readwrite');
    tx.objectStore('cache').put({ chave, valor, em: Date.now() });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

// Várias chaves numa gravação só (bem mais rápido no celular)
async function cacheSalvarVarios(valores) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('cache', 'readwrite'), store = tx.objectStore('cache');
    for (const [chave, valor] of Object.entries(valores)) store.put({ chave, valor, em: Date.now() });
    tx.oncomplete = resolve;
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

async function cacheLer(chave) {
  const db = await abrirDB();
  const valor = await new Promise((resolve, reject) => {
    const req = db.transaction('cache').objectStore('cache').get(chave);
    req.onsuccess = () => resolve(req.result ? req.result.valor : null);
    req.onerror   = () => reject(req.error);
  });
  return chave === 'bens' && valor ? _comFila(valor) : valor;
}

// O que ainda está na fila já vale na tela: bem novo, alterado, transferido, retirado, devolvido ou baixado
// aparece na hora, sem esperar o envio. (Item com erro ou desfeito não conta.)
// Bem que só existe no celular vem com _soFila.
let _filaStatus = null; // operações que mudam bens, refeito quando a fila muda
async function _comFila(bens) {
  if (!_filaStatus) {
    _filaStatus = (await filaListar()).filter(i => i.estado !== 'erro' && i.parado !== 'desfeito' &&
      ['INCORPORACAO', 'RASCUNHO', 'ALTERACAO', 'TRANSFERENCIA', 'RETORNO', 'RETIRADA', 'DESINCORPORACAO'].includes(i.action))
      .sort((a, b) => a.quando.localeCompare(b.quando)).map(i => ({ action: i.action, quando: i.quando, data: i.data || {} }));
  }
  if (!_filaStatus.length) return bens;
  const porId = {};
  bens.forEach(b => { porId[b.id] = b; });
  for (const { action, quando, data: d } of _filaStatus) {
    if (action === 'INCORPORACAO' || action === 'RASCUNHO') {
      if (!d.id) continue;
      const status = d.status || (action === 'RASCUNHO' ? 'RASCUNHO' : 'ATIVO');
      if (!porId[d.id]) { porId[d.id] = { _soFila: true, criado_em: quando }; bens.push(porId[d.id]); }
      const b = porId[d.id];
      if (b._soFila || !b.status || b.status === 'RASCUNHO') { const { data, ...resto } = d; Object.assign(b, resto, { status }); }
      continue;
    }
    for (const id of [].concat(d.bens_ids || [], d.bem_id || [])) {
      const b = porId[id];
      if (!b || b.status === 'BAIXADO') continue;
      if (action === 'ALTERACAO') { const { bem_id, data, ...resto } = d; Object.assign(b, resto); }
      else if (action === 'TRANSFERENCIA') { b.setor_id = d.setor_destino_id || b.setor_id; b.local_id = d.local_destino_id || b.local_id; }
      else b.status = { RETORNO: 'ATIVO', RETIRADA: 'FORA DO HOSPITAL', DESINCORPORACAO: 'BAIXADO' }[action];
    }
  }
  return bens;
}

// Botão de Ajustes: apaga só a cópia da planilha (a fila e os rascunhos ficam em outra gaveta)
async function cacheLimpar() {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('cache', 'readwrite');
    tx.objectStore('cache').clear();
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

// ── FILA ─────────────────────────────────────────────────────

async function filaAdicionar(item) {
  const db = await abrirDB();
  const registro = {
    id:      item.id || crypto.randomUUID(),
    action:  item.action,
    bem_id:  item.bem_id || '',
    quando:  item.quando || new Date().toISOString(),
    estado:  'pendente',
    erro:    '',
    data:    item.data,     // objeto com os dados da operação
    fotos:   item.fotos || [],
    docs:    item.docs   || [],
    alterado: item.alterado || Date.now(), // versão, para a cópia dos rascunhos (js/rascunhos.js)
    apos:    item.apos   || 0,  // só sobe depois desta hora (tempo do Desfazer)
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction('fila', 'readwrite');
    tx.objectStore('fila').put(registro);
    tx.oncomplete = () => { _filaStatus = null; resolve(registro); };
    tx.onerror    = () => reject(tx.error);
  });
}

async function filaListar() {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction('fila').objectStore('fila')
      .index('por_data').getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror   = () => reject(req.error);
  });
}

// Rascunho do levantamento: fora da aba Bens e das buscas até Finalizar cadastro. Tem cópia no Google (js/rascunhos.js)
const rascunhoGuardado = i => i.action === 'RASCUNHO' && i.data?.status !== 'ATIVO';
// O que está para subir (sem os rascunhos)
async function filaPendentes() { return (await filaListar()).filter(i => !rascunhoGuardado(i)); }

async function filaAtualizar(id, campos) {
  const db = await abrirDB();
  return new Promise(async (resolve, reject) => {
    const tx = db.transaction('fila', 'readwrite');
    const store = tx.objectStore('fila');
    const item = await new Promise((r, e) => {
      const q = store.get(id);
      q.onsuccess = () => r(q.result);
      q.onerror   = () => e(q.error);
    });
    if (!item) return resolve(null);
    Object.assign(item, campos.data ? { alterado: Math.max(Date.now(), (item.alterado || 0) + 1) } : {}, campos);
    store.put(item);
    tx.oncomplete = () => { _filaStatus = null; resolve(item); };
    tx.onerror    = () => reject(tx.error);
  });
}

async function filaRemover(id) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('fila', 'readwrite');
    tx.objectStore('fila').delete(id);
    tx.oncomplete = () => { _filaStatus = null; resolve(); };
    tx.onerror    = () => reject(tx.error);
  });
}

// Muda ou apaga (campos = null) só se o item ainda não começou a subir. Numa operação só: não corre com o envio.
async function filaMudarSeParado(id, campos) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('fila', 'readwrite'), store = tx.objectStore('fila');
    let item = null;
    const q = store.get(id);
    q.onsuccess = () => {
      if (!q.result || ['enviando', 'arquivos'].includes(q.result.estado)) return;
      item = q.result;
      if (campos) store.put(Object.assign(item, campos)); else store.delete(id);
    };
    tx.oncomplete = () => { _filaStatus = null; resolve(item); };
    tx.onerror = () => reject(tx.error);
  });
}

// Corrigir item da fila se a incorporação ainda não foi enviada
async function filaCorrigirRascunho(bemId, novosDados) {
  const db = await abrirDB();
  const todos = await filaListar();
  const item = todos.find(i => i.bem_id === bemId && i.action === 'INCORPORACAO' && i.estado === 'pendente');
  if (item) {
    Object.assign(item.data, novosDados);
    return filaAtualizar(item.id, { data: item.data });
  }
  return null;
}

// ── AUTH ─────────────────────────────────────────────────────

async function authSalvar(usuario) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('auth', 'readwrite');
    tx.objectStore('auth').put({ chave: 'usuario', ...usuario });
    tx.oncomplete = resolve;
    tx.onerror    = () => reject(tx.error);
  });
}

async function authLer() {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction('auth').objectStore('auth').get('usuario');
    req.onsuccess = () => resolve(req.result || null);
    req.onerror   = () => reject(req.error);
  });
}

async function authLimpar() {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('auth', 'readwrite');
    tx.objectStore('auth').clear();
    tx.oncomplete = resolve;
    tx.onerror    = () => reject(tx.error);
  });
}
