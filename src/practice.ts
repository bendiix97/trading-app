// Übung direkt vom Long- oder Short-Werkzeug im Chart, und wartende Übung selbst starten. Checkliste und Begründung gibt es nur im Rechner (Entscheidung des Nutzers), alle anderen Regeln gelten. Kein Zugriff auf Anzeige, Speicher oder Netz.
import { computeTrade, MAX_LEVERAGE, MIN_CRV, pct, perCoin, perpLiquidation, type Fees, type Mode, type Side } from './calc';
import { isPosition, type Candle, type Drawing } from './chartTools';
import { COINS, type Coin, type Currency } from './coins';
import { berlinDay, journalLocks, pastLocks, type Trade } from './journal';

export interface Plan { coin: Coin; currency: Currency; mode: Mode; side: Side; entry: number; stop: number; target: number; fees: Fees; account: number | null; riskPct: number | null; minVolume: number | null }
/** needsAccount: Ohne Kontostand gibt es keine Menge. problem: Grund, warum es gar nicht geht. known: steht schon als offene Übung im Journal.
 *  breaks: weitere Gründe für einen Regelbruch neben 1 : 2 (crvBad). twin: derselbe Trade, schon nachgetragen. */
export interface Practice { trade: Omit<Trade, 'id' | 'createdAt' | 'updatedAt'> | null; needsAccount: boolean; problem: string; known: boolean; twin: Trade | null; crvBad: boolean; breaks: string[] }

type Prices = readonly number[]; // Einstieg, Stop, Ziel
/** Die offene Übung zu einem Werkzeug im Chart: gleiche Preise, so genau wie das Journal sie zeigt. Nach einem eigenen Start zählt auch der geplante Einstieg. */
export function toolTrade(trades: readonly Trade[], coin: Coin, currency: Currency, side: Side, [entry, stop, target]: Prices): Trade | undefined {
  const all = trades.filter((t) => {
    const near = (a: number, b: number | null) => b !== null && Math.abs(a - b) <= 0.5 / 10 ** (t.mode === 'futures' ? COINS[coin].perpDigits : COINS[coin].tick) + 1e-9;
    return t.kind === 'uebung' && !t.trend && !t.exit && (t.coin ?? 'btc') === coin && (t.currency ?? 'eur') === currency && t.side === side && near(stop!, t.stop) && near(target!, t.target) && (near(entry!, t.entry) || near(entry!, t.manual?.planned ?? null));
  });
  return all.find((t) => t.entry === entry) ?? all[0];
}
/** Zeichnungen übernehmen die Preise ihrer Übung, etwa den Einstieg nach einem eigenen Start. all: Zeichnungen je Chart, z. B. btc-eur, btc-usd, btc-futures. Gibt zurück, ob sich etwas geändert hat. */
export function matchTools(all: Record<string, Drawing[]>, trades: readonly Trade[]): boolean {
  let changed = false;
  for (const [key, list] of Object.entries(all)) for (const d of list) {
    const [coin, kind] = key.split('-') as [Coin, string];
    if (!isPosition(d.tool) || !COINS[coin]) continue;
    const t = toolTrade(trades, coin, kind === 'eur' ? 'eur' : 'usd', d.tool, d.points.map((p) => p.v));
    if (t) [t.entry, t.stop, t.target!].forEach((v, i) => { const p = d.points[i]!; if (p.v !== v) { p.v = v; changed = true; } });
  }
  return changed;
}

/** Kann der Trade schon passiert sein? at: linke Kante des Werkzeugs, minutes: Länge der Kerzen. Ihre Kerze ist fertig, und seitdem war der Kurs am Einstieg. Sonst null. */
export function pastStart(candles: readonly Candle[], minutes: number, at: number | undefined, entry: number, now: number): number | null {
  const long = minutes * 60_000, since = at === undefined ? [] : candles.filter((c) => c.timestamp + long > at);
  if (!since.length || since[0]!.timestamp + long > now) return null;
  return Math.min(...since.map((c) => c.low)) <= entry && Math.max(...since.map((c) => c.high)) >= entry ? at! : null;
}

