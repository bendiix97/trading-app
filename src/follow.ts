// Verfolgt einen Übungs-Trade in echten Kerzen: Wurde der Einstieg erreicht, und kam danach zuerst Stop oder Ziel? Kein Zugriff auf Netz oder Anzeige.
import type { Trade, Watch } from './journal';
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

export const startOf = (t: Trade) => t.watch?.until ?? t.createdAt;

export function follow(t: Trade, steps: Step[]): Followed {
  const old = t.watch ?? { filled: null, until: t.createdAt };
  const goal = t.target!; // ohne Ziel (Trendfolge) prüft trendJournal.ts
  const unclear: Followed = { watch: old, hit: null, unclear: true };
  const from = startOf(t), long = t.side === 'long', born = t.manual?.at ?? t.createdAt;
  if (!steps.length || steps[0]!.t * 1000 > from) return unclear; // der Anfang fehlt
  let filled = old.filled;
  for (let i = 0; i < steps.length; i++) {
    const b = steps[i]!, start = b.t * 1000;
    if (start + b.minutes * 60_000 <= from) continue;
    const early = start < born; // die Kerze enthält auch Kurse von vor dem Eintragen oder Starten
    const before = early ? b.o : steps[i - 1]?.c ?? b.o;
    if (filled === null) {
      if (Math.min(b.l, before) > t.entry || Math.max(b.h, before) < t.entry) continue;
      if (early && b.minutes > 5) return unclear;
      filled = Math.max(start, t.createdAt);
    }
    const stop = long ? b.l <= t.stop : b.h >= t.stop;
    const target = long ? b.h >= goal : b.l <= goal;
    if (!stop && !target) continue;
    if (early) return unclear;
    if (!t.manual && start <= filled) { // Einstieg in derselben Kerze: zählt nur, was sicher danach kam
      const sure = stop ? (long ? before >= t.entry : before <= t.entry) : (long ? before <= t.entry : before >= t.entry);
      if (!sure) return unclear;
    }
    return { watch: { filled, until: Math.max(from, start) }, hit: { how: stop ? 'stop' : 'target', at: start, minutes: b.minutes, both: stop && target }, unclear: false };
  }
  return { watch: { filled, until: Math.max(from, steps.at(-1)!.t * 1000) }, hit: null, unclear: false };
}
