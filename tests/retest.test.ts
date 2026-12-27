import { describe, expect, it } from 'vitest';
// @ts-expect-error: Skript ohne Typen
import { history } from '../scripts/pbd-linien.mjs';
import type { Candle } from '../src/chartTools';
import { fromFile, toFile } from '../src/journal';
import { create, dayEnd, depth, isRetest, measure, parseBars, summary, waits, type Retest } from '../src/retest';

const Q = 900_000, D = Date.UTC(2026, 11, 27), LINES = { open: 1, high: 1200, low: 800, poc: 980, vah: 1000, val: 900, form: 'b' as const };
const bar = (i: number, low: number, high: number, close = (low + high) / 2): Candle => ({ timestamp: D + i * Q, open: (low + high) / 2, high, low, close, volume: 1 });
const make = (p: object = {}, side: 'long' | 'short' = 'long') => create({ side, time: D, ...(side === 'long' ? { entry: 1010, stop: 950, target: 1100 } : { entry: 890, stop: 950, target: 800 }), ...p }, LINES, [], D + 5 * Q, 'abcdefgh-1') as Retest;
const run = (t: Retest, bars: Candle[], checked = D + 20 * Q) => ({ ...t, result: measure(t, bars, checked) });

describe('Retest-Test eintragen', () => {
  it('übernimmt Linien, merkt nachträgliche Einträge', () => {
    expect(make()).toMatchObject({ at: D, late: true, vah: 1000, val: 900, poc: 980, form: 'b' });
    expect(make({ time: D + 5 * Q + 7 })).toMatchObject({ at: D + 5 * Q, late: false });
    expect(make({ time: D + 40 * Q })).toMatchObject({ at: D + 5 * Q, late: false }); // rechts neben den Kerzen: ab jetzt
  });
  it('nur heute, nur mit Linien, nicht doppelt', () => {
    expect(make({ time: D - Q })).toMatch(/nur mit Kerzen von heute/);
    expect(make({ time: NaN })).toMatch(/nur mit Kerzen von heute/);
    expect(make({ stop: 1020 })).toMatch(/passen nicht/);
    const x = { side: 'long' as const, time: D, entry: 1010, stop: 950, target: 1100 };
    expect(create(x, null, [], D, 'abcdefgh')).toMatch(/Ohne aktuelle Linien/);
    expect(create(x, LINES, [make()], D + Q, 'abcdefgh')).toMatch(/steht schon/);
    expect(create({ ...x, stop: 940 }, LINES, [make()], D + Q, 'abcdefgh')).toMatchObject({ stop: 940 });
  });
});

describe('Retest-Test messen', () => {
  it('Tiefe erst nach der Einstiegskerze', () => {
    const t = run(make(), [bar(0, 960, 1005), bar(1, 970, 1015), bar(2, 990, 1030), bar(3, 994, 1040)]);
    expect(t.result).toMatchObject({ filled: D + Q, deep: { price: 990, at: D + 2 * Q }, hit: null, done: false, missing: 0, until: D + 4 * Q });
    expect(depth(t)).toBe(10);
  });
  it('Linie nicht berührt: Tiefe unter 0', () => expect(depth(run(make(), [bar(0, 1005, 1015), bar(1, 1008, 1030)]))).toBe(-8));
  it('Einstieg über einen Sprung zwischen zwei Kerzen', () => {
    expect(run(make(), [bar(0, 990, 1005, 1005), bar(1, 1012, 1030), bar(2, 1011, 1020)]).result!.filled).toBe(D + Q);
    expect(run(make(), [bar(0, 990, 1005, 1005), bar(2, 1012, 1030)]).result!.filled).toBeNull(); // dazwischen fehlt eine Kerze
  });
  it('Stop, danach misst er weiter bis zum Ziel', () => {
    const t = run(make(), [bar(0, 1005, 1015), bar(1, 948, 1012), bar(2, 930, 990), bar(3, 980, 1100), bar(4, 700, 1100)]);
    expect(t.result).toMatchObject({ hit: { how: 'stop', at: D + Q }, later: D + 3 * Q, deep: { price: 930 }, done: true, until: D + 4 * Q });
    expect(waits(t)).toBe(false);
  });
  it('Ziel zuerst beendet die Messung', () => expect(run(make(), [bar(0, 1005, 1015), bar(1, 995, 1050), bar(2, 1040, 1101), bar(3, 800, 1000)]).result).toMatchObject({ hit: { how: 'target' }, deep: { price: 995 }, later: null, done: true }));
  it('beides in einer Kerze: Reihenfolge unbekannt', () => {
    expect(run(make(), [bar(0, 1005, 1015), bar(1, 940, 1110)]).result).toMatchObject({ hit: { how: 'both' }, done: true });
    expect(run(make(), [bar(0, 940, 1015), bar(1, 1005, 1020)]).result).toMatchObject({ unsure: true, hit: null });
  });
  it('Short gespiegelt am VAL', () => {
    const t = run(make({}, 'short'), [bar(0, 885, 895), bar(1, 860, 912), bar(2, 799, 880)]);
    expect(t.result).toMatchObject({ deep: { price: 912, at: D + Q }, hit: { how: 'target' }, done: true });
    expect(depth(t)).toBe(12);
    expect(depth(run(make({}, 'short'), [bar(0, 885, 895), bar(1, 860, 893)]))).toBe(-7);
  });
  it('fehlende Kerzen werden gezählt und später nachgeholt', () => {
    const t = run(make(), [bar(0, 1005, 1015), bar(1, 995, 1020), bar(4, 990, 1020)]);
    expect(t.result).toMatchObject({ missing: 2, done: false });
    const end = dayEnd(t), all = Array.from({ length: 96 }, (_, i) => bar(i, 1000, 1020));
    expect(run(t, all.filter((_, i) => i !== 50), end + Q).result).toMatchObject({ done: true, missing: 1, until: end });
    expect(waits(run(t, all.filter((_, i) => i !== 50), end + Q))).toBe(true);
    expect(waits(run(t, [...all, bar(96, 500, 600)], end + 2 * Q))).toBe(false); // der nächste Tag zählt nicht
    expect(run(t, all.slice(0, 95), end + 60_000).result).toMatchObject({ done: false }); // letzte Kerze kommt erst noch
    expect(run(t, all, end).result).toMatchObject({ done: true });
  });
  it('Kerzen gibt es nicht mehr oder noch nicht', () => {
    expect(measure(make(), [bar(1, 1, 2)], D + 9 * Q)).toBeNull();
    expect(measure(make(), [], D)).toBeNull();
    expect(measure(make({ time: D + 5 * Q }), [bar(0, 1005, 1015)], D + Q)).toMatchObject({ until: D + 5 * Q, missing: 0, filled: null, done: false });
  });
});

