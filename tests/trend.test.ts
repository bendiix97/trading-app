import { describe, expect, it } from 'vitest';
// @ts-expect-error -- reines JavaScript
import { archive, collect, fundingDays, join, pack, toDays } from '../scripts/tageskerzen.mjs';
import type { Bar } from '../src/signals';
import { computeTrade, type TradeInput } from '../src/calc';
import { fromFile, isTrade, journalLocks, resultOf, settle, toFile, trendLock, type Trade } from '../src/journal';
import { atrLine, DAY, facts, follow, fundingOf, isLate, nextExit, parseTrend, standing, strategy, type Position, type Trend } from '../src/trend';

const T = 1_700_006_400; // 0 Uhr UTC
const bar = (i: number, c: number, more: Partial<Bar> = {}): Bar => ({ t: T + i * DAY, o: c, h: c + 1, l: c - 1, c, v: 0, ...more });
const flat = (n: number, c = 100) => Array.from({ length: n }, (_, i) => bar(i, c));
const last = (bars: Bar[]) => facts(bars).at(-1)!;

describe('Trendfolge: Bedingungen', () => {
  it('Long 2/2 und gespiegelt Short 2/2', () => {
    const up = last([...flat(220), bar(220, 102)]), down = last([...flat(220), bar(220, 98)]);
    expect(up).toMatchObject({ high20: 101, low20: 99, long: { breakout: true, side: true, met: 2 }, short: { met: 0 }, exitShort: true, exitLong: false });
    expect(down).toMatchObject({ short: { breakout: true, side: true, met: 2 }, long: { met: 0 }, exitLong: true, exitShort: false });
  });
  it('genau auf der Marke reicht nicht', () => { expect(last([...flat(220), bar(220, 101)]).long).toMatchObject({ breakout: false, side: true, met: 1 }); expect(last([...flat(220), bar(220, 99)]).short).toMatchObject({ breakout: false, met: 1 }); });
  it('die eigene Kerze zählt nicht zum Hoch und Tief', () => expect(last([...flat(220), bar(220, 100, { h: 150, l: 50 })])).toMatchObject({ high20: 101, low20: 99 }));
  it('genau 20 und 10 Tage davor', () => {
    const at = (back: number) => last([...flat(220).map((b, i) => (i === 220 - back ? { ...b, h: 130, l: 70 } : b)), bar(220, 100)]);
    expect(at(20)).toMatchObject({ high20: 130, low20: 70, high10: 101, low10: 99 });
    expect(at(21)).toMatchObject({ high20: 101, low20: 99 });
    expect(at(10)).toMatchObject({ high10: 130, low10: 70 });
    expect(at(11)).toMatchObject({ high10: 101, low10: 99 });
  });
  it('erst ab 200 Kerzen Vorlauf', () => { const f = facts(flat(201)); expect(f[199]).toBeNull(); expect(f[200]).not.toBeNull(); });
  it('ATR nach Wilder, von Hand gerechnet', () => { const a = atrLine([bar(0, 10), bar(1, 10), bar(2, 10), bar(3, 10, { h: 14, l: 8 })], 2); expect(a[1]).toBeNaN(); expect(a[2]).toBe(2); expect(a[3]).toBe(4); });
  it('veraltet erst drei Stunden nach dem nächsten Tagesschluss', () => { const next = (T + 2 * DAY) * 1000; expect(isLate(T, next + 2 * 3_600_000)).toBe(false); expect(isLate(T, next + 4 * 3_600_000)).toBe(true); });
});

describe('Trendfolge: gleiche Werte wie im Backtest', () => {
  // Einstiege aus dem Backtest (getrennt in Python gerechnet): Tag, Richtung, Schlusskurs, Stop
  it.each([
    ['btc', '2020-10-10', 'long', 11304, 10623], ['btc', '2022-06-12', 'short', 26529, 29911], ['btc', '2023-01-20', 'long', 22682, 21325], ['btc', '2023-08-17', 'short', 26627, 28285],
  ] as const)('%s %s %s', async (coin, date, side, close, stop) => {
    const bars = parseTrend(await collect(Date.UTC(2026, 11, 26, 12), async () => { throw new Error('offline'); })).coins[coin];
    const f = facts(bars).find((x) => x?.t === Date.parse(date) / 1000)!;
    expect(f.close).toBe(close);
    expect(f[side].met).toBe(2);
    expect(Math.round(f.close + (side === 'long' ? -2 : 2) * f.atr)).toBe(stop);
  });
});

