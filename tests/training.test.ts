import { describe, expect, it } from 'vitest';
import { unpack } from '../src/archive';
import { computeTrade } from '../src/calc';
import day from '../public/training/day-btc-7.json';
import type { Bar } from '../src/signals';
import { atrAt, begin, checks, COSTS, plan, settle, signal, stats, usRange, type Open } from '../src/training';

const bar = (t: number, o: number, h: number, l: number, c: number): Bar => ({ t, o, h, l, c, v: 0 });
const quarters = unpack(day, 900).bars;
const make = (side: 'long' | 'short', stop: number, at = 0): Open => ({ side, at, entry: 100, stop, target: plan(side, 100, stop)!.target, rule: false });

describe('Trade im Training', () => {
  it('Ziel bringt genau 2 R nach Kosten, der Stop kostet 1 R', () => {
    for (const [side, stop] of [['long', 98], ['short', 103]] as const) {
      const t = make(side, stop), up = side === 'long';
      const hit = settle(t, [bar(0, 100, 100, 100, 100), up ? bar(900, 100, 120, 99, 119) : bar(900, 100, 101, 80, 81)], 1)!;
      expect(hit.how).toBe('target');
      expect(hit.r).toBeCloseTo(2, 9);
      const out = settle(t, [bar(0, 100, 100, 100, 100), up ? bar(900, 100, 101, 97, 98) : bar(900, 100, 104, 99, 101)], 1)!;
      expect(out).toMatchObject({ how: 'stop', both: false });
      expect(out.r).toBeCloseTo(-1, 9);
    }
  });
  it('rechnet wie der Rechner', () => {
    const p = plan('long', 50000, 49000)!;
    const { result } = computeTrade({ side: 'long', mode: 'futures', entry: 50000, stop: 49000, target: p.target, account: 100000, riskPct: 1, tick: 6, fees: { ...COSTS, open: 0 } });
    expect(result!.netCrv).toBeCloseTo(2, 3);
  });
  it('Stop zählt vor Ziel, Sprung über den Stop kostet mehr', () => {
    const t = make('long', 98);
    expect(settle(t, [bar(0, 100, 100, 100, 100), bar(900, 100, 130, 90, 100)], 1)).toMatchObject({ how: 'stop', both: true });
    expect(settle(t, [bar(0, 100, 100, 100, 100), bar(900, 96, 97, 95, 96)], 1)!.r).toBeLessThan(-1.8);
  });
  it('endet nach 24 Stunden', () => {
    const flat = Array.from({ length: 97 }, (_, i) => bar(i * 900, 100, 100, 100, 100)), t = make('long', 98);
    expect(settle(t, flat, 95)).toBeNull();
    expect(settle(t, flat, 96)).toMatchObject({ how: 'time' });
  });
  it('lehnt unmögliche Stops ab', () => {
    expect(plan('long', 100, 100)).toBeNull();
    expect(plan('short', 100, 99)).toBeNull();
  });
});

describe('Strategien', () => {
  it('US-Spanne: vier Kerzen ab 13:30 UTC, je Richtung nur der erste Schluss', () => {
    let found = 0;
    quarters.forEach((b, i) => {
      if (i < 100) return;
      const u = usRange(quarters, i), m = (b.t % 86400) / 60;
      expect(u === null).toBe(m < 855);
      if (!u) return;
      expect((quarters[u.from]!.t % 86400) / 60).toBe(810);
      if (m === 855) expect(u.signal).toBeNull();
      if (u.signal) { found++; expect(u.signal === 'long' ? b.c > u.high : b.c < u.low).toBe(true); }
    });
    expect(found).toBeGreaterThan(20);
    const perDay = new Map<string, number>();
    quarters.forEach((b, i) => { const s = signal(quarters, i), k = `${Math.floor(b.t / 86400)}${s}`; if (s) perDay.set(k, (perDay.get(k) ?? 0) + 1); });
    expect(Math.max(...perDay.values())).toBe(1);
  });
  it('Regelkonform ist ein Trade nur mit allen Punkten', () => {
    const i = quarters.findIndex((_, k) => k > 192 && signal(quarters, k) === 'long'), entry = quarters[i]!.c, a = atrAt(quarters, i);
    const ok = (side: 'long' | 'short', stop: number) => checks({ side, at: i, entry, stop }, quarters).map(([x]) => x);
    expect(ok('long', entry - 3 * a)).toEqual([true, true]);
    expect(ok('long', entry - 2.5 * a)).toEqual([true, false]);
    expect(ok('short', entry + 3 * a)).toEqual([false, true]);
  });
  it('neue Ausschnitte wiederholen sich nicht und lassen genug Platz', () => {
    {
      const bars = quarters, seen: number[] = [];
      let r = 0;
      for (;;) {
        const i = begin(bars, () => (r = (r + 0.37) % 1), seen);
        if (i === null) break;
        expect(i).toBeGreaterThanOrEqual(75);
        expect(bars.length - i).toBeGreaterThan(50);
        seen.push(bars[i]!.t);
      }
      expect(new Set(seen).size).toBe(seen.length);
      expect(seen.length).toBeGreaterThan(20);
    }
  });
});

describe('Auswertung', () => {
  it('urteilt erst ab 100 Trades und nur bei klarem Abstand', () => {
    const list = (wins: number, n: number) => Array.from({ length: n }, (_, i) => ({ r: i < wins ? 2 : -1 }));
    expect(stats([])).toMatchObject({ n: 0, mean: 0, verdict: 'more' });
    expect(stats(list(90, 99)).verdict).toBe('more');
    expect(stats(list(50, 100)).verdict).toBe('plus');
    expect(stats(list(36, 100)).verdict).toBe('open');
    expect(stats(list(10, 100)).verdict).toBe('minus');
  });
});
