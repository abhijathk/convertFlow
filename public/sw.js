/* convertFlow service worker — offline app shell + runtime asset cache.
   Strategy:
     - navigations: network-first, fall back to cached shell when offline
     - same-origin GET assets: stale-while-revalidate
     - everything else (cross-origin, non-GET): passthrough
   Bump CACHE_VERSION on every release to invalidate old caches on deploy —
   otherwise a returning visitor keeps serving a stale bundle and the app can
   fail to hydrate (dead header/buttons). Keep this in sync with package.json. */
const CACHE_VERSION = 'convertflow-v1.1.0-1';
// The home page lives at / and the workspace at /app/; both are cached for offline use.
const APP_SHELL = '/app/';
const PRECACHE = ['/', APP_SHELL];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(cache => Promise.all(PRECACHE.map(async path => {
      const response = await fetch(path);
      if (cacheable(response)) await cache.put(path, response);
    }))).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('convertflow-v') && k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

function cacheable(response) {
  return response.status === 200 && response.type === 'basic' && !response.redirected &&
    !/\b(private|no-store|no-cache)\b/i.test(response.headers.get('cache-control') || '');
}

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin ||
      req.headers.has('authorization') || req.headers.has('range') ||
      req.cache === 'no-store' || /^\/api(?:\/|$)/i.test(url.pathname)) return;

  const navigation = req.mode === 'navigate';
  const path = url.pathname;
  const versioned = /^\?v=[\w.-]{1,80}$/.test(url.search) &&
    /^\/(notepad|image-editor|word-editor)\//.test(path);
  const asset = /^\/(_astro|notepad|image-editor|word-editor|wasm|fonts|home|skins|examples|data)\//.test(path) ||
    /^\/(favicon[\w.-]*|logo\.svg|manifest\.webmanifest|apple-touch-icon\.png)$/.test(path);
  if (!navigation && (!asset || (url.search && !versioned))) return;

  const immutable = path.startsWith('/_astro/') ||
    (versioned && path.startsWith('/notepad/pkg/')) ||
    /^\/image-editor\/app\/photocraft-web-[^/]+\.part-/.test(path);
  const key = navigation ? path : req;
  const cache = caches.open(CACHE_VERSION).catch(() => null);
  const hit = cache.then(c => c?.match(key)).catch(() => undefined);
  const network = (async () => {
    if (!navigation && immutable && await hit) return null;
    return fetch(req);
  })();

  // Never store query-specific pages under a shared offline URL.
  event.waitUntil(network.then(async response => {
    if (!response || !cacheable(response) || (navigation && url.search)) return;
    const copy = response.clone();
    await (await cache)?.put(key, copy);
  }).catch(() => {}));

  event.respondWith((async () => {
    if (!navigation) {
      const cached = await hit;
      if (cached) return cached;
    }
    try {
      return await network;
    } catch (error) {
      if (navigation) {
        const c = await cache;
        const fallback = await hit || await c?.match(path.replace(/\/?$/, '/')) || await c?.match(APP_SHELL);
        if (fallback) return fallback;
      }
      throw error;
    }
  })());
});
