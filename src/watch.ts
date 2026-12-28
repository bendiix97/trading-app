// Prüft offene Übungs-Trades mit Kraken-Kerzen und trägt das Ergebnis ein. Holt beim Öffnen nach, was inzwischen passiert ist.
import { pairOf } from './coins';
import { follow, seenBetween, startOf, stitch, type Piece } from './follow';
import { berlinDay, type Trade } from './journal';
import { journal } from './journalStore';
import { fetchPatiently, parsers } from './sources';

export interface Look { state: 'loading' | 'ok' | 'unclear' | 'failed'; price: number | null; time: number | null } // time: letzte geglückte Prüfung
const EVERY = 60_000, RETRY = 20_000, SOON = 10_000;
const STEPS = [1, 5, 15, 60, 240, 1440]; // Kraken liefert je Stufe die letzten 720 Kerzen
const looks = new Map<string, Look>();
const tried = new Map<string, number>();
const soon = new Set<string>();
/** Der Live-Kurs war an Einstieg, Stop oder Ziel: nicht die volle Minute warten. */
export const checkSoon = (id: string) => void soon.add(id);
let busy = false;
export const lookAt = (id: string): Look => looks.get(id) ?? { state: 'loading', price: null, time: null };

async function load(t: Trade, from = startOf(t)): Promise<Piece[]> {
  const coin = t.coin ?? 'btc', currency = t.currency ?? 'eur', pieces: Piece[] = [];
  for (const minutes of STEPS) {
    const bars = parsers.bars(coin, currency)(await fetchPatiently(`https://api.kraken.com/0/public/OHLC?pair=${pairOf(coin, currency).query}&interval=${minutes}`));
    if (!bars.length) throw new Error('Keine Kerzen');
    pieces.push({ minutes, bars });
    if (bars[0]!.t * 1000 <= from) break;
  }
  return pieces;
}

async function check(id: string, skip: () => string | null): Promise<boolean> {
  const asked = journal.trades.find((t) => t.id === id)!;
  const last = lookAt(id);
  try {
    const pieces = await load(asked);
    const t = journal.trades.find((x) => x.id === id);
    if (!t || t.exit || skip() === id) return false; // inzwischen gelöscht, beendet oder gerade in Bearbeitung
    const { watch, hit, unclear } = follow(t, stitch(pieces));
    looks.set(id, { state: unclear ? 'unclear' : 'ok', price: pieces[0]!.bars.at(-1)!.c, time: Date.now() });
    if (unclear) return false;
    const next: Trade = { ...t, watch };
    if (hit) {
      next.exit = {
        price: hit.how === 'stop' ? t.stop : t.target!, order: hit.how === 'stop' ? 'market' : 'limit', date: berlinDay(hit.at), at: hit.at,
        rulesKept: t.ruleBreak ? false : null, feeling: '', auto: { minutes: hit.minutes, both: hit.both },
      };
    }
    const changed = !!hit || watch.filled !== (t.watch?.filled ?? null);
    if (changed) next.updatedAt = Date.now();
    return journal.track(next) && changed;
  } catch (e) {
    console.warn('Übung', e);
    looks.set(id, { ...last, state: 'failed' });
    return false;
  }
}

/** skip: Trade, der gerade bearbeitet wird. done erfährt, ob sich ein Trade geändert hat. */
export async function watchTrades(skip: () => string | null, done: (changed: boolean) => void): Promise<void> {
  if (busy) return;
  const now = Date.now();
  const due = journal.trades.filter((t) => t.kind === 'uebung' && !t.trend && !t.exit && t.id !== skip()
    && now - (tried.get(t.id) ?? 0) >= (lookAt(t.id).state === 'failed' ? RETRY : soon.has(t.id) ? SOON : EVERY)).map((t) => t.id);
  if (!due.length) return;
  busy = true;
  let changed = false;
  try {
    for (const id of due) {
      tried.set(id, now);
      soon.delete(id);
      if (journal.trades.some((t) => t.id === id && !t.exit)) changed = (await check(id, skip)) || changed;
    }
  } finally { busy = false; }
  done(changed);
}

const given = new Set<string>(); // hier hat es nicht geklappt, bis zum nächsten Start der App nicht noch einmal versuchen
/** Holt für fertige Übungen von früher nach, wie weit der Kurs unterwegs ging. Nur, wenn die App das Ende selbst gefunden hat: Sonst ist die Uhrzeit nicht sicher. */
export async function catchUp(done: (changed: boolean) => void): Promise<void> {
  const open = (t: Trade) => t.kind === 'uebung' && !!t.exit?.auto && !!t.watch?.filled && t.watch.seen === undefined && !given.has(t.id);
  const first = busy ? undefined : journal.trades.find(open);
  if (!first) return;
  busy = true;
  const pair = (t: Trade) => pairOf(t.coin ?? 'btc', t.currency ?? 'eur').label, same = journal.trades.filter((t) => open(t) && pair(t) === pair(first));
  let changed = false;
  try {
    const steps = stitch(await load(first, Math.min(...same.map((t) => t.watch!.filled!))));
    for (const { id } of same) {
      const t = journal.trades.find((x) => x.id === id);
      if (!t || !open(t)) continue;
      const seen = seenBetween(steps, t.watch!.filled!, t.exit!.at);
      if (seen === undefined || !journal.track({ ...t, watch: { ...t.watch!, seen } })) given.add(id); else changed = true;
    }
  } catch (e) {
    console.warn('Übung', e);
    same.forEach((t) => given.add(t.id));
  } finally { busy = false; }
  done(changed);
}
