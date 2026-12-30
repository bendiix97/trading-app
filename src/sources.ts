// Datenquellen: Abruf und strenge Prüfung der Antworten. Unerwartetes gilt als Fehler, nie als Wert.
import { parseLines } from './linien';
import { parseCalendar } from './calendar';
import { COINS, pairOf, type Coin, type Currency } from './coins';
import type { Bar } from './signals';
import { parseTrend } from './trend';
export interface FuturesData { funding: number; openInterest: number; price?: number | null } // Funding in Prozent je Stunde, Open Interest in Coins

type Json = any; // eslint-disable-line -- fremde Antworten, werden unten geprüft

export type Candle = [time: number, open: number]; // Sekunden, Eröffnungskurs
export type Prices = Record<Coin, number>;
export interface Timed { time: number }
export interface Global extends Timed { marketCap: number; dominance: number }
export interface FearGreed extends Timed { value: number; label: string }
export interface AltSeason extends Timed { value: number }

function num(v: unknown, min: number, max = Infinity): number {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) throw new Error('Unerwarteter Wert');
  return n;
}
const price = (v: unknown) => num(v, Number.MIN_VALUE);
const pct = (v: unknown) => num(v, 0, 100);
function time(v: unknown): number {
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  if (!Number.isFinite(t)) throw new Error('Uhrzeit fehlt');
  return t;
}
function kraken(j: Json): Json {
  if (!j?.result || j.error?.length) throw new Error(`Kraken: ${j?.error?.[0] ?? 'unerwartete Antwort'}`);
  return j.result;
}

export const parsers = {
  /** Alle drei Coins in einem Abruf. Fehlt ein Paar, gilt der ganze Abruf als fehlgeschlagen. */
  ticker: (cur: Currency) => (j: Json): Prices => {
    const r = kraken(j), one = (c: Coin) => price(r[COINS[c].keys[cur]].c[0]);
    return { btc: one('btc'), eth: one('eth'), sol: one('sol') };
  },
  candles: (j: Json): Candle[] => {
    const list = Object.entries(kraken(j)).find(([k]) => k !== 'last')?.[1];
    if (!Array.isArray(list)) throw new Error('Kerzen fehlen');
    return list.map((c: Json) => [num(c[0], 1), price(c[1])]);
  },
  bars: (coin: Coin, cur: Currency) => (j: Json): Bar[] => {
    const list = kraken(j)[COINS[coin].keys[cur]]; // nur das erwartete Paar, sonst könnten Coins vertauscht werden
    if (!Array.isArray(list)) throw new Error('Kerzen fehlen');
    return list.map((c: Json) => {
      const b = { t: num(c[0], 1), o: price(c[1]), h: price(c[2]), l: price(c[3]), c: price(c[4]), v: num(c[6], 0) };
      if (b.h < Math.max(b.o, b.c, b.l) || b.l > Math.min(b.o, b.c)) throw new Error('Kerze unmöglich');
      const a = Number(c[5]); // Durchschnittspreis, 0 ohne Trades
      return a >= b.l && a <= b.h ? { ...b, a } : b;
    });
  },
  futures: (coin: Coin) => (j: Json): FuturesData & Timed => {
    if (j?.product_id !== COINS[coin].future || typeof j.relative_funding_rate !== 'number') throw new Error('Futures: unerwartete Antwort');
    const t = num(j.time, 1.6e12);
    return { funding: num(j.relative_funding_rate, -0.01, 0.01) * 100, openInterest: price(j.openInterest), price: j.last === undefined ? null : price(j.last), time: t };
  },
  global: (j: Json): Global => ({
    marketCap: price(j.data.quote.USD.total_market_cap), dominance: pct(j.data.btc_dominance), time: time(j.data.last_updated),
  }),
  fearGreed: (j: Json): FearGreed => ({
    value: pct(j.data.value), label: String(j.data.value_classification ?? ''), time: time(j.data.update_time),
  }),
  altSeason: (j: Json): AltSeason => ({ value: pct(j.data.altcoin_index), time: time(j.data.snapshot_time) }),
  limits: (j: Json): Record<Coin, Record<Currency, { minVolume: number; marginStop: number }>> => {
    const pair = (key: string) => { const p = kraken(j)[key]; return { minVolume: price(p.ordermin), marginStop: price(p.margin_stop) }; };
    const one = (c: Coin) => ({ eur: pair(COINS[c].keys.eur), usd: pair(COINS[c].keys.usd) });
    return { btc: one('btc'), eth: one('eth'), sol: one('sol') };
  },
};

/** Veränderung in Prozent gegen die Kerze von vor 24 Stunden. Fehlt sie (Toleranz 15 Minuten): null. */
export function change24h(current: number, candles: Candle[], now: number): number | null {
  const target = now / 1000 - 86400;
  const ref = candles.filter(([t]) => t <= target && target - t <= 900).at(-1);
  return ref ? (current / ref[1] - 1) * 100 : null;
}

