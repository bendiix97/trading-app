import { netText } from '../src/chartTools';
import { describe, expect, it } from 'vitest';
import { computeTrade, targetForRule, type Fees, type Side } from '../src/calc';
import { append, atrLine, bigNumber, german, isDrawing, macd, position, readLive, readSettings, stochastic, untilClose, type Candle, magnet, pull, GROUPS, TOOLS, MAX_PATH, paneHeight, dayBefore, daysFrame, daysView, FRAMES, type Frame } from '../src/chartTools';
import { atr, ema } from '../src/signals';

// Zweite Rechnung zum Vergleich: Abstand des MACD (12/26) zu seiner Signallinie (9)
function macdGap(closes: number[]): number {
  const a = ema(closes, 12), b = ema(closes, 26);
  const line = closes.map((_, i) => a[i]! - b[i]!).slice(25);
  return line.at(-1)! - ema(line, 9).at(-1)!;
}
const H = 3_600_000, T = 1_798_290_000_000 - (1_798_290_000_000 % H);
const c = (i: number, close = 100): Candle => ({ timestamp: T + i * H, open: close, high: close + 1, low: close - 1, close, volume: 1 });
const wave = Array.from({ length: 300 }, (_, i) => c(i, 100 + Math.sin(i / 7) * 9 + Math.cos(i * 1.7) * 2));

describe('Long/Short-Werkzeug', () => {
  const fees: Fees = { entry: 0.8, stop: 0.8, target: 0.4, open: 0.02 };
  it.each<[Side, number, number, number]>([['long', 46000, 45000, 50000], ['short', 46000, 47000, 42000]])('%s rechnet wie der Rechner', (side, entry, stop, target) => {
    const r = computeTrade({ account: 1e5, riskPct: 0.5, side, entry, stop, target, fees, mode: 'margin' }).result!, p = position(side, entry, stop, target, fees)!;
    expect(p.crv).toBeCloseTo(r.crv, 9);
    expect(p.net).toBeCloseTo(r.netCrv, 9);
  });
  it('Zahlen von Hand', () => {
    const p = position('long', 100, 90, 120, { entry: 1, stop: 1, target: 1, open: 0 })!;
    expect([p.stopPct, p.targetPct, p.crv]).toEqual([expect.closeTo(-10), expect.closeTo(20), 2]);
    expect(p.net).toBeCloseTo((20 - 1 - 1.2) / (10 + 1 + 0.9), 9);
    expect(p.ok).toBe(false);
  });
  it('genau das Regel-Ziel gilt als erfüllt, ein Schritt davor nicht', () => {
    for (const side of ['long', 'short'] as const) {
      const stop = side === 'long' ? 45000 : 47000, t = targetForRule({ side, entry: 46000, stop, target: null, account: null, riskPct: null, fees, tick: 1 })!;
      expect(position(side, 46000, stop, t, fees)!.ok).toBe(true);
      expect(position(side, 46000, stop, side === 'long' ? t - 0.2 : t + 0.2, fees)!.ok).toBe(false);
    }
  });
  it('falsche Seite oder fehlende Gebühr ergibt nichts', () => {
    expect(position('long', 100, 101, 120, fees)).toBeNull();
    expect(position('short', 100, 90, 80, fees)).toBeNull();
    expect(position('long', 100, 90, 120, { ...fees, stop: null })).toBeNull();
  });
});

