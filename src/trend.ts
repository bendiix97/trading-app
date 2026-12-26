// Strategie 4, Trendfolge im Tageschart. Einzige Stelle für diese Regeln, gleiche Formeln wie im Backtest. Kein Zugriff auf Netz oder Anzeige.
import { unpack } from './archive';
import type { Coin } from './coins';
import { ema, type Bar } from './signals';

export const DAY = 86400;
const IN = 20, OUT = 10, ATR = 20, EMA = 200;
export interface Trend { time: number; coins: Record<Coin, Bar[]> } // nur geschlossene Tageskerzen, Tagesschluss 0 Uhr UTC

export function parseTrend(x: unknown): Trend {
  const j = x as { checked: number; coins: Record<Coin, unknown> };
  if (typeof j?.checked !== 'number' || !(j.checked > 1.6e12 && j.checked < 4e12)) throw new Error('Tageskerzen: unerwarteter Aufbau');
  const one = (c: Coin) => {
    const { bars } = unpack(j.coins?.[c], DAY);
    if (bars.length <= EMA || bars.some((b) => !(b.l > 0) || b.h < b.l) || (bars.at(-1)!.t + DAY) * 1000 > j.checked) throw new Error('Tageskerzen: unmögliche Kerze');
    return bars;
  };
  return { time: j.checked, coins: { btc: one('btc'), eth: one('eth'), sol: one('sol') } };
}

/** Übliche Kerzenlänge nach Wilder, ein Wert je Kerze. Vor der 20. Kerze NaN. */
export function atrLine(bars: Bar[], n = ATR): number[] {
  let a = 0;
  return bars.map((b, i) => {
    if (!i) return NaN;
    const before = bars[i - 1]!.c, tr = Math.max(b.h, before) - Math.min(b.l, before);
    a = i <= n ? a + tr / n : a + (tr - a) / n;
    return i < n ? NaN : a;
  });
}

export interface Facts {
  t: number; close: number; high20: number; low20: number; high10: number; low10: number; ema200: number; atr: number;
  long: { breakout: boolean; side: boolean; met: number }; short: { breakout: boolean; side: boolean; met: number };
  exitLong: boolean; exitShort: boolean; // Schluss unter dem 10-Tage-Tief bzw. über dem 10-Tage-Hoch
}
/** Stand nach dem Schluss jeder Kerze. Hochs und Tiefs stammen aus den Tagen davor, die Kerze selbst zählt nicht mit. null: zu wenig Kerzen. */
export function facts(bars: Bar[]): (Facts | null)[] {
  const e = ema(bars.map((b) => b.c), EMA), a = atrLine(bars);
  return bars.map((b, i) => {
    if (i < EMA) return null;
    const high = (n: number) => Math.max(...bars.slice(i - n, i).map((x) => x.h)), low = (n: number) => Math.min(...bars.slice(i - n, i).map((x) => x.l));
    const high20 = high(IN), low20 = low(IN), high10 = high(OUT), low10 = low(OUT), ema200 = e[i]!;
    const both = (breakout: boolean, side: boolean) => ({ breakout, side, met: Number(breakout) + Number(side) });
    return {
      t: b.t, close: b.c, high20, low20, high10, low10, ema200, atr: a[i]!,
      long: both(b.c > high20, b.c > ema200), short: both(b.c < low20, b.c < ema200), exitLong: b.c < low10, exitShort: b.c > high10,
    };
  });
}
/** Fehlt schon mindestens eine Tageskerze? Der Abruf braucht nach dem Tagesschluss etwas Zeit, deshalb drei Stunden Luft. */
export const isLate = (lastDay: number, now: number) => now / 1000 - (lastDay + 2 * DAY) > 3 * 3600;
