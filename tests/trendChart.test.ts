// @ts-expect-error: Node-Baustein, die App selbst braucht keine Node-Typen
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Candle } from '../src/chartTools';
import type { Coin } from '../src/coins';
import { readFuture } from '../src/linien';
import type { Bar } from '../src/signals';
import { DAY, facts, standing, strategy, type Trend } from '../src/trend';
import { dayCandles, freshness, trendView, valueAt, widen } from '../src/trendChart';
import { trendCard, trendShort } from '../src/trendCard';
// @ts-expect-error: Skript ohne Typen
import { archive } from '../scripts/tageskerzen.mjs';

type Row = [side: 'long' | 'short', t: number, entry: number, stop: number, out: number, how: 'stop' | 'trail', price: number, marks: number[]];
/** Aus einem getrennten Python-Programm, das dieselben Regeln auf das Archiv anwendet. */
const TRADES = JSON.parse(readFileSync(new URL('./trendTrades.json', import.meta.url), 'utf8')) as Record<Coin, Row[]>;
const bars = {} as Record<Coin, Bar[]>;
beforeAll(async () => { for (const c of ['btc', 'eth', 'sol'] as const) bars[c] = await archive(c); });
const HOUR = 3600;
/** Stand kurz nach dem Schluss der Kerze to */
const until = (coin: Coin, to: number): Trend => ({ time: 0, coins: { btc: [], eth: [], sol: [], [coin]: bars[coin].slice(0, bars[coin].findIndex((b) => b.t === to) + 1) } as never, funding: { btc: new Map(), eth: new Map() } });
const after = (t: number, h = 1) => (t + DAY + h * HOUR) * 1000;
const at = (coin: Coin, t: number, h = 1) => trendView(until(coin, t).coins[coin], after(t, h))!;
const today = (t: number, x: Partial<Candle>): Candle => ({ timestamp: (t + DAY) * 1000, open: 1, high: 1, low: 1, close: 1, volume: 1, ...x });

describe('Übungsregeln: genau wie im getrennten Programm', () => {
  it('sind 122 Trades', () => expect([TRADES.btc.length, TRADES.eth.length, TRADES.sol.length]).toEqual([45, 45, 32]));
  for (const coin of ['btc', 'eth', 'sol'] as const) it(`${coin}: Einstieg, Not-Stop, jede 10-Tage-Marke und Ausstieg, Tag für Tag`, () => {
    const done = strategy(bars[coin], facts(bars[coin])).done;
    for (const [side, t, entry, stop, out, how, price, marks] of TRADES[coin]) {
      marks.forEach((mark, i) => { // am Vorabend des Tages i nach dem Einstieg
        const now = standing(until(coin, t + i * DAY), coin, after(t + i * DAY));
        expect(now.position).toMatchObject({ side, t, entry });
        expect(now.position!.stop).toBeCloseTo(stop, 5);
        expect(now.exit).toBe(mark);
      });
      expect(t + marks.length * DAY).toBe(out);
      const end = done.find((x) => x.t === t)!;
      expect(end).toMatchObject({ side, out, how });
      expect(end.price).toBeCloseTo(price, 5);
    }
  }, 60_000);
});

describe('Marken im Chart', () => {
  const T = Date.UTC(2026, 10, 20) / 1000;
  it('zeigen an jedem Tag nur, was beim Tagesbeginn schon feststand', () => {
    for (const coin of ['btc', 'eth', 'sol'] as const) {
      const l = at(coin, T).levels!, list = bars[coin];
      expect(l.high20.at(-1)![0]).toBe((T + DAY) * 1000);
      for (const [t] of l.high20.slice(-300)) {
        const before = list.filter((b) => b.t * 1000 < t), last = before.slice(-20), noon = t + 12 * HOUR * 1000;
        expect(valueAt(l.high20, noon)).toBe(Math.max(...last.map((b) => b.h)));
        expect(valueAt(l.low20, noon)).toBe(Math.min(...last.map((b) => b.l)));
        expect(valueAt(l.ema200, noon)).toBe(facts(before).at(-1)!.ema200);
      }
    }
  }, 60_000);
  it('spätere Tage ändern alte Werte nicht', () => {
    const a = at('btc', T).levels!, b = at('btc', T + 10 * DAY).levels!;
    for (const k of ['high20', 'low20', 'ema200'] as const) expect(b[k].slice(0, a[k].length)).toEqual(a[k]);
  });
  it('fehlt eine Tageskerze, gibt es keine Marken', () => {
    expect(at('btc', T, 1).fresh).toBe('ok');
    expect(at('btc', T, 25)).toMatchObject({ fresh: 'late', levels: null });
    expect(at('btc', T, 49)).toMatchObject({ fresh: 'none', levels: null });
    expect([freshness(undefined, 0), freshness(T + DAY, (T + DAY) * 1000 + 5)]).toEqual(['none', 'none']);
  });
  // In Euro liefert Kraken die laufende Tageskerze mit, sie darf nie als fertig zählen
  it('eine beim Abruf noch laufende Tageskerze zählt nicht, auch nicht nach Mitternacht', () => {
    const all = bars.btc.slice(0, bars.btc.findIndex((b) => b.t === T + DAY) + 1), midnight = (T + 2 * DAY) * 1000, done = at('btc', T);
    all[all.length - 1] = { ...all.at(-1)!, h: 9e9 }; // auffällig, damit sie nirgends landet
    expect(trendView(all, midnight - HOUR * 1000, midnight - HOUR * 1000)).toEqual(done);
    expect(trendView(all, midnight + 60_000, midnight - 60_000)).toEqual({ fresh: 'late', last: done.last, levels: null }); // vor Mitternacht geholt, danach angezeigt
    expect(trendView(all, midnight + 60_000, midnight + 5_000)).toMatchObject({ fresh: 'late' });
    expect(trendView(all, midnight + 60_000, midnight + 30_000)).toMatchObject({ fresh: 'ok', last: { t: T + DAY } }); // danach neu geholt
    expect(trendView(all.slice(-150), midnight, midnight)).toBeNull();
  });
});

