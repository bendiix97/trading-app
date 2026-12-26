import { describe, expect, it } from 'vitest';
import { atr, checkSetup, closedBars, ema, HOUR, marketPhase, moves, swings, type Bar } from '../src/signals';
import { parsers } from '../src/sources';

const money = (n: number) => String(Math.round(n));
const none = { entry: 0, stop: 0, target: 0, open: 0 }, normal = { entry: 0.4, stop: 0.8, target: 0.4, open: 0.02 };
/** Kerzen entlang einer Linie: Schlusskurse gegeben, Docht je 10. */
const bars = (closes: number[], step = HOUR, wick = 10): Bar[] => closes.map((c, i) => {
  const o = closes[i - 1] ?? c;
  return { t: 1_800_000_000 + i * step, o, h: Math.max(o, c) + wick, l: Math.min(o, c) - wick, c, v: 1 };
});
function path(start: number, legs: [change: number, n: number][]): number[] {
  const out = [start];
  for (const [d, n] of legs) { const from = out.at(-1)!; for (let i = 1; i <= n; i++) out.push(from + (d * i) / n); }
  return out;
}
const repeat = (legs: [number, number][], n: number) => Array.from({ length: n }, () => legs).flat() as [number, number][];
const mirror = (list: Bar[], c = 100_000): Bar[] => list.map((b) => ({ ...b, o: c - b.o, h: c - b.l, l: c - b.h, c: c - b.c }));

const up4 = bars(path(40_000, [...repeat([[1500, 8], [-700, 5]], 10), [500, 4]]), 4 * HOUR);
const range4 = bars(path(50_000, [...repeat([[2000, 8], [-2000, 8]], 9), [900, 4]]), 4 * HOUR);
// 1-Stunden-Chart: ruhiger Anstieg, Rücklauf zur EMA 20, dann eine kräftige grüne Kerze
const hour = (from: number) => bars(path(from, [[1500, 150], [-130, 4], [160, 1]]));

