import { describe, expect, it } from 'vitest';
import { balance, openHtml, perpOf, priceKey, reached, realHtml, startOffer, trendNow, type Live } from '../src/balance';
import { computeTrade } from '../src/calc';
import { follow, type Step } from '../src/follow';
import { fromFile, isTrade, resultAt, toFile, type Trade } from '../src/journal';
import { practice, startNow } from '../src/practice';
import { DAY, fundingOf, type Trend } from '../src/trend';
import type { Look } from '../src/watch';

const NOW = Date.parse('2026-12-27T22:00:30Z'), MIN = 60_000;
const free = { entry: 0, stop: 0, target: 0, open: 0 }, perp = { entry: 0.02, stop: 0.05, target: 0.02, open: 0 };
const trade = (over: Partial<Trade> = {}): Trade => ({ id: 'uebung-1234', coin: 'btc', currency: 'usd', kind: 'uebung', mode: 'futures', side: 'long', date: '2026-12-27', createdAt: NOW - 30 * MIN, updatedAt: 1, entry: 50000, stop: 49500, target: 52000, volume: 0.02, leverage: 3, fees: free, reason: '', ruleBreak: false, exit: null, ...over });
const running = (over: Partial<Trade> = {}) => trade({ watch: { filled: NOW - 20 * MIN, until: NOW - MIN }, ...over });
const look = (price: number | null, over: Partial<Look> = {}): Look => ({ state: 'ok', price, time: NOW - 5000, ...over });
const live = (price: number, ago = 500): Live => ({ price, time: NOW - ago });
const short = { side: 'short' as const, stop: 50500, target: 48000 };

describe('Bilanz', () => {
  it('Long und Short: Ergebnis, Geld und Lage auf dem Weg', () => {
    expect(balance(running(), 51000)).toEqual({ r: 2, money: 20, atStop: -10, atTarget: 40, move: expect.closeTo(2, 9), place: 0.6, start: 0.2 });
    expect(balance(running(short), 49000)).toMatchObject({ r: 2, money: 20, atStop: -10, atTarget: 40, place: 0.6, start: 0.2 });
    expect(balance(running(short), 50250)).toMatchObject({ r: -0.5, money: -5, place: 0.1 });
  });
  it('gleiche Rechnung wie beim Beenden, mit Gebühren', () => {
    const t = running({ fees: perp }), b = balance(t, 50000), end = resultAt(t, 50000, 'market');
    expect([b.r, b.money]).toEqual([end.r, end.eur]);
    expect(b.money).toBeCloseTo(-0.02 * 50000 * 0.0007, 9);
    expect(b.atTarget).toBeCloseTo(resultAt(t, 52000, 'limit').eur, 9);
    expect(b.atStop / b.money).toBeGreaterThan(1);
  });
  it('bleibt außerhalb von Stop und Ziel auf dem Balken', () => expect([balance(running(), 40000).place, balance(running(), 60000).place]).toEqual([0, 1]));
});

