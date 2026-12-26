import { describe, expect, it } from 'vitest';
import { checkReason, computeTrade, liquidationPrice, parseNumber, targetForRule, type TradeInput } from '../src/calc';

const fees = { entry: 0.4, stop: 0.8, target: 0.4, open: 0.02 };
const long: TradeInput = { account: 1000, riskPct: 1, side: 'long', entry: 50000, stop: 49500, target: 51000, fees };
const trade = (over: Partial<TradeInput> = {}) => computeTrade({ ...long, ...over });
const noFees = { entry: 0, stop: 0, target: 0, open: 0 };

describe('parseNumber', () => {
  it.each([
    ['45.821,50', 45821.5], ['45821,5', 45821.5], ['45821.5', 45821.5], ['45.821', 45821],
    ['1.045.821', 1045821], ['0,4', 0.4], ['0.4', 0.4], ['0.005', 0.005], [' 1 000 ', 1000], ['1,000.50', 1000.5], ['1000 €', 1000],
  ])('liest %s', (text, n) => expect(parseNumber(text)).toBe(n));
  it.each(['', 'abc', '1,2,3', '1.2.3', '-5', '12a', '1.00.000', '1e5', ',', '45.82,1'])('lehnt "%s" ab', (t) => expect(parseNumber(t)).toBeNull());
});

describe('liquidationPrice: Beispiele von support.kraken.com', () => {
  const l = { side: 'long' as const, account: 10000, entry: 20000, volume: 1, leverage: 5 };
  const s = { side: 'short' as const, account: 5000, entry: 30000, volume: 0.2, leverage: 4 };
  it('Long: Margin Call 13.200, Liquidation 11.600', () => {
    expect(liquidationPrice(l, 0.8)).toBeCloseTo(13200, 6);
    expect(liquidationPrice(l, 0.4)).toBeCloseTo(11600, 6);
  });
  it('Short: Margin Call 45.833,33, Liquidation 50.000', () => {
    expect(liquidationPrice(s, 0.8)).toBeCloseTo(45833.33, 2);
    expect(liquidationPrice(s, 0.4)).toBeCloseTo(50000, 6);
  });
});

