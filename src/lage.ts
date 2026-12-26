// Fakten für den Tab „Lage“: Bewegung, Volumen, Veränderung, Hoch und Tief, 200-Tage-Durchschnitt. Kein Zugriff auf Netz oder Anzeige.
import { atr, type Bar } from './signals';

export const DAYS = 28; // so viele Tage davor dienen als Vergleich
export interface Movement { range: number; usual: number; calmer: number; fast: number | null; strong: boolean }
/**
 * h1: nur geschlossene Stundenkerzen, lückenlos. price: aktueller Kurs. Spannen in Prozent vom Tief.
 * calmer: So viele der 28 Tage davor waren ruhiger. fast: Veränderung in rund 3 Stunden, wenn sie über 4 übliche Kerzenlängen geht.
 * Stark heißt: mehr als 9 von 10 Tagen waren ruhiger, oder es gab gerade eine schnelle Bewegung.
 */
export function movement(h1: Bar[], price: number): Movement | null {
  if (h1.length < (DAYS + 1) * 24) return null;
  const spans = Array.from({ length: DAYS + 1 }, (_, k) => {
    const part = h1.slice(h1.length - (k + 1) * 24, h1.length - k * 24), low = Math.min(...part.map((b) => b.l));
    return (Math.max(...part.map((b) => b.h)) / low - 1) * 100;
  });
  const [range, ...before] = spans as [number, ...number[]], sorted = [...before].sort((a, b) => a - b);
  const start = h1.at(-3)!.o, change = price - start, fast = Math.abs(change) > 4 * atr(h1) ? (change / start) * 100 : null;
  const calmer = before.filter((x) => x < range).length;
  return { range, usual: (sorted[DAYS / 2 - 1]! + sorted[DAYS / 2]!) / 2, calmer, fast, strong: calmer > 0.9 * DAYS || fast !== null };
}
/** Gehandelte Menge der letzten 24 Stunden im Vergleich zum mittleren Tag der 28 Tage davor. 1 heißt: wie üblich. */
export function volume(h1: Bar[]): number | null {
  if (h1.length < (DAYS + 1) * 24) return null;
  const sums = Array.from({ length: DAYS + 1 }, (_, k) => h1.slice(h1.length - (k + 1) * 24, h1.length - k * 24).reduce((s, b) => s + b.v, 0));
  const sorted = sums.slice(1).sort((a, b) => a - b), usual = (sorted[DAYS / 2 - 1]! + sorted[DAYS / 2]!) / 2;
  return usual > 0 ? sums[0]! / usual : null;
}
/** Letzter Tagesschluss gegen den Schluss n Tage davor, in Prozent. d1: nur geschlossene Kerzen. */
export const changeOver = (d1: Bar[], n: number): number | null => (d1.length > n ? (d1.at(-1)!.c / d1.at(-1 - n)!.c - 1) * 100 : null);
/** Hoch und Tief der letzten 30 Tage mit dem laufenden Tag, und wie weit der Kurs davon weg ist (Prozent vom Kurs). */
export function extremes(d1: Bar[], price: number): { high: number; low: number; up: number; down: number } | null {
  if (d1.length < 30) return null;
  const part = d1.slice(-30), high = Math.max(...part.map((b) => b.h)), low = Math.min(...part.map((b) => b.l));
  return { high, low, up: (high / price - 1) * 100, down: (1 - low / price) * 100 };
}
/** Letzter Tagesschluss gegen den Durchschnitt der letzten 200 Tagesschlüsse, Abstand in Prozent. */
export function longTerm(d1: Bar[]): { mean: number; away: number } | null {
  if (d1.length < 200) return null;
  const mean = d1.slice(-200).reduce((s, b) => s + b.c, 0) / 200;
  return { mean, away: (d1.at(-1)!.c / mean - 1) * 100 };
}
