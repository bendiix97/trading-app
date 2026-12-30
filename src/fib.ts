// Fibonacci im Chart: Stufen, Preise und welche Schilder Platz haben. Kein Zugriff auf Anzeige oder Netz.
import { dec } from './format';

export interface Level { r: number; color: string; fill: string } // fill: Fläche von der Stufe davor bis hierher
const GREY = '#868b98';
export const RETRACEMENTS: Level[] = [
  { r: 0, color: GREY, fill: GREY }, { r: 0.236, color: '#f23645', fill: '#f23645' }, { r: 0.382, color: '#f08a00', fill: '#ff9800' }, { r: 0.5, color: '#3fa845', fill: '#4caf50' },
  { r: 0.618, color: '#0a9d85', fill: '#089981' }, { r: 0.667, color: '#e8459b', fill: '#4fc3f7' }, { r: 0.786, color: '#1fa6d6', fill: '#64a0c8' }, { r: 1, color: GREY, fill: '#c98a94' },
  { r: 1.618, color: '#2f6dff', fill: '#7c6cff' }, { r: 2.618, color: '#d6336c', fill: '#f06292' },
];
export const EXTENSIONS: Level[] = [
  { r: 0, color: GREY, fill: GREY }, { r: 0.382, color: '#f08a00', fill: '#ff9800' }, { r: 0.618, color: '#0a9d85', fill: '#089981' }, { r: 1, color: GREY, fill: '#64a0c8' },
  { r: 1.618, color: '#2f6dff', fill: '#7c6cff' }, { r: 2.618, color: '#d6336c', fill: '#f06292' },
];
export type Priced = Level & { price: number };
const priced = (all: Level[], start: number, way: number): Priced[] => all.map((l) => ({ ...l, price: start + way * l.r })).filter((l) => l.price > 0); // Preise unter null gibt es nicht
/** Rücklauf: 0 am zweiten Punkt, 1 am ersten. */
export const retracement = (from: number, to: number) => priced(RETRACEMENTS, to, from - to);
/** Erweiterung: der Weg vom ersten zum zweiten Punkt, angetragen am dritten. */
export const extension = (from: number, to: number, start: number) => priced(EXTENSIONS, start, to - from);

export const levelText = (r: number, price: number, digits: number) => `${dec(r, 3, 0)} (${dec(price, digits)})`;

const FIRST = [0, 1, 0.618, 0.5, 0.382, 0.786, 1.618, 0.236, 2.618, 0.667]; // wer bei wenig Platz sein Schild behält
/** Stufen, deren Schilder mit diesem Abstand übereinander passen. */
export function roomy(all: { r: number; y: number }[], gap: number): number[] {
  const kept: { r: number; y: number }[] = [];
  for (const l of [...all].sort((a, b) => FIRST.indexOf(a.r) - FIRST.indexOf(b.r))) if (kept.every((k) => Math.abs(k.y - l.y) >= gap)) kept.push(l);
  return kept.map((k) => k.r).sort((a, b) => a - b);
}
/** Preisbereich, in dem auch alle Stufen Platz haben. Er wird nie kleiner. */
export function include(prices: number[], from: number, to: number): [number, number] {
  const low = Math.min(...prices), high = Math.max(...prices), air = (Math.max(high, to) - Math.min(low, from)) * 0.1;
  return [low < from ? low - air : from, high > to ? high + air : to];
}
