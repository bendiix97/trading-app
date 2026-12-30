import { describe, expect, it } from 'vitest';
import { atr, closedBars, ema, HOUR, type Bar } from '../src/signals';
import { parsers } from '../src/sources';

/** Kerzen entlang einer Linie: Schlusskurse gegeben, Docht je 10. */
const bars = (closes: number[], step = HOUR, wick = 10): Bar[] => closes.map((c, i) => {
  const o = closes[i - 1] ?? c;
  return { t: 1_800_000_000 + i * step, o, h: Math.max(o, c) + wick, l: Math.min(o, c) - wick, c, v: 1 };
});

describe('Bausteine', () => {
  it('EMA nach Definition', () => expect(ema([1, 2, 3, 4, 5], 3).slice(2)).toEqual([2, 3, 4]));
  it('ATR bei gleich langen Kerzen', () => expect(atr(bars(Array(50).fill(100)))).toBeCloseTo(20, 9));
});
describe('nur geschlossene Kerzen', () => {
  const list = bars(Array(150).fill(100)), last = list.at(-1)!.t;
  it('die laufende Kerze zählt nie, auch wenn ihre Stunde nach dem Abruf endet', () => {
    expect(closedBars(list, HOUR, (last + 1800) * 1000)!.at(-1)!.t).toBe(last - HOUR);
    expect(closedBars(list, HOUR, (last + HOUR + 60) * 1000)!.at(-1)!.t).toBe(last - HOUR);
  });
  it('zu alt, Lücke, zu wenige oder Uhr falsch: null', () => {
    expect(closedBars(list, HOUR, (last + HOUR + 400) * 1000)).toBeNull();
    expect(closedBars(list, HOUR, (last - 7200) * 1000)).toBeNull();
    expect(closedBars(list.filter((_, i) => i !== 100), HOUR, (last + 60) * 1000)).toBeNull();
    expect(closedBars(list.slice(-50), HOUR, (last + 60) * 1000)).toBeNull();
  });
  it('unmögliche Kerzen fallen auf', () => {
    const j = (h: string) => ({ error: [], result: { XXBTZEUR: [[1, '10', h, '9', '11', '10', '1', 1]], last: 1 } });
    expect(parsers.bars('btc', 'eur')(j('12'))).toEqual([{ t: 1, o: 10, h: 12, l: 9, c: 11, v: 1, a: 10 }]);
    expect(() => parsers.bars('btc', 'eur')(j('10.5'))).toThrow();
    expect(() => parsers.bars('eth', 'eur')(j('12')), 'fremder Coin').toThrow();
    expect(() => parsers.bars('btc', 'usd')(j('12')), 'fremde Währung').toThrow();
  });
});
