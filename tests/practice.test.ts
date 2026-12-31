import { describe, expect, it } from 'vitest';
import { computeTrade } from '../src/calc';
import { isTrade, resultAt, type Trade } from '../src/journal';
import type { Drawing, Tool } from '../src/chartTools';
import { matchTools, pastStart, practice, startNow, toolTrade, type Plan } from '../src/practice';

const NOW = Date.parse('2026-12-27T12:00:00Z');
const free = { entry: 0, stop: 0, target: 0, open: 0 }, perp = { entry: 0.05, stop: 0.05, target: 0.02, open: 0 };
const plan = (over: Partial<Plan> = {}): Plan => ({ coin: 'btc', currency: 'usd', mode: 'futures', side: 'long', entry: 50000, stop: 49500, target: 51500, fees: perp, account: 1000, riskPct: 1, minVolume: 0.0001, ...over });
const saved = (p: Plan, over: Partial<Trade> = {}): Trade => ({ ...practice(p, [], NOW).trade!, id: 'uebung-aus-dem-chart', createdAt: NOW, updatedAt: NOW, ...over });
const closed = (price: number, over: Partial<Trade> = {}) => saved(plan(), { exit: { price, order: 'market', date: '2026-12-27', at: NOW, rulesKept: true, feeling: '' }, ...over });