describe('Live-Kerzen', () => {
  const d = { symbol: 'BTC/EUR', open: 46001.1, high: 46210, low: 46000.1, close: 46106.6, volume: 5.6, interval_begin: '2026-12-26T13:00:00.000000000Z', interval: 60 };
  const m = (x: object) => ({ channel: 'ohlc', type: 'update', data: [{ ...d, ...x }] });
  it('echte Nachricht', () => expect(readLive(m({}), 'BTC/EUR', 60)).toEqual([{ timestamp: Date.UTC(2026, 11, 26, 13), open: 46001.1, high: 46210, low: 46000.1, close: 46106.6, volume: 5.6 }]));
  it('Durchschnittspreis nur, wenn er in der Kerze liegt', () => expect([46050, 46000.1, 45999, 0, 'x', undefined].map((vwap) => readLive(m({ vwap }), 'BTC/EUR', 60)[0]!.vwap)).toEqual([46050, 46000.1, undefined, undefined, undefined, undefined]));
  it.each([{ symbol: 'BTC/USD' }, { interval: 5 }, { close: 'abc' }, { close: 0 }, { high: 46000.5 }, { volume: -1 }, { interval_begin: '2026-12-26T13:07:00Z' }, { interval_begin: 'x' }])('verwirft %o', (x) => expect(readLive(m(x), 'BTC/EUR', 60)).toEqual([]));
  it('verwirft andere Kanäle und Unsinn', () => { for (const x of [null, 'x', { channel: 'heartbeat' }, { channel: 'ohlc' }, { channel: 'ohlc', data: [null] }]) expect(readLive(x, 'BTC/EUR', 60)).toEqual([]); });
  it('fügt nur hinten an und erkennt Lücken', () => {
    expect(append(T, [c(-1), c(0), c(1)], 60)!.map((x) => x.timestamp)).toEqual([T, T + H]);
    expect(append(T, [c(1)], 60)).toHaveLength(1);
    expect(append(T, [c(2)], 60)).toBeNull();
    expect(append(undefined, [c(0)], 60)).toBeNull();
    expect(append(T, [c(-3)], 60)).toEqual([]);
  });
});

describe('Indikatoren im Chart', () => {
  it('MACD und ATR stimmen mit einer zweiten Rechnung überein', () => {
    const m = macd(wave.map((b) => b.close), [12, 26, 9]);
    expect(m.at(-1)!.macd).toBeCloseTo(macdGap(wave.map((b) => b.close)), 9);
    expect(m[24]).toEqual({});
    expect(m[25]!.dif).toBeTypeOf('number');
    expect(m[32]!.dea).toBeUndefined();
    expect(m[33]!.dea).toBeTypeOf('number');
    expect(atrLine(wave, [14]).at(-1)!.atr).toBeCloseTo(atr(wave.map((b) => ({ t: 0, o: b.open, h: b.high, l: b.low, c: b.close, v: 0 }))), 9);
  });
  it('Stochastik', () => {
    const bars = [10, 12, 14, 13].map((x, i) => ({ ...c(i), high: x + 1, low: x - 1, close: x }));
    expect(stochastic(bars, [3, 1, 1])).toEqual([{ k: undefined, d: undefined }, { k: undefined, d: undefined }, { k: expect.closeTo(((14 - 9) / 6) * 100), d: expect.closeTo(((14 - 9) / 6) * 100) }, { k: 50, d: 50 }]);
    expect(stochastic(wave, [14, 3, 3]).findIndex((x) => x.d !== undefined)).toBe(17);
    expect(stochastic(wave.slice(0, 5), [14, 3, 3]).every((x) => x.k === undefined)).toBe(true);
  });
});

describe('Gespeichertes', () => {
  it('Einstellungen: Unsinn ergibt den Standard', () => {
    const start = readSettings(null);
    expect(start).toMatchObject({ coin: 'btc', frame: '1h', ema: [20, 50, 200], hidden: false });
    expect(readSettings({ coin: 'doge', frame: '2h', ema: 'x', favorites: 5 })).toEqual(start);
    expect(readSettings({ coin: 'toString' }).coin).toBe('btc');
    const r = readSettings({ coin: 'sol', ema: [9, 9, 7], indicators: ['RSI', 'MACD', 'BOLL', 'ATR', 'CCI', 'X'], favorites: ['short', 'short', 'hammer'] });
    expect(r).toMatchObject({ coin: 'sol', ema: [9], indicators: ['RSI', 'MACD', 'BOLL', 'ATR'], favorites: ['short'] });
  });
  it('das Volumen-Profil liegt im Chart und nimmt unten keinen Platz weg', () => expect(readSettings({ indicators: ['RSI', 'MACD', 'ATR', 'VP'] }).indicators).toEqual(['RSI', 'MACD', 'ATR', 'VP']));
  it('alles abgewählt bleibt abgewählt', () => expect(readSettings({ ema: [], indicators: [], favorites: [] })).toMatchObject({ ema: [], indicators: [], favorites: [] }));
  it('Zeichnungen', () => {
    const p = (...v: number[]) => v.map((x, i) => ({ t: T + i, v: x })), d = { id: 'a', tool: 'segment', points: p(1, 2), color: 0, text: '' };
    expect(isDrawing(d)).toBe(true);
    expect(isDrawing({ ...d, tool: 'long', points: p(100, 90, 120) })).toBe(true);
    expect(isDrawing({ ...d, tool: 'short', points: p(100, 90, 120) })).toBe(false);
    expect(isDrawing({ ...d, tool: 'brush', points: p(1, 2, 3, 4) })).toBe(true);
    for (const x of [null, 1, { ...d, points: p(1) }, { ...d, points: [{ t: T, v: null }, { t: T, v: 1 }] }, { ...d, tool: 'x' }, { ...d, color: 9 }, { ...d, text: 3 }]) expect(isDrawing(x)).toBe(false);
  });
});

