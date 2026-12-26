// Liest das Archiv echter Kerzen für die Übungen (public/training, aus scripts/training.mjs). Preise in Dollar.
import type { Bar } from './signals';

/** step: Länge einer Kerze in Sekunden */
export function unpack(x: unknown, step: number): { bars: Bar[]; digits: number } {
  const j = x as { t: number; start: number; digits: number; d: number[] };
  const whole = (v: unknown) => Number.isInteger(v);
  if (!whole(j?.t) || j.t % step || !whole(j.start) || !whole(j.digits) || !Array.isArray(j.d) || j.d.length % 4 || !j.d.every(whole)) throw new Error('Archiv: unerwarteter Aufbau');
  const k = 10 ** j.digits, bars: Bar[] = [];
  let before = j.start;
  for (let i = 0; i < j.d.length; i += 4) {
    const o = before + j.d[i]!, c = o + j.d[i + 1]!;
    bars.push({ t: j.t + (i / 4) * step, o: o / k, c: c / k, h: (Math.max(o, c) + j.d[i + 2]!) / k, l: (Math.min(o, c) - j.d[i + 3]!) / k, v: 0 });
    before = c;
  }
  return { bars, digits: j.digits };
}