describe('Übung aus dem Chart', () => {
  it('gleiche Menge und gleicher Hebel wie im Rechner, gültiger Trade fürs Journal', () => {
    const r = computeTrade({ account: 1000, riskPct: 1, side: 'long', mode: 'futures', entry: 50000, stop: 49500, target: 51500, fees: perp, minVolume: 0.0001, tick: 0, lot: 4 }).result!;
    const p = practice(plan(), [], NOW);
    expect(p).toMatchObject({ needsAccount: false, problem: '', known: false, crvBad: false, breaks: [] });
    expect(p.trade).toMatchObject({ kind: 'uebung', coin: 'btc', currency: 'usd', mode: 'futures', side: 'long', date: '2026-12-27', entry: 50000, stop: 49500, target: 51500, volume: r.volume, leverage: r.leverage, reason: '', ruleBreak: false, exit: null });
    const t = saved(plan());
    expect(isTrade(t)).toBe(true);
    expect(resultAt(t, 49500, 'market').r).toBeCloseTo(-1, 12);
    expect(resultAt(t, 51500, 'limit').r).toBeCloseTo(r.netCrv, 12);
  });
  it('alle Coins, beide Währungen, Long und Short geben gültige Trades', () => {
    for (const coin of ['btc', 'eth', 'sol'] as const) for (const currency of ['eur', 'usd'] as const) for (const side of ['long', 'short'] as const) {
      const d = side === 'long' ? 1 : -1, t = saved(plan({ coin, currency, side, mode: 'margin', fees: { entry: 0.8, stop: 0.8, target: 0.4, open: 0.04 }, entry: 100, stop: 100 - 2 * d, target: 100 + 20 * d, minVolume: null }));
      expect(isTrade(t), `${coin} ${currency} ${side}`).toBe(true);
      expect(t).toMatchObject({ coin, currency, side, ruleBreak: false });
    }
  });
  it('ohne Kontostand gibt es keine Menge und keinen Trade', () => {
    for (const account of [null, 0]) expect(practice(plan({ account }), [], NOW)).toMatchObject({ trade: null, needsAccount: true });
  });
  it('1 : 2 nach Gebühren verfehlt: eintragen geht, zählt als Regelbruch', () => {
    const p = practice(plan({ target: 51000 }), [], NOW); // vor Gebühren genau 1 : 2
    expect(p).toMatchObject({ crvBad: true, breaks: [], problem: '' });
    expect(p.trade!.ruleBreak).toBe(true);
    expect(practice(plan({ target: 51000, fees: free }), [], NOW)).toMatchObject({ crvBad: false, trade: { ruleBreak: false } });
  });
  it('Regelbruch steht schon fest, bevor der Kontostand da ist, und passt immer zum Rechner', () => {
    expect(practice(plan({ account: null, target: 51000 }), [], NOW)).toMatchObject({ needsAccount: true, crvBad: true });
    for (const side of ['long', 'short'] as const) for (let k = 2; k < 40; k++) {
      const d = side === 'long' ? 1 : -1, p = plan({ side, stop: 50000 - 500 * d, target: 50000 + 100 * k * d });
      const r = computeTrade({ ...p, tick: 0, lot: 4 }).result!, now = practice(p, [], NOW);
      expect(now.crvBad, `${side} ${k}`).toBe(r.netCrv < 2 - 1e-6);
      expect(practice({ ...p, account: null }, [], NOW).crvBad).toBe(now.crvBad);
      expect(now.breaks).toEqual([]);
    }
  });
  it('Gebühren größer als der Gewinn: Regelbruch', () => expect(practice(plan({ target: 50010 }), [], NOW)).toMatchObject({ crvBad: true, breaks: [], trade: { ruleBreak: true } }));
  it('noch ein Trade offen oder 2 Verluste heute: Regelbruch mit Grund', () => {
    const open = practice(plan({ entry: 50100 }), [saved(plan())], NOW);
    expect(open.breaks).toEqual([expect.stringContaining('noch ein Trade offen')]);
    expect(open.trade!.ruleBreak).toBe(true);
    expect(practice(plan(), [closed(49500), closed(49500)], NOW).breaks).toEqual([expect.stringContaining('2 Verluste')]);
    expect(practice(plan(), [closed(49500), closed(51500)], NOW).trade!.ruleBreak).toBe(false);
  });
  it('echte Trades und Trendfolge-Übungen sperren die Übung nicht', () => {
    const trend = saved(plan(), { target: null, trend: { t: 1766707200 } });
    expect(practice(plan(), [saved(plan(), { kind: 'echt' }), trend], NOW)).toMatchObject({ known: false, breaks: [] });
  });
  it('derselbe offene Trade wird erkannt, ein beendeter oder anderer nicht', () => {
    expect(practice(plan(), [saved(plan())], NOW).known).toBe(true);
    expect(practice(plan(), [closed(49500)], NOW).known).toBe(false);
    for (const other of [{ target: 51600 }, { stop: 49400 }, { coin: 'eth' as const }, { currency: 'eur' as const, mode: 'spot' as const }]) expect(practice(plan(other), [saved(plan())], NOW).known).toBe(false);
  });
  it('ältere Trades ohne Coin und Währung gelten als Bitcoin in Euro', () => {
    const { coin: _c, currency: _w, ...old } = saved(plan({ currency: 'eur', mode: 'spot' }));
    expect(practice(plan({ currency: 'eur', mode: 'spot' }), [old], NOW).known).toBe(true);
    expect(practice(plan(), [old], NOW).known).toBe(false);
  });
  it('sehr enger Stop: kleinere Position statt mehr Hebel, Risiko nie über der Vorgabe', () => {
    for (const mode of ['futures', 'margin'] as const) for (const side of ['long', 'short'] as const) {
      const d = side === 'long' ? 1 : -1, p = plan({ mode, side, stop: 50000 - 30 * d, target: 50000 + 300 * d }), t = practice(p, [], NOW).trade!;
      expect(t, `${mode} ${side}`).not.toBeNull();
      expect(t.leverage).toBeLessThanOrEqual(5);
      expect((t.volume * t.entry) / t.leverage).toBeLessThanOrEqual(500 + 1e-6);
      const lost = -resultAt({ ...t, id: 'x', createdAt: 1, updatedAt: 1 }, t.stop, 'market').eur;
      expect(lost).toBeGreaterThan(0);
      expect(lost).toBeLessThan(10);
    }
  });
  it('Konto zu klein, Stop auf der falschen Seite, K-Perp in Euro: kein Trade, klarer Grund', () => {
    expect(practice(plan({ account: 0.5 }), [], NOW)).toMatchObject({ trade: null, problem: expect.stringContaining('Mindestmenge') });
    expect(practice(plan({ stop: 50100 }), [], NOW)).toMatchObject({ trade: null, problem: expect.stringContaining('Stop muss') });
    expect(practice(plan({ currency: 'eur' }), [], NOW)).toMatchObject({ trade: null, problem: expect.stringContaining('nur in $') });
  });
  it('ungültige Gebühren oder Risiko über 1 %: kein Trade', () => {
    expect(practice(plan({ fees: { ...perp, entry: null } }), [], NOW)).toMatchObject({ trade: null, problem: expect.stringContaining('Gebühren') });
    expect(practice(plan({ riskPct: 2 }), [], NOW)).toMatchObject({ trade: null, problem: expect.stringContaining('1 %') });
    expect(practice(plan({ riskPct: null }), [], NOW)).toMatchObject({ trade: null, problem: expect.stringContaining('Risiko') });
  });
});

