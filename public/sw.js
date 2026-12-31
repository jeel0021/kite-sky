// Only the installed app uses this. It keeps what the game has already fetched, so that the solo modes also open without internet.
// Coins, the leaderboard and online play (/api) always go to the server.
const CACHE = 'kite-sky-1', MOST = 500, WEEK = 7 * 86400_000;
const PAGES = ['/', '/privacy', '/how-to-play', '/hi', '/gu'];
const file = (url) => url.origin === location.origin && /^\/(_next\/static|art|audio|models)\//.test(url.pathname);
const keep = async (key, answer) => { if (answer.status === 200) await (await caches.open(CACHE)).put(key, answer); };

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  // The page itself: the newest when there is internet, else the last one seen.
  if (request.mode === 'navigate') {
    e.respondWith(fetch(request).then((r) => { if (PAGES.includes(url.pathname)) e.waitUntil(keep(url.pathname, r.clone())); return r; })
      .catch(async () => (await caches.match(url.pathname)) ?? (await caches.match('/')) ?? Response.error()));
  } else if (file(url)) {
    e.respondWith(caches.match(url.pathname).then((had) => {
      // Code never changes under the same name. Art and sounds can, so once a week those are looked up again for next time.
      const fresh = () => fetch(request).then((r) => { e.waitUntil(keep(url.pathname, r.clone())); return r; });
      if (!had) return fresh();
      if (!url.pathname.startsWith('/_next/') && !(Date.now() - Date.parse(had.headers.get('date')) < WEEK)) e.waitUntil(fresh().catch(() => {}));
      return had;
    }));
  }
});

// The page tells what it fetched before this worker was awake.
self.addEventListener('message', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  if (!(await cache.match('/'))) await cache.add('/').catch(() => {});
  for (const path of e.data) if (file(new URL(path, location.origin)) && !(await cache.match(path))) await cache.add(path).catch(() => {});
  const all = await cache.keys(), code = all.filter((r) => new URL(r.url).pathname.startsWith('/_next/'));
  for (const old of code.slice(0, Math.max(0, all.length - MOST))) await cache.delete(old);
})()));
