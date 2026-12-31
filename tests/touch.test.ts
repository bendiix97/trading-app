import { describe, expect, it } from 'vitest';
import { pinchFactor, rolled, speed, stretch, type Sample } from '../src/touch';

const run = (from: number, perMs: number, n = 12, start = 1000): Sample[] => Array.from({ length: n }, (_, i) => ({ x: from + perMs * i * 16, t: start + i * 16 }));

describe('Tempo beim Loslassen', () => {
  it('zählt das Ende der Bewegung, nicht den ganzen Zug', () => {
    const slow = run(0, 0.1, 40), end = slow.at(-1)!, all = [...slow, ...run(end.x, 1.5, 10, end.t + 16)];
    expect(speed(all, all.at(-1)!.t + 8)).toBeCloseTo(1.5, 5);
  });
  it('ist 0, wenn der Finger vor dem Loslassen stand', () => {
    const t = run(0, 2);
    expect(speed(t, t.at(-1)!.t + 40)).toBeCloseTo(2, 5);
    expect(speed(t, t.at(-1)!.t + 60)).toBe(0);
  });
  it('ist 0 bei sehr langsamem Schieben, ohne Bewegung und bei nur einem Punkt', () => {
    expect(speed(run(0, 0.15), 1180)).toBe(0);
    expect(speed([], 5)).toBe(0);
    expect(speed([{ x: 5, t: 1 }], 2)).toBe(0);
  });
  it('gilt nach links genauso und hat eine Obergrenze', () => {
    expect(speed(run(300, -1), 1180)).toBeCloseTo(-1, 5);
    expect(speed(run(0, 50), 1180)).toBe(7);
    expect(speed(run(0, -50), 1180)).toBe(-7);
  });
});

describe('Ausrollen', () => {
  it('beginnt mit dem Tempo des Fingers und wird immer langsamer', () => {
    expect(rolled(1, 0)).toBe(0);
    expect(rolled(1, 1)).toBeCloseTo(1, 2); // erste Millisekunde: fast 1 Bildpunkt
    const steps = [0, 100, 200, 300, 400].map((t) => rolled(1, t + 100) - rolled(1, t));
    steps.slice(1).forEach((s, i) => expect(s).toBeLessThan(steps[i]!));
  });
  it('kommt zum Stehen', () => {
    const all = rolled(1.5, Infinity);
    expect(all).toBeCloseTo(499, 0);
    expect(all - rolled(1.5, 2500)).toBeLessThan(0.5);
    expect(rolled(-1.5, Infinity)).toBeCloseTo(-all, 5);
  });
});

describe('Zoom mit zwei Fingern', () => {
  it('folgt den Fingern genau', () => {
    expect(pinchFactor(8, 80, 160)).toBeCloseTo(2, 10);
    expect(pinchFactor(8, 160, 80)).toBeCloseTo(0.5, 10);
    let bar = 8; // in vielen kleinen Schritten kommt dasselbe heraus
    for (let gap = 80; gap < 160; gap += 4) bar *= pinchFactor(bar, gap, gap + 4);
    expect(bar).toBeCloseTo(16, 8);
  });
  it('bleibt in den Grenzen des Baukastens', () => {
    expect(40 * pinchFactor(40, 50, 300)).toBeCloseTo(50, 10);
    expect(2 * pinchFactor(2, 300, 50)).toBeCloseTo(1, 10);
    expect(pinchFactor(8, 0, 0)).toBe(1);
    // „2 Tage“ zeigt Kerzen dichter, als Finger es dürfen: von dort ohne Sprung wieder auseinander, aber nicht noch enger
    expect(0.55 * pinchFactor(0.55, 100, 120)).toBeCloseTo(0.66, 10);
    expect(0.55 * pinchFactor(0.55, 120, 100)).toBeCloseTo(0.55, 10);
  });
});

describe('Preisachse dehnen', () => {
  it('lässt die Mitte stehen, nach unten wird der Bereich größer', () => {
    const [a, b] = stretch(100, 200, 45, 100);
    expect(b - a).toBeCloseTo(200, 8);
    expect((a + b) / 2).toBeCloseTo(150, 8);
    const [c, d] = stretch(a, b, -45, 100);
    expect([c, d].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([100, 200]);
  });
  it('dreht den Bereich auch bei einem Riesenzug nie um', () => {
    const [a, b] = stretch(100, 200, -5000, 100);
    expect(b).toBeGreaterThan(a);
  });
});
