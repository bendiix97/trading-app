import { describe, expect, it } from 'vitest';
import type { Candle } from '../src/chartTools';
import { finer, profile, slices, stepFor } from '../src/profile';
import json from './profil.json';

const MIN = 60_000, T = Date.UTC(2026, 11, 30);
const c = (minute: number, low: number, high: number, volume: number): Candle => ({ timestamp: T + minute * MIN, open: low, close: high, low, high, volume });
const sum = (all: Iterable<number>) => [...all].reduce((a, b) => a + b, 0);

describe('Volumen-Profil', () => {
  it('verteilt das Volumen gleichmäßig von Tief bis Hoch', () => {
    const p = profile([{ low: 100, high: 110, volume: 10 }, { low: 105, high: 110, volume: 4 }], 1)!;
    expect([p.low, p.step, p.rows.length]).toEqual([100, 1, 11]);
    [1, 1, 1, 1, 1, 1.8, 1.8, 1.8, 1.8, 1.8, 0].forEach((v, i) => expect(p.rows[i]).toBeCloseTo(v, 9));
  });
  it('verliert nichts, auch wenn Kerzen mitten in einer Stufe liegen', () => {
    const list = Array.from({ length: 300 }, (_, i) => ({ low: 100 + Math.sin(i) * 7, high: 100 + Math.sin(i) * 7 + (i % 5) * 0.37, volume: 1 + (i % 9) }));
    for (const step of [0.01, 0.05, 2, 50]) expect(sum(profile(list, step)!.rows)).toBeCloseTo(sum(list.map((x) => x.volume)), 6);
  });
  it('Kerze ohne Bewegung zählt an ihrem Preis', () => {
    const p = profile([{ low: 100, high: 104, volume: 0 }, { low: 104, high: 104, volume: 3 }, { low: 101, high: 101, volume: 2 }], 1)!;
    expect([...p.rows]).toEqual([0, 2, 0, 0, 3]);
    expect([...profile([{ low: 4.3, high: 4.35, volume: 0 }, { low: 4.35, high: 4.35, volume: 1 }], 0.05)!.rows]).toEqual([0, 1]);
  });
  it('kennt es den Durchschnittspreis der Kerze, trifft das Profil ihn genau', () => {
    for (const vwap of [100, 100.4, 102, 105, 109.9, 110]) {
      const p = profile([{ low: 100, high: 110, volume: 8, vwap }], 0.01)!, mean = p.rows.reduce((a, v, i) => a + v * (p.low + (i + 0.5) * p.step), 0) / 8;
      expect(sum(p.rows)).toBeCloseTo(8, 9);
      expect(Math.abs(mean - vwap)).toBeLessThan(0.01);
    }
    expect([...profile([{ low: 100, high: 110, volume: 10, vwap: 102 }], 1)!.rows].map((v) => Number(v.toFixed(6)))).toEqual([4, 4, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0]);
  });
  it('die Stufen liegen auf festen Preisen: Eine Kerze mehr verschiebt die anderen nicht', () => {
    const one = { low: 103.4, high: 107.7, volume: 9 }, before = profile([one], 1)!, after = profile([one, { low: 98.6, high: 98.9, volume: 5 }], 1)!;
    expect([before.low, after.low]).toEqual([103, 98]);
    expect([...after.rows].slice(5)).toEqual([...before.rows]);
  });
  it('ohne Kerzen oder ohne Volumen gibt es kein Profil', () => {
    expect(profile([], 1)).toBeNull();
    expect(profile([{ low: 1, high: 2, volume: 0 }], 1)).toBeNull();
  });
});

describe('Höhe einer Stufe', () => {
  it('nächster runder Betrag ab einem Bildpunkt', () => {
    expect([0.7, 1, 1.1, 2.4, 5.2, 37, 0.013].map((x) => stepFor(x, 0, 0.01))).toEqual([1, 1, 2, 5, 10, 50, 0.02]);
  });
  it('nie feiner als der kleinste Kursschritt', () => expect(stepFor(0.001, 0.3, 0.01)).toBe(0.01));
  it('höchstens 1.000 Stufen, auch wenn der Preis weit gedehnt ist', () => expect(stepFor(0.02, 5400, 0.1)).toBe(10));
});

