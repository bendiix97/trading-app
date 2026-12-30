import { expect, test } from 'vitest';
import code from '../public/sw.js?raw';

const ROOT = 'https://app.test/trading-app/';
type Handler = (e: Record<string, unknown>) => void;
/** Startet den Dienst mit nachgebautem Netz und Speicher. net liefert den Text einer Adresse, null heißt 404. */
function start(net: (url: string) => string | null, online = true) {
  const handlers: Record<string, Handler> = {}, store = new Map<string, string>(), asked: { url: string; cache?: string }[] = [];
  const at = (r: string | { url: string }) => (typeof r === 'string' ? r : r.url);
  const get = async (r: string | { url: string }, init?: { cache?: string }) => {
    asked.push({ url: at(r), cache: init?.cache });
    if (!online) throw new TypeError('offline');
    const text = net(at(r));
    return new Response(text ?? '', { status: text === null ? 404 : 200 });
  };
  const cache = {
    addAll: async (list: string[]) => { for (const u of list) store.set(u, (await (await get(u)).text())); },
    put: async (u: string, r: Response) => { store.set(u, await r.text()); },
    keys: async () => [...store.keys()].map((url) => ({ url })),
    delete: async (r: { url: string }) => store.delete(r.url),
  };
  const caches = { open: async () => cache, match: async (r: string | { url: string }) => (store.has(at(r)) ? new Response(store.get(at(r))) : undefined) };
  new Function('self', 'caches', 'fetch', 'location', code)({ registration: { scope: ROOT }, addEventListener: (n: string, f: Handler) => { handlers[n] = f; } }, caches, get, { origin: 'https://app.test' });
  return {
    store, asked,
    offline: () => { online = false; },
    async tell(files: string[]) { let done: unknown; handlers.message!({ data: files, waitUntil: (p: unknown) => { done = p; } }); await done; },
    async open(path: string, mode = 'navigate') { let r: unknown; handlers.fetch!({ request: { url: ROOT + path, method: 'GET', mode }, respondWith: (p: unknown) => { r = p; } }); return (await r) as Response; },
  };
}
const files = (n: string) => [ROOT, `${ROOT}theme.js`, `${ROOT}assets/index-${n}.js`];
const server = (n: string) => (url: string) => (url.includes('/assets/') && !url.includes(`-${n}.`) ? null : url.startsWith(`${ROOT}?v=`) || url === ROOT ? `<script src="assets/index-${n}.js">` : url);

test('Startseite kommt frisch, an Browser- und Verteilspeicher vorbei', async () => {
  const s = start(server('neu'));
  expect(await (await s.open('')).text()).toContain('index-neu.js');
  expect(s.asked[0]!.url).toMatch(/\?v=\d+$/);
  expect(s.asked[0]!.cache).toBe('no-store');
});

test('ohne Netz: Startseite und Dateien aus dem Speicher', async () => {
  const s = start(server('a'));
  await s.tell(files('a'));
  s.offline();
  expect(await (await s.open('?v=5')).text()).toContain('index-a.js');
  expect((await s.open('assets/index-a.js', 'cors')).status).toBe(200);
});

test('eine alte Seite überschreibt den Speicher nicht mit einer Mischung', async () => {
  let now = 'a';
  const s = start((u) => server(now)(u));
  await s.tell(files('a'));
  now = 'b';
  await s.tell(files('a'));
  expect(s.store.get(ROOT)).toContain('index-a.js');
  expect((await s.open('assets/index-a.js', 'cors')).status).toBe(200); // auf dem Server schon weg
  await s.tell(files('b'));
  expect(s.store.get(ROOT)).toContain('index-b.js');
  expect([...s.store.keys()].some((u) => u.includes('index-a'))).toBe(false);
});
