// Service worker : met TOUT le jeu en cache à la première visite pour qu'il marche hors ligne.
const CACHE = 'pouvoir-v2';

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch('./precache.json', { cache: 'no-store' });
        const { files } = await res.json();
        await cache.addAll(files.map((f) => new Request(f, { cache: 'reload' })));
      } catch (err) {
        // en dev ou sans réseau : on cachera au fil de l'eau
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.location.origin)) return;
  const url = new URL(req.url);
  const hashed = url.pathname.includes('/assets/');
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (hashed) {
        // fichiers versionnés : le cache d'abord (instantané, hors ligne)
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }
      // page et manifeste : le réseau d'abord (pour les mises à jour), le cache si pas de réseau
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 3500);
        const res = await fetch(req, { signal: ctrl.signal });
        clearTimeout(timer);
        if (res.ok) cache.put(req, res.clone());
        return res;
      } catch {
        return (await cache.match(req)) || (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
    })()
  );
});
