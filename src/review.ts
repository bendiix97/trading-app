// Auswertung fertiger Trades: Verlauf, Aufteilung, Monate, fehlende Sicherung und der Ausschnitt für den Chart. Kein Zugriff auf Anzeige oder Speicher.
import { FRAMES, type Frame } from './chartTools';
import { COINS } from './coins';
import { berlinDay, bornOf, coinOf, keptRules, resultAt, resultOf, stats, tagsOf, type Stats, type Trade } from './journal';

const byEnd = (a: Trade, b: Trade) => a.exit!.date.localeCompare(b.exit!.date) || a.exit!.at - b.exit!.at;
const broke = (t: Trade) => t.ruleBreak || t.exit?.rulesKept === false;

export interface Step { trade: Trade; r: number; sum: number }
/** Summe nach jedem fertigen Trade, ältester zuerst. drop: größter Rückgang vom höchsten Stand, der Start bei 0R zählt mit. */
export function course(trades: Trade[]): { steps: Step[]; drop: number } {
  let sum = 0, top = 0, drop = 0;
  const steps = trades.filter((t) => t.exit).sort(byEnd).map((trade) => {
    const { r } = resultOf(trade)!;
    sum += r;
    top = Math.max(top, sum);
    drop = Math.max(drop, top - sum);
    return { trade, r, sum };
  });
  return { steps, drop };
}

export interface Group { name: string; rows: (Stats & { label: string })[] }
/** Aufteilung nach Coin, Richtung, Regeln, vorher oder nachträglich eingetragen und eigenem Stichwort, das häufigste zuerst. Eine Gruppe steht nur da, wenn es etwas zu vergleichen gibt. */
export function groups(trades: Trade[]): Group[] {
  const done = trades.filter((t) => t.exit), of = (label: string, fits: (t: Trade) => boolean) => ({ label, ...stats(done.filter(fits)) });
  return [
    { name: 'Coin', rows: Object.values(COINS).map((c) => of(c.name, (t) => coinOf(t) === c)) },
    { name: 'Richtung', rows: [of('Long', (t) => t.side === 'long'), of('Short', (t) => t.side === 'short')] },
    { name: 'Regeln', rows: [of('Eingehalten', keptRules), of('Gebrochen', broke)] },
    { name: 'Eingetragen', rows: [of('Vorher', (t) => t.since === undefined), of('Nachträglich', (t) => t.since !== undefined)] },
    { name: 'Stichwort', rows: [...tagsOf(done).map((tag) => of(tag, (t) => t.tag === tag)).sort((a, b) => b.count - a.count), of('Ohne Stichwort', (t) => !t.tag)] },
  ].map((g) => ({ ...g, rows: g.rows.filter((r) => r.count) })).filter((g) => g.rows.length > 1);
}

export interface Month { month: string; trades: Trade[]; sum: number; breaks: number }
/** Fertige Trades nach dem Monat, in dem sie endeten. Neuestes zuerst. */
export function months(trades: Trade[]): Month[] {
  const all = new Map<string, Trade[]>();
  for (const t of trades.filter((x) => x.exit).sort((a, b) => byEnd(b, a) || b.createdAt - a.createdAt)) {
    const key = t.exit!.date.slice(0, 7);
    all.set(key, [...(all.get(key) ?? []), t]);
  }
  return [...all].map(([month, list]) => ({ month, trades: list, sum: stats(list).sum, breaks: list.filter(broke).length }));
}

/** Schlechtester und bester Stand unterwegs in R, als ob der Trade dort geendet hätte, samt Einstieg und Ausstieg. price: Kurs von jetzt, solange der Trade läuft. null: nicht bekannt. */
export function journey(t: Trade, price?: number): { low: number; high: number } | null {
  if (!t.watch?.filled || !t.watch.seen) return null;
  const at = (p: number) => resultAt(t, p, 'market').r, end = resultOf(t)?.r ?? (price === undefined ? [] : at(price));
  const all = [...t.watch.seen, t.entry].map(at).concat(end);
  return { low: Math.min(...all), high: Math.max(...all) };
}
/** Wie viele Verluste vorher schon bei mindestens +1R standen. known: Verluste, bei denen der Weg bekannt ist. */
export function turned(trades: Trade[]): { known: number; count: number } {
  const lost = trades.filter((t) => t.exit && resultOf(t)!.r < 0).flatMap((t) => journey(t) ?? []);
  return { known: lost.length, count: lost.filter((w) => w.high >= 1).length };
}
const NEAR = 0.002;
/** Beendet der Nutzer eine Übung selbst, passt „seen“ nur, wenn sie gerade eben endete: heute und nahe am Kurs von jetzt (live). Trägt er ein früheres Ende nach, stecken Kurse von danach darin. */
export const seenUntil = (t: Trade, date: string, price: number, live: number | null, now: number): Trade['watch'] => {
  const same = t.exit ? !t.exit.auto && date === t.exit.date && price === t.exit.price : date === berlinDay(now) && live !== null && Math.abs(price / live - 1) <= NEAR;
  if (!t.watch || same) return t.watch;
  const { seen: _, ...rest } = t.watch;
  return rest;
};

const MANY = 5, LONG = 14 * 86_400_000;
/** Neue oder geänderte Einträge seit der letzten Sicherung. due: Es sind viele, oder sie warten schon zwei Wochen. */
export function unsaved(entries: readonly { updatedAt: number }[], saved: number | null, now: number): { count: number; due: boolean } {
  const open = entries.filter((e) => e.updatedAt > (saved ?? 0));
  return { count: open.length, due: open.length >= MANY || open.some((e) => now - e.updatedAt > LONG) };
}

/** Von wann bis wann eine Übung lief. Vor dem Einstieg zählt der Eintrag, nachgetragen der Beginn von damals. exact: Die App hat das Ende selbst in den Kerzen gefunden, sonst ist nur der Tag sicher, dann gilt sein Ende. */
export function spanOf(t: Trade): { from: number; to: number | null; exact: boolean } {
  const from = t.watch?.filled ?? bornOf(t), x = t.exit;
  if (!x) return { from, to: null, exact: false };
  const sure = !!x.auto || berlinDay(x.at) === x.date; // am selben Tag beendet: Zeitpunkt des Eintrags
  return { from, to: Math.max(from, sure ? x.at : Date.parse(`${x.date}T22:00:00Z`)), exact: !!x.auto };
}
/** Feinste Zeiteinheit, in der der ganze Trade gut zu sehen ist. Kraken liefert je Zeiteinheit nur die letzten 720 Kerzen. */
export function frameFor(from: number, to: number | null, now: number): Frame {
  const all = Object.keys(FRAMES) as Frame[], fits = (f: Frame) => { const ms = FRAMES[f] * 60_000; return (now - from) / ms < 690 && ((to ?? now) - from) / ms <= 60; };
  return all.find(fits) ?? '1W';
}
/** Preisachse so weiten, dass der Trade samt Schrift hineinpasst. Die Kerzen behalten mindestens ein Viertel der Höhe, dann fehlt vom Trade etwas. height: Höhe des Bildes in Pixeln. */
export function around(low: number, high: number, [bottom, top]: [number, number], height: number): [number, number] {
  const one = (Math.max(high, top) - Math.min(low, bottom)) / height, a = Math.min(low, bottom - 24 * one), b = Math.max(high, top + 40 * one), most = (high - low) * 4;
  const part = b - a > most ? (most - (high - low)) / (b - a - (high - low)) : 1;
  return [low - (low - a) * part, high + (b - high) * part];
}
