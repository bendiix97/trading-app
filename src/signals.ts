// Bausteine für Kerzen: geschlossene Kerzen, EMA, ATR. Kein Zugriff auf Anzeige oder Netz.

export interface Bar { t: number; o: number; h: number; l: number; c: number; v: number; a?: number } // t: Beginn in Sekunden, a: Durchschnittspreis
export const HOUR = 3600;

const GRACE = 300;
/**
 * Lässt die letzte Kerze immer weg: Sie lief beim Abruf noch, auch wenn ihre Stunde inzwischen vorbei ist.
 * Ist die jüngste geschlossene Kerze zu alt oder fehlt eine dazwischen: null.
 */
export function closedBars(bars: Bar[], interval: number, now: number): Bar[] | null {
  const closed = bars.slice(0, -1);
  const last = closed.at(-1);
  if (!last || closed.length < 100) return null;
  const since = now / 1000 - (last.t + interval);
  if (since < -GRACE || since >= interval + GRACE) return null;
  return closed.every((b, i) => i === 0 || b.t - closed[i - 1]!.t === interval) ? closed : null;
}

/** Gleitender Durchschnitt (EMA), gestartet mit dem einfachen Durchschnitt der ersten n Werte. */
export function ema(values: number[], n: number): number[] {
  const out: number[] = [];
  let e = 0;
  values.forEach((v, i) => {
    if (i < n) e += v / n; else e += (v - e) * (2 / (n + 1));
    out.push(i < n - 1 ? NaN : e);
  });
  return out;
}
/** Übliche Kerzenlänge (ATR, 14 Kerzen nach Wilder). */
export function atr(bars: Bar[], n = 14): number {
  let a = 0;
  for (let i = 1; i < bars.length; i++) {
    const b = bars[i]!, p = bars[i - 1]!.c;
    const tr = Math.max(b.h, p) - Math.min(b.l, p);
    a = i <= n ? a + tr / n : a + (tr - a) / n;
  }
  return a;
}
