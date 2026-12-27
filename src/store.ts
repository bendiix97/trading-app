// Hält je Quelle den letzten echten Wert samt Uhrzeit. Merkt ihn sich auf dem Gerät, damit er offline als „veraltet“ sichtbar bleibt.
import type { Coin, Currency } from './coins';
import { fetchFutures, fetchPatiently, freshness, isCandles, isDue, onDemand, SOURCES, unused, type DataOf, type Freshness, type SourceId } from './sources';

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
  set(next: Currency) { chosen = next; liveAt = 0; writeLocal('waehrung', next); emit(); void refresh(); },
};

let lageOpen = false;
export const showLage = (open: boolean) => { lageOpen = open; if (open) void refresh(); };

/** Tageskerzen der Perps werden auch im Rechner (Modus Trendfolge) und für offene Übungen gebraucht, in Euro die vom Spotmarkt im Chart. */
const users: (() => SourceId | false)[] = [];
export const needTrend = (f: () => boolean) => void users.push(() => f() && 'trend');
export const needCandles = (f: () => SourceId | false) => void users.push(f);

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

let kept = 0;
function keep(): void {
  kept = Date.now();
  writeLocal(KEY, Object.fromEntries(ids.filter((i) => state[i].entry && !onDemand(i) && !i.startsWith('linien')).map((i) => [i, state[i].entry])));
}
let liveAt = 0;
/** Kurse aus der Live-Verbindung (livePrices.ts). Solange sie kommen, ruht der normale Abruf. */
export function putPrices(cur: Currency, data: { btc: number; eth: number }, time: number): void {
  const s = state[cur === 'usd' ? 'tickerUsd' : 'ticker'];
  s.entry = { data, time, fetched: time, fromSource: false };
  s.failed = false;
  liveAt = time;
  if (Date.now() - kept > 25_000) keep(); // nicht jede Sekunde speichern
}
export const isLive = (now: number) => navigator.onLine && now - liveAt < 5000;

async function load(id: SourceId): Promise<void> {
  const s = state[id];
  s.lastTry = Date.now();
  try {
    const { url, parse } = SOURCES[id];
    const data = parse(await (url.startsWith('wss:') ? fetchFutures(url) : fetchPatiently(url)));
    if (id.startsWith('ticker') && !id.startsWith('tickerSol') && isLive(Date.now())) { s.loading = false; return; } // inzwischen kam Neueres live
    const own = (data as { time?: number }).time;
    s.entry = { data, time: own ?? Date.now(), fetched: Date.now(), fromSource: own !== undefined };
    s.failed = false;
  } catch (e) {
    console.warn(id, e);
    s.failed = true;
  }
  s.loading = false;
  keep();
  emit();
}

/** Lädt alles Fällige. force: der Nutzer hat selbst auf „Aktualisieren“ getippt. */
export async function refresh(force = false): Promise<void> {
  const now = Date.now();
  const due = ids.filter((id) => {
    const s = state[id];
    if (id.startsWith('tickerSol') && !solInCalculator && !lageOpen) return false;
    if (onDemand(id) && !perpNeeds(id) && !(lageOpen && isCandles(id)) && !users.some((f) => f() === id)) return false;
    return (!unused(chosen, id) || perpNeeds(id)) && !s.loading && isDue({ lastTry: s.lastTry, fetched: s.entry?.fetched ?? 0, failed: s.failed }, perpNeeds(id) ? PERP_EVERY : SOURCES[id].every, force, now);
  });
  if (!due.length) return;
  for (const id of due) state[id].loading = true;
  emit();
  // CoinMarketCap bremst gleichzeitige Abrufe, deshalb dort nacheinander.
  const inRow = async (list: SourceId[]) => { for (const id of list) await load(id); };
  const slow = due.filter((id) => SOURCES[id].name === 'CoinMarketCap');
  await Promise.all([...due.filter((id) => !slow.includes(id)).map(load), inRow(slow)]);
}
