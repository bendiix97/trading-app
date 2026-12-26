// Hält je Quelle den letzten echten Wert samt Uhrzeit. Merkt ihn sich auf dem Gerät, damit er offline als „veraltet“ sichtbar bleibt.
import { fetchFutures, fetchPatiently, freshness, isDue, SOURCES, unused, type Currency, type DataOf, type Freshness, type SourceId } from './sources';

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

const BARS: readonly string[] = ['bars1h', 'bars4h', 'bars15m', 'bars1d', 'futures'];
let signalsOpen = false;
export const showSignals = (open: boolean) => { signalsOpen = open; if (open) void refresh(); };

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
  writeLocal(KEY, Object.fromEntries(ids.filter((i) => state[i].entry && !BARS.includes(i)).map((i) => [i, state[i].entry])));
  emit();
}

/** Lädt alles Fällige. force: der Nutzer hat selbst auf „Aktualisieren“ getippt. */
export async function refresh(force = false): Promise<void> {
  const now = Date.now();
  const due = ids.filter((id) => {
    const s = state[id];
    if (BARS.includes(id) && !signalsOpen) return false;
    return !unused(chosen).includes(id) && !s.loading && isDue({ lastTry: s.lastTry, fetched: s.entry?.fetched ?? 0, failed: s.failed }, SOURCES[id].every, force, now);
  });
  if (!due.length) return;
  for (const id of due) state[id].loading = true;
  emit();
  // CoinMarketCap bremst gleichzeitige Abrufe, deshalb dort nacheinander.
  const inRow = async (list: SourceId[]) => { for (const id of list) await load(id); };
  const slow = due.filter((id) => SOURCES[id].name === 'CoinMarketCap');
  await Promise.all([...due.filter((id) => !slow.includes(id)).map(load), inRow(slow)]);
}
