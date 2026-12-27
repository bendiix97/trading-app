// @ts-expect-error: Node-Baustein, die App selbst braucht keine Node-Typen
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Candle } from '../src/chartTools';
import type { Coin } from '../src/coins';
import type { Trade } from '../src/journal';
import { readFuture } from '../src/linien';
import type { Bar } from '../src/signals';
import { DAY, facts, type Trend } from '../src/trend';
import { dayCandles, freshness, mine, trendView, valueAt, widen } from '../src/trendChart';
import { closeAt, trendCard, trendShort } from '../src/trendCard';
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
const at = (coin: Coin, t: number, live: Candle | null = null, h = 1) => trendView(until(coin, t), coin, after(t, h), live);
const today = (t: number, x: Partial<Candle>): Candle => ({ timestamp: (t + DAY) * 1000, open: 1, high: 1, low: 1, close: 1, volume: 1, ...x });

describe('Trendfolge im Chart: genau wie im Test', () => {
  it('sind 122 Trades', () => expect([TRADES.btc.length, TRADES.eth.length, TRADES.sol.length]).toEqual([45, 45, 32]));
  for (const coin of ['btc', 'eth', 'sol'] as const) it(`${coin}: Einstieg, Not-Stop, jede 10-Tage-Marke und Ausstieg, Tag für Tag`, () => {
    for (const [side, t, entry, stop, out, how, price, marks] of TRADES[coin]) {
      marks.forEach((mark, i) => { // am Vorabend des Tages i nach dem Einstieg
        const v = at(coin, t + i * DAY);
        expect(v.position).toMatchObject({ side, t, entry });
        expect(v.position!.stop).toBeCloseTo(stop, 5);
        expect(v.isNew).toBe(i === 0);
        expect(v.steps.map((s) => s[1])).toEqual(marks.slice(0, i + 1));
        expect(v.steps.at(-1)).toEqual([t + (i + 1) * DAY, mark]);
        expect(v.next).toBe(t + (i + 1) * DAY);
      });
      expect(t + marks.length * DAY).toBe(out);
      const end = at(coin, out);
      expect(end.ended).toMatchObject({ side, t, out, how });
      expect(end.ended!.price).toBeCloseTo(price, 5);
      expect(end.position?.t === t).toBe(false);
    }
  }, 60_000);
  it('ohne Trade: Marken aus den letzten 20 abgeschlossenen Tagen', () => {
    const t = Date.UTC(2026, 11, 20) / 1000, v = at('eth', t), list = bars.eth.filter((b) => b.t <= t).slice(-20);
    expect(v.position).toBeNull();
    expect(v.marks).toMatchObject({ high20: Math.max(...list.map((b) => b.h)), low20: Math.min(...list.map((b) => b.l)), side: 'short' });
    const all = [...bars.eth.filter((b) => b.t <= t), { ...list[19]!, t: t + DAY, c: v.marks!.low20 - 1 }]; // die Marken sind genau die, die am nächsten Tag zählen
    expect(facts(all).at(-1)).toMatchObject({ high20: v.marks!.high20, low20: v.marks!.low20, short: { met: 2 } });
  });
});

describe('Docht, Schluss und Tageswechsel', () => {
  const T = Date.UTC(2026, 10, 20) / 1000; // BTC-Short seit 12.11.
  it('laufende Kerze: Marken ändern sich nie, nur der Not-Stop zählt schon beim Berühren', () => {
    const calm = at('btc', T, today(T, { high: 60_000, low: 50_000 })), stop = calm.position!.stop, mark = calm.steps.at(-1)![1];
    const over = at('btc', T, today(T, { high: mark + 100, low: 50_000, close: mark + 50 }));
    expect(over).toEqual(calm); // über der 10-Tage-Marke, aber der Tag läuft noch
    expect(at('btc', T, today(T, { high: stop - 0.5, low: 1 })).touched).toBe(false);
    expect(at('btc', T, today(T, { high: stop, low: 1 }))).toEqual({ ...calm, touched: true });
    expect(at('btc', T, { ...today(T, { high: stop }), timestamp: T * 1000 }).touched, 'Kerze von gestern').toBe(false);
  });
  it('kein Trade: Auch weit unter dem 20-Tage-Tief gibt es vor dem Tagesschluss kein Signal', () => {
    const t = Date.UTC(2026, 11, 20) / 1000, v = at('eth', t, today(t, { low: 1, close: 1 }));
    expect(v).toEqual(at('eth', t));
    expect(trendShort(v, false).text).toBe('Kein Trade offen');
    expect(trendCard(v, 'eth', [], false, null, after(t))).toContain('Short-Signal bei Tagesschluss unter');
  });
  it('Signal gilt bis zum nächsten Tagesschluss, um 0 Uhr UTC fehlt dann die neue Kerze', () => {
    const t = Date.UTC(2026, 10, 12) / 1000, data = until('btc', t), v = (ms: number) => trendView(data, 'btc', ms, null);
    expect(v((t + DAY) * 1000)).toMatchObject({ fresh: 'ok', isNew: true });
    expect(v((t + 2 * DAY) * 1000 - 1)).toMatchObject({ fresh: 'ok', isNew: true });
    const late = v((t + 2 * DAY) * 1000);
    expect(late).toMatchObject({ fresh: 'late', isNew: false, marks: null, steps: [], r: null, position: { entry: 71379 } });
    expect(v((t + 3 * DAY) * 1000)).toMatchObject({ fresh: 'none', position: null, marks: null, steps: [] });
    expect([freshness(undefined, 0), freshness(t + DAY, (t + DAY) * 1000 + 5)]).toEqual(['none', 'none']);
  });
  it('Ausstieg und neues Signal am selben Tag: beides', () => {
    let n = 0;
    for (const coin of ['btc', 'eth', 'sol'] as const) TRADES[coin].forEach((x, i, all) => {
      if (!i || all[i - 1]![4] !== x[1]) return;
      n++;
      const v = at(coin, x[1]), html = trendCard(v, coin, [], false, null, after(x[1]));
      expect(v).toMatchObject({ isNew: true, position: { side: x[0] }, ended: { side: all[i - 1]![0], out: x[1] } });
      expect(html).toMatch(/vom \d\d\.\d\d\. beendet:[^]*Neues Signal: (Long|Short)/);
    });
    expect(n).toBe(4);
  });
  it('deutsche Zeit im Sommer, Winter und bei der Umstellung', () => {
    const c = (m: number, d: number) => closeAt(Date.UTC(2026, m - 1, d) / 1000);
    expect([c(12, 27), c(7, 1), c(3, 28), c(3, 29), c(10, 24), c(10, 25)]).toEqual(['28.12. um 1:00 Uhr', '02.07. um 2:00 Uhr', '29.03. um 1:00 Uhr', '30.03. um 2:00 Uhr', '25.10. um 2:00 Uhr', '26.10. um 1:00 Uhr']);
  });
});