describe('computeTrade', () => {
  it('hält den Verlust samt Gebühren bei 1 %', () => {
    const { result: r } = trade();
    const loss = r!.volume * 500 + r!.volume * 50000 * 0.0042 + r!.volume * 49500 * 0.008;
    expect(r!.riskEur).toBe(10);
    expect(loss).toBeLessThanOrEqual(10);
    expect(loss).toBeCloseTo(10, 2);
  });
  it('ohne Gebühren: 1:2 braucht 33 % Treffer, Position 1000 €, Hebel 2', () => {
    const r = trade({ fees: noFees }).result!;
    expect(r.position).toBeCloseTo(1000, 2);
    expect(r.crv).toBeCloseTo(2, 9);
    expect(r.netCrv).toBeCloseTo(2, 9);
    expect(r.hitRate).toBeCloseTo(1 / 3, 9);
    expect(r.leverage).toBe(2);
    expect(r.margin).toBeCloseTo(500, 2);
  });
  describe('Regel: mindestens 1:2 nach Gebühren', () => {
    it('1:2 nur laut Chart ist gesperrt, das Ergebnis bleibt sichtbar', () => {
      const t = trade();
      expect(t.result!.crv).toBeCloseTo(2, 9);
      expect(t.result!.netCrv).toBeCloseTo((1000 - 210 - 204) / (500 + 210 + 396), 9);
      expect(t.errors.join()).toContain('Nach Gebühren');
    });
    it('Gebühren fressen alles: gesperrt, Trefferquote nicht erreichbar', () => {
      const t = trade({ stop: 49900, target: 50200 });
      expect(t.errors.join()).toContain('ganzen Gewinn');
      expect(t.result!.hitRate).toBeNull();
    });
    it.each<[string, Partial<TradeInput>]>([
      ['Long', {}], ['Long ohne Hebel', { mode: 'spot' }], ['Short', { side: 'short', stop: 50500 }], ['ohne Gebühren', { fees: noFees }],
      ['krumme Kurse', { entry: 45988.3, stop: 45600.7 }],
    ])('nötiges Ziel ist genau die Grenze: %s', (_n, over) => {
      const target = targetForRule({ ...long, ...over, target: null })!;
      const step = over.side === 'short' ? 1 : -1;
      expect(trade({ ...over, target }).errors).toEqual([]);
      expect(trade({ ...over, target: target + step }).errors.join()).toMatch(/Nach Gebühren/);
    });
    it('Beispiel: Limit ohne Hebel, Stop 2 % entfernt, Ziel rund 7,2 %', () =>
      expect(targetForRule({ ...long, mode: 'spot', stop: 49000 })! / 50000).toBeCloseTo(1.072, 3));
    it('kein Ziel, wenn Angaben fehlen, der Stop falsch liegt oder Short unter 0 müsste', () => {
      for (const over of [{ entry: null }, { stop: null }, { stop: 50100 }, { fees: { ...fees, stop: null } }, { side: 'short' as const, stop: 90000 }]) {
        expect(targetForRule({ ...long, ...over })).toBeNull();
      }
    });
  });
  it('Long mit kleiner Position: 1x, keine Liquidation', () => {
    const r = trade().result!;
    expect(r.leverage).toBe(1);
    expect(r.liquidation).toBeNull();
  });
  it('Short beginnt bei 2x und wird oberhalb liquidiert', () => {
    const r = trade({ side: 'short', stop: 50500, target: 49000 }).result!;
    expect(r.leverage).toBe(2);
    expect(r.liquidation!).toBeGreaterThan(50000 + 3 * 500);
  });
  it('Stop genau 0,4 % ohne Gebühren geht mit 5x, enger ist gesperrt', () => {
    expect(trade({ fees: noFees, stop: 49800 }).result!.leverage).toBe(5);
    expect(trade({ fees: noFees, stop: 49850 }).errors.join()).toContain('Hebel');
  });
  it.each<[string, Partial<TradeInput>, string]>([
    ['Risiko über 1 %', { riskPct: 1.01 }, 'Risiko'],
    ['Risiko 0', { riskPct: 0 }, 'Risiko'],
    ['Stop gleich Einstieg', { stop: 50000 }, 'Stop'],
    ['Long: Stop darüber', { stop: 50100 }, 'Stop'],
    ['Long: Ziel darunter', { target: 49000 }, 'Ziel'],
    ['Short: Stop darunter', { side: 'short', target: 49000 }, 'Stop'],
    ['CRV unter 1:2', { target: 50999 }, 'CRV'],
    ['fehlender Wert', { account: null }, 'Kontostand'],
    ['fehlende Gebühr', { fees: { ...fees, stop: null } }, 'Gebühr'],
    ['unsinnige Gebühr', { fees: { ...fees, stop: 40 } }, 'Gebühr'],
    ['unter Mindestmenge', { account: 1, minVolume: 0.00006 }, 'Mindestmenge'],
    ['Konto 0', { account: 0 }, 'Kontostand'],
  ])('sperrt: %s', (_n, over, word) => expect(trade(over).errors.join()).toContain(word));
  describe('Hebel selbst gewählt', () => {
    it('ändert Margin und Liquidation, aber nicht Position, Risiko und Gewinn', () => {
      const auto = trade({ fees: noFees }).result!, own = trade({ fees: noFees, leverage: 4 }).result!;
      expect(own).toMatchObject({ leverage: 4, recommended: 2, position: auto.position, riskEur: auto.riskEur, profitAtTarget: auto.profitAtTarget });
      expect(own.margin).toBeCloseTo(auto.margin / 2, 6);
      expect(own.liquidation).not.toBeNull();
    });
    it('höher als empfohlen: Warnung, keine Sperre', () => {
      const t = trade({ fees: noFees, leverage: 4 });
      expect(t.errors).toEqual([]);
      expect(t.warnings.join()).toContain('2x');
      expect(trade({ fees: noFees, leverage: 2 }).warnings).toEqual([]);
    });
    it('zu niedrig: gesperrt, Berechnung bleibt sichtbar', () => {
      const t = trade({ fees: noFees, stop: 49800, leverage: 2 });
      expect(t.errors.join()).toContain('halbe Konto');
      expect(t.result!.leverage).toBe(2);
    });
    it('über 5x, krumm oder unter 2x gesperrt', () => {
      for (const leverage of [6, 10, 1, 0, 2.5]) expect(trade({ leverage }).errors.join()).toContain('Hebel');
    });
    it('gilt nicht ohne Hebel', () => expect(trade({ mode: 'spot', leverage: 5 }).result!.leverage).toBe(1));
  });
  describe('ohne Hebel (spot)', () => {
    const spot = (over: Partial<TradeInput> = {}) => trade({ mode: 'spot', ...over });
    it('enger Stop: Position höchstens halbes Konto, Risiko entsprechend kleiner', () => {
      const r = spot({ fees: noFees, stop: 49900, target: 50200 }).result!;
      expect(r.position).toBeLessThanOrEqual(500);
      expect(r.position).toBeCloseTo(500, 2);
      expect(r.riskEur).toBeCloseTo(1, 4);
      expect(r).toMatchObject({ leverage: 1, liquidation: null, capped: true });
    });
    it('weiter Stop: volles Risiko von 1 %, nicht begrenzt', () => {
      const r = spot({ stop: 48000, target: 54000 }).result!;
      expect(r.riskEur).toBeCloseTo(10, 2);
      expect(r.capped).toBe(false);
    });
    it('rechnet nie mit einem Margin-Zuschlag, auch wenn er fehlt', () => {
      expect(spot({ fees: { ...fees, open: null } })).toEqual(spot());
      expect(spot().result!.netCrv).toBeCloseTo((1000 - 200 - 204) / (500 + 200 + 396), 9);
    });
    it('Short gibt es nicht', () => expect(spot({ side: 'short', stop: 50500, target: 49000 }).errors.join()).toContain('Short'));
  });
  it('zeigt ein zu kleines CRV auch, solange die Gebühren noch fehlen', () => {
    const none = { entry: null, stop: null, target: null, open: null };
    const t = trade({ entry: 45988, stop: 45600, target: 46500, fees: none });
    expect(t.errors.join()).toContain('CRV');
    expect(t.errors.join()).toContain('Gebühr');
    expect(t.result).toBeNull();
  });
  it('liefert nie NaN oder Unendlich', () => {
    for (const over of [{ stop: 50000 }, { account: 0 }, { entry: 0 }, { account: 1e-9 }]) {
      const r = trade(over).result;
      if (r) for (const v of Object.values(r)) if (v !== null) expect(Number.isFinite(v)).toBe(true);
    }
  });
  it('CRV genau 2 trotz Rundungsfehler erlaubt', () => {
    expect(trade({ fees: noFees, entry: 45821.1, stop: 45621.3, target: 46220.7 }).errors).toEqual([]);
  });
});

