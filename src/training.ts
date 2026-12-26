// Regeln für das Training: Kerze für Kerze durch echte alte Kurse. Kein Zugriff auf Anzeige oder Netz.
import { dec } from './format';
import type { Side } from './calc';
import { atr, type Bar } from './signals';

export type Course = 'day' | 'trend';
/** Kosten in Prozent, wie im Rückblick (CLAUDE.md): K-Perps-Gebühren plus Kursabweichung bei Einstieg und Stop. funding je Tag. */
export const COSTS = {
  day: { entry: 0.05, stop: 0.07, target: 0.02, funding: 0 },
  trend: { entry: 0.15, stop: 0.15, target: 0.05, funding: 0.03 },
} as const;
export const STEP: Record<Course, number> = { day: 900, trend: 86400 };
export const DAY_LIMIT = 96; // Daytrading: nach 24 Stunden ist Schluss
export const VIEW: Record<Course, number> = { day: 64, trend: 70 };
const LEAD: Record<Course, number> = { day: 192, trend: 75 };

export interface Open { side: Side; at: number; entry: number; stop: number; target: number; rule: boolean } // at: Kerze, nach deren Schluss es losging
export type How = 'target' | 'stop' | 'time' | 'hand';
export interface Plan { stop: number; target: number; loss: number; feeR: number } // loss: Verlust je Coin am Stop mit Kosten, feeR: Anteil der Kosten daran

export function plan(course: Course, side: Side, entry: number, stop: number): Plan | null {
  const s = side === 'long' ? 1 : -1, c = COSTS[course], way = s * (entry - stop);
  if (!(way > 0) || !(stop > 0)) return null;
  const fees = (entry * c.entry + stop * c.stop) / 100, loss = way + fees;
  const target = (entry + s * (2 * loss + (entry * c.entry) / 100)) / (1 - (s * c.target) / 100);
  return target > 0 ? { stop, target, loss, feeR: fees / loss } : null;
}
/** Ergebnis in R, alle Kosten eingerechnet. */
function result(course: Course, t: Open, exit: number, how: How, candles: number): number {
  const s = t.side === 'long' ? 1 : -1, c = COSTS[course], fee = how === 'target' ? c.target : c.stop;
  const p = plan(course, t.side, t.entry, t.stop)!;
  const days = (candles * STEP[course]) / 86400;
  return (s * (exit - t.entry) - (t.entry * c.entry + exit * fee + s * days * c.funding * t.entry) / 100) / p.loss;
}
export interface Closed { how: How; r: number; both: boolean } // both: Stop und Ziel in derselben Kerze
export const byHand = (course: Course, t: Open, bars: Bar[], i: number): Closed => ({ how: 'hand', r: result(course, t, bars[i]!.c, 'hand', i - t.at), both: false });
/** Was die Kerze i mit dem Trade macht. Liegen Stop und Ziel in derselben Kerze, zählt der Stop. */
export function settle(course: Course, t: Open, bars: Bar[], i: number): Closed | null {
  const b = bars[i]!, long = t.side === 'long', n = i - t.at;
  const stop = long ? b.l <= t.stop : b.h >= t.stop, target = long ? b.h >= t.target : b.l <= t.target;
  if (stop) return { how: 'stop', r: result(course, t, long ? Math.min(t.stop, b.o) : Math.max(t.stop, b.o), 'stop', n), both: target };
  if (target) return { how: 'target', r: result(course, t, t.target, 'target', n), both: false };
  return course === 'day' && n >= DAY_LIMIT ? { how: 'time', r: result(course, t, b.c, 'time', n), both: false } : null;
}

// ---- Daytrading: Ausbruch aus der US-Start-Spanne (13:30 bis 14:30 Uhr UTC) ----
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

