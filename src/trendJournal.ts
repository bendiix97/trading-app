// Prüft Trendfolge-Übungen im Journal mit den Tageskerzen und trägt Ausstieg und Ergebnis ein. Regeln in trend.ts.
import { positionOf, resultAt, settle, trendWaits, type Trade } from './journal';
import { journal } from './journalStore';
import { get } from './store';
import { fundingOf, nextExit, type TrendCoin } from './trend';

export function settleTrend(now = Date.now()): boolean {
  const { data } = get('trend', now);
  let changed = false;
  if (data) for (const t of journal.trades.filter((x) => x.trend)) { const next = settle(t, data, now); if (next) changed = journal.track(next) || changed; }
  return changed;
}
/** Gibt es Übungen, für die Tageskerzen gebraucht werden? */
export const trendOpen = () => journal.trades.some((t) => trendWaits(t, Date.now()));

/** Stand einer offenen Übung zum letzten Tagesschluss. first: seit dem Einstieg gab es noch keinen. */
export function trendStanding(t: Trade): { last: number; close: number; r: number; missing: number; exit: number; first: boolean } | null {
  const { data } = get('trend');
  if (!data) return null;
  const coin = t.coin as TrendCoin, bars = data.coins[coin], b = bars.at(-1)!;
  if (b.t < t.trend!.t) return null;
  const { cost, missing } = fundingOf(positionOf(t), data.funding[coin], b.t);
  return { last: b.t, close: b.c, r: resultAt(t, b.c, 'market', cost).r, missing, exit: nextExit(t.side, bars), first: b.t === t.trend!.t };
}
