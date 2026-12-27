// „Trendfolge“ im Chart: was gerade zählt. Alle Regeln kommen aus trend.ts, hier wird nur ausgewählt, was gezeigt werden darf. Kein Zugriff auf Anzeige oder Netz.
import type { Candle } from './chartTools';
import type { Coin } from './coins';
import type { Side } from './calc';
import type { Bar } from './signals';
import { DAY, facts, isTrendCoin, standing, strategy, type Closed, type Facts, type Position, type Trend } from './trend';

/** ok: gestern (UTC) ist da. late: genau gestern fehlt noch. none: keine oder ältere Daten. */
export type Fresh = 'ok' | 'late' | 'none';
export const yesterday = (now: number) => Math.floor(now / 1000 / DAY) * DAY - DAY;
export const freshness = (last: number | undefined, now: number): Fresh => (last === yesterday(now) ? 'ok' : last === yesterday(now) - DAY ? 'late' : 'none');

/** Marken für den nächsten Tagesschluss, nur aus abgeschlossenen Tagen (die letzte Kerze zählt mit). */
export interface Marks { high20: number; low20: number; ema200: number; side: Side | null } // side: auf welcher Seite der EMA200 der letzte Schluss lag
export interface TrendView {
  fresh: Fresh;
  last: Bar; // letzte abgeschlossene Tageskerze
  next: number; // Beginn der Tageskerze, für deren Schluss die Marken gelten (Sekunden)
  position: Position | null;
  isNew: boolean; // Einstieg zum letzten Tagesschluss, gilt bis zum nächsten
  ended: Closed | null; // Trade, der zum letzten Tagesschluss oder am letzten Tag endete
  touched: boolean; // Not-Stop heute von der laufenden Kerze berührt
  r: number | null; // Stand zum letzten Tagesschluss vor Kosten
  steps: [t: number, price: number][]; // 10-Tage-Marke je Tag seit dem Einstieg, zuletzt für den nächsten Tagesschluss
  marks: Marks | null;
}

const kept = new WeakMap<Trend, Partial<Record<Coin, { all: (Facts | null)[]; done: Closed[] }>>>(); // nur neu rechnen, wenn neue Kerzen da sind
export function played(data: Trend, coin: Coin): { all: (Facts | null)[]; done: Closed[] } {
  const own = kept.get(data) ?? {};
  kept.set(data, own);
  return (own[coin] ??= (() => { const all = facts(data.coins[coin]); return { all, done: strategy(data.coins[coin], all).done }; })());
}
/** Die 10-Tage-Marke, die am Tag i zählt. Long: Tief, Short: Hoch der 10 Tage davor, wie in trend.ts. */
function steps(p: Position, bars: Bar[], all: (Facts | null)[], next: number): [number, number][] {
  const from = bars.findIndex((b) => b.t === p.t) + 1, long = p.side === 'long';
  return [...bars.slice(from).map((b, i): [number, number] => [b.t, long ? all[from + i]!.low10 : all[from + i]!.high10]), [bars.at(-1)!.t + DAY, next]];
}

export function trendView(data: Trend, coin: Coin, now: number, live: Candle | null): TrendView {
  const bars = data.coins[coin], last = bars.at(-1)!, fresh = freshness(last.t, now), { all, done } = played(data, coin), s = standing(data, coin, now), p = s.position;
  const today = live && live.timestamp / 1000 === yesterday(now) + DAY ? live : null;
  const end = done.at(-1), ok = fresh === 'ok', window = bars.slice(-20);
  return {
    fresh, last, next: last.t + DAY, position: fresh === 'none' ? null : p, isNew: ok && s.fresh !== null, ended: ok && end?.out === last.t ? end : null,
    touched: fresh !== 'none' && !!p && !!today && (p.side === 'long' ? today.low <= p.stop : today.high >= p.stop),
    r: ok && p && p.t !== last.t ? ((last.c - p.entry) * (p.side === 'long' ? 1 : -1)) / Math.abs(p.entry - p.stop) : null,
    steps: ok && p ? steps(p, bars, all, s.exit!) : [],
    marks: ok && !p ? { high20: Math.max(...window.map((b) => b.h)), low20: Math.min(...window.map((b) => b.l)), ema200: s.facts.ema200, side: last.c > s.facts.ema200 ? 'long' : last.c < s.facts.ema200 ? 'short' : null } : null,
  };
}

/** Wie es um eine eigene Übung zum Trade nach den Regeln steht. own: offene Übung bei diesem Coin. had: dieser Einstieg steht schon im Journal. */
export type Mine = 'keine' | 'offen' | 'war' | 'neu' | 'verpasst' | 'stop' | 'ohne';
export function mine(v: Pick<TrendView, 'position' | 'isNew' | 'touched'>, coin: Coin, own: boolean, had: boolean): Mine {
  if (own) return 'offen';
  if (!isTrendCoin(coin)) return 'ohne';
  if (!v.position) return 'keine';
  return had ? 'war' : !v.isNew ? 'verpasst' : v.touched ? 'stop' : 'neu';
}

/** Kerzen für den Chart: abgeschlossene Tage aus der Datei, dahinter live gesehene. Fehlendes bleibt weg. */
export function dayCandles(bars: Bar[], live: Candle[], now: number): Candle[] {
  const last = bars.at(-1)!.t * 1000;
  return [...bars.map((b) => ({ timestamp: b.t * 1000, open: b.o, high: b.h, low: b.l, close: b.c, volume: b.v })), ...live.filter((c) => c.timestamp > last && c.timestamp <= now).sort((a, b) => a.timestamp - b.timestamp)];
}
