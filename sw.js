// Keeps High Yield working with no signal. Online visits always get the newest version.
const CACHE = 'high-yield-v8';
const FILES = ['./', 'index.html', 'manifest.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.add(new Request('./', { cache: 'reload' }));
    await Promise.allSettled(FILES.slice(1).map(file => cache.add(file)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('high-yield-') && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  const isPage = request.mode === 'navigate';
  const scope = new URL(self.registration.scope).pathname;
  if (isPage && ![scope, `${scope}index.html`].includes(url.pathname)) return; // some other page on the same site
  const fresh = fetch(request).then(async response => {
    if (response.ok && response.type === 'basic') {
      const cache = await caches.open(CACHE);
      await cache.put(isPage ? './' : request, response.clone());
    }
    return response;
  });
  event.waitUntil(fresh.catch(() => {}));
  event.respondWith((async () => {
    const saved = await caches.match(isPage ? './' : request, { ignoreSearch: true });
    if (!saved) return fresh;
    if (!isPage) return saved;
    // A weak signal shouldn't mean a blank screen: after 3 seconds, open the saved copy.
    const slow = new Promise(resolve => setTimeout(resolve, 3000, saved));
    return Promise.race([fresh.catch(() => saved), slow]);
  })());
});
