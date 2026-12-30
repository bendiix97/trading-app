// „Trendfolge“ im Chart: nur Durchschnitt, Hoch und Tief aus abgeschlossenen Tagen. Keine Einstiege, keine Richtung, keine Signale (Entscheidung des Nutzers). Kein Zugriff auf Anzeige oder Netz.
import type { Candle } from './chartTools';
import type { Bar } from './signals';
import { DAY, facts } from './trend';

const SETTLE = 10_000; // so lange nach 0 Uhr UTC gilt eine Tageskerze noch nicht als fertig
/** ok: gestern (UTC) ist da. late: genau gestern fehlt noch. none: keine oder ältere Daten. */
export type Fresh = 'ok' | 'late' | 'none';
export const yesterday = (now: number) => Math.floor(now / 1000 / DAY) * DAY - DAY;
export const freshness = (last: number | undefined, now: number): Fresh => (last === yesterday(now) ? 'ok' : last === yesterday(now) - DAY ? 'late' : 'none');

export type Steps = [t: number, price: number][]; // Wert ab diesem Zeitpunkt (ms)
/** Jeder Tag zeigt nur, was beim Tagesbeginn schon feststand. Der letzte Wert gilt für den laufenden Tag. */
export interface Levels { high20: Steps; low20: Steps; ema200: Steps }
export interface TrendView { fresh: Fresh; last: Bar; levels: Levels | null } // last: letzte abgeschlossene Tageskerze. levels nur, wenn nichts fehlt

const kept = new WeakMap<Bar[], { count: number; levels: Levels }>(); // nur neu rechnen, wenn neue Kerzen da sind
function levelsOf(bars: Bar[]): Levels {
  const all = facts(bars).filter((f) => f !== null), last = bars.slice(-20), next = (bars.at(-1)!.t + DAY) * 1000;
  return {
    high20: [...all.map((f): [number, number] => [f.t * 1000, f.high20]), [next, Math.max(...last.map((b) => b.h))]],
    low20: [...all.map((f): [number, number] => [f.t * 1000, f.low20]), [next, Math.min(...last.map((b) => b.l))]],
    ema200: all.map((f) => [(f.t + DAY) * 1000, f.ema200]),
  };
}
/** all: Tageskerzen, die letzte darf noch laufen. known: Stand der Daten in ms. Nur was da schon geschlossen war, zählt. null: zu wenig Kerzen. */
export function trendView(all: Bar[], now: number, known = Infinity): TrendView | null {
  const bars = all.filter((b) => (b.t + DAY) * 1000 + SETTLE <= known), last = bars.at(-1);
  if (bars.length <= 200) return null;
  const fresh = freshness(last!.t, now), old = kept.get(all);
  if (fresh !== 'ok') return { fresh, last: last!, levels: null };
  const levels = old?.count === bars.length ? old.levels : levelsOf(bars);
  kept.set(all, { count: bars.length, levels });
  return { fresh, last: last!, levels };
}

/** Kerzen für den Chart: abgeschlossene Tage aus der Datei, dahinter live gesehene. Fehlendes bleibt weg. */
export function dayCandles(bars: Bar[], live: Candle[], now: number): Candle[] {
  const last = bars.at(-1)!.t * 1000;
  return [...bars.map((b) => ({ timestamp: b.t * 1000, open: b.o, high: b.h, low: b.l, close: b.c, volume: b.v })), ...live.filter((c) => c.timestamp > last && c.timestamp <= now).sort((a, b) => a.timestamp - b.timestamp)];
}

/** Preisbereich so weiten, dass nahe Marken ins Bild passen. Für die nächste Marke dürfen die Kerzen bis auf 30 % der Höhe schrumpfen, für weitere nur bis auf die Hälfte. */
export function widen(low: number, high: number, groups: [number, number][]): [number, number] {
  let a = low, b = high;
  const span = ([x, y]: [number, number]) => Math.max(high, y) - Math.min(low, x);
  for (const [i, [x, y]] of [...groups].sort((p, q) => span(p) - span(q)).entries()) {
    const from = Math.min(a, x), to = Math.max(b, y);
    if ((high - low) / (to - from) >= (i ? 0.5 : 0.3)) [a, b] = [from, to];
  }
  return [a, b];
}
/** Der Wert, der kurz vor einem Zeitpunkt galt. null: damals gab es noch keinen. */
export const valueAt = (list: Steps, time: number): number | null => list.filter(([t]) => t < time).at(-1)?.[1] ?? null;
