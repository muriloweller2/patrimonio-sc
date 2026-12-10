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

// O que está nas Pendências já vale na tela: o bem devolvido sai de "Retiradas" na hora,
// sem esperar o envio. (Item com erro não conta: a planilha não aceitou.)
let _filaStatus = null; // { bem_id: status }, refeito quando a fila muda
async function _comFila(bens) {
  if (!_filaStatus) {
    const m = {};
    for (const i of await filaListar()) {
      if (i.estado === 'erro') continue;
      const d = i.data || {}, ids = [].concat(d.bens_ids || [], d.bem_id || []);
      const st = { RETORNO: 'ATIVO', RETIRADA: 'FORA DO HOSPITAL', DESINCORPORACAO: 'BAIXADO' }[i.action];
      if (st) ids.forEach(id => { m[id] = st; });
    }
    _filaStatus = m;
  }
  for (const b of bens) if (_filaStatus[b.id] && b.status !== 'BAIXADO') b.status = _filaStatus[b.id];
  return bens;
}

// Apaga a cópia da planilha guardada no celular (a fila fica)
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
    Object.assign(item, campos);
    store.put(item);
    tx.oncomplete = () => { if (campos.estado) _filaStatus = null; resolve(item); };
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
