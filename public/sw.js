// Speichert nur die App selbst. Marktdaten (andere Adressen) laufen nie über diesen Speicher.
const CACHE = 'app';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll(e.data);
  for (const r of await c.keys()) if (!e.data.includes(r.url)) await c.delete(r);
})()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? new URL('./', self.registration.scope).href : e.request;
  // no-cache: immer beim Server nachfragen, sonst bleibt nach einem Update bis zu 10 Minuten die alte App stehen
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).catch(async () => (await caches.match(key, { ignoreVary: true })) ?? Response.error()));
});