describe('Bausteine', () => {
  it('EMA nach Definition', () => expect(ema([1, 2, 3, 4, 5], 3).slice(2)).toEqual([2, 3, 4]));
  it('ATR bei gleich langen Kerzen', () => expect(atr(bars(Array(50).fill(100)))).toBeCloseTo(20, 9));
  it('Hochs und Tiefs wechseln sich ab', () => {
    const s = swings(up4);
    expect(s.length).toBeGreaterThan(10);
    s.forEach((x, i) => { if (i) expect(x.high).toBe(!s[i - 1]!.high); });
  });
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
    expect(parsers.bars('btc', 'eur')(j('12'))).toEqual([{ t: 1, o: 10, h: 12, l: 9, c: 11, v: 1 }]);
    expect(() => parsers.bars('btc', 'eur')(j('10.5'))).toThrow();
    expect(() => parsers.bars('eth', 'eur')(j('12')), 'fremder Coin').toThrow();
    expect(() => parsers.bars('btc', 'usd')(j('12')), 'fremde Währung').toThrow();
  });
});
describe('Marktphase', () => {
  it('aufwärts und gespiegelt abwärts', () => { expect(marketPhase(up4).phase).toBe('up'); expect(marketPhase(mirror(up4)).phase).toBe('down'); });
  it('seitwärts mit mindestens 2 Berührungen je Rand', () => {
    const m = marketPhase(range4);
    expect(m.phase).toBe('range');
    expect(m.range!.topTouches).toBeGreaterThanOrEqual(2);
    expect(m.range!.bottomTouches).toBeGreaterThanOrEqual(2);
  });
  it('Schluss unter dem letzten Tief beendet den Aufwärtstrend', () => expect(marketPhase(bars([...up4.map((b) => b.c), up4.at(-1)!.c - 1500], 4 * HOUR)).phase).not.toBe('up'));
  it('Dreieck (tiefere Hochs, höhere Tiefs) ist unklar', () => {
    const legs = [[4000, 10], [-3600, 9], [3200, 8], [-2800, 7], [2400, 7], [-2000, 6], [1600, 6], [-1200, 5], [600, 4]] as [number, number][];
    expect(marketPhase(bars([...Array(60).fill(50_000), ...path(50_000, legs)], 4 * HOUR)).phase).toBe('unclear');
  });
});
describe('Regelwerk', () => {
  const high = marketPhase(up4).lastHigh;
  const h1 = hour(high - 2600); // endet rund 1.000 unter dem letzten Hoch
  const state = (s: ReturnType<typeof checkSetup>, id: string) => s.conditions.find((c) => c.id === id)!.state;
  it('alles erfüllt: 6 von 6', () => {
    const s = checkSetup(up4, h1, none, true, money);
    expect(s).toMatchObject({ verdict: 'ready', side: 'long', met: 6 });
    expect(s.stop!).toBeLessThan(Math.min(...h1.slice(-5).map((b) => b.l)));
    expect(s.need!).toBeCloseTo(s.entry + 2 * (s.entry - s.stop!), 0);
  });
  it('Short ist genau gespiegelt', () => expect(checkSetup(mirror(up4), mirror(h1), none, true, money)).toMatchObject({ verdict: 'ready', side: 'short', met: 6 }));
  it('Termin nah oder unbekannt: warten', () => {
    expect(checkSetup(up4, h1, none, false, money)).toMatchObject({ verdict: 'wait', met: 5 });
    expect(state(checkSetup(up4, h1, none, null, money), 'news')).toBe('unknown');
  });
  it('ohne Bestätigungskerze: warten', () => { const s = checkSetup(up4, h1.slice(0, -1), none, true, money); expect(s.verdict).toBe('wait'); expect(state(s, 'confirm')).toBe('no'); });
  it('Kerze ohne Pullback zählt nicht', () => {
    const s = checkSetup(up4, bars(path(high - 4000, [[3000, 150]])), none, true, money);
    expect([state(s, 'pullback'), state(s, 'confirm')]).toEqual(['no', 'no']);
  });
  it('Gebühren können den Platz nehmen', () => expect(state(checkSetup(up4, h1, normal, true, money), 'room')).toBe('no'));
  it('fehlende Gebühren: nicht prüfbar', () => expect(state(checkSetup(up4, h1, { ...none, stop: null }, true, money), 'room')).toBe('unknown'));
  it('unklare Marktphase: kein Trade, Rest ungeprüft', () => {
    const s = checkSetup(bars(Array(200).fill(50_000), 4 * HOUR), h1, none, true, money);
    expect(s).toMatchObject({ verdict: 'none', side: null, met: 1 });
    expect(state(s, 'room')).toBe('unknown');
  });
});
it('Range: Stop liegt auch hinter einer frischen Spitze außerhalb des Randes', () => {
  const g = marketPhase(range4).range!, h1 = bars(path(g.bottom + 900, [[-800, 150], [60, 3]])), low = g.bottom - 300;
  const calm = checkSetup(range4, h1, none, true, money), spiky = checkSetup(range4, h1.map((b, i) => (i === h1.length - 3 ? { ...b, l: low } : b)), none, true, money);
  expect(calm.side).toBe('long');
  expect(calm.stop!).toBeLessThan(g.bottom);
  expect(calm.stop!).toBeGreaterThan(low);
  expect(spiky.stop!).toBeLessThan(low);
});

describe('Warnungen', () => {
  const calm = bars(path(50_000, [[100, 150]]));
  it('ruhig: keine', () => expect(moves(calm, calm.at(-1)!.c, money)).toEqual({ tooLate: null, strong: null }));
  it('weggelaufen und starke Bewegung', () => { const m = moves(calm, 50_300, money); expect(m.tooLate).toContain('zu spät'); expect(m.strong).toContain('+0,4 %'); });
});