describe('Anzeige des offenen Trades', () => {
  const html = (t: Trade, k: Look, l?: Live, online = true) => openHtml(t, k, l, NOW, online).replace(/<svg.*<\/svg>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  it('läuft: Bilanz mit Live-Kurs und Quelle', () => {
    const text = html(running(), look(50500), live(51000));
    expect(text).toContain('Bilanz jetzt +2,00R +20,00 $');
    expect(text).toContain('Stop −10,00 $ Ziel +40,00 $');
    expect(text).toContain('Kurs 51.000 $, +2,00 % seit dem Einstieg.');
    expect(text).toContain('nach Gebühren, ohne Funding. Live, Kraken BTC/USD');
  });
  it('ohne Live-Kurs: Kurs der letzten Prüfung mit Alter, nie als live', () => {
    for (const l of [undefined, live(51000, 11_000)]) { const text = html(running(), look(50500), l); expect(text).toContain('+1,00R'); expect(text).toContain('geprüft gerade eben'); expect(text).not.toContain('Live'); }
  });
  it('wartet: keine Bilanz, aber Kurs und Weg zum Einstieg', () => {
    const text = html(trade(), look(50400), live(50500));
    expect(text).toContain('Kurs jetzt 50.500 $ Wartet auf den Einstieg. Dafür muss der Kurs noch 500 $ (0,99 %) fallen.');
    expect(text).not.toMatch(/Bilanz jetzt|[+−]\d/);
    expect(html(trade(), look(49700), live(49800))).toContain('200 $ (0,40 %) steigen');
  });
  it('Einstieg, Stop oder Ziel gerade berührt: keine Bilanz, erst prüfen', () => {
    expect(html(trade(), look(50400), live(49990))).toContain('Einstieg erreicht. Die App prüft');
    expect(html(running(), look(50400), live(49500))).toContain('Stop erreicht.');
    expect(html(running(), look(50400), live(52000))).toContain('Ziel erreicht.');
    expect(html(running(short), look(50400), live(50500))).toContain('Stop erreicht.');
    expect(reached(running(short), look(50400), 48000)).toBe('target');
    expect(reached(running(), look(50400), 50000)).toBeNull();
  });
  it('lange nicht geprüft: Der Trade kann schon vorbei sein, also keine Bilanz als aktuell', () => {
    const old = look(50400, { time: NOW - 10 * MIN });
    expect(html(running(), old, live(51000))).toBe('Wird mit Kraken-Kursen geprüft …');
    expect(html(running(), { ...old, state: 'failed' }, live(51000))).toContain('nicht abrufbar');
    expect(html(running(), old, undefined, false)).toMatch(/\+0,80R.*geprüft vor 10 Min\. veraltet/);
    expect(html(running(), look(null, { state: 'loading', time: null }), live(51000))).toBe('Wird mit Kraken-Kursen geprüft …');
    expect(html(running(), look(50400, { state: 'unclear' }), live(51000))).toContain('nicht sicher');
  });
});

describe('Bilanz unter „Echt“', () => {
  const real = (over: Partial<Trade> = {}) => trade({ kind: 'echt', ...over });
  const html = (t: Trade, l?: Live, online = true, waited = false) => realHtml(t, l, NOW, online, waited).replace(/<svg.*<\/svg>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  it('echte K-Perps bekommen ihren eigenen Kurs, alles andere das Handelspaar', () => {
    expect(priceKey(real())).toBe('PF_XBTUSD');
    expect(priceKey(real({ coin: 'sol' }))).toBe('PF_SOLUSD');
    expect(priceKey(trade())).toBe('BTC/USD');
    expect(priceKey(real({ mode: 'margin', currency: 'eur', coin: 'eth' }))).toBe('ETH/EUR');
    expect(priceKey(real({ mode: 'spot', coin: undefined, currency: undefined }))).toBe('BTC/EUR');
    expect(perpOf(real({ currency: 'eur' }))).toBeNull();
  });
  it('gleiche Bilanz wie bei einer Übung, mit ehrlichem Hinweis', () => {
    const text = html(real(), live(51000));
    expect(text).toContain('Bilanz jetzt +2,00R +20,00 $ Stop −10,00 $ Ziel +40,00 $');
    expect(text).toContain('ohne Funding. Live, Kraken BTC K-Perp');
    expect(text).toContain('Ob der Trade bei Kraken läuft, sieht die App nicht.');
    expect(text).not.toMatch(/weicht|wartet|starten/i);
    expect(html(real({ mode: 'margin' }), live(51000))).toContain('ohne laufende Margin-Gebühr. Live, Kraken BTC/USD Gerechnet');
  });
  it('Stop oder Ziel erreicht: Hinweis, die Bilanz bleibt', () => {
    expect(html(real(), live(49400))).toMatch(/Bilanz jetzt −1,20R.*hat deinen Stop erreicht/);
    expect(html(real(), live(52000))).toContain('hat dein Ziel erreicht');
    expect(html(real(short), live(50500))).toContain('hat deinen Stop erreicht');
    expect(html(real(), live(50500))).not.toContain('erreicht');
  });
  it('kein aktueller Kurs: laden, Ausfall sagen oder alten Stand kennzeichnen, nie als live', () => {
    expect(html(real())).toBe('Kurs wird geladen …');
    expect(html(real(), undefined, true, true)).toContain('nicht abrufbar');
    expect(html(real(), undefined, false)).toContain('nicht abrufbar');
    expect(html(real(), live(51000, 5 * MIN))).toBe('Kurs wird geladen …');
    expect(html(real(), live(51000, 5 * MIN), true, true)).toMatch(/Kraken BTC K-Perp, Stand vor 5 Min\. veraltet/);
    const soon = html(real(), live(51000, 20_000), true, true);
    expect(soon).toContain('Stand gerade eben');
    expect(soon).not.toMatch(/Live|veraltet/);
  });
});

describe('Übung selbst starten', () => {
  it('Einstieg ist der Kurs von jetzt, geplanter Einstieg bleibt vermerkt', () => {
    const s = startNow(trade({ fees: perp }), 50200, [], NOW), t = s.trade!;
    expect(t).toMatchObject({ entry: 50200, stop: 49500, target: 52000, leverage: 3, manual: { at: NOW, planned: 50000 }, watch: { filled: NOW, until: NOW }, updatedAt: NOW, fees: { entry: 0.05, stop: 0.05, target: 0.02 } });
    expect(isTrade(t)).toBe(true);
    expect(fromFile(toFile(6, [t])).trades[0]).toEqual(t);
    expect(resultAt(t, 52000, 'limit').r).toBeCloseTo(s.net, 9);
    expect(balance(t, 50200).money).toBeLessThan(0); // am Anfang stehen nur die Gebühren
  });
  it('Verlust am Stop wird nie größer als geplant, Position nie größer', () => {
    for (const side of ['long', 'short'] as const) for (const price of [49600, 49900, 50000, 50100, 50400]) {
      const p = trade({ fees: perp, ...(side === 'short' ? short : {}) }), t = startNow(p, price, [], NOW).trade!;
      expect(-resultAt(t, t.stop, 'market').eur, `${side} ${price}`).toBeLessThanOrEqual(-resultAt(p, p.stop, 'market').eur + 1e-9);
      expect(t.volume * t.entry).toBeLessThanOrEqual(p.volume * p.entry + 1e-9);
      expect(Math.round(t.volume * 1e4) / 1e4).toBe(t.volume);
    }
  });
  it('1 : 2 wird neu geprüft, wie im Rechner', () => {
    for (let price = 49600; price < 51900; price += 100) {
      const r = computeTrade({ account: 1e5, riskPct: 1, side: 'long', mode: 'futures', entry: price, stop: 49500, target: 52000, fees: { ...perp, entry: 0.05 } }).result;
      if (!r) continue;
      const s = startNow(trade({ fees: perp }), price, [], NOW);
      expect(s.net).toBeCloseTo(r.netCrv, 9);
      expect(s.trade!.ruleBreak, String(price)).toBe(r.netCrv < 2 - 1e-6);
    }
  });
  it('alter Regelbruch bleibt, 2 Verluste heute sperren, andere offene nicht noch einmal', () => {
    const lost = (id: string) => trade({ id, exit: { price: 49500, order: 'market', date: '2026-12-27', at: NOW, rulesKept: true, feeling: '' } });
    expect(startNow(trade({ ruleBreak: true }), 49900, [], NOW).trade!.ruleBreak).toBe(true);
    expect(startNow(trade(), 49900, [lost('verlust-01'), lost('verlust-02')], NOW)).toMatchObject({ breaks: [expect.stringContaining('2 Verluste')], trade: { ruleBreak: true } });
    expect(startNow(trade(), 49900, [trade(), trade({ id: 'andere-uebung' })], NOW)).toMatchObject({ breaks: [], trade: { ruleBreak: false } });
  });
  it('Kurs nicht zwischen Stop und Ziel: kein Start', () => { for (const p of [49500, 49000, 52000, 53000]) { expect(startNow(trade(), p, [], NOW).trade).toBeNull(); expect(startNow(trade({ side: 'short', stop: 52000, target: 49500 }), p, [], NOW).trade).toBeNull(); } });
  it('angeboten wird es nur mit frischem Kurs und solange der Trade wirklich wartet', () => {
    expect(startOffer(trade(), look(50400), live(50400), [], NOW)?.trade).toBeTruthy();
    for (const [t, k, l] of [
      [running(), look(50400), live(50400)], [trade({ kind: 'echt' }), look(50400), live(50400)], [trade(), look(50400), undefined], [trade(), look(50400), live(50400, 11_000)],
      [trade(), look(50400, { state: 'failed' }), live(50400)], [trade(), look(50400, { time: NOW - 5 * MIN }), live(50400)], [trade(), look(50400), live(49990)],
    ] as [Trade, Look, Live | undefined][]) expect(startOffer(t, k, l, [], NOW)).toBeNull();
  });
  it('im Chart gilt der geplante Trade weiter als eingetragen', () => {
    const t = startNow(trade(), 50200, [], NOW).trade!;
    expect(practice({ coin: 'btc', currency: 'usd', mode: 'futures', side: 'long', entry: 50000, stop: 49500, target: 52000, fees: free, account: 1000, riskPct: 1, minVolume: null }, [t], NOW).known).toBe(true);
  });
  it('Verfolgung: zählt nur, was nach dem Start kam', () => {
    const t = startNow(trade(), 50200, [], NOW).trade!, at = Math.floor(NOW / MIN) * 60; // Start 30 Sekunden nach Beginn der Kerze
    const bar = (i: number, o: number, h: number, l: number, c: number): Step => ({ t: at + i * 60, o, h, l, c, v: 1, minutes: 1 }) as Step;
    expect(follow(t, [bar(-2, 50200, 52500, 49000, 50200), bar(-1, 50200, 50300, 50100, 50200), bar(0, 50200, 50300, 50100, 50200)])).toMatchObject({ hit: null, unclear: false, watch: { filled: NOW } });
    expect(follow(t, [bar(-1, 50200, 50300, 50100, 50200), bar(0, 50200, 50300, 49400, 50200)])).toMatchObject({ hit: null, unclear: true }); // Stop in der Startkerze: vorher oder nachher?
    expect(follow(t, [bar(0, 50200, 50300, 50100, 50200), bar(1, 50200, 52100, 50150, 52050)])).toMatchObject({ hit: { how: 'target' }, unclear: false });
    expect(follow(t, [bar(0, 50200, 50300, 50100, 50200), bar(1, 50200, 50250, 49450, 49600)])).toMatchObject({ hit: { how: 'stop' }, unclear: false });
  });
  it('beschädigte Angabe wird abgelehnt', () => {
    const t = startNow(trade(), 50200, [], NOW).trade!;
    for (const bad of [{ manual: { at: 0, planned: 50000 } }, { manual: { at: NOW, planned: -1 } }, { watch: undefined }, { kind: 'echt' }]) expect(isTrade({ ...t, ...bad })).toBe(false);
  });
});

describe('Bilanz der Trendfolge', () => {
  // 230 Tage bei 100, Einstieg zum Schluss von Tag 220. Jetzt ist Tag 230, mittags.
  const T0 = 1_700_006_400, day = (i: number) => T0 + i * DAY, now = (day(230) + DAY / 2) * 1000;
  const bars = (n: number, over: Record<number, object> = {}) => Array.from({ length: n }, (_, i) => ({ t: day(i), o: 100, h: 101, l: 99, c: 100, v: 0, ...over[i] }));
  const data = (n = 230, over = {}): Trend => { const b = bars(n, over), f = new Map(b.map((x) => [x.t, { sum: 0.1, hours: 24 }])); return { time: day(n) * 1000, coins: { btc: b, eth: b, sol: b }, funding: { btc: f, eth: f } }; };
  const candle = (i: number, over: object = {}) => ({ timestamp: day(i) * 1000, open: 100, high: 101, low: 99, close: 100, volume: 0, ...over });
  const own = (over: Partial<Trade> = {}) => trade({ entry: 100, stop: 90, target: null, volume: 2, trend: { t: day(220) }, ...over });
  it('Kurs von jetzt, Funding bis zum letzten Tagesschluss, Ausstieg aus den fertigen Kerzen', () => {
    const n = trendNow(own(), data(), [candle(230, { high: 108, close: 105, low: 98 })], now)!;
    expect(n).toMatchObject({ end: null, price: 105, exit: 99, missing: 0, closed: day(230), paid: day(230) });
    expect(n.move).toBeCloseTo(5, 9);
    expect(n.money).toBeCloseTo(2 * (5 - 0.9), 9); // 9 Tage zu je 0,1 $ Funding
    expect(n.r).toBeCloseTo((5 - 0.9) / 10, 9);
  });
  it('Short bekommt das Funding, gleiche Rechnung wie das Journal', () => {
    const t = own({ side: 'short', stop: 110, fees: perp }), n = trendNow(t, data(), [candle(230, { close: 96 })], now)!;
    const { cost } = fundingOf({ side: 'short', t: day(220), entry: 100, stop: 110 }, data().funding.btc, day(229)), end = resultAt(t, 96, 'market', cost);
    expect(cost).toBeCloseTo(-0.9, 9);
    expect([n.r, n.money, n.exit]).toEqual([end.r, end.eur, 101]);
  });
  it('Stop heute schon berührt: zu Ende, auch wenn der Kurs wieder darüber liegt', () => {
    expect(trendNow(own(), data(), [candle(230, { low: 90, close: 105 })], now)!.end).toBe('stop');
    expect(trendNow(own({ side: 'short', stop: 110 }), data(), [candle(230, { high: 110 })], now)!.end).toBe('stop');
    expect(trendNow(own(), data(), [candle(230, { low: 90.5, close: 95 })], now)!.end).toBeNull(); // unter dem 10-Tage-Tief zählt erst der Tagesschluss
  });
  it('gestrige Kerze noch nicht in der Datei, aber live gesehen: gleiche Regeln', () => {
    const go = (over: object) => trendNow(own(), data(229), [candle(230), candle(229, over)], now)!;
    expect(go({})).toMatchObject({ end: null, closed: day(230), paid: day(229) });
    expect(go({ close: 98.5, low: 98 }).end).toBe('trail');
    expect(go({ low: 89 }).end).toBe('stop');
    expect(go({ low: 95 }).exit).toBe(95);
  });
  it('fehlt ein Tag oder die laufende Kerze: keine Bilanz', () => {
    expect(trendNow(own(), data(229), [candle(230)], now)).toBeNull();
    expect(trendNow(own(), data(228), [candle(230), candle(229)], now)).toBeNull();
    expect(trendNow(own(), data(), [], now)).toBeNull();
    expect(trendNow(own(), data(), [candle(230)], now + DAY * 1000)).toBeNull(); // alte Kerze nach Mitternacht
    expect(trendNow(own({ trend: { t: day(230) } }), data(), [candle(230)], now)).toBeNull();
  });
  it('fehlendes Funding wird gezählt', () => {
    const d = data();
    d.funding.btc.set(day(225), { sum: 0.05, hours: 20 });
    expect(trendNow(own(), d, [candle(230)], now)!.missing).toBe(4);
  });
  it('direkt nach dem Einstieg: nur Gebühren', () => {
    const n = trendNow(own({ trend: { t: day(229) }, fees: perp }), data(), [candle(230)], now)!;
    expect(n.money).toBeCloseTo(-2 * 100 * 0.0007, 9);
  });
});

describe('Nachgetragene Übung', () => {
  const plain = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/[\s\u00a0]+/g, ' ');
  it('ohne Einstieg: sagt seit wann, bietet keinen Start zum Kurs von jetzt', () => {
    const t = trade({ createdAt: NOW, since: NOW - 3_600_000 }), text = plain(openHtml(t, look(50400), live(50400), NOW, true, startOffer(t, look(50400), live(50400), [], NOW)));
    expect(startOffer(t, look(50400), live(50400), [], NOW)).toBeNull();
    expect(text).toMatch(/Seit .*Uhr war der Kurs noch nicht am Einstieg/);
    expect(text).not.toContain('Startest du selbst');
  });
  it('wartet, obwohl der Kurs schon am Ziel vorbei ist: sagt, wie man nachträgt', () => {
    const t = trade(), far = t.target! + 100;
    expect(plain(openHtml(t, look(far), live(far), NOW, true, startOffer(t, look(far), live(far), [], NOW)))).toContain('Gab es den Trade schon?');
    expect(plain(openHtml(t, look(50400), live(50400), NOW, true, startOffer(t, look(50400), live(50400), [], NOW)))).not.toContain('Gab es den Trade schon?');
  });
});
