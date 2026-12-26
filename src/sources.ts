// Datenquellen: Abruf und strenge Prüfung der Antworten. Unerwartetes gilt als Fehler, nie als Wert.
import { parseCalendar } from './calendar';
import type { Bar } from './signals';

type Json = any; // eslint-disable-line -- fremde Antworten, werden unten geprüft

export type Candle = [time: number, open: number]; // Sekunden, Eröffnungskurs
export interface Prices { btc: number; eth: number }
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
  ticker: (j: Json): Prices => {
    const r = kraken(j);
    return { btc: price(r.XXBTZEUR.c[0]), eth: price(r.XETHZEUR.c[0]) };
  },
  tickerUsd: (j: Json): Prices => {
    const r = kraken(j);
    return { btc: price(r.XXBTZUSD.c[0]), eth: price(r.XETHZUSD.c[0]) };
  },
  candles: (j: Json): Candle[] => {
    const list = Object.entries(kraken(j)).find(([k]) => k !== 'last')?.[1];
    if (!Array.isArray(list)) throw new Error('Kerzen fehlen');
    return list.map((c: Json) => [num(c[0], 1), price(c[1])]);
  },
  bars: (j: Json): Bar[] => {
    const list = Object.entries(kraken(j)).find(([k]) => k !== 'last')?.[1];
    if (!Array.isArray(list)) throw new Error('Kerzen fehlen');
    return list.map((c: Json) => {
      const b = { t: num(c[0], 1), o: price(c[1]), h: price(c[2]), l: price(c[3]), c: price(c[4]), v: num(c[6], 0) };
      if (b.h < Math.max(b.o, b.c, b.l) || b.l > Math.min(b.o, b.c)) throw new Error('Kerze unmöglich');
      return b;
    });
  },
  global: (j: Json): Global => ({
    marketCap: price(j.data.quote.USD.total_market_cap), dominance: pct(j.data.btc_dominance), time: time(j.data.last_updated),
  }),
  fearGreed: (j: Json): FearGreed => ({
    value: pct(j.data.value), label: String(j.data.value_classification ?? ''), time: time(j.data.update_time),
  }),
  altSeason: (j: Json): AltSeason => ({ value: pct(j.data.altcoin_index), time: time(j.data.snapshot_time) }),
  pairInfo: (j: Json): { minVolume: number; marginStop: number } => {
    const p = kraken(j).XXBTZEUR;
    return { minVolume: price(p.ordermin), marginStop: price(p.margin_stop) };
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
/** every: frühestens so oft neu laden. maxAge: danach gilt der Wert als veraltet. */
export const SOURCES = {
  ticker: { name: 'Kraken', url: `${KRAKEN}/Ticker?pair=XBTEUR,ETHEUR`, parse: parsers.ticker, every: 25_000, maxAge: 2 * MIN },
  btcCandles: { name: 'Kraken', url: `${KRAKEN}/OHLC?pair=XBTEUR&interval=5`, parse: parsers.candles, every: 5 * MIN, maxAge: 60 * MIN },
  ethCandles: { name: 'Kraken', url: `${KRAKEN}/OHLC?pair=ETHEUR&interval=5`, parse: parsers.candles, every: 5 * MIN, maxAge: 60 * MIN },
  // Dollar: eigene Handelspaare bei Kraken, nicht umgerechnet. Geladen nur, wenn $ gewählt ist.
  tickerUsd: { name: 'Kraken', url: `${KRAKEN}/Ticker?pair=XBTUSD,ETHUSD`, parse: parsers.tickerUsd, every: 25_000, maxAge: 2 * MIN },
  btcCandlesUsd: { name: 'Kraken', url: `${KRAKEN}/OHLC?pair=XBTUSD&interval=5`, parse: parsers.candles, every: 5 * MIN, maxAge: 60 * MIN },
  ethCandlesUsd: { name: 'Kraken', url: `${KRAKEN}/OHLC?pair=ETHUSD&interval=5`, parse: parsers.candles, every: 5 * MIN, maxAge: 60 * MIN },
  // Für die Signale: volle Kerzen, geladen nur bei offenem Tab und nie auf dem Gerät gespeichert
  bars1h: { name: 'Kraken', url: `${KRAKEN}/OHLC?pair=XBTEUR&interval=60`, parse: parsers.bars, every: 2 * MIN, maxAge: 15 * MIN },
  bars4h: { name: 'Kraken', url: `${KRAKEN}/OHLC?pair=XBTEUR&interval=240`, parse: parsers.bars, every: 2 * MIN, maxAge: 15 * MIN },
  global: { name: 'CoinMarketCap', url: `${CMC}/v1/global-metrics/quotes/latest`, parse: parsers.global, every: 5 * MIN, maxAge: 60 * MIN },
  fearGreed: { name: 'CoinMarketCap', url: `${CMC}/v3/fear-and-greed/latest`, parse: parsers.fearGreed, every: 5 * MIN, maxAge: 60 * MIN },
  altSeason: { name: 'CoinMarketCap', url: `${CMC}/v1/altcoin-season-index/latest`, parse: parsers.altSeason, every: 5 * MIN, maxAge: 60 * MIN },
  pairInfo: { name: 'Kraken', url: `${KRAKEN}/AssetPairs?pair=XBTEUR`, parse: parsers.pairInfo, every: 60 * MIN, maxAge: 24 * 60 * MIN },
  // Eigene Datei, die GitHub alle zwei Stunden aus amtlichen Seiten baut (scripts/termine.mjs)
  calendar: { name: 'Kalender', url: './data/termine.json', parse: parseCalendar, every: 10 * MIN, maxAge: 72 * 60 * MIN },
} as const;
export type Currency = 'eur' | 'usd';
/** Quellen, die bei dieser Währung nicht gebraucht werden. Der Euro-Kurs bleibt, denn der Rechner nutzt ihn immer. */
export const unused = (c: Currency): readonly string[] => (c === 'eur' ? ['tickerUsd', 'btcCandlesUsd', 'ethCandlesUsd'] : ['btcCandles', 'ethCandles']);
export type SourceId = keyof typeof SOURCES;
export type DataOf<K extends SourceId> = ReturnType<(typeof SOURCES)[K]['parse']>;
