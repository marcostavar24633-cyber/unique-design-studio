// Only build-time public assets are cached; never cache API or project data.
importScripts('./pwa-assets.js');
const urls = self.UDS_STATIC_ASSETS.map(path => new URL(path,self.registration.scope).href);
const allowed = new Set(urls);
const home = new URL('./',self.registration.scope).href;
const index = new URL('./index.html',self.registration.scope).href;
const sceneEditor = new URL('./scene-editor.html',self.registration.scope).href;
const vectorEditor = new URL('./vector.html',self.registration.scope).href;
const offline = new URL('./offline.html',self.registration.scope).href;
// CacheStorage is shared by all registrations on this origin.
const prefix = 'uds-shell-' + encodeURIComponent(self.registration.scope) + ':';
const CACHE = prefix + self.UDS_BUILD_ID;
async function removePreviousShell(key) {
  if (key === CACHE) return;
  if (key.startsWith(prefix)) return caches.delete(key);
  // A legacy cache has no scope in its name. Verify ownership by its entry URL.
  if (/^uds-shell-[a-f0-9]{24}$/.test(key) && await caches.match(index, {cacheName: key})) {
    return caches.delete(key);
  }
}
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(urls.map(url => new Request(url, {
    credentials: 'omit', redirect: 'error', cache: 'reload'
  })))));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.map(removePreviousShell))).then(() => self.clients.claim()));
});
async function readShell(key) {
  // Storage may be unavailable or evicted after installation. Don't create
  // an empty cache or let a storage error prevent an online navigation.
  try { return await caches.match(key, {cacheName: CACHE}); }
  catch { return undefined; }
}
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('Authorization') || request.headers.has('Range')) return;
  const url = new URL(request.url);
  // A fragment selects an editor view, never a different network resource.
  url.hash = '';
  if (url.origin !== self.location.origin) return;
  if (url.search && !(url.href === new URL('./studio.css?v=effects-preview-20261123', self.registration.scope).href)) return;
  const navigation = request.mode === 'navigate';
  const key = navigation && url.href === home ? index : url.origin + url.pathname;
  if (!allowed.has(key) || (navigation && url.href !== home && url.href !== index && url.href !== sceneEditor && url.href !== vectorEditor)) return;
  event.respondWith((async () => {
    // Keep HTML and its assets on the same installed build until activation.
    // Network-first HTML can mix a new document with old cached JavaScript.
    const hit = await readShell(key);
    if (hit) return hit;
    let response;
    try { response = await fetch(request); }
    catch { response = Response.error(); }
    if (response.type !== 'error' && (!navigation || response.status < 500)) return response;
    // A concurrent install can finish while the network request is pending.
    // Never serve HTML for a missing script or mask a permission error.
    return (await readShell(key)) || (navigation && await readShell(offline)) || response;
  })());
});
