import { describe, expect, it } from 'vitest';
import { computeTrade } from '../src/calc';
import { berlinDay, cleanTag, coinOf, fromFile, isDay, isTrade, journalLocks, keptRules, merge, monthGoal, resultAt, resultOf, stats, tagsOf, toFile, type Trade } from '../src/journal';

const fees = { entry: 0.4, stop: 0.8, target: 0.4, open: 0 };
let n = 0;
const make = (over: Partial<Trade> = {}): Trade => ({
  id: `trade-${++n}-abcdef`, kind: 'uebung', mode: 'spot', side: 'long', date: '2026-12-20', createdAt: n, updatedAt: n,
  entry: 50000, stop: 49000, target: 54000, volume: 0.01, leverage: 1, fees, reason: 'Pullback', ruleBreak: false, exit: null, ...over,
});
/** Trade ohne Gebühren mit gewünschtem Ergebnis in R (Stop 1000 entfernt). */
const withR = (r: number, date = '2026-12-26', over: Partial<Trade> = {}, rulesKept = true) =>
  make({ fees: { entry: 0, stop: 0, target: 0, open: 0 }, exit: { price: 50000 + r * 1000, order: 'market', date, at: ++n, rulesKept, feeling: '' }, ...over });

describe('Ergebnis in R', () => {
  it('Stop erreicht ist genau −1R, Ziel erreicht das CRV nach Gebühren aus dem Rechner', () => {
    const t = make();
    const calc = computeTrade({ account: 1000, riskPct: 1, mode: 'spot', side: 'long', entry: 50000, stop: 49000, target: 54000, fees }).result!;
    expect(resultAt(t, 49000, 'market').r).toBeCloseTo(-1, 12);
    expect(resultAt(t, 54000, 'limit').r).toBeCloseTo(calc.netCrv, 12);
    expect(resultAt(make({ volume: calc.volume }), 49000, 'market').eur).toBeCloseTo(-calc.riskEur, 6);
  });
  it('Ausstieg am Einstieg kostet die Gebühren', () => expect(resultAt(make(), 50000, 'market').eur).toBeCloseTo(-0.01 * 50000 * 0.012, 9));
  it('Short', () => {
    const t = make({ mode: 'margin', side: 'short', stop: 51000, target: 46000, leverage: 2, fees: { entry: 0, stop: 0, target: 0, open: 0 } });
    expect(resultAt(t, 46000, 'limit').r).toBeCloseTo(4);
    expect(resultAt(t, 51000, 'market').r).toBeCloseTo(-1);
  });
  it('offen: kein Ergebnis', () => expect(resultOf(make())).toBeNull());
});

describe('Statistik', () => {
  it('leer: keine erfundenen Quoten', () => expect(stats([make()])).toEqual({ count: 0, wins: 0, hitRate: null, sum: 0, expectancy: null, losingStreak: 0 }));
  it('Quote, Summe, Erwartung, Serie nach Abschlussdatum', () => {
    const s = stats([withR(2, '2026-12-05'), withR(-1, '2026-12-02'), withR(-1, '2026-12-01'), withR(3, '2026-12-03'), withR(-1, '2026-12-04'), make()]);
    expect(s).toMatchObject({ count: 5, wins: 2, hitRate: 0.4, losingStreak: 2 });
    expect(s.sum).toBeCloseTo(2);
    expect(s.expectancy).toBeCloseTo(0.4);
  });
  it('genau 0R unterbricht die Serie und ist kein Gewinn', () => expect(stats([withR(-1), withR(0), withR(-1)])).toMatchObject({ wins: 0, losingStreak: 1 }));
  it('Regelbruch beim Eintragen lässt sich nicht wegklicken', () => {
    expect(keptRules(withR(1, undefined, { ruleBreak: true }))).toBe(false);
    expect(keptRules(withR(1))).toBe(true);
    expect(keptRules(withR(1, undefined, {}, false))).toBe(false);
  });
});

describe('Monatsziel', () => {
  it('zählt nur den laufenden Monat', () => expect(monthGoal([withR(6), withR(9, '2026-11-30')], 6, '2026-12-26')).toMatchObject({ breaks: 0, reached: true }));
  it('mit Regelbruch nicht erreicht', () => expect(monthGoal([withR(9), withR(1, undefined, {}, false)], 6, '2026-12-26')).toMatchObject({ breaks: 1, reached: false }));
});

describe('Sperren', () => {
  const day = '2026-12-26';
  it('offener Trade sperrt nur die gleiche Art', () => {
    expect(journalLocks([make()], 'uebung', day)).toHaveLength(1);
    expect(journalLocks([make()], 'echt', day)).toEqual([]);
  });
  it('2 Verluste heute sperren, gestern nicht', () => {
    expect(journalLocks([withR(-1), withR(-0.2)], 'uebung', day).join()).toContain('2 Verluste');
    expect(journalLocks([withR(-1), withR(-1, '2026-12-25'), withR(2)], 'uebung', day)).toEqual([]);
  });
  it('Tag wechselt um Mitternacht deutscher Zeit', () => {
    expect(berlinDay(Date.UTC(2026, 11, 26, 22, 59))).toBe('2026-12-26');
    expect(berlinDay(Date.UTC(2026, 11, 26, 23, 1))).toBe('2026-12-27');
    expect(berlinDay(Date.UTC(2026, 6, 1, 22, 1))).toBe('2026-07-02');
  });
});