describe('Werkzeug im Chart und Übung bleiben gleich', () => {
  const tool = (v: number[], name: Tool = 'long', id = 'a'): Drawing => ({ id, tool: name, color: 0, text: '', points: v.map((x, i) => ({ t: i, v: x })) });
  const at = (d: Drawing) => d.points.map((p) => p.v), started = (price: number, over: Partial<Plan> = {}) => startNow(saved(plan(over)), price, [], NOW).trade!;
  it('findet die offene Übung an den Preisen, vor und nach dem eigenen Start', () => {
    const t = saved(plan()), s = started(50200);
    const find = (list: Trade[], v: number[], side: 'long' | 'short' = 'long') => toolTrade(list, 'btc', 'usd', side, v);
    expect(find([t], [50000, 49500, 51500])).toBe(t);
    expect(find([s], [50000, 49500, 51500])).toBe(s);
    expect(find([s], [50200, 49500, 51500])).toBe(s);
    for (const v of [[50075, 49500, 51500], [50000, 49575, 51500], [50000, 49500, 51575]]) expect(find([t, s], v)).toBeUndefined();
    expect(find([t], [50000, 49500, 51500], 'short')).toBeUndefined();
    expect(find([closed(49500), saved(plan(), { kind: 'echt' }), saved(plan(), { target: null, trend: { t: 1 } })], [50000, 49500, 51500])).toBeUndefined();
    expect(toolTrade([t], 'eth', 'usd', 'long', [50000, 49500, 51500])).toBeUndefined();
    expect(toolTrade([t], 'btc', 'eur', 'long', [50000, 49500, 51500])).toBeUndefined();
  });
  it('nach dem eigenen Start übernimmt das Werkzeug den echten Einstieg, Stop und Ziel bleiben', () => {
    const s = started(50200.3), all = { 'btc-usd': [tool([50000, 49500, 51500]), tool([50075, 49575, 51575], 'long', 'b'), tool([50000, 49500], 'segment', 'c')], 'btc-futures': [tool([50000, 49500, 51500])], 'btc-eur': [tool([50000, 49500, 51500])], 'eth-usd': [tool([50000, 49500, 51500])] };
    expect(matchTools(all, [s])).toBe(true);
    expect(all['btc-usd'].map(at)).toEqual([[50200.3, 49500, 51500], [50075, 49575, 51575], [50000, 49500]]);
    expect(at(all['btc-futures'][0]!)).toEqual([50200.3, 49500, 51500]);
    expect([at(all['btc-eur'][0]!), at(all['eth-usd'][0]!)]).toEqual([[50000, 49500, 51500], [50000, 49500, 51500]]);
    expect(matchTools(all, [s])).toBe(false); // zweites Mal: nichts mehr zu tun
    expect(practice(plan({ entry: 50200 }), [s], NOW).known).toBe(true); // Futures-Chart zeigt ganze Dollar
  });
  it('Short in Euro, und unbekannte Einträge stören nicht', () => {
    const s = started(98, { coin: 'sol', currency: 'eur', mode: 'margin', side: 'short', entry: 100, stop: 102, target: 90, fees: { entry: 0.8, stop: 0.8, target: 0.4, open: 0.04 }, minVolume: null });
    const all = { 'sol-eur': [tool([100, 102, 90], 'short')], 'alt-usd': [tool([100, 102, 90], 'short')] };
    expect(matchTools(all, [s])).toBe(true);
    expect([at(all['sol-eur'][0]!), at(all['alt-usd'][0]!)]).toEqual([[98, 102, 90], [100, 102, 90]]);
  });
  it('mehrere gleiche Übungen: Die mit genau diesem Einstieg gewinnt', () => {
    const a = started(50200), b = saved(plan(), { id: 'zweite' }), all = { 'btc-usd': [tool([50000, 49500, 51500])] };
    expect(toolTrade([a, b], 'btc', 'usd', 'long', [50000, 49500, 51500])).toBe(b);
    expect(matchTools(all, [a, b])).toBe(false);
  });
});