describe('Tageskerzen holen', () => {
  const days = flat(30).map(({ v, ...d }) => d), k = (i: number, c = 100, more = {}) => ({ time: (T + i * DAY) * 1000, open: String(c), high: String(c + 1), low: String(c - 1), close: String(c), ...more });
  const now = T + 32 * DAY + 3600, list = [26, 27, 28, 29, 30, 31, 32].map((i) => k(i));
  const swap = (at: number, x: (typeof list)[0]) => list.map((y, i) => (i === at ? x : y));
  it('hängt fertige Tage an, die laufende Kerze nicht', () => { const d = join(days, list, now); expect(d).toHaveLength(32); expect(d.at(-1).t).toBe(T + 31 * DAY); });
  it('wartet kurz nach Tagesschluss', () => expect(join(days, list, T + 32 * DAY + 60)).toHaveLength(31));
  it('Abweichung, Lücke, Unsinn und fehlender Anschluss sind Fehler', () => {
    expect(() => join(days, swap(0, k(26, 101)), now)).toThrow('passt nicht');
    expect(() => join(days, list.filter((_, i) => i !== 4), now)).toThrow('Lücke');
    expect(() => join(days, swap(4, k(30, 100, { high: '90' })), now)).toThrow('unmöglich');
    expect(() => join(days, list.slice(4), now)).toThrow('Anschluss');
  });
  it('Tage nur mit mindestens 23 Stunden', () => { const h = (n: number) => Array.from({ length: n }, (_, i) => [T + i * 3600, 1, 2, 0.5, 1]); expect(toDays(h(23))).toHaveLength(1); expect(toDays(h(22))).toHaveLength(0); });
  it('Packen verliert nichts', async () => { const a = await archive('eth'), p = parseTrend({ checked: Date.UTC(2027, 0, 1), coins: { btc: pack(a, 1), eth: pack(a, 1), sol: pack(a, 1) }, funding: { btc: [], eth: [] } }); expect(p.coins.eth.map(({ v, ...d }) => d)).toEqual(a); });
  it('Ausfall: letzter veröffentlichter Stand mit altem Datum', async () => {
    const old = { checked: 1_798_300_000_000, coins: { btc: { alt: true } }, funding: { btc: [], eth: [] } };
    expect(await collect(Date.UTC(2027, 0, 5), async (u: string) => { if (u.includes('github.io')) return old; throw new Error('weg'); })).toBe(old);
  });
  it('falscher Aufbau fällt auf', () => { for (const x of [null, {}, { checked: 1, coins: {} }, { checked: 1.798e12, coins: { btc: { t: 0 } } }]) expect(() => parseTrend(x)).toThrow(); });
});

describe('Trendfolge: Position der Strategie', () => {
  const up = [...flat(220), bar(220, 104)]; // Einstieg Long bei 104
  it('Einstieg zum Schluss, Stop 2 × ATR', () => { const f = last(up), { open } = strategy(up); expect(open).toEqual({ side: 'long', t: T + 220 * DAY, entry: 104, stop: 104 - 2 * f.atr }); });
  it('solange etwas offen ist, kein zweiter Einstieg', () => expect(strategy([...up, bar(221, 108), bar(222, 112)])).toMatchObject({ done: [], open: { t: T + 220 * DAY } }));
  it('Stop zählt bei Berührung, bei einem Sprung die schlechtere Eröffnung', () => {
    const stop = strategy(up).open!.stop;
    expect(strategy([...up, bar(221, 104, { l: stop })]).done[0]).toMatchObject({ how: 'stop', price: stop });
    expect(strategy([...up, bar(221, 104, { l: stop + 0.01 })]).done).toEqual([]);
    expect(strategy([...up, bar(221, 95, { o: 94, l: 93 })]).done[0]).toMatchObject({ how: 'stop', price: 94 });
  });
  it('nach dem Stop am selben Tagesschluss wieder dabei, wenn 2/2', () => {
    const { done, open } = strategy([...up, bar(221, 110, { o: 104, l: 90 })]);
    expect(done).toHaveLength(1);
    expect(open).toMatchObject({ t: T + 221 * DAY, entry: 110 });
  });
  it('nach dem Stop am nächsten Tag wieder dabei, wenn 2/2', () => expect(strategy([...up, bar(221, 100, { o: 104, l: 90 }), bar(222, 112)]).open).toMatchObject({ t: T + 222 * DAY }));
  it('Knopf nur für den Einstieg zum letzten Tagesschluss und nur bis zum nächsten', () => {
    const data = (bars: Bar[]) => ({ time: 0, coins: { btc: bars, eth: bars, sol: bars }, funding: { btc: new Map(), eth: new Map() } }) as Trend, end = (T + 221 * DAY) * 1000;
    expect(standing(data(up), 'btc', end + 1000).fresh).toMatchObject({ side: 'long' });
    expect(standing(data(up), 'btc', end + DAY * 1000).fresh).toBeNull();
    const later = standing(data([...up, bar(221, 108)]), 'btc', end + DAY * 1000 + 1000); // 2/2 erfüllt, aber schon im Trade
    expect(later.facts.long.met).toBe(2);
    expect(later).toMatchObject({ fresh: null, position: { t: T + 220 * DAY } });
  });
  it('nächste Ausstiegsmarke: die letzte Kerze zählt mit', () => { expect(nextExit('long', [...flat(20), bar(20, 90)])).toBe(89); expect(nextExit('short', [...flat(20), bar(20, 120)])).toBe(121); });
});

