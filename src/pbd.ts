// PbD-Strategie (Volumenprofil-Formen P, b, D): Profil, Linien, Setups A bis F und Auswertung. Kein Zugriff auf Anzeige oder Netz.
// Die Regeln stehen am Ende von SPEC.md. Nicht ändern und nicht optimieren.
import type { Bar } from './signals';

export type Side = 'long' | 'short';
export type Form = 'P' | 'b' | 'D' | 'unklar';
export type Setup = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export const SETUPS: readonly Setup[] = ['A', 'B', 'C', 'D', 'E', 'F'];
export const LEVELS = 50; // Preisstufen je Tag, fest
export const DAY = 86400, STEP = 900, PER_DAY = DAY / STEP;
export const SHARE = 0.7, PAD = 0.0005, RATIO = 1.5, VOLUME = 1.5, BEFORE = 20, MAX_EDGE = 2, FEE = 0.05; // FEE: Prozent je Seite

/** Volumen je Preisstufe, von oben nach unten. Näherung: Das Volumen jeder Kerze wird gleichmäßig über Hoch bis Tief verteilt. */
export function profile(bars: Bar[], levels = LEVELS): number[] {
  const high = Math.max(...bars.map((b) => b.h)), low = Math.min(...bars.map((b) => b.l)), size = (high - low) / levels, out: number[] = Array(levels).fill(0);
  const at = (p: number) => Math.max(0, Math.min(levels - 1, Math.floor((high - p) / size)));
  if (!(size > 0)) return out;
  for (const b of bars) {
    const from = at(b.h), to = at(b.l);
    if (from === to) { out[from]! += b.v; continue; }
    for (let i = from; i <= to; i++) out[i]! += b.v * Math.max(0, Math.min(b.h, high - i * size) - Math.max(b.l, high - (i + 1) * size)) / (b.h - b.l);
  }
  return out;
}
/** Nummern der Stufen (0 = oberste): POC, oberer und unterer Rand der Value Area. Bei Gleichstand zählt die obere Stufe. */
export function valueArea(volumes: number[]): [poc: number, top: number, bottom: number] {
  const all = volumes.reduce((s, v) => s + v, 0), poc = volumes.indexOf(Math.max(...volumes));
  let top = poc, bottom = poc, sum = volumes[poc]!;
  while (sum < SHARE * all - 1e-9 * all && (top > 0 || bottom < volumes.length - 1)) {
    const up = volumes[top - 1] ?? -1, down = volumes[bottom + 1] ?? -1;
    if (up >= down) { top--; sum += up; } else { bottom++; sum += down; }
  }
  return [poc, top, bottom];
}
/** Fertige Linien eines ganzen Tages. poc: Mitte der Stufe. */
export interface Lines { open: number; high: number; low: number; poc: number; vah: number; val: number; form: Form }
export function linesOf(open: number, high: number, low: number, [poc, top, bottom]: readonly [number, number, number], levels = LEVELS): Lines {
  const size = (high - low) / levels, line = high - (poc + 0.5) * size;
  return { open, high, low, poc: line, vah: high - top * size, val: high - (bottom + 1) * size, form: formOf(open, high, low, line) };
}
export function formOf(open: number, high: number, low: number, poc: number): Form {
  const third = (p: number) => { const x = (p - low) / (high - low); return x > 2 / 3 ? 'oben' : x < 1 / 3 ? 'unten' : 'mitte'; };
  if (!(high > low)) return 'unklar';
  const o = third(open), p = third(poc);
  return p === 'mitte' ? 'D' : o === 'unten' && p === 'oben' ? 'P' : o === 'oben' && p === 'unten' ? 'b' : 'unklar';
}

// Regeln in dieser Reihenfolge. Ein Fall zählt bei der ersten, an der er scheitert.
export type Fail = 'Form' | 'VAL/VAH' | 'D vorbei' | 'Uhrzeit' | 'Volumen' | '1,5-Regel' | '2 je Rand' | 'Position offen';
/** Ein Muster an der Kerze i. fail: null heißt Einstieg zum Schluss dieser Kerze. */
export interface Signal { i: number; setup: Setup; side: Side; entry: number; stop: number; target: number; fail: Fail | null }
export interface Trade extends Signal { out: number; price: number; how: 'stop' | 'target' | 'time' }
/** Zeiten in Sekunden, bezogen auf den Kerzenschluss. Einstieg von from an und vor to, zu to wird geschlossen. */
export interface Hours { from: number; to: number }
const SIDE: Record<Setup, Side> = { A: 'long', B: 'short', C: 'short', D: 'long', E: 'short', F: 'long' };
const FORM: Record<Setup, Form> = { A: 'P', B: 'b', C: 'P', D: 'b', E: 'D', F: 'D' };

/**
 * Spielt einen Tag Kerze für Kerze durch. l: Linien vom Vortag. before: Kerzen direkt davor, nur für das Durchschnittsvolumen.
 * Bei jeder Kerze ist nur bekannt, was bis zu ihrem Schluss geschah.
 */
