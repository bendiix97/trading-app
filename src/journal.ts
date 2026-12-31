// Journal-Regeln: Ergebnis in R, Statistik, Prüfung und Zusammenführen. Kein Zugriff auf Anzeige oder Speicher.
import { COINS, type Coin, type Currency } from './coins';
import { pct, perCoin, type Mode, type Side } from './calc';
import { isRetest, type Retest } from './retest';
import { DAY, follow, fundingOf, type Position, type Trend, type TrendCoin } from './trend';

export type Kind = 'uebung' | 'echt';
export interface Exit { price: number; order: 'limit' | 'market'; date: string; at: number; rulesKept: boolean | null; feeling: string; auto?: { minutes: number; both: boolean }; trend?: { how: 'stop' | 'trail'; funding: number; missing: number } } // rulesKept null: noch nicht beantwortet · auto: von der App in Kerzen dieser Länge gefunden · trend: Ende eines Trendfolge-Trades, Funding in Dollar je Coin (positiv: gezahlt), fehlende Stunden
export interface Watch { filled: number | null; until: number; seen?: [number, number] | null } // Übung: Einstieg erreicht um, geprüft bis · seen: tiefster und höchster Kurs in den Kerzen zwischen Einstieg und Ausstieg. null: noch keine ganze Kerze, fehlt: nicht von Anfang an beobachtet
export interface Trade {
  coin?: Coin; currency?: Currency; // fehlen bei älteren Trades: Bitcoin in Euro
  id: string; kind: Kind; mode: Mode; side: Side; date: string; createdAt: number; updatedAt: number;
  entry: number; stop: number; target: number | null; volume: number; leverage: number; // Ziel null nur bei der Trendfolge
  fees: { entry: number; stop: number; target: number; open: number };
  reason: string; ruleBreak: boolean; // schon beim Eintragen gesperrt
  exit: Exit | null;
  watch?: Watch;
  manual?: { at: number; planned: number }; // Übung selbst gestartet: Zeitpunkt und geplanter Einstieg
  since?: number; // Übung nachgetragen: Beginn des Trades, vor dem Eintragen
  tag?: string; // eigenes Stichwort des Nutzers, danach teilt die Statistik auf
  trend?: { t: number }; // Übung Trendfolge: Beginn der Einstiegskerze (Sekunden)
}

const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' });
/** Kalendertag in deutscher Zeit, z. B. 2026-12-26. */
export const berlinDay = (t: number) => dayFormat.format(t);

/** Ab hier zählt der Trade: Eintragen oder, wenn nachgetragen, der Beginn von damals. */
export const bornOf = (t: Trade) => t.since ?? t.createdAt;

/** funding: Dollar je Coin, positiv heißt gezahlt */
export function resultAt(t: Trade, price: number, order: Exit['order'], funding = 0): { r: number; eur: number } {
  const { openFee, loss } = perCoin(t.entry, t.stop, t.fees);
  const move = t.side === 'long' ? price - t.entry : t.entry - price;
  const perOne = move - openFee - price * pct(order === 'limit' ? t.fees.target : t.fees.stop) - funding;
  return { r: perOne / loss, eur: perOne * t.volume };
}
export const coinOf = (t: Trade) => COINS[t.coin ?? 'btc'];
export const resultOf = (t: Trade) => (t.exit ? resultAt(t, t.exit.price, t.exit.order, t.exit.trend?.funding) : null);
export const keptRules = (t: Trade) => !t.ruleBreak && t.exit?.rulesKept === true;

export interface Stats {
  count: number; wins: number; hitRate: number | null; sum: number; expectancy: number | null; losingStreak: number;
}
export function stats(trades: Trade[]): Stats {
  const done = trades.filter((t) => t.exit)
    .sort((a, b) => a.exit!.date.localeCompare(b.exit!.date) || a.exit!.at - b.exit!.at);
  let wins = 0, sum = 0, streak = 0, losingStreak = 0;
  for (const t of done) {
    const { r } = resultOf(t)!;
    sum += r;
    if (r > 0) wins++;
    streak = r < 0 ? streak + 1 : 0;
    losingStreak = Math.max(losingStreak, streak);
  }
  const count = done.length;
  return { count, wins, sum, losingStreak, hitRate: count ? wins / count : null, expectancy: count ? sum / count : null };
}

export function monthGoal(trades: Trade[], goal: number, today: string): { sum: number; breaks: number; reached: boolean } {
  const month = trades.filter((t) => t.exit?.date.slice(0, 7) === today.slice(0, 7));
  const { sum } = stats(month);
  const breaks = month.filter((t) => t.ruleBreak || t.exit!.rulesKept === false).length;
  return { sum, breaks, reached: sum >= goal - 1e-9 && breaks === 0 };
}

