import { describe, expect, it } from 'vitest';
import { computeTrade } from '../src/calc';
import { isTrade, resultAt, type Trade } from '../src/journal';
import { practice, type Plan } from '../src/practice';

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