describe('Trendfolge: dieselben Trades wie im Backtest', () => {
  const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
  // Aus dem Backtest: Einstiegskerze, Richtung, Einstieg, Ausstiegskerze, Kurs, Art
  it.each([
    ['btc', '2024-10-15', 'long', '2025-02-02', 97672, 'trail'], ['btc', '2026-01-25', 'short', '2026-03-04', 72686, 'trail'], ['btc', '2026-09-21', 'long', '2026-10-08', 81555.5, 'stop'],
    ['eth', '2026-05-16', 'short', '2026-06-15', 1795.2, 'trail'], ['eth', '2026-10-29', 'short', '2026-11-04', 2433.8, 'stop'],
  ] as const)('%s %s %s', async (coin, entry, side, out, price, how) => {
    const { done } = strategy((await days())[coin]), d = done.find((x) => day(x.t) === entry)!;
    expect(d).toMatchObject({ side, how });
    expect(day(d.out)).toBe(out);
    expect(d.price).toBeCloseTo(price, 1);
  });
  it('Anzahl bis 30.11.2026 und offene Positionen', async () => {
    const c = await days(), of = (x: Bar[]) => { const { done, open } = strategy(x); return [done.length, open && day(open.t)]; };
    expect([of(c.btc), of(c.eth), of(c.sol)]).toEqual([[45, '2026-11-12'], [44, '2026-11-08'], [32, '2026-10-29']]);
  });
  const days = async () => { const { coins } = parseTrend(await collect(Date.UTC(2026, 11, 26, 12), async () => { throw new Error('offline'); })), cut = (b: Bar[]) => b.filter((x) => x.t < Date.UTC(2026, 11, 1) / 1000); return { btc: cut(coins.btc), eth: cut(coins.eth), sol: cut(coins.sol) }; };
});

