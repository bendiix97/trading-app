// Rechenregeln für den Trade-Check. Kein Zugriff auf Anzeige oder Netz.
export type Side = 'long' | 'short';
export type Mode = 'spot' | 'margin' | 'futures'; // spot: normaler Kauf ohne Hebel · futures: Krakens K-Perps
export interface Fees { entry: number | null; stop: number | null; target: number | null; open: number | null } // Prozent
export interface TradeInput {
  account: number | null; riskPct: number | null; side: Side;
  entry: number | null; stop: number | null; target: number | null;
  fees: Fees; minVolume?: number | null; mode?: Mode;
  tick?: number; // Nachkommastellen für Kurse bei Kraken, sonst 1
  lot?: number; // Nachkommastellen der Menge, sonst 8
  leverage?: number | null; // selbst gewählt, sonst automatisch
  noTarget?: boolean; // Trendfolge: kein Ziel, keine 1:2-Sperre
}
export interface TradeResult {
  volume: number; position: number; riskEur: number; feesAtStop: number; profitAtTarget: number;
  crv: number; netCrv: number; hitRate: number | null;
  leverage: number; recommended: number; margin: number; liquidation: number | null;
  capped: boolean; // Position auf das halbe Konto begrenzt
}
export interface TradeCheck { errors: string[]; warnings: string[]; result: TradeResult | null }

export const LIQUIDATION_LEVEL = 0.4; // Kraken: Zwangsschließung bei 40 % Margin-Level
export const PERP_MAINTENANCE = 0.05; // K-Perps in Europa, Privatkunden, unterste Stufe (Krakens Schnittstelle „instruments“, Stand 26.12.2026)
export const MAX_LEVERAGE = 5;
export const MIN_CRV = 2; // feste Regel: nach Gebühren
const EPS = 1e-9;

/** Liest deutsche und englische Schreibweise. Unklares ergibt null statt einer Vermutung. */
export function parseNumber(text: string): number | null {
  const t = text.replace(/[\s€$%]/g, '');
  if (/^\d+$/.test(t)) return Number(t);
  // Punkt oder Komma als Tausendertrennung, das jeweils andere als Dezimalzeichen
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  if (/^[1-9]\d{0,2}(,\d{3})+\.\d+$/.test(t)) return Number(t.replace(/,/g, ''));
  if (/^\d+[.,]\d+$/.test(t)) return Number(t.replace(',', '.'));
  return null;
}

/** Krakens Formeln für Spot-Margin. Gelten nur für ein reines Euro-Konto ohne weitere Position. */
export function liquidationPrice(
  p: { side: Side; account: number; entry: number; volume: number; leverage: number }, level = LIQUIDATION_LEVEL,
): number {
  const cost = p.entry * p.volume;
  return p.side === 'long'
    ? p.entry - (p.account - (level * cost) / p.leverage) / p.volume
    : (p.leverage * (p.account + cost)) / (p.volume * (level + p.leverage));
}

/** Liquidation eines K-Perps mit isolierter Margin: Das hinterlegte Geld fällt auf die Mindest-Margin. */
export const perpLiquidation = (side: Side, entry: number, leverage: number): number =>
  (side === 'long' ? (entry * (1 - 1 / leverage)) / (1 - PERP_MAINTENANCE) : (entry * (1 + 1 / leverage)) / (1 + PERP_MAINTENANCE));

export const effectiveFees = (i: TradeInput): Fees => (i.mode === 'spot' || i.mode === 'futures' ? { ...i.fees, open: 0 } : i.fees);
const feesBad = (f: Fees) => Object.values(f).some((v) => v === null || v < 0 || v > 5);
export const pct = (f: number | null) => f! / 100;
const ratio = (n: number) => `1 : ${(Math.floor(n * 100 + EPS) / 100).toFixed(2).replace('.', ',')}`;

/** Kosten beim Einstieg und Verlust am Stop, je Coin und mit Gebühren. */
export function perCoin(entry: number, stop: number, f: Fees): { openFee: number; loss: number } {
  const openFee = entry * (pct(f.entry) + pct(f.open));
  return { openFee, loss: Math.abs(entry - stop) + openFee + stop * pct(f.stop) };
}

