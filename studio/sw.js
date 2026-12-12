// Network-first navigation; never cache API responses or project data.
const CACHE = 'uds-shell-v1';
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.add('./offline.html')));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('uds-shell-') && key !== CACHE).map(key => caches.delete(key)))));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate' || request.url !== new URL('./', self.registration.scope).href) return;
  event.respondWith(fetch(request).catch(async () => (await caches.match(new URL('./offline.html', self.registration.scope).href)) || Response.error()));
});
