import { describe, expect, it } from 'vitest';
import { unpack } from '../src/archive';
import old from '../public/kerzen/btc-0.json';
import daily from '../public/training/trend-ada.json';
import { LESSONS } from '../src/lessons';
import { draw, slotOf } from '../src/schoolChart';
import { HOUR } from '../src/signals';

describe('Archiv', () => {
  it('liest die Kerzen so, wie Kraken sie liefert', () => {
    expect(unpack(old, HOUR).bars[0]).toEqual({ t: 1582718400, o: 9193.5, h: 9279.5, l: 9186.5, c: 9269.5, v: 0 }); // PI_XBTUSD, 26.02.2020, 12 Uhr UTC
    const { bars } = unpack(daily, 24 * HOUR);
    expect(bars.length).toBeGreaterThan(300);
    expect(bars.every((b, i) => b.l > 0 && b.l <= Math.min(b.o, b.c) && b.h >= Math.max(b.o, b.c) && (!i || b.t - bars[i - 1]!.t === 24 * HOUR))).toBe(true);
  });
  it('lehnt Kaputtes ab', () => { for (const x of [null, {}, { ...old, d: [1, 2, 3] }, { ...old, t: 5 }, { ...old, d: ['1', 1, 1, 1] }]) expect(() => unpack(x, HOUR)).toThrow(); });
});

describe('Lektionen', () => {
  it('jedes Bild lässt sich zeichnen, nirgends „kaufen“', () => {
    for (const l of Object.values(LESSONS)) {
      for (const p of l.pictures) expect(draw(p)).not.toMatch(/NaN|undefined|Infinity/);
      expect(JSON.stringify(l)).not.toMatch(/(?<!Ver)kaufen|verkaufen/i);
    }
  });
  it('Charts lesen: 8 Lektionen ohne Handelsregeln und ohne Übung', () => {
    const list = Object.values(LESSONS).filter((l) => !l.course);
    expect(list).toHaveLength(8);
    for (const l of list) {
      expect(l.practice).toBeUndefined();
      expect(JSON.stringify([l.title, l.short, l.points, l.rule])).not.toMatch(/Trade|Einstieg|einsteig|Stop|Ziel|Pullback|Bestätigung|1 ?: ?2|Stunden/i);
    }
  });
  it('Finger zu Kerze', () => { expect(slotOf(0, 340, 10, false)).toBe(0); expect(slotOf(339, 340, 10, false)).toBe(9); expect(slotOf(999, 340, 60, true)).toBe(59); });
});
