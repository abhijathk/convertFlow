/* convertFlow service worker — offline app shell + runtime asset cache.
   Strategy:
     - navigations: network-first, fall back to cached shell when offline
     - same-origin GET assets: stale-while-revalidate
     - everything else (cross-origin, non-GET): passthrough
   Bump CACHE_VERSION on every release to invalidate old caches on deploy —
   otherwise a returning visitor keeps serving a stale bundle and the app can
   fail to hydrate (dead header/buttons). Keep this in sync with package.json. */
const CACHE_VERSION = 'convertflow-v0.2.0-editor-load';
// The home page lives at / and the workspace at /app/; both are cached for offline use.
const APP_SHELL = '/app/';
const PRECACHE = ['/', APP_SHELL];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // don't touch CDNs / model downloads

  // Navigations: network-first so fresh HTML wins when online; cache is the
  // offline fallback.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          // Cache each page under its own path (query/hash ignored) so / and /app/ never overwrite each other.
          // Redirected responses can't be replayed for a navigation, so they aren't cached.
          if (res.ok && !res.redirected) caches.open(CACHE_VERSION).then((c) => c.put(url.pathname, copy));
          return res;
        })
        .catch(() => caches.match(url.pathname).then((hit) => hit || caches.match(url.pathname.replace(/\/?$/, '/'))).then((hit) => hit || caches.match(APP_SHELL))),
    );
    return;
  }

  // Large editor binaries are versioned with the service worker. Reuse them
  // without downloading tens of megabytes again on every subsequent launch.
  if (/^\/image-editor\/app\/photocraft-web-[^/]+\.part-/.test(url.pathname) ||
      url.pathname === '/word-editor/word-editor_bg.wasm.bin') {
    event.respondWith(caches.open(CACHE_VERSION).then(async (cache) => {
      const cached = await cache.match(req);
      if (cached) return cached;
      const response = await fetch(req);
      if (response.ok) event.waitUntil(cache.put(req, response.clone()));
      return response;
    }));
    return;
  }

  // Static assets: stale-while-revalidate.
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
