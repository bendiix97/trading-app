import { describe, expect, it } from 'vitest';
import { changeOver, DAYS, extremes, longTerm, movement, volume } from '../src/lage';
import { HOUR, type Bar } from '../src/signals';

/** Je Tag eine Spanne in Prozent, das Tief bleibt bei 100. Der letzte Eintrag ist heute. */
const hours = (spans: number[]): Bar[] => spans.flatMap((s, d) => Array.from({ length: 24 }, (_, h) => ({ t: (d * 24 + h) * HOUR, o: 100, c: 100, l: 100, h: h === 12 ? 100 + s : 100.5, v: 0 })));
const days = (n: number, today: number) => hours([...Array.from({ length: n }, (_, i) => 1 + i * 0.1), today]);

describe('Bewegung', () => {
  it('vergleicht die letzten 24 Stunden mit den 28 Tagen davor', () => {
    const m = movement(days(DAYS, 2), 100)!;
    expect(m.range).toBeCloseTo(2, 9);
    expect(m.usual).toBeCloseTo(2.35, 9); // Mitte von 1,0 bis 3,7
    expect(m.calmer).toBe(10);
    expect(m).toMatchObject({ strong: false, fast: null });
  });
  it('stark erst, wenn mehr als 9 von 10 Tagen ruhiger waren', () => {
    expect(movement(days(DAYS, 3.45), 100)!).toMatchObject({ calmer: 25, strong: false });
    expect(movement(days(DAYS, 3.55), 100)!).toMatchObject({ calmer: 26, strong: true });
  });
  it('schnelle Bewegung zählt in beide Richtungen', () => {
    const calm = days(DAYS, 2);
    expect(movement(calm, 106)!).toMatchObject({ strong: true });
    expect(movement(calm, 106)!.fast).toBeCloseTo(6, 9);
    expect(movement(calm, 94)!.fast).toBeCloseTo(-6, 9);
  });
  it('zu wenig Kerzen: nichts', () => expect(movement(days(DAYS, 2).slice(1), 100)).toBeNull());
});
describe('200-Tage-Durchschnitt', () => {
  const d1 = (list: number[]): Bar[] => list.map((c, i) => ({ t: i * 24 * HOUR, o: c, h: c, l: c, c, v: 0 }));
  it('nimmt genau die letzten 200 Schlusskurse', () => {
    expect(longTerm(d1([9999, ...Array(199).fill(100), 100]))).toEqual({ mean: 100, away: 0 });
    expect(longTerm(d1([...Array(100).fill(50), ...Array(100).fill(150)]))!.away).toBeCloseTo(50, 9);
    expect(longTerm(d1([...Array(100).fill(150), ...Array(100).fill(50)]))!.away).toBeCloseTo(-50, 9);
    expect(longTerm(d1(Array(199).fill(100)))).toBeNull();
  });
});
describe('Volumen, Veränderung, Hoch und Tief', () => {
  const day = (c: number, o: Partial<Bar> = {}): Bar => ({ t: 0, o: c, h: c, l: c, c, v: 0, ...o });
  it('Volumen gegen den mittleren Tag', () => {
    const v = (today: number) => days(DAYS, 1).map((b, i) => ({ ...b, v: i >= DAYS * 24 ? today : i < 24 ? 1000 : 10 })); // ein Ausreißer zählt kaum
    expect(volume(v(15))).toBeCloseTo(1.5, 9);
    expect(volume(v(10).slice(1))).toBeNull();
    expect(volume(days(DAYS, 1))).toBeNull(); // ohne Volumen kein Vergleich
  });
  it('Veränderung über genau n Tage', () => {
    const list = Array.from({ length: 31 }, (_, i) => day(i === 0 ? 100 : i === 23 ? 160 : i === 30 ? 120 : 500));
    expect(changeOver(list, 30)).toBeCloseTo(20, 9);
    expect(changeOver(list, 7)).toBeCloseTo(-25, 9);
    expect(changeOver(list.slice(1), 30)).toBeNull();
  });
  it('Hoch und Tief der letzten 30 Tage, ältere zählen nicht', () => {
    const list = [day(100, { h: 999, l: 1 }), day(100, { h: 110 }), ...Array.from({ length: 28 }, () => day(100)), day(100, { l: 80 })];
    const x = extremes(list, 100)!;
    expect(x).toMatchObject({ high: 110, low: 80 });
    expect(x.up).toBeCloseTo(10, 9); expect(x.down).toBeCloseTo(20, 9);
    expect(extremes(list.slice(2), 100)).toBeNull();
  });
});