/** Kurse der letzten 24 Stunden vor `now`. Fehlt ein größerer Teil, gibt es keine Linie. */
export function last24h(candles: Candle[], now: number): Candle[] {
  const end = now / 1000, start = end - 86400;
  const list = candles.filter(([t]) => t >= start && t <= end);
  const gap = list.some(([t], i) => i > 0 && t - list[i - 1]![0] > 1800);
  return list.length < 2 || gap || list[0]![0] - start > 1800 || end - list.at(-1)![0] > 1800 ? [] : list;
}

export type Freshness = 'fresh' | 'stale' | 'missing';
export function freshness(s: { time: number | null; failed: boolean }, maxAge: number, now: number): Freshness {
  if (s.time === null) return 'missing';
  return s.failed || now - s.time > maxAge ? 'stale' : 'fresh';
}

export async function fetchJson(url: string): Promise<unknown> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10_000);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!r.ok) throw new Error(`Status ${r.status}`);
    return await r.json();
  } finally { clearTimeout(timer); }
}

/** Kraken Futures lässt normale Abrufe aus dem Browser nicht zu. Darum kurz verbinden, eine Meldung lesen, trennen. */
export function fetchFutures(address: string): Promise<unknown> {
  const [url, product] = address.split('#') as [string, string];
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const done = (f: () => void) => { clearTimeout(timer); ws.onclose = null; ws.close(); f(); };
    const timer = setTimeout(() => done(() => reject(new Error('Futures: keine Antwort'))), 10_000);
    ws.onopen = () => ws.send(JSON.stringify({ event: 'subscribe', feed: 'ticker', product_ids: [product] }));
    ws.onerror = ws.onclose = () => done(() => reject(new Error('Futures: Verbindung fehlgeschlagen')));
    ws.onmessage = (e) => {
      try {
        const j = JSON.parse(String(e.data));
        if (j.feed === 'ticker' && j.product_id === product) done(() => resolve(j));
      } catch (err) { done(() => reject(err)); }
    };
  });
}

/** Wartet, wenn die Quelle bremst (Status 429), und versucht es bis zu dreimal erneut. */
export async function fetchPatiently(url: string): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    try { return await fetchJson(url); } catch (e) {
      if (attempt > 3 || (e as Error).message !== 'Status 429') throw e;
      await new Promise((r) => setTimeout(r, attempt * 3000));
    }
  }
}

/** Ist ein neuer Abruf nötig? force: der Nutzer hat selbst getippt. */
export function isDue(s: { lastTry: number; fetched: number; failed: boolean }, every: number, force: boolean, now: number): boolean {
  if (s.failed) return now - s.lastTry >= (force ? 3000 : 30_000);
  return now - s.fetched >= (force ? Math.min(every, 30_000) : every);
}

