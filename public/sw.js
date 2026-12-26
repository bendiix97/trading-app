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
// Mitteilungen vom Dienst (worker/). Das iPhone verlangt, dass jede empfangene Mitteilung auch angezeigt wird.
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* dann allgemeiner Text */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Trade-Check', { body: m.body || 'Öffne die App für den aktuellen Stand.', tag: m.tag || 'info', icon: './icon-192.png', data: { coin: m.coin } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const { coin } = e.notification.data || {};
  const url = new URL(/^[a-z]+$/.test(coin || '') ? `./#signale-${coin}` : './#signale', self.registration.scope).href;
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0];
    if (!open) return self.clients.openWindow(url);
    await open.focus();
    open.postMessage({ open: url });
  })());
});
