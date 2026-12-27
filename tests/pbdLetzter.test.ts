import { describe, expect, it } from 'vitest';
// @ts-expect-error: Skript ohne Typen
import { allows, barsOf, chances, funder, pick, range, sums, WEEK, weekOf } from '../scripts/pbd-letzter.mjs';

const T = Date.UTC(2024, 0, 8) / 1000; // Montag
const c = (at: number, until: number, setup = 'A', x = {}) => ({ at, until, setup, side: 'long', ...x });
describe('Letzter PbD-Test', () => {
  it('Woche ab Montag 0 Uhr UTC', () => { expect(weekOf(T)).toBe(T); expect(weekOf(T - 1)).toBe(T - WEEK); expect(weekOf(T + WEEK - 1)).toBe(T); });
  it('Ein gefiltertes Signal gibt den Platz frei und zählt nicht zu den 2 je Rand', () => {
    const a = c(10, 50), b = c(20, 60), d = c(50, 70);
    expect(pick([a, b, d])).toEqual([a, d]);
    expect(pick([a, b, d], (x: unknown) => x !== a)).toEqual([b]);
    const e = [1, 2, 3, 4].map((i) => c(i * 10, i * 10 + 5, 'E'));
    expect(pick(e)).toEqual(e.slice(0, 2));
    expect(pick(e, (x: unknown) => x !== e[0])).toEqual(e.slice(1, 3));
  });
  it('Filter', () => {
    expect(['P', 'b', 'D', 'unklar'].map((f) => [allows.week('long', f), allows.week('short', f)])).toEqual([[true, false], [false, true], [true, true], [false, false]]);
    expect([allows.trend('long', true), allows.trend('short', true), allows.trend('long', false), allows.trend('short', false), allows.trend('long', null)]).toEqual([true, false, false, true, false]);
  });
  it('Ausstieg auf Minuten erst nach dem Einstieg, Stop vor Ziel', () => {
    const big = [{ t: T }, { t: T + 14400 }], s = { i: 0, setup: 'A', side: 'long', entry: 100, stop: 98, target: 104, fail: null };
    const m = Array.from({ length: 480 }, (_, i) => ({ t: T + i * 60, o: 100, h: i < 240 ? 200 : 101, l: 99, c: 100, v: 1 }));
    m[300] = { ...m[300]!, h: 105, l: 97 };
    expect(chances([s], big, 14400, m, 60, T + 28800)).toMatchObject([{ how: 'stop', price: 98, out: 300, at: T + 14400, until: T + 301 * 60 }]);
    m[299] = { ...m[299]!, h: 105 };
    expect(chances([s], big, 14400, m, 60, T + 28800)).toMatchObject([{ how: 'target', out: 299 }]);
    m[299] = m[300] = m[0]!; m[299] = { ...m[1]!, h: 101 }; m[300] = m[299]!;
    expect(chances([{ ...s, fail: 'Form' }], big, 14400, m, 60, T + 28800)).toEqual([]);
  });
  it('Kerzen aus Minuten, fehlende sind ein Fehler', () => {
    const d = new Float64Array([1, 3, 1, 2, 5, 2, 4, 2, 3, 6]);
    expect(barsOf(d, 0, 0, 120, 120)).toEqual([{ t: 0, o: 1, h: 4, l: 1, c: 3, v: 11 }]);
    expect(() => barsOf(d, 0, 0, 240, 240)).toThrow('fehlen');
    d[7] = NaN; expect(() => barsOf(d, 0, 0, 120, 120)).toThrow('fehlt');
  });
  it('Funding anteilig, Long zahlt, davor der Durchschnitt', () => {
    const f = funder([{ timestamp: new Date(T * 1000).toISOString(), fundingRate: 2, relativeFundingRate: 0.01 }], T + 9999);
    const long = { side: 'long', entry: 100, at: T - 1800, until: T + 900 };
    expect(f.cost(long).funding).toBeCloseTo(0.5 * 1 + 0.25 * 2, 9);
    expect(f.cost({ ...long, side: 'short' }).funding).toBeCloseTo(-1, 9);
  });
  it('Auswertung und Bereich aus ganzen Wochen', () => {
    const t = [1, -1, -1, 3].map((net, i) => ({ net, at: T + i * WEEK + 60 }));
    expect(sums(t)).toMatchObject({ n: 4, sum: 2, wins: 2, down: 2 });
    let k = 0; expect(range(t, [0, 1, 2, 3, 4].map((i) => T + i * WEEK), () => (k = (k + 0.2) % 1), 50)[0]).toBeCloseTo(0.5, 9);
  });
});