describe('Feinere Kerzen', () => {
  const now = T + 100 * 1440 * MIN, ago = (h: number) => now - h * 60 * MIN;
  it('nimmt die feinsten, die bis zum linken Bildrand reichen', () => {
    expect(finer(15, ago(11), now)).toBe(1);
    expect(finer(15, ago(50), now)).toBe(5);
    expect(finer(60, ago(45), now)).toBe(5);
    expect(finer(240, ago(180), now)).toBe(30);
    expect(finer(1440, ago(45 * 24), now)).toBe(240);
    expect(finer(10080, ago(45 * 168), now)).toBe(1440);
  });
  it('reichen keine so weit zurück, die gröbsten darunter', () => { expect(finer(15, ago(90), now)).toBe(5); expect(finer(5, ago(30), now)).toBe(1); });
  it('unter einer Minute gibt es nichts', () => expect(finer(1, ago(1), now)).toBeNull());

  const bar = c(0, 100, 120, 30), one = [c(0, 100, 110, 5), c(5, 105, 120, 20), c(10, 110, 118, 5)];
  it('ersetzt eine Kerze durch ihre Teile', () => expect(slices([bar], one, 15)).toEqual(one.map(({ low, high, volume }) => ({ low, high, volume }))));
  it('Durchschnittspreise bleiben erhalten', () => expect(slices([{ ...bar, vwap: 111 }, { ...c(15, 100, 120, 5), vwap: 107 }], one.map((x) => ({ ...x, vwap: x.low + 1 })), 15).map((x) => x.vwap)).toEqual([101, 106, 111, 107]));
  it('fehlt ein Teil, verteilt sich der Rest über die ganze Kerze', () => expect(slices([bar], one.slice(0, 2), 15)).toEqual([{ low: 100, high: 110, volume: 5 }, { low: 105, high: 120, volume: 20 }, { low: 100, high: 120, volume: 5 }]));
  it('passen die Teile nicht zur Kerze, zählt nur die Kerze', () => {
    const whole = [{ low: 100, high: 120, volume: 30 }];
    expect(slices([bar], [c(0, 100, 110, 31)], 15)).toEqual(whole);
    expect(slices([bar], [c(0, 90, 110, 5)], 15)).toEqual(whole);
    expect(slices([bar], [c(-5, 100, 110, 5), c(15, 100, 110, 5)], 15)).toEqual(whole);
    expect(slices([bar], [], 15)).toEqual(whole);
  });
});

it('Vergleich mit allen einzelnen Trades von Kraken', () => {
  type Row = [begin: number, high: number, low: number, volume: number, vwap: number];
  const real = json as unknown as { step: number; low: number; trades: number[]; m1: Row[]; m15: Row[] }, total = sum(real.trades);
  const candles = (all: Row[], average = true) => all.map(([t, high, low, volume, vwap]): Candle => ({ timestamp: t * 1000, open: low, close: high, low, high, volume, ...(average ? { vwap } : {}) }));
  const cover = (bars: Candle[], fine: Candle[]) => {
    const p = profile(slices(bars, fine, 15), real.step)!;
    expect([p.low, p.rows.length]).toEqual([real.low, real.trades.length]);
    expect(sum(p.rows)).toBeCloseTo(total, 3);
    return { share: 1 - p.rows.reduce((a, v, i) => a + Math.abs(v - real.trades[i]!), 0) / 2 / total, top: p.rows.indexOf(Math.max(...p.rows)) };
  };
  const fine = cover(candles(real.m15), candles(real.m1)), rough = cover(candles(real.m15), []), plain = cover(candles(real.m15, false), []);
  expect(fine.top).toBe(real.trades.indexOf(Math.max(...real.trades)));
  expect(fine.share).toBeGreaterThan(0.93);
  expect(rough.share).toBeGreaterThan(0.88);
  expect(plain.share).toBeLessThan(0.84);
});