describe('checkReason', () => {
  it.each(['Mein Kumpel sagt das steigt', 'voll der HYPE gerade', 'I feel lucky heute', 'will nichts verpassen', 'Tipp von Telegram', 'muss Verlust zurückholen'])(
    'sperrt "%s"', (t) => expect(checkReason(t).ok).toBe(false));
  it.each(['Aufwärtstrend, Pullback an EMA 20 mit Bestätigungskerze', 'Range-Rand unten, Kerze bestätigt'])(
    'erlaubt "%s"', (t) => expect(checkReason(t).ok).toBe(true));
  it('verlangt einen richtigen Grund', () => expect(checkReason('  ok ').ok).toBe(false));
});

describe('Solana', () => {
  const sol = { account: 1000, riskPct: 1, side: 'long' as const, mode: 'spot' as const, entry: 56.24, stop: 55, target: null, fees: { entry: 0.8, stop: 0.8, target: 0.4, open: 0 }, tick: 2 };
  it('Ziel auf den Cent genau und nie unter 1 : 2', () => {
    const t = targetForRule(sol)!; // von Hand: (56,24 + 0,44992 + 2 × (1,24 + 0,44992 + 0,44)) / 0,996
    expect(t).toBe(61.2);
    expect(computeTrade({ ...sol, target: t }).result!.netCrv).toBeGreaterThanOrEqual(2);
    expect(computeTrade({ ...sol, target: t - 0.01 }).result!.netCrv).toBeLessThan(2);
  });
  it('Mindestmenge', () => expect(computeTrade({ ...sol, account: 5, target: 62, minVolume: 0.05 }).errors.join()).toContain('Mindestmenge'));
});
