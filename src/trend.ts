// Strategie 4, Trendfolge im Tageschart. Einzige Stelle für diese Regeln, gleiche Formeln wie im Backtest. Kein Zugriff auf Netz oder Anzeige.
import { unpack } from './archive';
import type { Side } from './calc';
import type { Coin } from './coins';
import { ema, type Bar } from './signals';

export const DAY = 86400;
const IN = 20, OUT = 10, ATR = 20, EMA = 200;
/** Coins für Übungs-Trades */
export type TrendCoin = 'btc' | 'eth';
export const isTrendCoin = (c: unknown): c is TrendCoin => c === 'btc' || c === 'eth';
type FundingDays = Map<number, { sum: number; hours: number }>; // je Tag: Dollar je Coin (positiv: Long zahlt), gelieferte Stunden
export interface Trend { time: number; coins: Record<Coin, Bar[]>; funding: Record<TrendCoin, FundingDays> } // nur geschlossene Tageskerzen, Tagesschluss 0 Uhr UTC

export function parseTrend(x: unknown): Trend {
  const j = x as { checked: number; coins: Record<Coin, unknown>; funding: Record<TrendCoin, unknown> };
  if (typeof j?.checked !== 'number' || !(j.checked > 1.6e12 && j.checked < 4e12)) throw new Error('Tageskerzen: unerwarteter Aufbau');
  const one = (c: Coin) => {
    const { bars } = unpack(j.coins?.[c], DAY);
    if (bars.length <= EMA || bars.some((b) => !(b.l > 0) || b.h < b.l) || (bars.at(-1)!.t + DAY) * 1000 > j.checked) throw new Error('Tageskerzen: unmögliche Kerze');
    return bars;
  };
  const fund = (c: TrendCoin): FundingDays => {
    const list = j.funding?.[c];
    if (!Array.isArray(list)) throw new Error('Funding: unerwarteter Aufbau');
    return new Map(list.map((d: unknown) => {
      if (!Array.isArray(d) || !d.every((v) => typeof v === 'number' && Number.isFinite(v)) || d.length !== 3 || d[0] % DAY || d[2] < 1 || d[2] > 24) throw new Error('Funding: unmöglicher Wert');
      return [d[0], { sum: d[1], hours: d[2] }];
    }));
  };
  return { time: j.checked, coins: { btc: one('btc'), eth: one('eth'), sol: one('sol') }, funding: { btc: fund('btc'), eth: fund('eth') } };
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
export interface Position { side: Side; t: number; entry: number; stop: number } // t: Beginn der Einstiegskerze, eingestiegen wird zu ihrem Schluss
export type How = 'stop' | 'trail';
export interface Closed extends Position { out: number; price: number; how: How } // out: Beginn der Kerze, in der es endete
/** Endet die Position in dieser Kerze? Zuerst zählt der Stop (Hoch oder Tief berührt ihn, bei einem Sprung die schlechtere Eröffnung), sonst der Tagesschluss. */
function ends(p: Position, b: Bar, f: Facts): { price: number; how: How } | null {
  const long = p.side === 'long';
  if (long ? b.l <= p.stop : b.h >= p.stop) return { price: long ? Math.min(b.o, p.stop) : Math.max(b.o, p.stop), how: 'stop' };
  return (long ? f.exitLong : f.exitShort) ? { price: b.c, how: 'trail' } : null;
}
export function follow(p: Position, bars: Bar[], all = facts(bars)): Closed | null {
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i]!, f = all[i];
    if (!f || b.t <= p.t) continue;
    const end = ends(p, b, f);
    if (end) return { ...p, out: b.t, ...end };
  }
  return null;
}
/** Die ganze Strategie wie im Backtest: Einstieg an jedem Tag mit 2/2, solange nichts offen ist. Endet ein Trade, zählt derselbe Tagesschluss schon wieder. */
export function strategy(bars: Bar[], all = facts(bars)): { done: Closed[]; open: Position | null } {
  const done: Closed[] = [];
  let open: Position | null = null;
  bars.forEach((b, i) => {
    const f = all[i];
    if (!f) return;
    const end = open && ends(open, b, f);
    if (open && end) { done.push({ ...open, out: b.t, ...end }); open = null; }
    const side: Side | null = f.long.met === 2 ? 'long' : f.short.met === 2 ? 'short' : null;
    if (!open && side) open = { side, t: b.t, entry: f.close, stop: f.close + (side === 'long' ? -2 : 2) * f.atr };
  });
  return { done, open };
}
/** Marke, die der nächste Tagesschluss überqueren muss, damit der Trade endet. Die letzte Kerze zählt schon mit. */
export const nextExit = (side: Side, bars: Bar[]) => (side === 'long' ? Math.min(...bars.slice(-OUT).map((b) => b.l)) : Math.max(...bars.slice(-OUT).map((b) => b.h)));

export interface Now { facts: Facts; position: Position | null; exit: number | null; fresh: Position | null } // fresh: Einstieg der Strategie zum letzten Tagesschluss
let known: { from: Trend; of: Partial<Record<Coin, Omit<Now, 'fresh'>>> } | null = null; // nur neu rechnen, wenn neue Kerzen da sind
export function standing(data: Trend, coin: Coin, now: number): Now {
  if (known?.from !== data) known = { from: data, of: {} };
  const bars = data.coins[coin];
  const s = (known.of[coin] ??= (() => { const all = facts(bars), { open } = strategy(bars, all); return { facts: all.at(-1)!, position: open, exit: open && nextExit(open.side, bars) }; })());
  // Nach dem nächsten Tagesschluss ist dieser Einstieg vorbei, auch wenn die neue Kerze noch fehlt.
  return { ...s, fresh: s.position?.t === s.facts.t && now / 1000 < s.facts.t + 2 * DAY ? s.position : null };
}
/** Funding in Dollar je Coin für die Tage nach dem Einstieg bis einschließlich `to`. Positiv: gezahlt. missing: Stunden, die Kraken nicht liefert. */
export function fundingOf(p: Position, days: FundingDays, to: number): { cost: number; missing: number } {
  let sum = 0, missing = 0;
  for (let t = p.t + DAY; t <= to; t += DAY) { const d = days.get(t); sum += d?.sum ?? 0; missing += 24 - (d?.hours ?? 0); }
  return { cost: p.side === 'long' ? sum : -sum, missing };
}

/** Fehlt schon mindestens eine Tageskerze? Der Abruf braucht nach dem Tagesschluss etwas Zeit, deshalb drei Stunden Luft. */
export const isLate = (lastDay: number, now: number) => now / 1000 - (lastDay + 2 * DAY) > 3 * 3600;
