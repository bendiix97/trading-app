// Kleiner Dienst bei Cloudflare: prüft alle 5 Minuten die Setups und schickt Mitteilungen. Handelt nie.
import { parseCalendar, trafficLight } from '../src/calendar';
import { pairOf, type Coin, type Currency } from '../src/coins';
import { closedBars, HOUR, type Bar } from '../src/signals';
import { parsers } from '../src/sources';
import { makeKeys, send, type Keys } from './push';
import { readWish, review, type Device, type Market, type Note } from './rules';

const ORIGIN = 'https://bendiix97.github.io', APP = `${ORIGIN}/trading-app/`;
const MAX_DEVICES = 200;
const BATCH = 25; // Cloudflare erlaubt gratis 50 Abrufe je Lauf
const OLD = 30 * 60_000; // eine Mitteilung, die später käme, hilft nicht mehr

interface Storage {
  get<T>(key: string): Promise<T | undefined>; put(key: string, value: unknown): Promise<void>; delete(key: string): Promise<boolean>;
  list<T>(o: { prefix: string; limit?: number }): Promise<Map<string, T>>; getAlarm(): Promise<number | null>; setAlarm(at: number): Promise<void>;
}
interface Env { WATCH: { idFromName(name: string): unknown; get(id: unknown): { fetch(url: string | Request, init?: RequestInit): Promise<Response> } } }
interface Waiting { device: string; note: Note; at: number; tries: number }

