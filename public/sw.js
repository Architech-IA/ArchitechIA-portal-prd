// Service worker mínimo del portal móvil: los datos siempre vienen de la red (nunca se sirve información
// vieja del portal); solo si no hay conexión al abrir una pantalla se muestra un aviso sin conexión.
const CACHE = 'portal-m-v1';
const OFFLINE = '/m-offline.html';
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(OFFLINE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
});