describe('Zeit bis zum Kerzenschluss', () => {
  const S = Date.UTC(2026, 11, 27, 10, 15), at = (min: number, sec: number) => untilClose(S, min, S + sec * 1000);
  it('zählt herunter', () => expect([at(15, 0), at(15, 1), at(15, 899), at(1, 55), at(60, 0), at(60, 1), at(240, 60), at(1440, 1), at(10080, 3600)]).toEqual(['15:00', '14:59', '00:01', '00:05', '1:00:00', '59:59', '3:59:00', '23:59:59', '6 T 23 h']));
  it('nichts ohne laufende Kerze', () => expect([at(15, 900), at(15, 5000), at(15, -1), untilClose(undefined, 15, S)]).toEqual(['', '', '', '']));
});

describe('Zahlen im Chart', () => {
  it.each([['46164.6', '46.164,6'], ['-195.14', '-195,14'], ['1234567', '1.234.567'], ['56.25', '56,25'], ['100', '100'], ['–', '–']])('%s', (a, b) => expect(german(a)).toBe(b));
  it.each([['180000', '180 Tsd.'], ['64203.9', '64,2 Tsd.'], ['1400', '1.400'], ['253.52', '253,5'], ['-2500000', '-2,5 Mio.'], ['0', '0']])('groß %s', (a, b) => expect(german(bigNumber(a))).toBe(b));
});

it('Long/Short: Schild sagt klar, ob 1 : 2 nach Gebühren passt', () => {
  const free = { entry: 0, stop: 0, target: 0, open: 0 }, fee = { entry: 0.25, stop: 0.4, target: 0.25, open: 0 }, text = (target: number, fees: typeof free) => netText(position('long', 100, 98, target, fees)!);
  expect(text(104, free)).toBe('netto 1 : 2,00 ✓');
  expect(text(104, fee)).toMatch(/^netto 1 : 1,\d\d ✗$/);
  expect(text(100.2, fee)).toBe('netto kein Gewinn ✗');
  expect(text(ruleHit(fee), fee)).toMatch(/^netto 1 : 2,\d\d ✓$/);
});
const ruleHit = (fee: Parameters<typeof position>[4]) => { let t = 104; while (!position('long', 100, 98, t, fee)!.ok) t += 0.01; return t; };

describe('Magnet beim Zeichnen', () => {
  const c = { open: 100, high: 120, low: 90, close: 110 }, y = (v: number) => 200 - v; // 1 Bildpunkt je 1 $
  it('nimmt den nächsten Preis der Kerze, wenn er nah genug ist', () => {
    expect(magnet(y(121), c, y, 8)).toBe(120);
    expect(magnet(y(85), c, y, 8)).toBe(90);
    expect(magnet(y(106), c, y, 8)).toBe(110);
    expect(magnet(y(104), c, y, 8)).toBe(100);
  });
  it('lässt sonst los', () => {
    expect(magnet(y(129), c, y, 8)).toBeNull();
    expect(magnet(y(100), undefined, y, 8)).toBeNull(); // rechts neben der letzten Kerze
  });
});

