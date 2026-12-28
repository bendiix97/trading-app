import { describe, expect, it } from 'vitest';
import { placeOf, readPlace, spotOf, START } from '../src/chartBar';

const box = { width: 374, height: 392 }, bar = { width: 318, height: 48 };
describe('Werkzeugleiste', () => {
  it('beginnt unten in der Mitte, über der Zeitachse', () => expect(spotOf(START, box, bar)).toEqual({ left: 28, top: 318 }));
  it('bleibt immer im Chart', () => {
    for (const [x, y] of [[-500, -500], [900, 900]] as const) {
      const p = placeOf(x, y, START, box, bar), { left, top } = spotOf(p, box, bar);
      expect(left).toBeGreaterThanOrEqual(8);
      expect(left + bar.width).toBeLessThanOrEqual(box.width - 8);
      expect(top).toBeGreaterThanOrEqual(8);
      expect(top + bar.height).toBeLessThanOrEqual(box.height - 26);
    }
  });
  it('hin und zurück ergibt dieselbe Stelle', () => {
    const p = placeOf(20, 100, START, box, bar), at = spotOf(p, box, bar);
    expect(at.left).toBeCloseTo(20, 9);
    expect(at.top).toBeCloseTo(100, 9);
  });
  it('anderer Kasten: gleiche Ecke, kein Platz: alter Wert', () => {
    const corner = placeOf(999, 0, START, box, bar);
    expect(spotOf(corner, { width: 844, height: 300 }, bar)).toEqual({ left: 844 - 8 - 318, top: 8 });
    expect(placeOf(50, 50, corner, { width: 300, height: 392 }, bar)).toMatchObject({ x: 1 });
    expect(spotOf(corner, { width: 300, height: 60 }, bar)).toEqual({ left: 8, top: 8 });
  });
  it('Gespeichertes: nur gültige Werte', () => {
    expect(readPlace(null)).toEqual(START);
    expect(readPlace({ x: 2, y: 'a', small: 1 })).toEqual(START);
    expect(readPlace({ x: 0, y: 0.25, small: true })).toEqual({ x: 0, y: 0.25, small: true });
  });
});