describe('Trade nachtragen', () => {
  const H = 3_600_000, c = (i: number, low: number, high: number) => ({ timestamp: NOW + i * H, open: low, high, low, close: high, volume: 1 });
  const candles = [c(-4, 49000, 49500), c(-3, 49400, 50100), c(-2, 50000, 50600), c(-1, 50500, 50900), c(0, 50700, 50800)], now = NOW + H / 2;
  it('fragt nur, wenn die Kerze fertig ist und der Kurs seitdem am Einstieg war', () => {
    const ask = (at: number | undefined, entry: number, t = now) => pastStart(candles, 60, at, entry, t);
    expect(ask(NOW - 3 * H, 50000)).toBe(NOW - 3 * H);
    expect(ask(NOW - 4 * H, 50750)).toBe(NOW - 4 * H);
    expect(ask(NOW - 2 * H, 49900)).toBeNull(); // seitdem nicht mehr erreicht
    expect(ask(NOW - 3 * H, 51000)).toBeNull(); // noch nie erreicht
    expect(ask(NOW, 50750)).toBeNull(); // laufende Kerze
    expect(ask(NOW, 50750, NOW + H)).toBe(NOW);
    expect(ask(NOW + H, 50750)).toBeNull(); // rechts vom letzten Kurs
    expect(ask(undefined, 50000)).toBeNull();
    expect(ask(NOW - 2.5 * H, 50000)).toBe(NOW - 2.5 * H); // in einer feineren Zeiteinheit gesetzt
    expect(pastStart([], 60, NOW - H, 50000, now)).toBeNull();
  });
  const since = NOW - 30 * H; // 26.12. 7 Uhr deutscher Zeit
  it('bekommt Datum und Beginn von damals', () => {
    const p = practice(plan(), [], NOW, since), t = saved(plan(), p.trade!);
    expect(p.trade).toMatchObject({ date: '2026-12-26', since, ruleBreak: false, exit: null });
    expect(isTrade(t)).toBe(true);
    expect(practice(plan(), [], NOW).trade).not.toHaveProperty('since');
  });
  it('Regeln gelten für den Zeitpunkt von damals, nicht für heute', () => {
    const loss = (at: number, over: Partial<Trade> = {}) => closed(49500, { createdAt: at - H, watch: { filled: at - H, until: at }, exit: { price: 49500, order: 'market', date: new Date(at + H).toISOString().slice(0, 10), at, rulesKept: true, feeling: '', auto: { minutes: 1, both: false } }, ...over });
    const breaks = (list: Trade[]) => practice(plan(), list, NOW, since).breaks;
    expect(breaks([loss(NOW - H), loss(NOW - 2 * H), saved(plan({ entry: 50001 }))])).toEqual([]); // alles erst später
    expect(breaks([loss(since - H)])).toEqual([]);
    expect(breaks([loss(since - H), loss(since - 3 * H)]).join()).toContain('2 Verluste');
    expect(breaks([loss(since - H), loss(since + 3 * H)])).toHaveLength(0);
    expect(breaks([loss(since + H, { createdAt: since - H, watch: { filled: since - H, until: since } })]).join()).toContain('offen');
    expect(breaks([saved(plan({ entry: 50001 }), { createdAt: since - H })]).join()).toContain('offen'); // bis heute offen
    expect(breaks([loss(since - 30 * H), loss(since - 31 * H)])).toEqual([]); // am Tag davor
    expect(practice(plan(), [loss(since - H), loss(since - 3 * H)], NOW, since).trade!.ruleBreak).toBe(true);
  });
  it('selbst eingetragenes Ende an einem früheren Tag: Uhrzeit unbekannt, also keine Behauptung', () => {
    const old = closed(49500, { createdAt: since - 5 * H, exit: { price: 49500, order: 'market', date: '2026-12-26', at: NOW, rulesKept: true, feeling: '' } });
    expect(practice(plan(), [old, old], NOW, since).breaks).toEqual([]);
  });
  it('Trendfolge und echte Trades zählen nicht mit', () => {
    const other = saved(plan({ entry: 50001 }), { createdAt: since - H });
    expect(practice(plan(), [{ ...other, kind: 'echt' }, { ...other, trend: { t: 1 }, target: null }], NOW, since).breaks).toEqual([]);
  });
  it('derselbe Trade geht nicht zweimal', () => {
    const t = saved(plan(), { ...practice(plan(), [], NOW, since).trade!, exit: { price: 51500, order: 'limit', date: '2026-12-26', at: since + H, rulesKept: null, feeling: '' } });
    expect(practice(plan(), [t], NOW, since)).toMatchObject({ trade: null, twin: t, problem: 'Dieser Trade steht schon im Journal.' });
    expect(practice(plan(), [t], NOW, since + H)).toMatchObject({ twin: null, problem: '' });
    expect(practice(plan({ stop: 49400 }), [t], NOW, since).problem).toBe('');
    expect(practice(plan(), [t], NOW).problem).toBe('');
  });
});
