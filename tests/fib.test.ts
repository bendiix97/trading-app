import { describe, expect, it } from 'vitest';
import { EXTENSIONS, extension, levelText, retracement, RETRACEMENTS, roomy, include } from '../src/fib';

describe('Fibonacci', () => {
  const at = (all: { r: number; price: number }[], r: number) => all.find((l) => l.r === r)?.price;
  it('0 liegt am zweiten Punkt, 1 am ersten, dahinter geht es weiter', () => {
    const up = retracement(100, 200); // von 100 hoch auf 200
    expect(up.map((l) => l.r)).toEqual([0, 0.236, 0.382, 0.5, 0.618, 0.667, 0.786, 1, 1.618]); // 2,618 läge unter null
    expect([at(up, 0), at(up, 0.5), at(up, 1)]).toEqual([200, 150, 100]);
    expect(at(up, 0.618)).toBeCloseTo(138.2, 9);
    expect(at(up, 1.618)).toBeCloseTo(38.2, 9);
  });
  it('gespiegelt nach unten', () => {
    const down = retracement(200, 100);
    expect(at(down, 0.236)).toBeCloseTo(123.6, 9);
    expect(at(down, 2.618)).toBeCloseTo(361.8, 9);
  });
  it('Erweiterung trägt den ersten Weg am dritten Punkt an, in beide Richtungen', () => {
    const up = extension(100, 200, 150), down = extension(200, 100, 150);
    expect([at(up, 0), at(up, 1)]).toEqual([150, 250]);
    expect(at(up, 1.618)).toBeCloseTo(311.8, 9);
    expect(at(down, 1)).toBe(50);
    expect(down.every((l) => l.price > 0)).toBe(true);
  });
  it('Stufen steigen an und jede hat Farbe und Fläche', () => {
    for (const all of [RETRACEMENTS, EXTENSIONS]) {
      expect(all.map((l) => l.r)).toEqual([...all.map((l) => l.r)].sort((a, b) => a - b));
      for (const l of all) for (const c of [l.color, l.fill]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
  it('Schild wie bei TradingView: Stufe, Preis in Klammern', () => {
    expect(levelText(0.618, 61610.08, 2)).toBe('0,618 (61.610,08)');
    expect(levelText(0, 46215.8, 1)).toBe('0 (46.215,8)');
    expect(levelText(0.5, 150, 1)).toBe('0,5 (150,0)');
  });
  it('Ganz zeigen: der Bereich wächst nur, mit etwas Luft', () => {
    expect(include([100, 200], 120, 160)).toEqual([90, 210]);
    expect(include([130, 140], 120, 160)).toEqual([120, 160]);
    expect(include([130, 200], 120, 160)).toEqual([120, 208]);
  });
  it('Schilder überdecken sich nie, die wichtigen bleiben', () => {
    const all = [0, 0.5, 0.618, 0.667, 1].map((r) => ({ r, y: r * 200 }));
    expect(roomy(all, 14)).toEqual([0, 0.5, 0.618, 1]);
    expect(roomy(all.map((l) => ({ ...l, y: l.r * 400 })), 14)).toEqual([0, 0.5, 0.618, 0.667, 1]);
    expect(roomy(all.map((l) => ({ ...l, y: l.r * 10 })), 14)).toEqual([0]);
  });
});
