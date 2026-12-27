import { describe, expect, it } from 'vitest';
import { addTrades, firstCandle, MAX_ROWS, parseTrades, QUARTER, table, type Cells, type Trade } from '../src/footprint';

const NOW = Date.UTC(2026, 11, 27, 10, 40), S = firstCandle(NOW);
const t = (id: number, at: number, price: number, size: number, buy: boolean): Trade => ({ id, at, price, size, buy });
const raw = (...r: unknown[][]) => ({ error: [], result: { XXBTZUSD: r, last: '1798365600140958290' } });
const ok = ['49638.60000', '0.5', 1798365600.14, 'b', 'l', '', 7];

describe('Footprint: Trades lesen', () => {
  it('Kauf und Verkauf', () => {
    expect(parseTrades(raw(ok, ['49638.1', '0.25', 1798365601, 's', 'm', '', 8]))).toEqual({ last: '1798365600140958290', trades: [t(7, 1798365600140, 49638.6, 0.5, true), t(8, 1798365601000, 49638.1, 0.25, false)] });
    expect(parseTrades(raw()).trades).toEqual([]);
  });
  it('Fehler und Unmögliches werden abgelehnt', () => {
    for (const x of [null, {}, { error: ['EGeneral:Too many requests'] }, { error: [], result: { last: '5' } }, { error: [], result: { X: [], last: 5 } }, { error: [], result: { X: [], Y: [], last: '5' } }]) expect(() => parseTrades(x)).toThrow();
    for (const [i, v] of [[0, 'x'], [1, '0'], [1, '-1'], [2, null], [3, 'x'], [6, undefined]] as const) expect(() => parseTrades(raw(ok.map((y, k) => (k === i ? v : y))))).toThrow();
  });
});

describe('Footprint: Rechnung', () => {
  it('jeder Trade zählt einmal, auch wenn der letzte beim nächsten Abruf noch einmal kommt', () => {
    const cells: Cells = new Map(), a = t(1, S + 5, 50_001, 1, true), b = t(2, S + 6, 50_002, 2, false);
    const last = addTrades(cells, [a, b], 0, S);
    expect(addTrades(cells, [b, t(3, S + 7, 50_003, 4, true)], last, S)).toBe(3);
    const c = table(cells, NOW).columns[0]!;
    expect([...c.cells.values()]).toEqual([[2, 5]]);
    expect(c.delta).toBe(3);
  });
  it('drei Kerzen, Grenzen genau, Älteres fällt weg', () => {
    const cells: Cells = new Map();
    addTrades(cells, [t(1, S - 1, 100, 9, true), t(2, S, 100, 1, true), t(3, S + QUARTER - 1, 100, 1, true), t(4, S + QUARTER, 100, 3, false), t(5, NOW, 100, 5, true)], 0, S);
    const r = table(cells, NOW);
    expect(r.columns.map((c) => [new Date(c.start).toISOString().slice(11, 16), c.delta])).toEqual([['10:00', 2], ['10:15', -3], ['10:30', 5]]);
  });
  it('höchstens sechs Zeilen bei jeder Spanne, nichts geht verloren', () => {
    for (const range of [0, 9, 40, 180, 290, 777, 3000, 15_000]) for (const base of [46_013, 49_999]) {
      const cells: Cells = new Map();
      addTrades(cells, Array.from({ length: 60 }, (_, i) => t(i + 1, S + i * 40_000, base + (range * ((i * 7) % 60)) / 59, 1 + (i % 3), i % 2 === 0)), 0, S);
      const r = table(cells, NOW), sum = r.columns.flatMap((c) => [...c.cells]).reduce((s, [l, c]) => { expect(r.levels).toContain(l); return s + c[0] + c[1]; }, 0);
      expect(r.levels.length).toBeLessThanOrEqual(MAX_ROWS);
      expect(sum).toBeCloseTo(120, 9);
      r.levels.slice(1).forEach((l, i) => expect(r.levels[i]! - l).toBe(r.step));
    }
  });
  it('Rahmen bei der Stufe mit dem meisten Volumen; leere Kerze ohne Rahmen', () => {
    const cells: Cells = new Map();
    addTrades(cells, [t(1, S, 50_010, 3, true), t(2, S, 50_110, 2, true), t(3, S, 50_110, 2, false)], 0, S);
    const r = table(cells, NOW);
    expect([r.step, r.columns.map((c) => c.top)]).toEqual([20, [50_100, null, null]]);
    expect(table(new Map(), NOW)).toMatchObject({ levels: [] });
  });
});
