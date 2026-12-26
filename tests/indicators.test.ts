import { describe, expect, it } from 'vitest';
import { COINS } from '../src/coins';
import { indicators as all, macdGap, pattern, rsi, structure, summarize, type Indicator, type Input, type Vote } from '../src/indicators';
import { HOUR, type Bar } from '../src/signals';
import { parsers } from '../src/sources';

const indicators = (x: Input, m: (n: number) => string, coin = COINS.btc) => all(x, m, coin, `${coin.symbol}/EUR`);
const money = (n: number) => String(Math.round(n));
const bars = (closes: number[], wick = 10): Bar[] => closes.map((c, i) => { const o = closes[i - 1] ?? c; return { t: 1_800_000_000 + i * HOUR, o, h: Math.max(o, c) + wick, l: Math.min(o, c) - wick, c, v: 1 }; });
function path(start: number, legs: [number, number][]): number[] { const out = [start]; for (const [d, n] of legs) { const f = out.at(-1)!; for (let i = 1; i <= n; i++) out.push(f + (d * i) / n); } return out; }
const mirror = (l: Bar[], c = 100_000): Bar[] => l.map((b) => ({ ...b, o: c - b.o, h: c - b.l, l: c - b.h, c: c - b.c }));
const empty: Input = { m15: null, h1: null, h4: null, d1: null, futures: null, fearGreed: null };
const get = (l: Indicator[], id: string) => l.find((i) => i.id === id)!;

