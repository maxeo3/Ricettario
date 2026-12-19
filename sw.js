// Cambia la versione ogni volta che vuoi forzare la pulizia della cache.
const CACHE = 'ricettario-v5';

const APP_FILES = [
  './', './index.html', './app.js', './parse.js', './style.css', './firebase-config.js',
  './ricette.json', './manifest.json', './icon.svg', './icon-192.png', './icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function putInCache(request, response) {
  if (response && (response.ok || response.type === 'opaque')) {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copy));
  }
  return response;
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    // File dell'app: prima la rete (così gli aggiornamenti arrivano subito), cache se offline.
    e.respondWith(
      fetch(request).then((r) => putInCache(request, r))
        .catch(() => caches.match(request, { ignoreSearch: true })
          .then((c) => c || (request.mode === 'navigate' ? caches.match('./index.html') : undefined)))
    );
  } else if (url.hostname === 'www.gstatic.com' || url.hostname.startsWith('fonts.')) {
    // Librerie Firebase e font: dalla cache, così l'app si apre anche offline.
    e.respondWith(caches.match(request).then((c) => c || fetch(request).then((r) => putInCache(request, r))));
  }
  // Le chiamate a Firestore non passano dalla cache: ci pensa Firebase.
});