const MIN = 60_000;
const KRAKEN = 'https://api.kraken.com/0/public';
const CMC = 'https://pro-api.coinmarketcap.com/public-api';
/** Je Coin volle Kerzen und Futures-Werte. Geladen nur bei Bedarf, nie auf dem Gerät gespeichert. */
type Span = '1h' | '1d';
function signalSources<C extends Coin>(coin: C) {
  const bars = (cur: Currency, minutes: number, every: number, maxAge: number) => ({ name: 'Kraken', url: `${KRAKEN}/OHLC?pair=${pairOf(coin, cur).query}&interval=${minutes}`, parse: parsers.bars(coin, cur), every, maxAge });
  const all = (cur: Currency, end: string) => ({
    [`${coin}1h${end}`]: bars(cur, 60, 2 * MIN, 15 * MIN), [`${coin}1d${end}`]: bars(cur, 1440, 5 * MIN, 60 * MIN),
  });
  return {
    ...all('eur', ''), ...all('usd', 'Usd'),
    [`${coin}Futures`]: { name: 'Kraken Futures', url: `wss://futures.kraken.com/ws/v1#${COINS[coin].future}`, parse: parsers.futures(coin), every: 2 * MIN, maxAge: 15 * MIN },
  } as Record<`${C}${Span}` | `${C}${Span}Usd`, ReturnType<typeof bars>> & Record<`${C}Futures`, { name: string; url: string; parse: ReturnType<typeof parsers.futures>; every: number; maxAge: number }>;
}
/** Tageskerzen der Perps: eigene Datei, die GitHub alle 30 Minuten baut (scripts/tageskerzen.mjs). */
const TREND = 'trend';
/** Kerzen für „Lage“ und Futures-Werte für den Rechner: nur bei Bedarf geladen. */
export const isCandles = (id: string) => /^(btc|eth|sol)1[hd](Usd)?$/.test(id) || id === TREND;
export const onDemand = (id: string) => isCandles(id) || /^(btc|eth|sol)Futures$/.test(id);
/** every: frühestens so oft neu laden. maxAge: danach gilt der Wert als veraltet. */
export const SOURCES = {
  ticker: { name: 'Kraken', url: `${KRAKEN}/Ticker?pair=XBTEUR,ETHEUR,SOLEUR`, parse: parsers.ticker('eur'), every: 25_000, maxAge: 2 * MIN },
  btcCandles: { name: 'Kraken', url: `${KRAKEN}/OHLC?pair=XBTEUR&interval=5`, parse: parsers.candles, every: 5 * MIN, maxAge: 60 * MIN },
  ethCandles: { name: 'Kraken', url: `${KRAKEN}/OHLC?pair=ETHEUR&interval=5`, parse: parsers.candles, every: 5 * MIN, maxAge: 60 * MIN },
  solCandles: { name: 'Kraken', url: `${KRAKEN}/OHLC?pair=SOLEUR&interval=5`, parse: parsers.candles, every: 5 * MIN, maxAge: 60 * MIN },
  // Dollar: eigene Handelspaare bei Kraken, nicht umgerechnet. Geladen nur, wenn $ gewählt ist.
  tickerUsd: { name: 'Kraken', url: `${KRAKEN}/Ticker?pair=XBTUSD,ETHUSD,SOLUSD`, parse: parsers.ticker('usd'), every: 25_000, maxAge: 2 * MIN },
  btcCandlesUsd: { name: 'Kraken', url: `${KRAKEN}/OHLC?pair=XBTUSD&interval=5`, parse: parsers.candles, every: 5 * MIN, maxAge: 60 * MIN },
  ethCandlesUsd: { name: 'Kraken', url: `${KRAKEN}/OHLC?pair=ETHUSD&interval=5`, parse: parsers.candles, every: 5 * MIN, maxAge: 60 * MIN },
  solCandlesUsd: { name: 'Kraken', url: `${KRAKEN}/OHLC?pair=SOLUSD&interval=5`, parse: parsers.candles, every: 5 * MIN, maxAge: 60 * MIN },
  ...signalSources('btc'), ...signalSources('eth'), ...signalSources('sol'),
  global: { name: 'CoinMarketCap', url: `${CMC}/v1/global-metrics/quotes/latest`, parse: parsers.global, every: 5 * MIN, maxAge: 60 * MIN },
  fearGreed: { name: 'CoinMarketCap', url: `${CMC}/v3/fear-and-greed/latest`, parse: parsers.fearGreed, every: 5 * MIN, maxAge: 60 * MIN },
  altSeason: { name: 'CoinMarketCap', url: `${CMC}/v1/altcoin-season-index/latest`, parse: parsers.altSeason, every: 5 * MIN, maxAge: 60 * MIN },
  limits: { name: 'Kraken', url: `${KRAKEN}/AssetPairs?pair=XBTEUR,ETHEUR,SOLEUR,XBTUSD,ETHUSD,SOLUSD`, parse: parsers.limits, every: 60 * MIN, maxAge: 24 * 60 * MIN },
  // Eigene Datei, die GitHub alle 30 Minuten aus amtlichen Seiten baut (scripts/termine.mjs)
  calendar: { name: 'Kalender', url: './data/termine.json', parse: parseCalendar, every: 10 * MIN, maxAge: 72 * 60 * MIN },
  [TREND]: { name: 'Kraken Perps', url: './data/trend.json', parse: parseTrend, every: 10 * MIN, maxAge: 12 * 60 * MIN },
  // Linien von gestern und 15-Minuten-Kerzen von Kraken Futures, alle 30 Minuten von GitHub (scripts/pbd-linien.mjs)
  linien: { name: 'Kraken Futures', url: './data/pbd.json', parse: parseLines, every: 5 * MIN, maxAge: 6 * 60 * MIN },
  // Dasselbe in Euro aus allen Trades von BTC/EUR am Spotmarkt (scripts/linien-eur.mjs)
  linienEur: { name: 'Kraken', url: './data/linien-eur.json', parse: parseLines, every: 5 * MIN, maxAge: 6 * 60 * MIN },
} as const;
/** Kurse und Kerzen der jeweils anderen Währung. Die ganze App nutzt nur die gewählte. */
export const unused = (c: Currency, id: string): boolean => {
  if (id === 'linienEur') return c !== 'eur';
  if (/^(ticker|limits|btc|eth|sol)/.test(id) && !/^limits$|Futures$/.test(id)) return id.endsWith('Usd') !== (c === 'usd');
  return false;
};
export type SourceId = keyof typeof SOURCES;
export type DataOf<K extends SourceId> = ReturnType<(typeof SOURCES)[K]['parse']>;