describe('Magnet zieht zu Hochs und Tiefs daneben', () => {
  // Kerzen alle 10 Bildpunkte, 1 Bildpunkt je 1 $. Bei 3 das Hoch 150, bei 6 das Tief 60.
  const bar = (high: number, low: number) => ({ open: (high + low) / 2, high, low, close: (high + low) / 2 });
  const bars = [bar(120, 100), bar(125, 100), bar(130, 100), bar(150, 100), bar(128, 95), bar(120, 80), bar(118, 60), bar(119, 85), bar(121, 90)];
  const x = (i: number) => i * 10, y = (v: number) => 200 - v;
  const at = (px: number, price: number, reach = 24) => pull({ x: px, y: y(price) }, Math.round(px / 10), bars, x, y, reach);
  it('trifft das Hoch, auch wenn das Kreuz zwei Kerzen daneben steht', () => expect(at(48, 144)).toEqual({ index: 3, price: 150 }));
  it('trifft das Tief', () => expect(at(72, 55)).toEqual({ index: 6, price: 60 }));
  it('nahe an der Kerze unter dem Kreuz gewinnt sie', () => expect(at(40, 112)).toEqual({ index: 4, price: 111.5 }));
  it('nichts in der Nähe', () => { expect(at(48, 190)).toBeNull(); expect(at(110, 140)).toBeNull(); });
  it('ohne Reichweite nur die Kerze unter dem Kreuz, wie bei Long und Short', () => {
    expect(at(48, 144, 0)).toBeNull();
    expect(at(30, 146, 0)).toEqual({ index: 3, price: 150 });
  });
  it('letzte Kerze zählt, wenn sie das Hoch ist', () => expect(pull({ x: 45, y: y(145) }, 5, bars.slice(0, 4), x, y, 24)).toEqual({ index: 3, price: 150 }));
});

describe('Werkzeuge', () => {
  it('jedes steht genau einmal in einer Gruppe', () => expect(GROUPS.flatMap((g) => g.tools).sort()).toEqual(Object.keys(TOOLS).sort()));
  it('Pfad hat so viele Punkte, wie man setzt, aber mindestens zwei', () => {
    const d = (n: number, tool = 'path') => ({ id: 'a', tool, color: 0, text: '', points: Array.from({ length: n }, (_, i) => ({ t: T + i, v: 1 + i })) });
    expect([0, 1, 2, 3, MAX_PATH, MAX_PATH + 1].map((n) => isDrawing(d(n)))).toEqual([false, false, true, true, true, false]);
    expect([2, 3, 4].map((n) => isDrawing(d(n, 'fibExtension')))).toEqual([false, true, false]);
  });
  it('verlängert ist freiwillig und nur ja oder nein', () => {
    const d = { id: 'a', tool: 'fib', color: 0, text: '', points: [{ t: T, v: 1 }, { t: T, v: 2 }] };
    expect([d, { ...d, wide: true }, { ...d, wide: 'ja' }].map(isDrawing)).toEqual([true, true, false]);
  });
  it('Magnet ist an, bis man ihn ausschaltet', () => expect([null, { magnet: false }, { magnet: 'x' }].map((r) => readSettings(r).magnet)).toEqual([true, false, true]));
});

describe('Höhe der Felder unter den Kerzen', () => {
  it('hoch: 90, bei mehreren zusammen höchstens knapp die Hälfte', () => expect([paneHeight(390, 598, 1), paneHeight(390, 598, 3), paneHeight(304, 290, 1), paneHeight(304, 290, 2)]).toEqual([90, 90, 90, 65]));
  it('quer bleibt mehr für die Kerzen', () => expect([paneHeight(698, 333, 1), paneHeight(698, 333, 2), paneHeight(698, 333, 3)]).toEqual([67, 67, 50]));
});

