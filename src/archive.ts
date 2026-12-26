// Archiv echter Kerzen für die Übungen, erzeugt von scripts/kerzen.mjs. Preise in Dollar.
import { HOUR, type Bar } from './signals';

export interface Piece { h1: Bar[]; h4: Bar[]; digits: number }
export function readPiece(x: unknown): Piece {
  const j = x as { t: number; start: number; digits: number; d: number[] };
  const whole = (v: unknown) => Number.isInteger(v);
  if (!whole(j?.t) || j.t % HOUR || !whole(j.start) || !whole(j.digits) || !Array.isArray(j.d) || j.d.length % 4 || !j.d.every(whole)) throw new Error('Archiv: unerwarteter Aufbau');
  const k = 10 ** j.digits, h1: Bar[] = [];
  let before = j.start;
  for (let i = 0; i < j.d.length; i += 4) {
    const o = before + j.d[i]!, c = o + j.d[i + 1]!;
    h1.push({ t: j.t + (i / 4) * HOUR, o: o / k, c: c / k, h: (Math.max(o, c) + j.d[i + 2]!) / k, l: (Math.min(o, c) - j.d[i + 3]!) / k, v: 0 });
    before = c;
  }
  return { h1, h4: fourHours(h1), digits: j.digits };
}
/** Fasst je vier volle Stunden zusammen, zu denselben Zeiten wie Kraken (0, 4, 8 … Uhr UTC). */
export function fourHours(h1: Bar[]): Bar[] {
  const first = h1.findIndex((b) => b.t % (4 * HOUR) === 0), out: Bar[] = [];
  for (let i = first; first >= 0 && i + 4 <= h1.length; i += 4) {
    const x = h1.slice(i, i + 4);
    out.push({ t: x[0]!.t, o: x[0]!.o, c: x[3]!.c, h: Math.max(...x.map((b) => b.h)), l: Math.min(...x.map((b) => b.l)), v: 0 });
  }
  return out;
}
