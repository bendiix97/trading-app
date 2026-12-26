// Regeln für das Daytrading-Training: Kerze für Kerze durch echte alte Kurse. Kein Zugriff auf Anzeige oder Netz.
import { dec } from './format';
import type { Side } from './calc';
import { atr, type Bar } from './signals';

/** Kosten in Prozent, wie im Rückblick (CLAUDE.md): K-Perps-Gebühren plus Kursabweichung bei Einstieg und Stop. */
export const COSTS = { entry: 0.05, stop: 0.07, target: 0.02 } as const;
export const STEP = 900;
export const DAY_LIMIT = 96; // Daytrading: nach 24 Stunden ist Schluss
export const VIEW = 64;
const LEAD = 192;

export interface Open { side: Side; at: number; entry: number; stop: number; target: number; rule: boolean } // at: Kerze, nach deren Schluss es losging
export type How = 'target' | 'stop' | 'time' | 'hand';
export interface Plan { stop: number; target: number; loss: number; feeR: number } // loss: Verlust je Coin am Stop mit Kosten, feeR: Anteil der Kosten daran

export function plan(side: Side, entry: number, stop: number): Plan | null {
  const s = side === 'long' ? 1 : -1, c = COSTS, way = s * (entry - stop);
  if (!(way > 0) || !(stop > 0)) return null;
  const fees = (entry * c.entry + stop * c.stop) / 100, loss = way + fees;
  const target = (entry + s * (2 * loss + (entry * c.entry) / 100)) / (1 - (s * c.target) / 100);
  return target > 0 ? { stop, target, loss, feeR: fees / loss } : null;
}
/** Ergebnis in R, alle Kosten eingerechnet. */
function result(t: Open, exit: number, how: How): number {
  const s = t.side === 'long' ? 1 : -1, c = COSTS, fee = how === 'target' ? c.target : c.stop;
  const p = plan(t.side, t.entry, t.stop)!;
  return (s * (exit - t.entry) - (t.entry * c.entry + exit * fee) / 100) / p.loss;
}
export interface Closed { how: How; r: number; both: boolean } // both: Stop und Ziel in derselben Kerze
export const byHand = (t: Open, bars: Bar[], i: number): Closed => ({ how: 'hand', r: result(t, bars[i]!.c, 'hand'), both: false });
/** Was die Kerze i mit dem Trade macht. Liegen Stop und Ziel in derselben Kerze, zählt der Stop. */
export function settle(t: Open, bars: Bar[], i: number): Closed | null {
  const b = bars[i]!, long = t.side === 'long', n = i - t.at;
  const stop = long ? b.l <= t.stop : b.h >= t.stop, target = long ? b.h >= t.target : b.l <= t.target;
  if (stop) return { how: 'stop', r: result(t, long ? Math.min(t.stop, b.o) : Math.max(t.stop, b.o), 'stop'), both: target };
  if (target) return { how: 'target', r: result(t, t.target, 'target'), both: false };
  return n >= DAY_LIMIT ? { how: 'time', r: result(t, b.c, 'time'), both: false } : null;
}

// ---- Ausbruch aus der US-Start-Spanne (13:30 bis 14:30 Uhr UTC) ----
const minute = (b: Bar) => (b.t % 86400) / 60;
export interface UsRange { from: number; high: number; low: number; signal: Side | null } // signal: Kerze i ist der erste Schluss außerhalb
export function usRange(bars: Bar[], i: number): UsRange | null {
  if (minute(bars[i]!) < 855) return null; // die Spanne ist erst mit dem Schluss um 14:30 Uhr fertig
  const from = i - (minute(bars[i]!) - 810) / 15;
  if (from < 0) return null;
  const part = bars.slice(from, from + 4), high = Math.max(...part.map((b) => b.h)), low = Math.min(...part.map((b) => b.l));
  const after = bars.slice(from + 4, i), c = bars[i]!.c;
  const first = i > from + 3;
  return { from, high, low, signal: first && c > high && !after.some((b) => b.c > high) ? 'long' : first && c < low && !after.some((b) => b.c < low) ? 'short' : null };
}
export const atrAt = (bars: Bar[], i: number) => atr(bars.slice(Math.max(0, i - 150), i + 1));
export const DAY_STOP = 3; // Stop nach Regel: 3 übliche Kerzenlängen

/** Gab es nach dem Schluss der Kerze i einen Einstieg nach Regel? */
export function signal(bars: Bar[], i: number): Side | null {
  return usRange(bars, i)?.signal ?? null;
}
export type Check = [ok: boolean, text: string];
/** Vergleicht einen Trade mit den Regeln der Strategie. */
export function checks(t: Pick<Open, 'side' | 'at' | 'stop' | 'entry'>, bars: Bar[]): Check[] {
  const u = usRange(bars, t.at), way = Math.abs(t.entry - t.stop) / atrAt(bars, t.at);
  return [
    [u?.signal === t.side, u?.signal === t.side ? 'Einstieg: erster Schluss außerhalb der US-Spanne' : 'Einstieg: kein erster Schluss außerhalb der US-Spanne in deine Richtung'],
    [Math.abs(way - DAY_STOP) < 0.05, `Stop: ${dec(way, 1)} ATR${Math.abs(way - DAY_STOP) < 0.05 ? '' : ', nach Regel 3'}`],
  ];
}
/** Startkerze eines neuen Ausschnitts oder null, wenn hier nichts Neues mehr kommt. seen: Beginn früherer Ausschnitte (Zeit der Kerze). */
export function begin(bars: Bar[], random: () => number, seen: number[]): number | null {
  const last = bars.length - DAY_LIMIT * 3, apart = 86400;
  const fits = (i: number) => i >= LEAD && i < last && !seen.some((t) => Math.abs(t - bars[i]!.t) < apart) && minute(bars[i]!) === 705;
  const all = bars.map((_, i) => i).filter(fits); // Beginn um 12 Uhr UTC, vor dem US-Start
  return all.length ? all[Math.floor(random() * all.length)]! : null;
}

// ---- Auswertung ----
export interface Entry { t: number; coin: string; side: Side; r: number; how: How; rule: boolean } // t: Zeit des Einstiegs in Sekunden
export const ENOUGH = 100;
export interface Stats { n: number; wins: number; mean: number; sum: number; verdict: 'more' | 'plus' | 'minus' | 'open' }
export function stats(list: Pick<Entry, 'r'>[]): Stats {
  const n = list.length, sum = list.reduce((a, e) => a + e.r, 0), mean = n ? sum / n : 0;
  const error = n > 1 ? Math.sqrt(list.reduce((a, e) => a + (e.r - mean) ** 2, 0) / (n - 1) / n) : Infinity;
  return { n, wins: list.filter((e) => e.r > 0).length, mean, sum, verdict: n < ENOUGH ? 'more' : mean - 1.96 * error > 0 ? 'plus' : mean + 1.96 * error < 0 ? 'minus' : 'open' };
}
