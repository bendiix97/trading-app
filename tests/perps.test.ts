import { describe, expect, it } from 'vitest';
import { computeTrade, perpLiquidation, targetForRule, type TradeInput } from '../src/calc';
import { isTrade, resultAt, type Trade } from '../src/journal';
import { parsers } from '../src/sources';

const perp = (over: Partial<TradeInput> = {}): TradeInput => ({
  account: 1000, riskPct: 1, mode: 'futures', side: 'long', entry: 50000, stop: 49500, target: 51200,
  fees: { entry: 0.05, stop: 0.05, target: 0.02, open: 9 }, minVolume: 0.0001, tick: 0, lot: 4, ...over,
});

describe('K-Perps', () => {
  it('von Hand nachgerechnet', () => {
    const { errors, result: r } = computeTrade(perp());
    // Verlust je BTC: 500 + 25 + 24,75 = 549,75 → 10 $ / 549,75 = 0,01819 → 0,0181 BTC
    expect(errors).toEqual([]);
    expect(r!.volume).toBe(0.0181);
    expect(r!.riskEur).toBeCloseTo(0.0181 * 549.75, 9);
    expect(r!.feesAtStop).toBeCloseTo(0.0181 * 49.75, 9);
    expect(r!.profitAtTarget).toBeCloseTo(0.0181 * (1200 - 25 - 10.24), 9);
    expect(r!.recommended).toBe(2);
  });
  it('kein Margin-Zuschlag, Menge nie über dem Risiko', () => expect(computeTrade(perp()).result!.riskEur).toBeLessThanOrEqual(10));
  it('Liquidation: Restgeld ist dann genau 5 % der Position', () => {
    for (const side of ['long', 'short'] as const) for (const lev of [2, 3, 5]) {
      const p = perpLiquidation(side, 50000, lev), left = 50000 / lev + (side === 'long' ? p - 50000 : 50000 - p);
      expect(left).toBeCloseTo(0.05 * p, 6);
    }
  });
  it('Short auch mit 1x, Liquidation wird genannt', () => {
    const { errors, result } = computeTrade(perp({ side: 'short', stop: 51500, target: 46000 }));
    expect(errors).toEqual([]);
    expect(result!.leverage).toBe(1);
    expect(result!.liquidation).toBeCloseTo(100000 / 1.05, 6);
  });
  it('zu kleine Menge wird abgelehnt', () => expect(computeTrade(perp({ account: 5 })).errors.join()).toContain('Mindestmenge'));
  it('nötiges Ziel auf den Kursschritt, reicht genau für 1 : 2', () => {
    const need = targetForRule(perp())!;
    expect(Number.isInteger(need)).toBe(true);
    expect(computeTrade(perp({ target: need })).errors).toEqual([]);
    expect(computeTrade(perp({ target: need - 1 })).errors.join()).toContain('mindestens 1 : 2');
  });
  it('Journal nimmt K-Perps an, Stop ist −1R', () => {
    const t: Trade = { id: 'trade-abcdef', kind: 'uebung', mode: 'futures', side: 'short', currency: 'usd', date: '2026-12-26', createdAt: 1, updatedAt: 1, entry: 50000, stop: 50500, target: 48000, volume: 0.01, leverage: 2, fees: { entry: 0.05, stop: 0.05, target: 0.02, open: 0 }, reason: '', ruleBreak: false, exit: null };
    expect(isTrade(t)).toBe(true);
    expect(resultAt(t, 50500, 'market').r).toBeCloseTo(-1, 12);
  });
  it('Kurs aus der Futures-Meldung, fehlt er, bleibt er leer', () => {
    const j = { product_id: 'PF_XBTUSD', relative_funding_rate: 0.00001, openInterest: 5, time: 1.79e12 };
    expect(parsers.futures('btc')({ ...j, last: 49361 }).price).toBe(49361);
    expect(parsers.futures('btc')(j).price).toBeNull();
    expect(() => parsers.futures('btc')({ ...j, last: 0 })).toThrow();
  });
});
