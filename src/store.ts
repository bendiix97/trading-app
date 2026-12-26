// Hält je Quelle den letzten echten Wert samt Uhrzeit. Merkt ihn sich auf dem Gerät, damit er offline als „veraltet“ sichtbar bleibt.
import { COINS, type Coin, type Currency } from './coins';
import type { StrategyId } from './strategies';
import { fetchFutures, fetchPatiently, freshness, isDue, signalCoin, SOURCES, unused, type DataOf, type Freshness, type SourceId } from './sources';

interface Entry { data: unknown; time: number; fetched: number; fromSource: boolean }
interface State { entry: Entry | null; failed: boolean; loading: boolean; lastTry: number }
const KEY = 'daten-v2';
const ids = Object.keys(SOURCES) as SourceId[];
const listeners = new Set<() => void>();

export function readLocal<T>(key: string, fallback: T): T {
  try { return (JSON.parse(localStorage.getItem(key) ?? 'null') as T) ?? fallback; } catch { return fallback; }
}
export function writeLocal(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Speicher voll oder gesperrt: App läuft ohne weiter */ }
}

const saved = readLocal<Partial<Record<SourceId, Entry>>>(KEY, {});
const state = Object.fromEntries(ids.map((id) => [id, { entry: saved[id] ?? null, failed: false, loading: false, lastTry: 0 }])) as Record<SourceId, State>;

let chosen: Currency = readLocal<string>('waehrung', 'eur') === 'usd' ? 'usd' : 'eur';
export const currency = {
  get value() { return chosen; },
  set(next: Currency) { chosen = next; writeLocal('waehrung', next); emit(); void refresh(); },
};

let signalsOpen = false;
export const showSignals = (open: boolean) => { signalsOpen = open; if (open) void refresh(); };
const COIN_KEY = 'signal-coin';
let coin: Coin = ((c) => (Object.hasOwn(COINS, c) ? (c as Coin) : 'btc'))(String(readLocal<string>(COIN_KEY, 'btc')));
export const signalChoice = {
  get value() { return coin; },
  set(next: Coin) { coin = next; writeLocal(COIN_KEY, next); emit(); void refresh(); },
};

const STRATEGY_KEY = 'signal-strategie';
let strategy: StrategyId = ((s) => (s === 'trend' ? s : 'us'))(readLocal<string>(STRATEGY_KEY, 'us'));
export const strategyChoice = {
  get value() { return strategy; },
  set(next: StrategyId) { strategy = next; writeLocal(STRATEGY_KEY, next); emit(); void refresh(); },
};
/** Kerzen, die die gewählte Strategie für alle drei Coins braucht. Die Trendfolge rechnet immer in Dollar. */
const strategyNeeds = (id: string) => signalsOpen && (strategy === 'trend' ? /^(btc|eth|sol)1dUsd$/ : /^(btc|eth|sol)15m(Usd)?$/).test(id) && (strategy === 'trend' || !unused(chosen, id));

let solInCalculator = false;
let perpCoin: Coin | null = null, calculatorOpen = false;
export const calculatorCoin = (c: Coin, perp: boolean) => { solInCalculator = c === 'sol'; perpCoin = perp ? c : null; if (solInCalculator || perp) void refresh(); };
export const showCalculator = (open: boolean) => { calculatorOpen = open; if (open) void refresh(); };
const PERP_EVERY = 30_000, PERP_MAX_AGE = 2 * 60_000; // als Einstiegskurs muss der Wert frischer sein als fürs Funding
const perpNeeds = (id: string) => calculatorOpen && perpCoin !== null && id === `${perpCoin}Futures`;
/** Kurs und Funding eines K-Perps, immer in Dollar. */
export function perpQuote(c: Coin, now = Date.now()) {
  const source = `${c}Futures` as const, view = get(source, now), price = view.data?.price ?? null;
  return { source, view, price, fresh: view.status === 'fresh' && price !== null && now - view.time! <= PERP_MAX_AGE };
}
/** Aktueller Kurs eines Coins in der gewählten Währung samt Quelle und Alter. */
export function quote(c: Coin, now = Date.now()) {
  const dollar = chosen === 'usd';
  const source: 'ticker' | 'tickerUsd' | 'tickerSol' | 'tickerSolUsd' = c === 'sol' ? (dollar ? 'tickerSolUsd' : 'tickerSol') : dollar ? 'tickerUsd' : 'ticker', view = get(source, now);
  return { source, view, price: (view.data as Partial<Record<Coin, number>> | null)?.[c] ?? null };
}

export const onChange = (f: () => void) => void listeners.add(f);
const emit = () => listeners.forEach((f) => f());

export interface View<K extends SourceId> { data: DataOf<K> | null; time: number | null; fromSource: boolean; status: Freshness; loading: boolean; failed: boolean }
export function get<K extends SourceId>(id: K, now = Date.now()): View<K> {
  const s = state[id];
  const time = s.entry?.time ?? null;
  return {
    data: (s.entry?.data as DataOf<K>) ?? null, time, fromSource: s.entry?.fromSource ?? false,
    status: freshness({ time, failed: s.failed || !navigator.onLine }, SOURCES[id].maxAge, now), loading: s.loading, failed: s.failed,
  };
}

async function load(id: SourceId): Promise<void> {
  const s = state[id];
  s.lastTry = Date.now();
  try {
    const { url, parse } = SOURCES[id];
    const data = parse(await (url.startsWith('wss:') ? fetchFutures(url) : fetchPatiently(url)));
    const own = (data as { time?: number }).time;
    s.entry = { data, time: own ?? Date.now(), fetched: Date.now(), fromSource: own !== undefined };
    s.failed = false;
  } catch (e) {
    console.warn(id, e);
    s.failed = true;
  }
  s.loading = false;
  writeLocal(KEY, Object.fromEntries(ids.filter((i) => state[i].entry && !signalCoin(i)).map((i) => [i, state[i].entry])));
  emit();
}

/** Lädt alles Fällige. force: der Nutzer hat selbst auf „Aktualisieren“ getippt. */
export async function refresh(force = false): Promise<void> {
  const now = Date.now();
  const due = ids.filter((id) => {
    const s = state[id];
    if (id.startsWith('tickerSol') && !solInCalculator && !(signalsOpen && coin === 'sol')) return false;
    const only = signalCoin(id);
    if (only && (!signalsOpen || only !== coin) && !perpNeeds(id) && !strategyNeeds(id)) return false;
    return (!unused(chosen, id) || perpNeeds(id) || strategyNeeds(id)) && !s.loading && isDue({ lastTry: s.lastTry, fetched: s.entry?.fetched ?? 0, failed: s.failed }, perpNeeds(id) ? PERP_EVERY : SOURCES[id].every, force, now);
  });
  if (!due.length) return;
  for (const id of due) state[id].loading = true;
  emit();
  // CoinMarketCap bremst gleichzeitige Abrufe, deshalb dort nacheinander.
  const inRow = async (list: SourceId[]) => { for (const id of list) await load(id); };
  const slow = due.filter((id) => SOURCES[id].name === 'CoinMarketCap');
  await Promise.all([...due.filter((id) => !slow.includes(id)).map(load), inRow(slow)]);
}
