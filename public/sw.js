/* convertFlow service worker — offline app shell + runtime asset cache.
   Strategy:
     - navigations: network-first, fall back to cached shell when offline
     - same-origin GET assets: stale-while-revalidate
     - everything else (cross-origin, non-GET): passthrough
   Bump CACHE_VERSION on every release to invalidate old caches on deploy —
   otherwise a returning visitor keeps serving a stale bundle and the app can
   fail to hydrate (dead header/buttons). Keep this in sync with package.json. */
const CACHE_VERSION = 'convertflow-v0.2.0';
const APP_SHELL = '/';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll([APP_SHELL])).then(() => self.skipWaiting()),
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
          caches.open(CACHE_VERSION).then((c) => c.put(APP_SHELL, copy));
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match(APP_SHELL))),
    );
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