describe('Stichwort', () => {
  it('räumt auf und übernimmt die Schreibweise, die es schon gibt', () => {
    expect(cleanTag('  Aus   bruch ', [])).toBe('Aus bruch');
    expect(cleanTag('ÜBERSCHLAG', ['Überschlag'])).toBe('Überschlag');
    expect(cleanTag('   ', ['x'])).toBeUndefined();
    expect(cleanTag('a'.repeat(29) + ' bcd', [])).toBe('a'.repeat(29));
  });
  it('Liste ohne Doppelte, neueste zuerst', () => expect(tagsOf([make({ tag: 'A', createdAt: 1 }), make({ tag: 'B', createdAt: 2 }), make({ createdAt: 3 }), make({ tag: 'A', createdAt: 4 })])).toEqual(['A', 'B']));
  it('gehört zur Sicherung und wird geprüft', () => {
    expect(fromFile(toFile(6, [make({ tag: 'Ausbruch' })])).trades[0]!.tag).toBe('Ausbruch');
    for (const tag of ['', ' x', 'a'.repeat(31), 5, null]) expect(isTrade({ ...make(), tag })).toBe(false);
  });
});

describe('Sicherung', () => {
  it('hin und zurück ohne Verlust', () => {
    const trades = [make(), withR(2, undefined, { reason: '„Ä“ <b>&' })];
    expect(fromFile(toFile(8, trades))).toEqual({ app: 'trade-check', version: 1, goal: 8, trades });
  });
  it.each(['', 'x', '{}', '[]', 'null', '{"app":"trade-check","version":1}'])('lehnt fremde Datei ab: %s', (t) => expect(() => fromFile(t)).toThrow('keine Sicherung'));
  it('lehnt neuere Version, beschädigte und doppelte Trades ganz ab', () => {
    const file = (o: object) => JSON.stringify({ app: 'trade-check', version: 1, goal: 6, trades: [], ...o });
    const t = make();
    expect(() => fromFile(file({ version: 2 }))).toThrow('neueren');
    expect(() => fromFile(file({ trades: [t, { ...t, entry: 'x' }] }))).toThrow('Trade 2');
    expect(() => fromFile(file({ trades: [t, t] }))).toThrow('doppelte');
  });
  it('prüft jeden Trade streng', () => {
    expect(isTrade(make())).toBe(true);
    for (const bad of [{ stop: 51000 }, { target: 1 }, { side: 'short' }, { kind: 'x' }, { volume: 0 }, { id: '"><img>' }, { date: '2026-02-30' },
      { fees: { ...fees, open: null } }, { exit: {} }, { exit: { price: 1, order: 'market', date: '2026-12-01', at: 5, rulesKept: true, feeling: '' } }]) {
      expect(isTrade({ ...make(), ...bad })).toBe(false);
    }
    expect(isDay('2026-12-26')).toBe(true);
  });
  it('Coin: alte Trades ohne Angabe sind Bitcoin, unbekannte fallen auf', () => {
    expect(isTrade(make())).toBe(true);
    expect(coinOf(make()).symbol).toBe('BTC');
    expect(isTrade(make({ coin: 'sol' }))).toBe(true);
    expect(coinOf(make({ coin: 'sol' })).symbol).toBe('SOL');
    for (const coin of ['doge', '', null, 'toString', ['btc']]) expect(isTrade({ ...make(), coin })).toBe(false);
    expect(fromFile(toFile(6, [make({ coin: 'eth' })])).trades[0]!.coin).toBe('eth');
  });
  it('Währung', () => { for (const currency of ['eur', 'usd', undefined]) expect(isTrade({ ...make(), currency })).toBe(true); for (const currency of ['chf', null]) expect(isTrade({ ...make(), currency })).toBe(false); });
  it('offener Trade sperrt auch andere Coins', () => expect(journalLocks([make({ coin: 'eth' })], 'uebung', '2026-12-26')).toHaveLength(1));
  it('Laden ergänzt und aktualisiert, löscht aber nie', () => {
    const a = make(), b = make(), c = make();
    const newer = { ...a, updatedAt: a.updatedAt + 100, reason: 'neu' }, older = { ...b, updatedAt: 0.5, reason: 'alt' };
    const m = merge([a, b], [newer, older, c]);
    expect(m).toMatchObject({ added: 1, updated: 1 });
    expect(m.trades.map((t) => t.reason)).toEqual(['neu', 'Pullback', 'Pullback']);
  });
});