/** Regeln, die das Journal selbst kennt: ein Trade gleichzeitig, Schluss nach 2 Verlusten am Tag. Die Trendfolge-Übung zählt nicht mit, sie hat eigene Regeln. */
export function journalLocks(trades: Trade[], kind: Kind, today: string): string[] {
  const mine = trades.filter((t) => t.kind === kind && !t.trend);
  const locks: string[] = [];
  if (mine.some((t) => !t.exit)) locks.push('Im Journal ist noch ein Trade offen. Schließ ihn erst ab.');
  if (mine.filter((t) => t.exit?.date === today && resultOf(t)!.r < 0).length >= 2) locks.push('Du hast heute schon 2 Verluste. Für heute ist Schluss.');
  return locks;
}

/** Dieselben Regeln für einen nachgetragenen Trade, zum Zeitpunkt von damals. Hat der Nutzer ein Ende erst später eingetragen, ist nur der Tag bekannt, dann zählt es nicht. */
export function pastLocks(trades: readonly Trade[], kind: Kind, at: number): string[] {
  const day = berlinDay(at), mine = trades.filter((t) => t.kind === kind && !t.trend && bornOf(t) <= at), locks: string[] = [];
  const sameDay = mine.filter((t) => t.exit?.date === day && (t.exit.auto || berlinDay(t.exit.at) === day));
  if (mine.some((t) => !t.exit || t.exit.date > day) || sameDay.some((t) => t.exit!.at > at)) locks.push('Zu der Zeit war im Journal schon ein Trade offen.');
  if (sameDay.filter((t) => t.exit!.at <= at && resultOf(t)!.r < 0).length >= 2) locks.push('An dem Tag gab es davor schon 2 Verluste.');
  return locks;
}

/** Trendfolge-Übung: ein Trade gleichzeitig pro Coin, jeder Einstieg nur einmal. */
export const trendLock = (trades: Trade[], coin: Coin, entry: number): string | null => {
  const mine = trades.filter((t) => t.trend && t.coin === coin);
  return mine.some((t) => t.trend!.t === entry) ? 'Dieser Einstieg steht schon im Journal.' : mine.some((t) => !t.exit) ? `Für ${COINS[coin].name} läuft schon eine Trendfolge-Übung.` : null;
};

const LATE_FUNDING = 7 * DAY; // so lange wird fehlendes Funding nach dem Ausstieg noch nachgetragen
export const positionOf = (t: Trade): Position => ({ side: t.side, t: t.trend!.t, entry: t.entry, stop: t.stop });

/** Trendfolge-Übung offen, oder nach dem Ausstieg fehlt noch Funding */
export const trendWaits = (t: Trade, now: number) => !!t.trend && (!t.exit || (t.exit.trend!.missing > 0 && now - t.exit.at < LATE_FUNDING * 1000));
/** Der Trade nach der Prüfung oder null, wenn sich nichts geändert hat. */
export function settle(t: Trade, data: Trend, now: number): Trade | null {
  const coin = t.coin as TrendCoin, p = positionOf(t);
  if (!trendWaits(t, now)) return null;
  const end = follow(p, data.coins[coin]);
  if (!end) return null;
  const { cost, missing } = fundingOf(p, data.funding[coin], end.out);
  if (t.exit && missing >= t.exit.trend!.missing) return null;
  const at = (end.how === 'stop' ? end.out : end.out + DAY) * 1000; // Stop: nur der Tag ist bekannt
  return { ...t, updatedAt: now, exit: { price: end.price, order: 'market', date: berlinDay(at), at, rulesKept: true, feeling: '', trend: { how: end.how, funding: cost, missing } } };
}

const isNum = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isPrice = (v: unknown) => isNum(v, 1e-9, 1e12);
export const TAG_MAX = 30;
/** Stichwort aufgeräumt: ohne überflüssige Leerzeichen, in der Schreibweise, die es schon gibt. Leer: keines. */
export function cleanTag(text: string, known: string[]): string | undefined {
  const tag = text.replace(/\s+/g, ' ').trim().slice(0, TAG_MAX).trim(), low = tag.toLocaleLowerCase('de');
  return known.find((k) => k.toLocaleLowerCase('de') === low) ?? (tag || undefined);
}
/** Alle vergebenen Stichwörter, zuletzt eingetragene Trades zuerst. */
export const tagsOf = (trades: readonly Trade[]): string[] => [...new Set([...trades].sort((a, b) => b.createdAt - a.createdAt).flatMap((t) => t.tag ?? []))];
const isText = (v: unknown) => typeof v === 'string' && v.length <= 1000;
export const isDay = (v: unknown): v is string =>
  typeof v === 'string' && /^20\d\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