describe('1 Tag und 2 Tage auf einen Blick', () => {
  const wide = 330; // Breite der Kerzen auf einem Handy im Hochformat
  it('zeigt genau so viele Kerzen, wie der Zeitraum hat', () => {
    for (const days of [1, 2] as const) for (const frame of ['5m', '15m', '1h'] as Frame[]) for (const width of [293, wide, 638, 752]) {
      const { bar, gap } = daysView(frame, days, width);
      expect((width - gap) / bar * FRAMES[frame]).toBeCloseTo(days * 1440, 6);
      expect(gap).toBeCloseTo(12, 6);
    }
  });
  it('bei wenigen Kerzen werden sie nicht breiter als erlaubt, rechts bleibt dann mehr frei', () => {
    const { bar, gap } = daysView('4h', 2, 752);
    expect(bar).toBe(50);
    expect(gap).toBe(152);
  });
  it('die Zeiteinheit bleibt, wo es passt', () => {
    for (const days of [1, 2] as const) for (const frame of ['5m', '15m', '1h'] as Frame[]) expect(daysFrame(frame, days, wide)).toBe(frame);
    expect(daysFrame('4h', 2, wide)).toBe('4h');
  });
  it('sonst die nächste passende: 1m reicht nicht so weit zurück, darüber wären es zu wenige Kerzen', () => {
    expect([1, 2].map((d) => daysFrame('1m', d as 1 | 2, wide))).toEqual(['5m', '5m']);
    expect(daysFrame('4h', 1, wide)).toBe('1h');
    expect((['1T', '1W'] as Frame[]).flatMap((f) => [daysFrame(f, 1, wide), daysFrame(f, 2, wide)])).toEqual(['1h', '1h', '1h', '1h']);
  });
  it('sehr schmal: 2 Tage in 5 Minuten wären zu dicht', () => {
    expect([daysFrame('5m', 2, 270), daysFrame('1m', 2, 270), daysFrame('5m', 1, 270)]).toEqual(['15m', '15m', '5m']);
  });
  it('1 Tag und 2 Tage bleiben gemerkt, der Vortag nicht: Die App startet immer beim neuesten Kurs', () => {
    expect([1, 2, 'vortag', 0, 3, '1', null, undefined].map((days) => readSettings({ days }).days)).toEqual([1, 2, 0, 0, 0, 0, 0, 0]);
  });
});

describe('Vortag', () => {
  const H1 = 3_600_000, candles = (from: number, count: number, minutes: number) => Array.from({ length: count }, (_, i) => ({ timestamp: from + i * minutes * 60_000 }));
  const day = Date.UTC(2026, 11, 30, 23); // 31.12.2026, 0 Uhr in Deutschland
  it('von 0 bis 24 Uhr deutscher Zeit, wie die Zeitachse im Chart', () => {
    const list = candles(day - 72 * H1, 3 * 96 + 50, 15), [from, to] = dayBefore(list, day + 12.4 * H1)!;
    expect([list[from]!.timestamp, list[to]!.timestamp, to - from + 1]).toEqual([day - 24 * H1, day - 15 * 60_000, 96]);
  });
  it('kurz vor und kurz nach Mitternacht, auch wenn der neue Tag noch keine Kerze hat', () => {
    const list = candles(day - 48 * H1, 48, 60);
    expect(dayBefore(list, day + 5000)).toEqual([24, 47]);
    expect(dayBefore(list, day - 5000)).toEqual([0, 23]);
  });
  it('im Sommer beginnt der Tag eine Stunde früher, an den Tagen der Zeitumstellung hat er 23 oder 25 Stunden', () => {
    const hours = (now: number) => { const list = candles(now - 80 * H1, 81, 60), [from, to] = dayBefore(list, now)!; return [new Date(list[from]!.timestamp).toISOString(), to - from + 1]; };
    expect(hours(Date.UTC(2026, 6, 15, 9))).toEqual(['2026-07-13T22:00:00.000Z', 24]);
    expect(hours(Date.UTC(2026, 2, 30, 9))).toEqual(['2026-03-28T23:00:00.000Z', 23]);
    expect(hours(Date.UTC(2026, 9, 26, 9))).toEqual(['2026-10-24T22:00:00.000Z', 25]);
    expect(hours(Date.UTC(2026, 2, 29, 9))).toEqual(['2026-03-27T23:00:00.000Z', 24]);
  });
  it('fehlen Kerzen, zählen nur die vorhandenen', () => {
    const list = candles(day - 48 * H1, 72, 60).filter((_, i) => i !== 30 && i !== 31);
    expect(dayBefore(list, day + 24 * H1 - 1)).toEqual([24, 45]);
  });
  it('ohne den ganzen Vortag: nichts, statt eines halben Tages', () => {
    expect(dayBefore(candles(day - 12 * H1, 48, 30), day + 1000)).toBeNull();
    expect(dayBefore([], day)).toBeNull();
    expect(dayBefore(candles(day, 4, 60), day + 4 * H1)).toBeNull();
    expect(dayBefore(candles(day - 216 * H1, 24, 60), day + 1000)).toBeNull();
  });
  it('gleiche Zeiteinheiten wie bei 1 Tag', () => {
    for (const frame of Object.keys(FRAMES) as Frame[]) for (const width of [270, 330, 700]) expect(daysFrame(frame, 'vortag', width)).toBe(daysFrame(frame, 1, width));
  });
});