describe('Trendfolge: Journal', () => {
  const t = (over: Partial<Trade> = {}): Trade => ({
    id: 'trend-abcdef', kind: 'uebung', mode: 'futures', coin: 'btc', currency: 'usd', side: 'long', date: day(220), createdAt: 1, updatedAt: 1, entry: 104, stop: 99, target: null, volume: 1, leverage: 1,
    fees: { entry: 0.05, stop: 0.05, target: 0.02, open: 0 }, reason: '', ruleBreak: false, exit: null, trend: { t: T + 220 * DAY }, ...over,
  });
  const day = (i: number) => new Date((T + (i + 1) * DAY) * 1000).toISOString().slice(0, 10);
  const data = (bars: Bar[], days: [number, number, number][] = []): Trend => ({ time: 0, coins: { btc: bars, eth: bars, sol: bars }, funding: { btc: new Map(days.map(([i, sum, hours]) => [T + i * DAY, { sum, hours }])), eth: new Map() } });
  const up = [...flat(220), bar(220, 104)], now = (T + 223 * DAY) * 1000;
  it('Stop ohne Funding ist genau −1 R', () => { const x = settle(t(), data([...up, bar(221, 98, { o: 104 })], [[221, 0, 24]]), now)!; expect(x.exit).toMatchObject({ price: 99, rulesKept: true, trend: { how: 'stop', missing: 0 } }); expect(resultOf(x)!.r).toBeCloseTo(-1, 12); expect(isTrade(x)).toBe(true); });
  it('10-Tage-Ausstieg zum Schlusskurs, Short gespiegelt, Funding mit richtigem Vorzeichen', () => {
    const s = settle(t({ side: 'short', entry: 100, stop: 120 }), data([...up, bar(221, 103), bar(222, 110)], [[221, 1, 24], [222, 1, 24]]), now)!;
    expect(s.exit).toMatchObject({ price: 110, trend: { how: 'trail', funding: -2 } }); // Short bekommt positives Funding
    const l = settle(t({ stop: 50 }), data([...up, bar(221, 104), bar(222, 95)], [[221, 1, 24], [222, 0.5, 24]]), now)!;
    expect(l.exit).toMatchObject({ price: 95, date: day(222), trend: { how: 'trail', funding: 1.5 } });
    expect(resultOf(l)!.eur).toBeCloseTo(95 - 104 - 0.0005 * (95 + 104) - 1.5, 9);
  });
  it('fehlendes Funding wird genannt und später ergänzt', () => {
    const bars = [...up, bar(221, 98, { o: 104 })], first = settle(t(), data(bars, [[221, 1, 20]]), now)!;
    expect(first.exit!.trend).toMatchObject({ funding: 1, missing: 4 });
    expect(settle(first, data(bars, [[221, 1, 20]]), now)).toBeNull();
    expect(settle(first, data(bars, [[221, 1.2, 24]]), now)!.exit!.trend).toMatchObject({ funding: 1.2, missing: 0 });
    expect(fundingOf(t() as unknown as Position & { t: number }, new Map(), 0)).toEqual({ cost: 0, missing: 0 });
  });
  it('läuft weiter, wenn nichts erreicht ist', () => { expect(settle(t(), data([...up, bar(221, 106)]), now)).toBeNull(); expect(follow({ side: 'long', t: T + 220 * DAY, entry: 104, stop: 99 }, up)).toBeNull(); });
  it('ein Trade pro Coin, jeder Einstieg einmal', () => {
    expect(trendLock([t()], 'btc', T + 230 * DAY)).toContain('läuft schon');
    expect(trendLock([t()], 'eth', T + 230 * DAY)).toBeNull();
    const done = settle(t(), data([...up, bar(221, 98, { o: 104 })]), now)!;
    expect(trendLock([done], 'btc', T + 220 * DAY)).toContain('schon im Journal');
    expect(trendLock([done], 'btc', T + 221 * DAY)).toBeNull();
  });
  it('sperrt keine anderen Trades und zählt nicht als Tagesverlust', () => { const done = settle(t(), data([...up, bar(221, 98, { o: 104 })]), now)!; expect(journalLocks([t(), done, done], 'uebung', done.exit!.date)).toEqual([]); });
  it('Sicherung hin und zurück, Unsinn fällt auf', () => {
    expect(fromFile(toFile(6, [t()])).trades).toEqual([t()]);
    for (const bad of [{ coin: 'sol' }, { kind: 'echt' }, { mode: 'margin' }, { currency: 'eur' }, { target: 110 }, { trend: { t: 5 } }, { trend: undefined }, { stop: 105 }] as Partial<Trade>[]) expect(isTrade(t(bad))).toBe(false);
  });
});

describe('Trendfolge: Rechner', () => {
  const calc = (over: Partial<TradeInput> = {}) => computeTrade({ account: 1000, riskPct: 1, side: 'long', mode: 'futures', entry: 50000, stop: 45000, target: null, noTarget: true, fees: { entry: 0.05, stop: 0.05, target: 0.02, open: 0 }, lot: 4, ...over });
  it('ohne Ziel erlaubt, Risiko höchstens 1 %', () => { const r = calc(); expect(r.errors).toEqual([]); expect(r.result!.riskEur).toBeLessThanOrEqual(10); expect(calc({ riskPct: 1.1 }).errors.join()).toContain('1 %'); });
  it('mit eigenem Ziel gilt 1:2 weiter', () => expect(calc({ noTarget: false }).errors.join()).toContain('Ziel fehlt'));
  it('Hebel über 5x gesperrt', () => expect(calc({ leverage: 6 }).errors).toHaveLength(1));
  it('Liquidation näher als 3 × Stop: Warnung, vor dem Stop: gesperrt, Long und Short', () => {
    expect(calc({ leverage: 2 }).warnings.join()).not.toContain('Liquidation');
    for (const x of [{}, { side: 'short', stop: 55000 }] as Partial<TradeInput>[]) {
      const r = calc({ ...x, leverage: 5 });
      expect(r.errors).toEqual([]);
      expect(r.warnings.join()).toContain('Liquidation');
    }
    expect(calc({ leverage: 5, stop: 41000 }).errors.join()).toContain('vor dem Stop');
    expect(calc({ leverage: 5, side: 'short', stop: 59000 }).errors.join()).toContain('vor dem Stop');
  });
});

describe('Funding holen', () => {
  const r = (i: number, fundingRate = 0.5) => ({ timestamp: new Date((T + i * 3600) * 1000).toISOString(), fundingRate });
  it('Summe und Stunden je Tag, doppelte Stunden zählen einmal', () => expect(fundingDays({ rates: [r(0), r(1), r(1), r(24, -1)] })).toEqual([[T, 1, 2], [T + DAY, -1, 1]]));
  it('Unsinn ist ein Fehler', () => { expect(() => fundingDays({ rates: [] })).toThrow(); expect(() => fundingDays({ rates: [{ timestamp: 'x', fundingRate: 1 }] })).toThrow(); });
});