const headers = { 'access-control-allow-origin': ORIGIN, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST', 'cache-control': 'no-store', vary: 'origin' };
const answer = (data: object, status = 200) => Response.json(data, { status, headers });
const idOf = async (endpoint: string) => `d:${[...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)))].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
async function json(url: string): Promise<unknown> {
  const r = await fetch(url, { headers: { 'user-agent': 'trade-check' }, signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`Status ${r.status}`);
  return r.json();
}

/** Hält Geräte und Zustand. Es gibt genau eine Instanz. */
export class Watch {
  private running = false;
  constructor(private state: { storage: Storage }) {}

  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname, store = this.state.storage;
    if (path === '/pruefen') { await this.check(); return answer({}); }
    if (path === '/stand') return answer({ checked: (await store.get<number>('checked')) ?? null });
    if (path === '/schluessel') return answer({ key: (await this.keys()).publicKey });
    let body: { endpoint?: unknown } | null;
    try { body = JSON.parse(await request.text()); } catch { return answer({ error: 'Unlesbar' }, 400); }
    if (path === '/geraet') {
      const wish = readWish(body);
      if (!wish) return answer({ error: 'Unvollständig' }, 400);
      const id = await idOf(wish.subscription.endpoint), old = await store.get<Device>(id);
      if (!old && (await store.list({ prefix: 'd:' })).size >= MAX_DEVICES) return answer({ error: 'Voll' }, 503);
      const same = old?.currency === wish.currency;
      await store.put(id, { ...wish, ready: same ? old.ready : {}, sent: old?.sent ?? {}, tested: old?.tested ?? 0 } satisfies Device);
      return answer({ checked: (await store.get<number>('checked')) ?? null });
    }
    const id = typeof body?.endpoint === 'string' ? await idOf(body.endpoint) : '', device = id && (await store.get<Device>(id));
    if (path === '/weg') { if (id) await store.delete(id); return answer({}); }
    if (path === '/test') {
      if (!device) return answer({ error: 'Unbekannt' }, 404);
      if (Date.now() - device.tested < 20_000) return answer({ error: 'Zu schnell' }, 429);
      await store.put(id, { ...device, tested: Date.now() });
      const sent = await send(device.subscription, { title: 'Test', body: 'Mitteilungen kommen an.', tag: 'test', coin: null } satisfies Note, await this.keys(), APP);
      return sent === 'ok' ? answer({}) : answer({ error: 'Nicht zugestellt' }, 502);
    }
    return answer({ error: 'Unbekannt' }, 404);
  }

  private async keys(): Promise<Keys> {
    const old = await this.state.storage.get<Keys>('keys');
    if (old) return old;
    const fresh = await makeKeys(), again = await this.state.storage.get<Keys>('keys'); // zwei Anfragen gleichzeitig: die erste gewinnt
    if (again) return again;
    await this.state.storage.put('keys', fresh);
    return fresh;
  }

  private async check(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try { await this.checkAll(); } finally { this.running = false; }
  }
  private async checkAll(): Promise<void> {
    const store = this.state.storage, start = Date.now(), first = await store.list<Device>({ prefix: 'd:' });
    let complete = true;
    if (first.size) {
      let news: boolean | null = null;
      try {
        const { color } = trafficLight(parseCalendar(await json(`${APP}data/termine.json`)), start);
        news = color === 'unknown' ? null : color === 'green';
      } catch (e) { console.log('Termine', String(e)); complete = false; }
      const markets = new Map<string, Market>();
      for (const key of new Set([...first.values()].flatMap((d) => d.coins.map((c) => `${c}-${d.currency}`)))) {
        const [coin, currency] = key.split('-') as [Coin, Currency];
        const bars = async (hours: number): Promise<Bar[]> => {
          const list = parsers.bars(coin, currency)(await json(`https://api.kraken.com/0/public/OHLC?pair=${pairOf(coin, currency).query}&interval=${hours * 60}`));
          await new Promise((r) => setTimeout(r, 1000)); // Kraken erlaubt rund einen Abruf je Sekunde
          const closed = closedBars(list, hours * HOUR, Date.now());
          if (!closed) throw new Error('Kerzen lückenhaft oder alt');
          return closed;
        };
        try { markets.set(key, { h1: await bars(1), h4: await bars(4) }); } catch (e) { console.log(key, String(e)); complete = false; }
      }
      // Neu lesen: Während der Abrufe kann jemand etwas geändert oder ausgeschaltet haben.
      for (const [id, d] of await store.list<Device>({ prefix: 'd:' })) {
        const before = JSON.stringify([d.ready, d.sent]);
        for (const coin of d.coins) {
          const m = markets.get(`${coin}-${d.currency}`), note = m && review(d, coin, m, news, Date.now());
          if (note) await store.put(`w:${id}:${coin}`, { device: id, note, at: Date.now(), tries: 0 } satisfies Waiting);
        }
        if (JSON.stringify([d.ready, d.sent]) !== before) await store.put(id, d);
      }
    }
    if (complete) await store.put('checked', Date.now());
    if ((await store.list({ prefix: 'w:', limit: 1 })).size) await store.setAlarm(Date.now()); // eigener Lauf, damit die Abrufe reichen
  }

  /** Verschickt, was wartet, in kleinen Portionen. */
  async alarm(): Promise<void> {
    const store = this.state.storage, keys = await this.keys(), now = Date.now();
    await Promise.all([...(await store.list<Waiting>({ prefix: 'w:', limit: BATCH }))].map(async ([id, w]) => {
      const d = await store.get<Device>(w.device);
      const sent = !d || now - w.at > OLD ? 'ok' : await send(d.subscription, w.note, keys, APP);
      if (sent === 'gone') await store.delete(w.device);
      if (sent === 'failed' && w.tries < 4) await store.put(id, { ...w, tries: w.tries + 1 }); else await store.delete(id);
    }));
    const left = await store.list<Waiting>({ prefix: 'w:', limit: BATCH });
    if (left.size) await store.setAlarm(now + ([...left.values()].every((w) => w.tries) ? 60_000 : 1000));
  }
}

const watch = (env: Env) => env.WATCH.get(env.WATCH.idFromName('eins'));
const ROUTES: Record<string, string> = { '/stand': 'GET', '/schluessel': 'GET', '/geraet': 'POST', '/weg': 'POST', '/test': 'POST' };
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (ROUTES[path] !== request.method) return answer({ error: 'Unbekannt' }, 404);
    if (request.method === 'GET') return watch(env).fetch(`https://watch${path}`);
    if (request.headers.get('origin') !== ORIGIN) return answer({ error: 'Nicht erlaubt' }, 403);
    const body = await request.text();
    if (body.length > 4000) return answer({ error: 'Zu groß' }, 413);
    return watch(env).fetch(`https://watch${path}`, { method: 'POST', body });
  },
  async scheduled(_: unknown, env: Env): Promise<void> { await watch(env).fetch('https://watch/pruefen'); },
};