describe('Übersicht, Sicherung und Datei', () => {
  const done = (low: number, id: string, late = false): Retest => ({ ...run(make(), [bar(0, 1005, 1015), bar(1, low, 1101)]), id, late });
  it('Mitte, Höchstwert, nicht berührt', () => {
    const open = run(make(), [bar(0, 1005, 1015), bar(1, 900, 1020)]), holes = run(make(), [bar(0, 1005, 1015), bar(2, 960, 1101)]);
    expect(summary([done(990, 'a'), done(970, 'b', true), done(1004, 'c'), done(996, 'd'), open, holes], 'long')).toEqual({ side: 'long', count: 4, late: 1, untouched: 1, median: 7, most: 30, skipped: 1 });
    expect(summary([open], 'long')).toBeNull();
    expect(summary([done(990, 'a')], 'short')).toBeNull();
  });
  it('Sicherung hin und zurück, Beschädigtes wird abgelehnt', () => {
    const t = done(990, 'abcdefgh-2');
    expect(isRetest(JSON.parse(JSON.stringify(t)))).toBe(true);
    expect(fromFile(toFile(6, [], [t, make()])).tests).toEqual([t, make()]);
    expect(fromFile(toFile(6, [])).tests).toBeUndefined();
    for (const bad of [{ ...t, entry: 'x' }, { ...t, id: '<b>' }, { ...t, at: 5 }, { ...t, form: 'x' }, { ...t, note: 5 }, { ...t, result: {} }, { ...t, side: 'x' }, null]) {
      expect(isRetest(bad)).toBe(false);
      expect(() => fromFile(toFile(6, [], [bad as Retest]))).toThrow('Retest-Tests');
    }
    expect(() => fromFile(toFile(6, [], [t, t]))).toThrow('Retest-Tests');
  });
  it('GitHub schreibt nur fertige Kerzen, bei Ausfall den alten Stand', async () => {
    const now = D + 5 * Q + 60_000, from = D / 1000 - 14 * 86400, list = Array.from({ length: 14 * 96 + 6 }, (_, i) => ({ time: (from + i * 900) * 1000, open: '10', high: '12', low: '9', close: '11', volume: '1' }));
    const f = parseBars(JSON.parse(JSON.stringify(await history(now, async () => ({ candles: list, more_candles: false })))));
    expect([f.bars.length, f.bars[0]!.timestamp, f.bars.at(-1)!.timestamp]).toEqual([14 * 96 + 4, from * 1000, D + 3 * Q]); // die letzte braucht 2 Minuten Ruhe
    const old = { checked: 5e12, bars: [] }, down = async (url: string) => { if (url.includes('futures')) throw new Error('weg'); return old; };
    expect(await history(now, down)).toEqual(old);
    expect(await history(now, async () => { throw new Error('weg'); })).toBeNull();
    for (const x of [null, {}, { checked: 5e12 }, { checked: 5e12, bars: [[D, 1, 2, 3, 4]] }]) expect(() => parseBars(x)).toThrow();
  });
});