describe('Karte', () => {
  const T = Date.UTC(2026, 11, 20) / 1000, card = (coin: Coin, t: number, h = 1, spot: string | null = null) => trendCard(at(coin, t, h), coin, false, null, after(t, h), spot);
  it('nennt nie Einstieg, Richtung, Signal oder Ziel, an keinem Einstiegstag und auch sonst nicht', () => {
    for (const coin of ['btc', 'eth', 'sol'] as const) for (const [, t] of TRADES[coin].slice(-12)) for (const d of [0, 1, 3]) for (const h of [1, 25, 49]) {
      const v = at(coin, t + d * DAY, h), text = `${trendCard(v, coin, false, null, after(t + d * DAY, h), 'BTC/USD')} ${trendShort(v, false).text}`;
      expect(text).not.toMatch(/Einstieg|Long|Short|Signal|Stop|Ziel|Trade|kaufen|<button/i);
    }
  }, 60_000);
  it('Zahlen und Seite stimmen', () => {
    for (const coin of ['btc', 'eth', 'sol'] as const) {
      const v = at(coin, T), { high20, low20, ema200 } = v.levels!, html = card(coin, T);
      expect(high20.at(-1)![1]).toBeGreaterThanOrEqual(v.last.c);
      expect(low20.at(-1)![1]).toBeLessThanOrEqual(v.last.c);
      const word = v.last.c > ema200.at(-1)![1] ? 'über' : 'unter';
      expect(html).toContain(`</b>, ${word} der EMA200.`);
      expect(trendShort(v, false)).toEqual({ text: `${word} EMA200`, bad: false });
      expect(html).toContain('keine Empfehlung');
    }
  });
  it('ohne aktuelle Daten keine Zahlen, sondern ein Hinweis', () => {
    expect(card('btc', T, 25)).toMatch(/Keine aktuellen Daten[^]*21\.12\. fehlt noch/);
    for (const h of [25, 49]) expect(card('btc', T, h)).not.toMatch(/20-Tage|EMA200|\d\s\$/);
    expect(trendShort(at('btc', T, 25), false)).toEqual({ text: 'keine aktuellen Daten', bad: true });
    expect(trendCard(null, 'btc', false, null, 0)).toContain('Keine aktuellen Daten');
    expect(trendCard(null, 'btc', true, null, 0)).toContain('Wird geladen');
  });
  it('Hinweis zum Spotmarkt nur, wenn die Kerzen von dort kommen', () => {
    expect(card('btc', T)).not.toContain('Spotmarkt');
    expect(card('btc', T, 1, 'BTC/USD')).toContain('Spotmarkt (BTC/USD)');
  });
  it('in Euro: Zeichen, Paar und Quelle passen, kein Dollar und kein Futures', () => {
    const html = trendCard(at('eth', T), 'eth', false, after(T), after(T), null, 'eur');
    expect(html).toMatch(/\d\s€/);
    expect(html).toContain('Kraken Spotmarkt (ETH/EUR)');
    expect(html).not.toMatch(/\$|Futures|USD/);
  });
});

it('laufende Tageskerze: nur vom richtigen Kontrakt, nie über eine fertige', () => {
  const m = { feed: 'candles_trade_1d', product_id: 'PF_ETHUSD', candle: { time: 1798329600000, open: '1577.9', high: '1602.1', low: '1565.1', close: '1595.0', volume: '2' } };
  expect(readFuture(m, 'PF_ETHUSD', '1d')).toMatchObject({ close: 1595 });
  expect([readFuture(m), readFuture(m, 'PF_XBTUSD', '1d'), readFuture({ ...m, candle: { ...m.candle, time: 1798329600000 + 9e5 } }, 'PF_ETHUSD', '1d')]).toEqual([null, null, null]);
  const b = bars.eth.at(-1)!, live = (d: number) => today(b.t, { timestamp: (b.t + d * DAY) * 1000 });
  expect(dayCandles(bars.eth, [live(2), live(0)], (b.t + 3 * DAY) * 1000).slice(-2).map((c) => c.timestamp / 1000)).toEqual([b.t, b.t + 2 * DAY]);
});

describe('Marken im Bild', () => {
  it('nahe Marken kommen ins Bild, ferne nicht, die Kerzen bleiben groß', () => {
    expect(widen(46_000, 52_000, [[76_003, 76_003], [71_379, 71_379], [54_800, 54_800]])).toEqual([46_000, 54_800]);
    expect(widen(49_200, 50_400, [[54_800, 54_800]])).toEqual([49_200, 50_400]);
    expect(widen(100, 110, [[95, 95], [120, 121]])).toEqual([95, 110]);
    expect(widen(100, 110, [[95, 95], [112, 112]])).toEqual([95, 112]);
    expect(widen(100, 110, [[130, 130]])).toEqual([100, 130]);
    expect(widen(100, 110, [])).toEqual([100, 110]);
  });
  it('beim Zurückschieben gilt der Wert von damals', () => {
    const list: [number, number][] = [[10, 5], [20, 4], [30, 3]];
    expect([10, 11, 20, 25, 99].map((t) => valueAt(list, t))).toEqual([null, 5, 5, 4, 3]);
  });
});
