// Speichert nur die App selbst. Marktdaten (andere Adressen) laufen nie über diesen Speicher.
const CACHE = 'app', ROOT = new URL('./', self.registration.scope).href;
/** Startseite frisch vom Server. Browser und GitHubs Verteilnetz merken sie sich sonst bis zu 10 Minuten, die Zahl hinten umgeht beides. */
const freshStart = async () => {
  const res = await fetch(`${ROOT}?v=${Date.now()}`, { cache: 'no-store' });
  return res.ok ? await res.text() : null;
};
const page = (html) => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
// Die App meldet ihre Dateien. Startseite und Dateien müssen zur selben Version gehören, sonst bleibt der Speicher, wie er ist.
self.addEventListener('message', (e) => e.waitUntil((async () => {
  const files = e.data.filter((u) => u !== ROOT), html = await freshStart();
  if (html === null || !files.every((f) => !f.includes('/assets/') || html.includes(f.split('/').at(-1)))) return;
  const c = await caches.open(CACHE);
  await c.addAll(files);
  await c.put(ROOT, page(html));
  for (const r of await c.keys()) if (r.url !== ROOT && !files.includes(r.url)) await c.delete(r);
})()));
async function answer(request, url) {
  const start = request.mode === 'navigate' && [ROOT, `${ROOT}index.html`].includes(url.origin + url.pathname);
  // Namen unter assets/ ändern sich mit dem Inhalt. Was gespeichert ist, stimmt also immer, auch wenn es auf dem Server schon eine neuere Version gibt.
  if (url.pathname.includes('/assets/')) return (await caches.match(request, { ignoreVary: true })) ?? fetch(request);
  try {
    if (!start) return await fetch(request, { cache: 'no-cache' });
    const html = await freshStart();
    if (html !== null) return page(html);
  } catch { /* offline: unten aus dem Speicher */ }
  return (await caches.match(start ? ROOT : request, { ignoreVary: true })) ?? Response.error();
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === 'GET' && url.origin === location.origin) e.respondWith(answer(e.request, url));
});