/** Nächstes Ziel, bei dem nach Gebühren mindestens 1:2 bleibt, auf Krakens Kursschritt gerundet. */
export function targetForRule(i: TradeInput): number | null {
  const f = effectiveFees(i);
  if (!i.entry || !i.stop || feesBad(f)) return null;
  const long = i.side === 'long';
  if (long ? i.stop >= i.entry : i.stop <= i.entry) return null;
  const { openFee, loss } = perCoin(i.entry, i.stop, f);
  const need = openFee + MIN_CRV * loss;
  const step = 10 ** (i.tick ?? 1);
  const t = long ? Math.ceil(((i.entry + need) / (1 - pct(f.target))) * step - 1e-6) / step : Math.floor(((i.entry - need) / (1 + pct(f.target))) * step + 1e-6) / step;
  return t > 0 ? t : null;
}

export function computeTrade(i: TradeInput): TradeCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const need = (v: number | null, name: string) => { if (v === null || !(v > 0)) errors.push(`${name} fehlt oder ist ungültig.`); };
  need(i.account, 'Kontostand'); need(i.riskPct, 'Risiko');
  need(i.entry, 'Einstieg'); need(i.stop, 'Stop'); if (!i.noTarget) need(i.target, 'Ziel');
  if (i.riskPct !== null && i.riskPct > 1) errors.push('Risiko über 1 % ist nach deinem Regelwerk nicht erlaubt.');
  const spot = i.mode === 'spot', perp = i.mode === 'futures';
  const chosen = spot ? null : i.leverage ?? null;
  if (chosen !== null && ![2, 3, 4, 5].includes(chosen)) errors.push('Erlaubt ist nur ein Hebel von 2x bis 5x.');
  if (spot && i.side === 'short') errors.push('Short geht nur mit Margin oder K-Perps.');
  const fees = effectiveFees(i);
  if (feesBad(fees)) {
    errors.push('Deine Kraken-Gebühren fehlen noch oder sind ungültig.');
  }
  const incomplete = errors.length > 0;
  const long = i.side === 'long';
  const { entry, stop } = i, target = i.noTarget ? entry : i.target; // ohne Ziel: Werte zum Ziel im Ergebnis sind bedeutungslos und werden nicht gezeigt
  // Kurse schon prüfen, auch wenn Konto oder Gebühren noch fehlen.
  let crv = 0;
  if (entry && stop && target) {
    const wrongStop = long ? stop >= entry : stop <= entry;
    const wrongTarget = i.noTarget ? false : long ? target <= entry : target >= entry;
    if (wrongStop) errors.push(`Der Stop muss bei ${long ? 'Long unter' : 'Short über'} dem Einstieg liegen.`);
    if (wrongTarget) errors.push(`Das Ziel muss bei ${long ? 'Long über' : 'Short unter'} dem Einstieg liegen.`);
    if (wrongStop || wrongTarget) return { errors, warnings, result: null };
    crv = Math.abs(target - entry) / Math.abs(entry - stop);
    // Ohne vollständige Angaben lässt sich nur das CRV laut Chart prüfen.
    if (incomplete && !i.noTarget && crv < MIN_CRV - EPS) errors.push(`Das CRV ist schon ohne Gebühren nur ${ratio(crv)}. Nötig ist mindestens 1 : 2 nach Gebühren.`);
  }
  if (incomplete) return { errors, warnings, result: null };

  const K = i.account!, E = entry!, S = stop!, Z = target!;
  const stopDist = Math.abs(E - S);
  const { openFee, loss: lossPer } = perCoin(E, S, fees);
  const winPer = Math.abs(Z - E) - openFee - Z * pct(fees.target);
  const maxRisk = (K * i.riskPct!) / 100;
  const wanted = maxRisk / lossPer;
  const capped = spot && wanted * E > K / 2;
  const volume = Math.floor((capped ? K / 2 / E : wanted) * 10 ** (i.lot ?? 8) + (i.lot === undefined ? 0 : 1e-9)) / 10 ** (i.lot ?? 8); // Kraken: 8 Nachkommastellen, K-Perps weniger, immer abrunden
  if (volume <= 0 || (i.minVolume && volume < i.minVolume)) {
    errors.push('Die Menge liegt unter Krakens Mindestmenge. Das Konto ist für diesen Trade zu klein.');
    return { errors, warnings, result: null };
  }

  const position = volume * E;
  let recommended = long || perp ? 1 : 2; // Kraken bietet Short mit Margin erst ab 2x an
  while (recommended <= MAX_LEVERAGE && position / recommended > K / 2 + EPS) recommended++;
  if (recommended > MAX_LEVERAGE) {
    errors.push('Kein erlaubter Hebel passt: Selbst mit 5x wäre mehr als das halbe Konto als Margin gebunden. Der Stop ist zu eng für dieses Risiko.');
    return { errors, warnings, result: null };
  }
  const leverage = chosen ?? recommended;
  if (leverage < recommended) errors.push(`Mit ${leverage}x wäre mehr als das halbe Konto als Margin gebunden. Nötig sind mindestens ${recommended}x.`);
  if (leverage > recommended) {
    warnings.push(`Dein Hebel ist höher als nötig. Für diesen Trade ${recommended === 1 ? (perp ? 'reicht 1x' : 'brauchst du gar keinen Hebel') : `reichen ${recommended}x`}, mehr Gewinn bringt er hier nicht.`);
  }
  const liq = perp ? perpLiquidation(i.side, E, leverage) : leverage === 1 ? null : liquidationPrice({ side: i.side, account: K, entry: E, volume, leverage });
  const liquidation = liq !== null && liq > 0 ? liq : null;
  if (liquidation !== null && Math.abs(liquidation - E) < 3 * stopDist) {
    if (!i.noTarget) errors.push('Die Liquidation wäre weniger als 3 × so weit weg wie der Stop.');
    else if (Math.abs(liquidation - E) <= stopDist) errors.push('Die Liquidation käme noch vor dem Stop. Nimm einen kleineren Hebel.');
    else warnings.push('Die Liquidation ist weniger als 3 × so weit weg wie der Stop. Nimm einen kleineren Hebel.');
  }

  const netCrv = winPer / lossPer;
  if (i.noTarget) { /* kein Ziel, keine Prüfung */ } else if (winPer <= 0) errors.push('Die Gebühren fressen den ganzen Gewinn. Selbst am Ziel machst du keinen Gewinn.');
  else if (netCrv < MIN_CRV - 1e-6) errors.push(`Nach Gebühren ist das CRV nur ${ratio(netCrv)}. Es muss mindestens 1 : 2 sein.`);

  return {
    errors, warnings,
    result: {
      volume, position, capped, riskEur: spot || perp ? volume * lossPer : maxRisk, feesAtStop: volume * (lossPer - stopDist), profitAtTarget: volume * winPer,
      crv, netCrv, hitRate: winPer > 0 ? lossPer / (lossPer + winPer) : null,
      leverage, recommended, margin: position / leverage, liquidation,
    },
  };
}

