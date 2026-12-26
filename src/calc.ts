// Rechenregeln für den Trade-Check. Kein Zugriff auf Anzeige oder Netz.
export type Side = 'long' | 'short';
export type Mode = 'spot' | 'margin'; // spot: normaler Kauf ohne Hebel
export interface Fees { entry: number | null; stop: number | null; target: number | null; open: number | null } // Prozent
export interface TradeInput {
  account: number | null; riskPct: number | null; side: Side;
  entry: number | null; stop: number | null; target: number | null;
  fees: Fees; minVolume?: number | null; mode?: Mode;
  leverage?: number | null; // selbst gewählt, sonst automatisch
}
export interface TradeResult {
  volume: number; position: number; riskEur: number; feesAtStop: number; profitAtTarget: number;
  crv: number; netCrv: number; hitRate: number | null;
  leverage: number; recommended: number; margin: number; liquidation: number | null;
  capped: boolean; // Position auf das halbe Konto begrenzt
}
export interface TradeCheck { errors: string[]; warnings: string[]; result: TradeResult | null }

export const LIQUIDATION_LEVEL = 0.4; // Kraken: Zwangsschließung bei 40 % Margin-Level
export const MAX_LEVERAGE = 5;
const EPS = 1e-9;

/** Liest deutsche und englische Schreibweise. Unklares ergibt null statt einer Vermutung. */
export function parseNumber(text: string): number | null {
  const t = text.replace(/[\s€%]/g, '');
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

export function computeTrade(i: TradeInput): TradeCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const need = (v: number | null, name: string) => { if (v === null || !(v > 0)) errors.push(`${name} fehlt oder ist ungültig.`); };
  need(i.account, 'Kontostand'); need(i.riskPct, 'Risiko');
  need(i.entry, 'Einstieg'); need(i.stop, 'Stop'); need(i.target, 'Ziel');
  if (i.riskPct !== null && i.riskPct > 1) errors.push('Risiko über 1 % ist nach deinem Regelwerk nicht erlaubt.');
  const spot = i.mode === 'spot';
  const chosen = spot ? null : i.leverage ?? null;
  if (chosen !== null && ![2, 3, 4, 5].includes(chosen)) errors.push('Erlaubt ist nur ein Hebel von 2x bis 5x.');
  if (spot && i.side === 'short') errors.push('Short geht nur mit Margin.');
  const fees = spot ? { ...i.fees, open: 0 } : i.fees;
  if (Object.values(fees).some((f) => f === null || f < 0 || f > 5)) {
    errors.push('Deine Kraken-Gebühren fehlen noch oder sind ungültig.');
  }
  const incomplete = errors.length > 0;
  const long = i.side === 'long';
  const { entry, stop, target } = i;
  // Kurse schon prüfen, auch wenn Konto oder Gebühren noch fehlen.
  let crv = 0;
  if (entry && stop && target) {
    const wrongStop = long ? stop >= entry : stop <= entry;
    const wrongTarget = long ? target <= entry : target >= entry;
    if (wrongStop) errors.push(`Der Stop muss bei ${long ? 'Long unter' : 'Short über'} dem Einstieg liegen.`);
    if (wrongTarget) errors.push(`Das Ziel muss bei ${long ? 'Long über' : 'Short unter'} dem Einstieg liegen.`);
    if (wrongStop || wrongTarget) return { errors, warnings, result: null };
    crv = Math.abs(target - entry) / Math.abs(entry - stop);
    if (crv < 2 - EPS) errors.push(`Das CRV laut Chart ist nur 1 : ${(Math.floor(crv * 100) / 100).toFixed(2).replace('.', ',')}. Es muss mindestens 1 : 2 sein.`);
  }
  if (incomplete) return { errors, warnings, result: null };

  const K = i.account!, E = entry!, S = stop!, Z = target!;
  const pct = (f: number | null) => f! / 100;
  const openFee = E * (pct(fees.entry) + pct(fees.open));
  const stopDist = Math.abs(E - S);
  const lossPer = stopDist + openFee + S * pct(fees.stop);
  const winPer = Math.abs(Z - E) - openFee - Z * pct(fees.target);
  const maxRisk = (K * i.riskPct!) / 100;
  const wanted = maxRisk / lossPer;
  const capped = spot && wanted * E > K / 2;
  const volume = Math.floor((capped ? K / 2 / E : wanted) * 1e8) / 1e8; // Kraken: 8 Nachkommastellen, immer abrunden
  if (volume <= 0 || (i.minVolume && volume < i.minVolume)) {
    errors.push('Die Menge liegt unter Krakens Mindestmenge. Das Konto ist für diesen Trade zu klein.');
    return { errors, warnings, result: null };
  }

  const position = volume * E;
  let recommended = long ? 1 : 2; // Kraken bietet Short erst ab 2x an
  while (recommended <= MAX_LEVERAGE && position / recommended > K / 2 + EPS) recommended++;
  if (recommended > MAX_LEVERAGE) {
    errors.push('Kein erlaubter Hebel passt: Selbst mit 5x wäre mehr als das halbe Konto als Margin gebunden. Der Stop ist zu eng für dieses Risiko.');
    return { errors, warnings, result: null };
  }
  const leverage = chosen ?? recommended;
  if (leverage < recommended) errors.push(`Mit ${leverage}x wäre mehr als das halbe Konto als Margin gebunden. Nötig sind mindestens ${recommended}x.`);
  if (leverage > recommended) {
    warnings.push(`Dein Hebel ist höher als nötig. Für diesen Trade ${recommended === 1 ? 'brauchst du gar keinen Hebel' : `reichen ${recommended}x`}, mehr Gewinn bringt er hier nicht.`);
  }
  const liq = leverage === 1 ? null : liquidationPrice({ side: i.side, account: K, entry: E, volume, leverage });
  const liquidation = liq !== null && liq > 0 ? liq : null;
  if (liquidation !== null && Math.abs(liquidation - E) < 3 * stopDist) {
    errors.push('Die Liquidation wäre weniger als 3 × so weit weg wie der Stop.');
  }

  const netCrv = winPer / lossPer;
  if (winPer <= 0) warnings.push('Die Gebühren fressen den ganzen Gewinn. Selbst am Ziel machst du Verlust.');
  else if (netCrv < 1) warnings.push('Nach Gebühren gewinnst du am Ziel weniger, als du am Stop verlierst.');

  return {
    errors, warnings,
    result: {
      volume, position, capped, riskEur: spot ? volume * lossPer : maxRisk, feesAtStop: volume * (lossPer - stopDist), profitAtTarget: volume * winPer,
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
  return { ok: true, message: 'Kein FOMO-Wort gefunden. Die App erkennt nur eindeutige Wörter, sei ehrlich zu dir.' };
}