// ---- Trendfolge: Bitcoin-Ampel, 55-Tage-Ausbruch, Stop am tiefsten Schluss der letzten 20 Tage ----
export interface Lights { t: number; c: number[] }
export function readLights(x: unknown): Lights {
  const j = x as Lights;
  if (!Number.isInteger(j?.t) || j.t % 86400 || !Array.isArray(j.c) || !j.c.every((v) => typeof v === 'number' && v > 0)) throw new Error('Ampel: unerwarteter Aufbau');
  return j;
}
/** Bitcoin am Tag t: Schlusskurs über dem Durchschnitt der letzten 200 Tage? null: zu wenig Daten. */
export function green(l: Lights, t: number): boolean | null {
  const i = (t - l.t) / 86400;
  if (!Number.isInteger(i) || i < 199 || i >= l.c.length) return null;
  return l.c[i]! > l.c.slice(i - 199, i + 1).reduce((a, b) => a + b, 0) / 200;
}
/** Höchster und tiefster Schlusskurs der n Kerzen vor i. */
export const closes = (bars: Bar[], i: number, n: number) => { const c = bars.slice(Math.max(0, i - n), i).map((b) => b.c); return { high: Math.max(...c), low: Math.min(...c) }; };
export const breakout = (bars: Bar[], i: number) => i >= 55 && bars[i]!.c > closes(bars, i, 55).high;
export const TREND_STOPS = [5, 10, 20, 55] as const;

// ---- Beide ----
/** Gab es nach dem Schluss der Kerze i einen Einstieg nach Regel? */
export function signal(course: Course, bars: Bar[], i: number, lights: Lights): Side | null {
  if (course === 'day') return usRange(bars, i)?.signal ?? null;
  return green(lights, bars[i]!.t) && breakout(bars, i) ? 'long' : null;
}
export type Check = [ok: boolean, text: string];
/** Vergleicht einen Trade mit den Regeln der Strategie. */
export function checks(course: Course, t: Pick<Open, 'side' | 'at' | 'stop' | 'entry'>, bars: Bar[], lights: Lights): Check[] {
  if (course === 'day') {
    const u = usRange(bars, t.at), way = Math.abs(t.entry - t.stop) / atrAt(bars, t.at);
    return [
      [u?.signal === t.side, u?.signal === t.side ? 'Einstieg: erster Schluss außerhalb der US-Spanne' : 'Einstieg: kein erster Schluss außerhalb der US-Spanne in deine Richtung'],
      [Math.abs(way - DAY_STOP) < 0.05, `Stop: ${dec(way, 1)} ATR${Math.abs(way - DAY_STOP) < 0.05 ? '' : ', nach Regel 3'}`],
    ];
  }
  const on = green(lights, bars[t.at]!.t) === true, out = breakout(bars, t.at), low = closes(bars, t.at, 20).low, stop = Math.abs(t.stop / low - 1) < 1e-9;
  return [
    [on, on ? 'Ampel war grün' : 'Ampel war rot'],
    [t.side === 'long', t.side === 'long' ? 'Long' : 'Short: Die Strategie handelt nur Long'],
    [out, out ? 'Schluss über dem 55-Tage-Hoch' : 'Kein Schluss über dem 55-Tage-Hoch'],
    [stop, stop ? 'Stop am tiefsten Schluss der letzten 20 Tage' : 'Stop nicht am tiefsten Schluss der letzten 20 Tage'],
  ];
}
/** Startkerze eines neuen Ausschnitts oder null, wenn hier nichts Neues mehr kommt. seen: Beginn früherer Ausschnitte (Zeit der Kerze). */
export function begin(course: Course, bars: Bar[], lights: Lights, random: () => number, seen: number[]): number | null {
  const last = bars.length - (course === 'day' ? DAY_LIMIT * 3 : 60), apart = course === 'day' ? 86400 : 30 * 86400;
  const fits = (i: number) => i >= LEAD[course] && i < last && !seen.some((t) => Math.abs(t - bars[i]!.t) < apart) && (course === 'day' ? minute(bars[i]!) === 705 : green(lights, bars[i]!.t) !== null);
  let all = bars.map((_, i) => i).filter(fits); // Daytrading beginnt um 12 Uhr UTC, vor dem US-Start
  // Trendfolge: In zwei von drei Ausschnitten kommt bald ein Einstieg, sonst wartet man meistens vergeblich.
  if (course === 'trend' && random() < 2 / 3) {
    const entry = bars.map((_, i) => i >= 55 && signal(course, bars, i, lights) !== null);
    const soon = all.filter((i) => !entry.slice(i - 5, i + 3).some(Boolean) && entry.slice(i + 3, i + 15).some(Boolean));
    if (soon.length) all = soon;
  }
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
