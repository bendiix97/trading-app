import { describe, expect, it } from 'vitest';
// @ts-expect-error -- reines JavaScript
import { archive, collect, join, pack, toDays } from '../scripts/tageskerzen.mjs';
import type { Bar } from '../src/signals';
import { atrLine, DAY, facts, isLate, parseTrend } from '../src/trend';

const T = 1_700_006_400; // 0 Uhr UTC
const bar = (i: number, c: number, more: Partial<Bar> = {}): Bar => ({ t: T + i * DAY, o: c, h: c + 1, l: c - 1, c, v: 0, ...more });
const flat = (n: number, c = 100) => Array.from({ length: n }, (_, i) => bar(i, c));
const last = (bars: Bar[]) => facts(bars).at(-1)!;

describe('Trendfolge: Bedingungen', () => {
  it('Long 2/2 und gespiegelt Short 2/2', () => {
    const up = last([...flat(220), bar(220, 102)]), down = last([...flat(220), bar(220, 98)]);
    expect(up).toMatchObject({ high20: 101, low20: 99, long: { breakout: true, side: true, met: 2 }, short: { met: 0 }, exitShort: true, exitLong: false });
    expect(down).toMatchObject({ short: { breakout: true, side: true, met: 2 }, long: { met: 0 }, exitLong: true, exitShort: false });
  });
  it('genau auf der Marke reicht nicht', () => { expect(last([...flat(220), bar(220, 101)]).long).toMatchObject({ breakout: false, side: true, met: 1 }); expect(last([...flat(220), bar(220, 99)]).short).toMatchObject({ breakout: false, met: 1 }); });
  it('die eigene Kerze zählt nicht zum Hoch und Tief', () => expect(last([...flat(220), bar(220, 100, { h: 150, l: 50 })])).toMatchObject({ high20: 101, low20: 99 }));
  it('genau 20 und 10 Tage davor', () => {
    const at = (back: number) => last([...flat(220).map((b, i) => (i === 220 - back ? { ...b, h: 130, l: 70 } : b)), bar(220, 100)]);
    expect(at(20)).toMatchObject({ high20: 130, low20: 70, high10: 101, low10: 99 });
    expect(at(21)).toMatchObject({ high20: 101, low20: 99 });
    expect(at(10)).toMatchObject({ high10: 130, low10: 70 });
    expect(at(11)).toMatchObject({ high10: 101, low10: 99 });
  });
  it('erst ab 200 Kerzen Vorlauf', () => { const f = facts(flat(201)); expect(f[199]).toBeNull(); expect(f[200]).not.toBeNull(); });
  it('ATR nach Wilder, von Hand gerechnet', () => { const a = atrLine([bar(0, 10), bar(1, 10), bar(2, 10), bar(3, 10, { h: 14, l: 8 })], 2); expect(a[1]).toBeNaN(); expect(a[2]).toBe(2); expect(a[3]).toBe(4); });
  it('veraltet erst drei Stunden nach dem nächsten Tagesschluss', () => { const next = (T + 2 * DAY) * 1000; expect(isLate(T, next + 2 * 3_600_000)).toBe(false); expect(isLate(T, next + 4 * 3_600_000)).toBe(true); });
});

describe('Trendfolge: gleiche Werte wie im Backtest', () => {
  // Einstiege aus dem Backtest (getrennt in Python gerechnet): Tag, Richtung, Schlusskurs, Stop
  it.each([
    ['btc', '2020-10-10', 'long', 11304, 10623], ['btc', '2022-06-12', 'short', 26529, 29911], ['btc', '2023-01-20', 'long', 22682, 21325], ['btc', '2023-08-17', 'short', 26627, 28285],
  ] as const)('%s %s %s', async (coin, date, side, close, stop) => {
    const bars = parseTrend(await collect(Date.UTC(2026, 11, 26, 12), async () => { throw new Error('offline'); })).coins[coin];
    const f = facts(bars).find((x) => x?.t === Date.parse(date) / 1000)!;
    expect(f.close).toBe(close);
    expect(f[side].met).toBe(2);
    expect(Math.round(f.close + (side === 'long' ? -2 : 2) * f.atr)).toBe(stop);
  });
});

describe('Tageskerzen holen', () => {
  const days = flat(30).map(({ v, ...d }) => d), k = (i: number, c = 100, more = {}) => ({ time: (T + i * DAY) * 1000, open: String(c), high: String(c + 1), low: String(c - 1), close: String(c), ...more });
  const now = T + 32 * DAY + 3600, list = [26, 27, 28, 29, 30, 31, 32].map((i) => k(i));
  const swap = (at: number, x: (typeof list)[0]) => list.map((y, i) => (i === at ? x : y));
  it('hängt fertige Tage an, die laufende Kerze nicht', () => { const d = join(days, list, now); expect(d).toHaveLength(32); expect(d.at(-1).t).toBe(T + 31 * DAY); });
  it('wartet kurz nach Tagesschluss', () => expect(join(days, list, T + 32 * DAY + 60)).toHaveLength(31));
  it('Abweichung, Lücke, Unsinn und fehlender Anschluss sind Fehler', () => {
    expect(() => join(days, swap(0, k(26, 101)), now)).toThrow('passt nicht');
    expect(() => join(days, list.filter((_, i) => i !== 4), now)).toThrow('Lücke');
    expect(() => join(days, swap(4, k(30, 100, { high: '90' })), now)).toThrow('unmöglich');
    expect(() => join(days, list.slice(4), now)).toThrow('Anschluss');
  });
  it('Tage nur mit mindestens 23 Stunden', () => { const h = (n: number) => Array.from({ length: n }, (_, i) => [T + i * 3600, 1, 2, 0.5, 1]); expect(toDays(h(23))).toHaveLength(1); expect(toDays(h(22))).toHaveLength(0); });
  it('Packen verliert nichts', async () => { const a = await archive('eth'), p = parseTrend({ checked: Date.UTC(2027, 0, 1), coins: { btc: pack(a, 1), eth: pack(a, 1), sol: pack(a, 1) } }); expect(p.coins.eth.map(({ v, ...d }) => d)).toEqual(a); });
  it('Ausfall: letzter veröffentlichter Stand mit altem Datum', async () => {
    const old = { checked: 1_798_300_000_000, coins: { btc: { alt: true } } };
    expect(await collect(Date.UTC(2027, 0, 5), async (u: string) => { if (u.includes('github.io')) return old; throw new Error('weg'); })).toBe(old);
  });
  it('falscher Aufbau fällt auf', () => { for (const x of [null, {}, { checked: 1, coins: {} }, { checked: 1.798e12, coins: { btc: { t: 0 } } }]) expect(() => parseTrend(x)).toThrow(); });
});
