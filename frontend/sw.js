// patrimonio-sc — Service Worker
const CACHE = 'patrimonio-sc-v2';
const ARQUIVOS = [
  '/', '/index.html',
  '/css/base.css', '/css/tema.css',
  '/js/config.js', '/js/db.js', '/js/api.js',
  '/js/auth.js', '/js/busca.js', '/js/fila.js',
  '/js/fotos.js', '/js/camera.js', '/js/operacoes.js',
  '/js/levantamento.js', '/js/retirada.js', '/js/cadastros.js',
  '/js/app.js',
  '/manifest.json',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  // Requisições ao backend: sempre rede
  if (e.request.url.includes('script.google.com') || e.request.url.includes('googleapis.com')) {
    return;
  }
  e.respondWith(
    caches.match(e.request).then(cached => cached || fetch(e.request).then(resp => {
      if (resp.ok && e.request.method === 'GET') {
        const clone = resp.clone();
        caches.open(CACHE).then(c => c.put(e.request, clone));
      }
      return resp;
    }))
  );
});
