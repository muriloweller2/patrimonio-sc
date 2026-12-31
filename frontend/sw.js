// patrimonio-sc — Service Worker v9
const CACHE = 'patrimonio-sc-v96';
const CACHE_OCR = 'patrimonio-ocr'; // leitor de números (~7 MB): não apaga a cada versão
const BASE = '/patrimonio-sc';
const ARQUIVOS = [
  BASE + '/',
  BASE + '/index.html',
  BASE + '/css/base.css',
  BASE + '/css/tema.css',
  BASE + '/js/config.js',
  BASE + '/js/icones.js',
  BASE + '/js/ajustes.js',
  BASE + '/js/termo.js',
  BASE + '/js/assinar.js',
  BASE + '/js/db.js',
  BASE + '/js/api.js',
  BASE + '/js/auth.js',
  BASE + '/js/saida.js',
  BASE + '/js/busca.js',
  BASE + '/js/fila.js',
  BASE + '/js/rascunhos.js',
  BASE + '/js/fotos.js',
  BASE + '/js/leitor-numero.js',
  BASE + '/js/mira-placa.js',
  BASE + '/js/camera.js',
  BASE + '/js/editor.js',
  BASE + '/js/scanner.js',
  BASE + '/js/operacoes.js',
  BASE + '/js/levantamento.js',
  BASE + '/js/inventario.js',
  BASE + '/js/retirada.js',
  BASE + '/js/desincorporacao.js',
  BASE + '/js/doacao.js',
  BASE + '/js/cadastros.js',
  BASE + '/js/teclado.js',
  BASE + '/js/limpar-campo.js',
  BASE + '/js/exportar.js',
  BASE + '/js/lancamentos.js',
  BASE + '/js/relatorios.js',
  BASE + '/js/etiquetas.js',
  BASE + '/js/app.js',
  BASE + '/js/perfis.js',
  BASE + '/icons/logo-etiqueta.png',
  BASE + '/manifest.json',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      // cache: 'reload' busca direto do servidor (sem pegar cópia velha guardada pelo navegador)
      .then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== CACHE_OCR).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = e.request.url;

  // Backend e Google: sempre rede
  if (url.includes('script.google.com') || url.includes('googleapis.com') || url.includes('accounts.google.com')) {
    return;
  }

  // Navegação (abrir o app): sempre serve o index.html do cache
  // Página pública do termo (link do WhatsApp): sempre da rede
  if (url.includes('/termo.html')) return;

  if (e.request.mode === 'navigate') {
    e.respondWith(
      caches.match(BASE + '/index.html')
        .then(cached => cached || fetch(BASE + '/index.html'))
    );
    return;
  }

  // Leitor de números: guarda no aparelho para funcionar sem internet
  if (url.startsWith('https://cdn.jsdelivr.net/npm/tesseract')) {
    e.respondWith(
      caches.match(e.request).then(cached => cached || fetch(e.request).then(resp => {
        if (resp.ok || resp.type === 'opaque') {
          const copia = resp.clone();
          e.waitUntil(caches.open(CACHE_OCR).then(c => c.put(e.request, copia)));
        }
        return resp;
      }))
    );
    return;
  }

  // Demais recursos: cache primeiro, depois rede
  e.respondWith(
    caches.match(e.request).then(cached => {
      if (cached) return cached;
      return fetch(e.request).then(resp => {
        if (resp.ok && e.request.method === 'GET') {
          const copia = resp.clone(); // copiar antes de entregar
          caches.open(CACHE).then(c => c.put(e.request, copia));
        }
        return resp;
      });
    })
  );
});

// Toque na notificação ("fulano deu de acordo"): abre o app
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => x.url.includes(BASE));
    return c ? c.focus() : self.clients.openWindow(BASE + '/');
  }));
});