export function playDay(l: Lines, before: Bar[], day: Bar[], hours: Hours): { signals: Signal[]; trades: Trade[]; open: Signal | null } {
  const signals: Signal[] = [], trades: Trade[] = [], known = before.slice(-BEFORE - 1), offset = known.length;
  let pos: Signal | null = null, below = 0, above = 0, outside = 0, over = false, lost = false, gained = false;
  let dip: number | null = null, peak: number | null = null; // laufender Rücksetzer (A) und seine Spiegelung (B)
  const taken = { E: 0, F: 0 };
  for (let i = 0; i < day.length; i++) {
    const b = day[i]!, end = b.t + STEP;
    known.push(b);
    if (pos) {
      const t = settle(pos, b, i, end >= hours.to);
      if (t) { trades.push(t); pos = null; }
    }
    below = b.c < l.val ? below + 1 : 0;
    above = b.c > l.vah ? above + 1 : 0;
    outside = below || above ? outside + 1 : 0;
    if (below) lost = true;
    if (above) gained = true;
    if (outside >= 2) over = true;
    const loud = () => [offset + i, offset + i - 1].some((k) => k >= BEFORE && known[k]!.v >= (VOLUME * known.slice(k - BEFORE, k).reduce((s, x) => s + x.v, 0)) / BEFORE);
    const found: [Setup, number, number, Fail | null][] = []; // Setup, Stop, Ziel, eigene Regel verletzt
    // A und B: Rücksetzer hinter den POC und Schluss zurück
    if (b.c < l.poc) dip = Math.min(dip ?? Infinity, b.l);
    else if (dip !== null && b.c > l.poc) { found.push(['A', Math.min(dip, b.l) * (1 - PAD), l.high, lost ? 'VAL/VAH' : null]); dip = null; }
    else if (dip !== null) dip = Math.min(dip, b.l);
    if (b.c > l.poc) peak = Math.max(peak ?? -Infinity, b.h);
    else if (peak !== null && b.c < l.poc) { found.push(['B', Math.max(peak, b.h) * (1 + PAD), l.low, gained ? 'VAL/VAH' : null]); peak = null; }
    else if (peak !== null) peak = Math.max(peak, b.h);
    // C und D: genau beim zweiten Schluss in Folge
    if (below === 2) found.push(['C', l.val * (1 + PAD), l.low, loud() ? null : 'Volumen']);
    if (above === 2) found.push(['D', l.vah * (1 - PAD), l.high, loud() ? null : 'Volumen']);
    // E und F: Docht über den Rand, Schluss zurück
    if (b.h > l.vah && b.c < l.vah) found.push(['E', b.h * (1 + PAD), l.poc, over ? 'D vorbei' : null]);
    if (b.l < l.val && b.c > l.val) found.push(['F', b.l * (1 - PAD), l.poc, over ? 'D vorbei' : null]);
    for (const [setup, stop, target, own] of found) {
      const side = SIDE[setup], sign = side === 'long' ? 1 : -1, risk = (b.c - stop) * sign, way = (target - b.c) * sign;
      const fail: Fail | null = l.form !== FORM[setup] ? 'Form' : own && own !== 'Volumen' ? own : end < hours.from || end >= hours.to ? 'Uhrzeit' : own
        ?? (!(risk > 0) || way < RATIO * risk ? '1,5-Regel' : (setup === 'E' || setup === 'F') && taken[setup] >= MAX_EDGE ? '2 je Rand' : pos ? 'Position offen' : null);
      const s: Signal = { i, setup, side, entry: b.c, stop, target, fail };
      signals.push(s);
      if (fail) continue;
      pos = s;
      if (setup === 'E' || setup === 'F') taken[setup]++;
    }
  }
  return { signals, trades, open: pos };
}
/** Endet die Position in dieser Kerze? Der Stop zählt vor dem Ziel. Springt der Kurs über den Stop, gilt die schlechtere Eröffnung. */
export function settle(s: Signal, b: Bar, i: number, last: boolean): Trade | null {
  const long = s.side === 'long';
  if (long ? b.l <= s.stop : b.h >= s.stop) return { ...s, out: i, how: 'stop', price: long ? Math.min(s.stop, b.o) : Math.max(s.stop, b.o) };
  if (long ? b.h >= s.target : b.l <= s.target) return { ...s, out: i, how: 'target', price: s.target };
  return last ? { ...s, out: i, how: 'time', price: b.c } : null;
}
/** Ergebnis in R nach Gebühren. 1 R ist der Weg vom Einstieg zum Stop, ohne Gebühren. Ein Stop kostet deshalb mehr als 1 R. */
export function rOf(t: Pick<Trade, 'side' | 'entry' | 'stop' | 'price'>, fee = FEE): number {
  return ((t.price - t.entry) * (t.side === 'long' ? 1 : -1) - ((t.entry + t.price) * fee) / 100) / Math.abs(t.entry - t.stop);
}

const hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', hourCycle: 'h23' });
/** Handelszeit eines UTC-Tages in deutscher Zeit. day: Beginn des Tages (0 Uhr UTC) in Sekunden. */
export function berlinHours(day: number, from = 17, to = 23): Hours {
  const shift = Number(hour.format((day + DAY / 2) * 1000)) - 12; // 1 im Winter, 2 im Sommer
  return { from: day + (from - shift) * 3600, to: day + (to - shift) * 3600 };
}
export const wholeDay = (day: number): Hours => ({ from: day, to: day + DAY });

export interface Stats { n: number; wins: number; mean: number; sum: number; drawdown: number; error: number | null }
/** drawdown: größter Rückgang der Summe vom letzten Höchststand. error: Standardfehler des Durchschnitts. */
export function stats(list: number[]): Stats {
  const n = list.length, sum = list.reduce((s, r) => s + r, 0), mean = n ? sum / n : 0;
  let at = 0, top = 0, drawdown = 0;
  for (const r of list) { at += r; top = Math.max(top, at); drawdown = Math.max(drawdown, top - at); }
  return { n, wins: list.filter((r) => r > 0).length, mean, sum, drawdown, error: n > 1 ? Math.sqrt(list.reduce((s, r) => s + (r - mean) ** 2, 0) / (n - 1) / n) : null };
}