const FOMO = [
  'kumpels?', 'freund(e|in|innen)?', 'kolleg\\p{L}*', '\\p{L}*hype\\p{L}*', 'gehypt', 'lucky', 'glück', 'glücks\\p{L}*', 'fomo', 'yolo',
  'tipps?', 'tiktok', 'youtube\\p{L}*', 'instagram', 'telegram', 'whatsapp', 'discord', 'reddit', 'twitter', 'influencer\\p{L}*',
  '\\p{L}*verpass\\p{L}*', 'moon', 'mond', 'rakete', 'bauchgefühl', 'rache', 'zurückholen', 'reinholen', 'alle kaufen', 'jeder kauft', 'empfohlen', 'zu spät',
];
const FOMO_RE = new RegExp(`(?<!\\p{L})(${FOMO.join('|')})(?!\\p{L})`, 'iu');

export function checkReason(text: string): { ok: boolean; message: string } {
  const t = text.trim();
  const hit = FOMO_RE.exec(t);
  if (hit) return { ok: false, message: `„${hit[0]}“ klingt nach FOMO. Kein Trade wegen anderer oder aus Angst, etwas zu verpassen.` };
  if (t.length < 10) return { ok: false, message: 'Schreib in einem kurzen Satz, was du im Chart siehst.' };
  return { ok: true, message: 'Kein FOMO-Wort gefunden. Sei ehrlich zu dir.' };
}