/** since: Beginn eines Trades, der nachgetragen wird. Die Regeln gelten dann für den Zeitpunkt von damals. */
export function practice(p: Plan, trades: readonly Trade[], now: number, since?: number): Practice {
  const { coin, currency, mode, side, entry, stop, target, fees: f } = p, info = COINS[coin], perp = mode === 'futures';
  const known = !!toolTrade(trades, coin, currency, side, [entry, stop, target]);
  // Hängt nicht vom Kontostand ab und steht deshalb schon da, bevor er eingetragen ist.
  const costs = Object.values(f).every((v) => v !== null) ? perCoin(entry, stop, f) : null;
  const crvBad = !!costs && (Math.abs(target - entry) - costs.openFee - target * pct(f.target)) / costs.loss < MIN_CRV - 1e-6;
  const locks = since === undefined ? journalLocks([...trades], 'uebung', berlinDay(now)) : pastLocks(trades, 'uebung', since), none = { trade: null, needsAccount: false, problem: '', known, twin: null, crvBad, breaks: locks };
  if (perp && currency === 'eur') return { ...none, problem: 'K-Perps gibt es nur in $.' };
  const twin = since === undefined ? undefined : trades.find((t) => t.since === since && (t.coin ?? 'btc') === coin && (t.currency ?? 'eur') === currency && t.side === side && t.entry === entry && t.stop === stop && t.target === target);
  if (twin) return { ...none, twin, problem: 'Dieser Trade steht schon im Journal.' };
  if (!p.account || !(p.account > 0)) return { ...none, needsAccount: true };
  const input = { account: p.account, riskPct: p.riskPct, side, mode, entry, stop, target, fees: f, minVolume: p.minVolume, tick: perp ? info.perpDigits : info.tick, ...(perp ? { lot: info.perpLot } : {}) };
  let check = computeTrade(input);
  // Sehr enger Stop: Mit vollem Risiko bräuchte es mehr als 5x. Dann eine kleinere Position, das Risiko liegt so unter der Vorgabe.
  if (!check.result && p.riskPct && costs) {
    const most = ((MAX_LEVERAGE / 2) * costs.loss * 100) / entry;
    if (mode !== 'spot' && most < p.riskPct) check = computeTrade({ ...input, riskPct: most * (1 - 1e-9) });
  }
  const r = check.result;
  if (!r) return { ...none, problem: check.errors[0] ?? 'Das lässt sich nicht berechnen.' };
  const others = crvBad ? check.errors.slice(0, -1) : check.errors; // die Meldung zum CRV kommt immer zuletzt
  const breaks = [...others, ...locks];
  return {
    ...none, breaks,
    trade: { coin, currency, kind: 'uebung', mode, side, date: berlinDay(since ?? now), ...(since === undefined ? {} : { since }), entry, stop, target, volume: r.volume, leverage: r.leverage, fees: { entry: f.entry!, stop: f.stop!, target: f.target!, open: f.open! }, reason: '', ruleBreak: crvBad || breaks.length > 0, exit: null },
  };
}

export interface Start { trade: Trade | null; net: number; breaks: string[] } // net: Gewinn zu Verlust nach Gebühren mit dem neuen Einstieg
/** Startet eine wartende Übung zum Kurs von jetzt. Der geplante Einstieg wurde nie erreicht, deshalb zählt er nicht. Stop und Ziel bleiben, das Risiko wird nie größer als geplant. trade ist null, wenn der Kurs nicht zwischen Stop und Ziel liegt. */
export function startNow(t: Trade, price: number, trades: readonly Trade[], now: number): Start {
  const target = t.target!, info = COINS[t.coin ?? 'btc'], perp = t.mode === 'futures';
  if ((price - t.stop) * (target - price) <= 0) return { trade: null, net: 0, breaks: [] };
  const fees = { ...t.fees, entry: t.fees.stop }; // sofort heißt Market-Order, wie am Stop
  const { openFee, loss } = perCoin(price, t.stop, fees), net = (Math.abs(target - price) - openFee - target * pct(fees.target)) / loss;
  const breaks = net < MIN_CRV - 1e-6 ? ['1 : 2 nach Gebühren passt dann nicht.'] : [];
  if (perp && Math.abs(perpLiquidation(t.side, price, t.leverage) - price) < 3 * Math.abs(price - t.stop)) breaks.push('Die Liquidation wäre weniger als 3 × so weit weg wie der Stop.');
  breaks.push(...journalLocks(trades.filter((x) => x.exit), 'uebung', berlinDay(now))); // offene Trades zählten schon beim Eintragen
  const step = 10 ** (perp ? info.perpLot : 8), volume = Math.floor(t.volume * Math.min(1, perCoin(t.entry, t.stop, t.fees).loss / loss, t.entry / price) * step + 1e-9) / step;
  if (volume <= 0) return { trade: null, net, breaks };
  return { net, breaks, trade: { ...t, entry: price, volume, fees, ruleBreak: t.ruleBreak || breaks.length > 0, manual: { at: now, planned: t.entry }, watch: { filled: now, until: now, seen: null }, updatedAt: now } };
}