function validExit(x: any, date: string, trend: boolean): boolean {
  return x === null || (!!x && isPrice(x.price) && ['limit', 'market'].includes(x.order) && isDay(x.date) && x.date >= date && isNum(x.at, 1, 1e14)
    && (x.rulesKept === null || typeof x.rulesKept === 'boolean') && isText(x.feeling)
    && (x.auto === undefined || (!!x.auto && isNum(x.auto.minutes, 1, 1440) && typeof x.auto.both === 'boolean'))
    && (trend ? !!x.trend && ['stop', 'trail'].includes(x.trend.how) && isNum(x.trend.funding, -1e9, 1e9) && isNum(x.trend.missing, 0, 1e6) : x.trend === undefined));
}
const validTrend = (t: any) => !!t.trend && isNum(t.trend.t, 1e9, 1e11) && t.trend.t % 86400 === 0 && ['btc', 'eth'].includes(t.coin) && t.kind === 'uebung' && t.mode === 'futures' && t.currency === 'usd';
export function isTrade(t: any): t is Trade {
  return !!t && typeof t === 'object' && typeof t.id === 'string' && /^[\w-]{8,64}$/.test(t.id)
    && (t.coin === undefined || (typeof t.coin === 'string' && Object.hasOwn(COINS, t.coin))) && [undefined, 'eur', 'usd'].includes(t.currency) && ['uebung', 'echt'].includes(t.kind) && ['spot', 'margin', 'futures'].includes(t.mode) && ['long', 'short'].includes(t.side)
    && !(t.mode === 'spot' && t.side === 'short') && isDay(t.date) && isNum(t.createdAt, 1, 1e14) && isNum(t.updatedAt, 1, 1e14)
    && [t.entry, t.stop, t.volume].every(isPrice) && (t.trend === undefined ? isPrice(t.target) : t.target === null && validTrend(t)) && isNum(t.leverage, 1, 5)
    && (t.side === 'long' ? t.stop < t.entry && (t.trend || t.target > t.entry) : t.stop > t.entry && (t.trend || t.target < t.entry))
    && !!t.fees && ['entry', 'stop', 'target', 'open'].every((k) => isNum(t.fees[k], 0, 5))
    && isText(t.reason) && typeof t.ruleBreak === 'boolean' && validExit(t.exit, t.date, t.trend !== undefined)
    && (t.tag === undefined || (typeof t.tag === 'string' && t.tag.length <= TAG_MAX && t.tag !== '' && t.tag === t.tag.trim()))
    && (t.since === undefined || (isNum(t.since, 1, t.createdAt) && t.kind === 'uebung' && t.trend === undefined))
    && (t.manual === undefined || (!!t.manual && isNum(t.manual.at, 1, 1e14) && isPrice(t.manual.planned) && t.kind === 'uebung' && !!t.watch))
    && (t.watch === undefined || (!!t.watch && isNum(t.watch.until, 1, 1e14) && (t.watch.filled === null || isNum(t.watch.filled, 1, 1e14))
      && (t.watch.seen == null || (Array.isArray(t.watch.seen) && t.watch.seen.length === 2 && t.watch.seen.every(isPrice) && t.watch.seen[0] <= t.watch.seen[1]))));
}

export interface JournalFile { app: 'trade-check'; version: 1; goal: number; trades: Trade[]; tests?: Retest[] } // tests: Retest-Tests, fehlen in älteren Sicherungen
export const toFile = (goal: number, trades: Trade[], tests: Retest[] = []): string =>
  JSON.stringify({ app: 'trade-check', version: 1, goal, trades, ...(tests.length ? { tests } : {}) } satisfies JournalFile, null, 1);
/** Liest eine Sicherung. Passt etwas nicht, wird die ganze Datei abgelehnt. */
export function fromFile(text: string): JournalFile {
  let j: any;
  try { j = JSON.parse(text); } catch { throw new Error('Das ist keine Sicherung aus dieser App.'); }
  if (j?.app !== 'trade-check' || !Array.isArray(j.trades)) throw new Error('Das ist keine Sicherung aus dieser App.');
  if (j.version !== 1) throw new Error('Die Sicherung stammt aus einer neueren Version der App.');
  const bad = j.trades.findIndex((t: unknown) => !isTrade(t));
  if (bad >= 0) throw new Error(`Trade ${bad + 1} in der Datei ist beschädigt. Es wurde nichts geladen.`);
  if (new Set(j.trades.map((t: Trade) => t.id)).size !== j.trades.length) throw new Error('Die Datei enthält doppelte Trades. Es wurde nichts geladen.');
  const tests: unknown = j.tests ?? [];
  if (!Array.isArray(tests) || !tests.every(isRetest) || new Set(tests.map((t) => t.id)).size !== tests.length) throw new Error('Die Retest-Tests in der Datei sind beschädigt. Es wurde nichts geladen.');
  return { app: 'trade-check', version: 1, goal: isNum(j.goal, 0.1, 100) ? j.goal : 6, trades: j.trades, ...(tests.length ? { tests } : {}) };
}

/** Ergänzt fehlende Trades und übernimmt neuere Fassungen. Löscht nie etwas. */
export function merge<T extends { id: string; updatedAt: number }>(own: T[], other: T[]): { trades: T[]; added: number; updated: number } {
  const map = new Map(own.map((t) => [t.id, t]));
  let added = 0, updated = 0;
  for (const t of other) {
    const mine = map.get(t.id);
    if (!mine) added++; else if (t.updatedAt > mine.updatedAt) updated++; else continue;
    map.set(t.id, t);
  }
  return { trades: [...map.values()], added, updated };
}
