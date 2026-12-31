// Verfolgt einen Übungs-Trade in echten Kerzen: Wurde der Einstieg erreicht, und kam danach zuerst Stop oder Ziel? Kein Zugriff auf Netz oder Anzeige.
import { bornOf, type Trade, type Watch } from './journal';
import type { Bar } from './signals';

export interface Piece { minutes: number; bars: Bar[] }
export type Step = Bar & { minutes: number };
export interface Hit { how: 'stop' | 'target'; at: number; minutes: number; both: boolean } // both: Stop und Ziel in derselben Kerze
export interface Followed { watch: Watch; hit: Hit | null; unclear: boolean }

/** Setzt feine und grobe Kerzen lückenlos zusammen, fein wo möglich. Reihenfolge: feinste zuerst. */
export function stitch(pieces: Piece[]): Step[] {
  let all: Step[] = [];
  for (const { minutes, bars } of pieces) {
    const first = all[0]?.t ?? Infinity;
    const older = bars.filter((b) => b.t < first).map((b) => ({ ...b, minutes }));
    const end = older.length ? older.at(-1)!.t + minutes * 60 : 0;
    all = [...older, ...all.filter((b) => b.t >= end)];
  }
  return all;
}

const widen = (seen: [number, number] | null, b: Bar): [number, number] => (seen ? [Math.min(seen[0], b.l), Math.max(seen[1], b.h)] : [b.l, b.h]);
/** Holt „seen“ für einen fertigen Trade nach. Es zählen nur Kerzen, die ganz zwischen Einstieg und Ausstieg liegen. undefined: So weit reichen die Kerzen nicht zurück. */
export function seenBetween(steps: Step[], from: number, to: number): [number, number] | null | undefined {
  if (!steps.length || steps[0]!.t * 1000 > from) return undefined;
  return steps.filter((b) => b.t * 1000 > from && b.t * 1000 + b.minutes * 60_000 <= to).reduce(widen, null as [number, number] | null);
}

export const startOf = (t: Trade) => t.watch?.until ?? bornOf(t);

export function follow(t: Trade, steps: Step[]): Followed {
  const old = t.watch ?? { filled: null, until: bornOf(t) };
  const goal = t.target!; // ohne Ziel (Trendfolge) prüft trendJournal.ts
  const unclear: Followed = { watch: old, hit: null, unclear: true };
  const from = startOf(t), long = t.side === 'long', born = t.manual?.at ?? bornOf(t);
  if (!steps.length || steps[0]!.t * 1000 > from) return unclear; // der Anfang fehlt
  let { filled, seen } = old;
  const watch = (until: number): Watch => ({ filled, until, ...(seen === undefined ? {} : { seen }) });
  for (let i = 0; i < steps.length; i++) {
    const b = steps[i]!, start = b.t * 1000;
    if (start + b.minutes * 60_000 <= from) continue;
    const early = start < born; // die Kerze enthält auch Kurse von vor dem Eintragen oder Starten
    const before = start <= born ? b.o : steps[i - 1]?.c ?? b.o;
    if (filled === null) {
      if (Math.min(b.l, before) > t.entry || Math.max(b.h, before) < t.entry) continue;
      if (early && b.minutes > 5 && t.since === undefined) return unclear; // nachgetragen steht der Beginn fest, der Einstieg darf in dieser Kerze liegen
      filled = Math.max(start, bornOf(t));
      seen = null;
    }
    const stop = long ? b.l <= t.stop : b.h >= t.stop;
    const target = long ? b.h >= goal : b.l <= goal;
    if (!stop && !target) {
      if (seen !== undefined && start > filled) seen = widen(seen, b); // die Kerze mit dem Einstieg enthält auch Kurse von davor
      continue;
    }
    if (early) return unclear;
    if (!t.manual && start <= filled) { // Einstieg in derselben Kerze: zählt nur, was sicher danach kam
      const sure = stop ? (long ? before >= t.entry : before <= t.entry) : (long ? before <= t.entry : before >= t.entry);
      if (!sure) return unclear;
    }
    return { watch: watch(Math.max(from, start)), hit: { how: stop ? 'stop' : 'target', at: start, minutes: b.minutes, both: stop && target }, unclear: false };
  }
  return { watch: watch(Math.max(from, steps.at(-1)!.t * 1000)), hit: null, unclear: false };
}
