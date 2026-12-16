// Only build-time public assets are cached; never cache API or project data.
importScripts('./pwa-assets.js');
const urls = self.UDS_STATIC_ASSETS.map(path => new URL(path,self.registration.scope).href);
const allowed = new Set(urls);
const home = new URL('./',self.registration.scope).href;
const index = new URL('./index.html',self.registration.scope).href;
const sceneEditor = new URL('./scene-editor.html',self.registration.scope).href;
const vectorEditor = new URL('./vector.html',self.registration.scope).href;
const offline = new URL('./offline.html',self.registration.scope).href;
const CACHE = 'uds-shell-' + self.UDS_BUILD_ID;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(urls.map(url => new Request(url, {
    credentials: 'omit', redirect: 'error', cache: 'reload'
  })))));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('uds-shell-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('Authorization') || request.headers.has('Range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.search && !(url.href === new URL('./studio.css?v=effects-preview-20261123', self.registration.scope).href)) return;
  const navigation = request.mode === 'navigate';
  const key = navigation && url.href === home ? index : url.origin + url.pathname;
  if (!allowed.has(key) || (navigation && url.href !== home && url.href !== index && url.href !== sceneEditor && url.href !== vectorEditor)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Keep HTML and its assets on the same installed build until activation.
    // Network-first HTML can mix a new document with old cached JavaScript.
    const hit = await cache.match(key);
    if (hit) return hit;
    try { return await fetch(request); }
    catch { return (await cache.match(key)) || (navigation && await cache.match(offline)) || Response.error(); }
  })());
});