describe('Karte', () => {
  const T = Date.UTC(2026, 10, 12) / 1000, own = (x: Partial<Trade> = {}) => ({ id: 'a', coin: 'btc', side: 'short', kind: 'uebung', entry: 71379, stop: 76003, trend: { t: T }, exit: null, ...x }) as Trade;
  const card = (t: number, trades: Trade[] = [], live: Candle | null = null, h = 1, coin: Coin = 'btc') => trendCard(trendView(until(coin, t), coin, after(t, h), live), coin, trades, false, null, after(t, h));
  it('neues Signal mit Knopf, danach verpasst', () => {
    expect(card(T)).toMatch(/Neues Signal: Short zum Tagesschluss vom 12\.11\.[^]*gilt bis 14\.11\. um 1:00 Uhr[^]*id="trend-take"/);
    const later = card(T + DAY);
    expect(later).toContain('Short offen seit 12.11.');
    expect(later).toContain('Einstieg verpasst, auf das nächste Signal warten');
    expect(later).not.toMatch(/trend-take|Neues Signal/);
    expect(card(T, [], today(T, { high: 80_000 }))).not.toContain('trend-take');
  });
  it('eigene Übung statt „verpasst“', () => {
    for (const t of [T, T + DAY]) { const html = card(t, [own()]); expect(html).toContain('<b>Short seit 12.11.</b>'); expect(html).not.toMatch(/verpasst|trend-take/); }
    expect(card(T, [own({ coin: 'eth' })])).toContain('trend-take');
    expect(card(T, [own({ exit: {} as never })])).toContain('steht schon im Journal');
  });
  it('fehlende Tageskerze: Einstieg und Not-Stop bleiben, Marken und Stand nicht', () => {
    const html = card(T + 5 * DAY, [], null, 25);
    expect(html).toMatch(/Keine aktuellen Daten[^]*18\.11\. fehlt noch[^]*71\.379 \$[^]*76\.003 \$/);
    expect(html).not.toMatch(/10-Tage-Marke, | R<|EMA200/);
    expect(html).toContain('Einstieg verpasst');
    expect(card(T + 5 * DAY, [], null, 49)).not.toMatch(/71\.379|76\.003/);
    expect(card(Date.UTC(2026, 11, 20) / 1000, [], null, 25, 'eth')).not.toMatch(/20-Tage|EMA200/);
    expect(trendCard(null, 'btc', [], false, null, 0)).toContain('Keine aktuellen Daten');
  });
  it('andere Zeiteinheiten: dieselbe Karte, dazu nur der Hinweis auf Tagesschluss und Spotmarkt', () => {
    const v = trendView(until('btc', T), 'btc', after(T), null), day = trendCard(v, 'btc', [], false, null, after(T)), hour = trendCard(v, 'btc', [], false, null, after(T), undefined, { pair: 'BTC/USD', frame: '1h' });
    const note = /<p class="fine">Für Signale und die 10-Tage-Marke zählt nur der Tagesschluss, nicht der Schluss einer 1h-Kerze\.[^<]*Spotmarkt \(BTC\/USD\)[^<]*<\/p>/;
    expect(day).not.toMatch(note);
    expect(hour).toMatch(note);
    expect(hour.replace(note, '')).toBe(day);
  });
  it('nie ein Ziel, SOL ohne Übung, Satz unten', () => {
    const list = [card(T), card(T + DAY), card(Date.UTC(2026, 11, 20) / 1000, [], null, 1, 'eth'), card(T, [], null, 1, 'sol')];
    for (const html of list) { expect(html).not.toMatch(/Ziel|TP\b/); expect(html).toContain('Im Test im Plus, aber kein sicherer Beleg. Zur Übung.'); }
    expect(list[3]).toContain('Für Solana gibt es keine Übungs-Trades');
    expect(mine({ position: null, isNew: false, touched: false }, 'eth', false, false)).toBe('keine');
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
  it('ein laufender Trade ist kein neues Signal', () => {
    const t = Date.UTC(2026, 10, 20) / 1000, v = at('btc', t), first = at('btc', Date.UTC(2026, 10, 12) / 1000);
    expect(trendShort(v, false)).toEqual({ text: 'Short seit 12.11.', more: 'kein neues Signal', bad: false });
    expect(trendCard(v, 'btc', [], false, null, after(t))).toContain('kein neues Signal zum Einsteigen');
    expect(trendShort(first, false)).toEqual({ text: 'Neues Signal: Short', bad: false });
  });
});