describe('RSI und MACD', () => {
  it('nur steigend 100, nur fallend 0, unbewegt 50', () => {
    expect(rsi(path(1, [[50, 50]]))).toBe(100);
    expect(rsi(path(100, [[-50, 50]]))).toBe(0);
    expect(rsi(Array(50).fill(5))).toBe(50);
  });
  it('RSI nach Wilder, von Hand gerechnet', () => expect(rsi([10, 12, 11, 13], 2)).toBeCloseTo(100 - 100 / (1 + 1.5 / 0.25), 9));
  it('MACD: Beschleunigung nach oben ist positiv', () => { const c = path(100, [[0, 60], [50, 10]]); expect(macdGap(c)).toBeGreaterThan(0); expect(macdGap(c.map((v) => 500 - v))).toBeLessThan(0); });
});
describe('Marktstruktur', () => {
  const up = bars(path(40_000, [[1500, 8], [-700, 5], [1500, 8], [-700, 5], [1500, 8], [-700, 5], [500, 4]]));
  it('aufwärts und gespiegelt', () => { expect(structure(up).vote).toBe('up'); expect(structure(mirror(up)).vote).toBe('down'); });
});
describe('Chart-Muster', () => {
  const wave = [[2000, 8], [-2000, 8]] as [number, number][];
  const range = path(50_000, [...wave, ...wave, ...wave, ...wave, ...wave, ...wave, ...wave]); // endet unten
  const names = (c: number[]) => [pattern(bars(c)), pattern(mirror(bars(c)))];
  it('Ausbruch', () => { const [a, b] = names([...range, ...path(range.at(-1)!, [[2900, 8]]).slice(1)]); expect(a).toMatchObject({ name: 'Ausbruch nach oben', vote: 'up' }); expect(b).toMatchObject({ name: 'Ausbruch nach unten', vote: 'down' }); });
  it('Ausbruch mit Retest', () => expect(names([...range, ...path(range.at(-1)!, [[2900, 8], [-750, 2], [500, 1]]).slice(1)])[0]).toMatchObject({ name: 'Ausbruch nach oben mit Retest', vote: 'up' }));
  it('Fehlausbruch', () => { const [a, b] = names([...range, ...path(range.at(-1)!, [[2700, 8], [-1200, 2]]).slice(1)]); expect(a).toMatchObject({ name: 'Fehlausbruch nach oben', vote: 'down' }); expect(b).toMatchObject({ name: 'Fehlausbruch nach unten', vote: 'up' }); });
  const m = path(50_000, [[0, 60], [3000, 12], [-1500, 6], [1500, 6]]);
  it('Doppeltop erst nach dem Bruch bestätigt', () => {
    const [open] = names([...m, ...path(53_000, [[-1000, 5]]).slice(1)]), [done, bottom] = names([...m, ...path(53_000, [[-2200, 8]]).slice(1)]);
    expect(open).toMatchObject({ name: 'Mögliches Doppeltop, noch nicht bestätigt', vote: 'flat' });
    expect(done).toMatchObject({ name: 'Doppeltop', vote: 'down' });
    expect(bottom).toMatchObject({ name: 'Doppelboden', vote: 'up' });
  });
  it('Dreieck gibt keine Richtung', () => expect(names(path(50_000, [[0, 60], [4000, 10], [-3600, 9], [3000, 8], [-2400, 7], [1000, 4]]))[0]).toMatchObject({ name: 'Dreieck', vote: 'flat' }));
});
describe('Stimmen', () => {
  it('ohne Daten: nichts zählt', () => { const l = indicators(empty, money); expect(l).toHaveLength(12); expect(summarize(l)).toMatchObject({ total: 0, none: 12, direction: 'mixed' }); });
  it('EMA-Lage nur, wenn alle drei passen', () => {
    const rise = bars(path(40_000, [[9000, 300]]));
    expect(get(indicators({ ...empty, h4: rise }, money), 'ema4').vote).toBe('up');
    expect(get(indicators({ ...empty, h4: mirror(rise) }, money), 'ema4').vote).toBe('down');
    expect(get(indicators({ ...empty, h4: bars([...rise.map((b) => b.c), 48_500]) }, money), 'ema4').vote).toBe('flat');
  });
  it('Volumen erst ab dem 1,2-Fachen, in Richtung des Kurses', () => {
    const v = (last: number, step: number) => bars(path(50_000, [[0, 580], [step, 24]])).map((b, i, a) => ({ ...b, v: i >= a.length - 24 ? last : 1 }));
    const vote = (l: number, s: number) => get(indicators({ ...empty, h1: v(l, s) }, money), 'vol').vote;
    expect([vote(1.3, 500), vote(1.3, -500), vote(1.1, 500)]).toEqual(['up', 'down', 'flat']);
  });
  it('Funding und Stimmung zählen umgekehrt', () => {
    const f = (funding: number) => get(indicators({ ...empty, futures: { funding, openInterest: 1 } }, money), 'funding').vote;
    const g = (n: number) => get(indicators({ ...empty, fearGreed: n }, money), 'fear').vote;
    expect([f(0.0021), f(0.0003), f(-0.0011)]).toEqual(['down', 'flat', 'up']);
    expect([g(19), g(20), g(75), g(76)]).toEqual(['up', 'flat', 'flat', 'down']);
  });
  it('Richtung erst ab 3 Stimmen Vorsprung', () => {
    const l = (s: string) => [...s].map((c) => ({ vote: ({ u: 'up', d: 'down', f: 'flat', n: 'none' } as Record<string, Vote>)[c] }) as Indicator);
    expect(summarize(l('uuuddfffffff'))).toMatchObject({ direction: 'mixed' });
    expect(summarize(l('uuuuudffffnn'))).toMatchObject({ direction: 'up', count: 5, total: 10 });
    expect(summarize(l('uddddfffffff'))).toMatchObject({ direction: 'down', count: 4 });
  });
});
describe('je Coin', () => {
  it('eigene Funding-Grenzen', () => {
    const f = (funding: number, c: keyof typeof COINS) => get(indicators({ ...empty, futures: { funding, openInterest: 1 } }, money, COINS[c]), 'funding').vote;
    expect([f(0.0025, 'btc'), f(0.0025, 'eth'), f(0.0025, 'sol'), f(0.0033, 'sol'), f(-0.0033, 'sol')]).toEqual(['down', 'down', 'flat', 'down', 'up']);
  });
  it('Volumen nennt den richtigen Coin', () => {
    const h1 = bars(path(50, [[1, 600]]), 0.1).map((b) => ({ ...b, v: 100 }));
    const i = get(indicators({ ...empty, h1 }, money, COINS.sol), 'vol');
    expect(i.value).toContain('2.400 SOL');
    expect(i.meaning).toContain('SOL/EUR');
  });
  it('gleiche Bewegung, anderer Preis: gleiche Stimmen', () => {
    const big = bars(path(40_000, [[3000, 200], [-1200, 40], [2500, 80]])), small = big.map((b) => ({ ...b, o: b.o / 1000, h: b.h / 1000, l: b.l / 1000, c: b.c / 1000 }));
    const votes = (l: Bar[]) => indicators({ ...empty, m15: l, h1: l, h4: l, d1: l }, money).map((i) => i.vote);
    expect(votes(small)).toEqual(votes(big));
  });
});
describe('Kraken Futures', () => {
  const j = { product_id: 'PF_XBTUSD', relative_funding_rate: 2.9985375e-6, openInterest: 2337.6, time: 1798291672891 };
  it('Prozent je Stunde', () => expect(parsers.futures('btc')(j).funding).toBeCloseTo(0.00029985, 8));
  it('Fremdes fällt auf', () => { for (const x of [{ ...j, product_id: 'X' }, { ...j, product_id: 'PF_ETHUSD' }, { ...j, relative_funding_rate: undefined }, { ...j, openInterest: 0 }]) expect(() => parsers.futures('btc')(x)).toThrow(); });
});
