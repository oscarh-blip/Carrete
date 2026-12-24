// Guarda la app completa para usarla sin conexión. Nombre propio: no toca lo que guardaron las otras versiones.
const V = 'beta02b-1';
const BASE = ['./', 'index.html', 'estilo.css', 'films.js', 'motor.js', 'app.js', 'manifest.json', 'peliculas.png', 'muestra.jpg', 'icono-180.png', 'icono-512.png', 'fonts/archivo.woff2'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(BASE))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('beta02b-') && k !== V).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
