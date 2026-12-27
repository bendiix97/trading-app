// Retest-Tests im Journal: Wie tief geht der Kurs nach dem Einstieg zurück, gemessen am VAH (Long) oder VAL (Short)? Kein Zugriff auf Anzeige, Speicher oder Netz.
import type { Side } from './calc';
import { sidesOk, type Candle } from './chartTools';
import { isCandle, today } from './linien';
import type { Form, Lines } from './pbd';

const Q = 900_000, DAY_MS = 86_400_000;
export interface Point { price: number; at: number } // at: Beginn der Kerze
export interface Result {
  until: number; missing: number; done: boolean; // gemessen bis, fehlende Kerzen davor, Messung zu Ende
  filled: number | null; deep: Point | null; // Einstieg erreicht in dieser Kerze; äußerster Kurs danach gegen den Trade
  hit: { how: 'stop' | 'target' | 'both'; at: number } | null; later: number | null; // later: Ziel nach dem Stop doch noch erreicht
  unsure: boolean; // schon die Einstiegskerze berührte Stop oder Ziel, Reihenfolge unbekannt
}
export interface Retest {
  id: string; side: Side; createdAt: number; updatedAt: number;
  at: number; late: boolean; // Beginn der markierten Kerze; late: Sie war beim Eintragen schon geschlossen
  entry: number; stop: number; target: number; vah: number; poc: number; val: number; form: Form;
  note: string; result: Result | null;
}
export const refOf = (t: Retest) => (t.side === 'long' ? t.vah : t.val);
/** So weit ging der Kurs über die Linie zurück. Unter 0: Er blieb davor, die Linie wurde nicht berührt. */
export const depth = (t: Retest): number | null => (t.result?.deep ? (t.side === 'long' ? refOf(t) - t.result.deep.price : t.result.deep.price - refOf(t)) : null);
export const dayEnd = (t: Retest) => today(t.at) + DAY_MS;

/** Neuer Test oder der Grund, warum es nicht geht. */
export function create(x: { side: Side; time: number; entry: number; stop: number; target: number }, lines: Lines | null, all: readonly Retest[], now: number, id: string): Retest | string {
  if (!lines) return 'Ohne aktuelle Linien geht das nicht.';
  if (!sidesOk(x.side, x.entry, x.stop, x.target)) return 'Einstieg, Stop und Ziel passen nicht zusammen.';
  const current = Math.floor(now / Q) * Q, at = Math.min(current, Math.floor(x.time / Q) * Q);
  if (!(at >= today(now))) return 'Das geht nur mit Kerzen von heute (ab 0 Uhr UTC), weil die Linien nur für heute gelten.';
  if (all.some((t) => t.side === x.side && today(t.at) === today(at) && t.entry === x.entry && t.stop === x.stop && t.target === x.target && (t.at === at || x.time > now))) return 'Dieser Test steht schon im Journal.';
  return { id, side: x.side, createdAt: now, updatedAt: now, at, late: at < current, entry: x.entry, stop: x.stop, target: x.target, vah: lines.vah, poc: lines.poc, val: lines.val, form: lines.form, note: '', result: null };
}

/** Misst ab der markierten Kerze bis zum Ziel, längstens bis 24 Uhr UTC. bars: nur geschlossene Kerzen, checked: Stand der Daten. null: Diese Kerzen gibt es nicht mehr. */
export function measure(t: Retest, bars: Candle[], checked: number): Result | null {
  if (!bars.length || bars[0]!.timestamp > t.at) return null;
  const end = dayEnd(t), list = bars.filter((b) => b.timestamp >= t.at && b.timestamp < end), long = t.side === 'long';
  const r: Result = { until: checked >= end + Q ? end : list.length ? list.at(-1)!.timestamp + Q : t.at, missing: 0, done: false, filled: null, deep: null, hit: null, later: null, unsure: false };
  r.done = r.until === end;
  let seen = 0, before: Candle | null = null;
  for (const b of list) {
    seen++;
    const at = b.timestamp, stop = long ? b.low <= t.stop : b.high >= t.stop, target = long ? b.high >= t.target : b.low <= t.target;
    if (r.filled === null) {
      const near = before && before.timestamp + Q === at ? before.close : b.open; // Sprung zwischen zwei Kerzen zählt mit
      before = b;
      if (Math.min(b.low, near) <= t.entry && t.entry <= Math.max(b.high, near)) { r.filled = at; r.unsure = stop || target; }
      continue; // Die Einstiegskerze zählt nicht: Reihenfolge darin unbekannt
    }
    const price = long ? b.low : b.high;
    if (!r.deep || (long ? price < r.deep.price : price > r.deep.price)) r.deep = { price, at };
    if (!r.hit && (stop || target)) r.hit = { how: stop && target ? 'both' : stop ? 'stop' : 'target', at };
    else if (r.hit && target) r.later = at;
    if (target) { r.until = at + Q; r.done = true; break; }
  }
  r.missing = (r.until - t.at) / Q - seen;
  return r;
}
/** Muss noch einmal gemessen werden? Fehlende Kerzen können nachkommen. */
export const waits = (t: Retest) => !t.result?.done || t.result.missing > 0;

export interface Summary { side: Side; count: number; late: number; untouched: number; median: number; most: number; skipped: number }
/** Nur fertige, vollständige Tests mit erreichtem Einstieg. */
export function summary(all: readonly Retest[], side: Side): Summary | null {
  const mine = all.filter((t) => t.side === side && t.result?.done && t.result.filled !== null), good = mine.filter((t) => !waits(t) && depth(t) !== null);
  if (!good.length) return null;
  const d = good.map((t) => depth(t)!).sort((a, b) => a - b), n = d.length, m = n >> 1;
  return { side, count: n, late: good.filter((t) => t.late).length, untouched: d.filter((x) => x < 0).length, median: n % 2 ? d[m]! : (d[m - 1]! + d[m]!) / 2, most: d[n - 1]!, skipped: mine.length - n };
}

const num = (v: unknown, min = 1e-9, max = 1e14): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const time = (v: unknown) => num(v, 1e12) && v % Q === 0, maybe = (v: unknown, ok: (v: unknown) => boolean) => v === null || ok(v);
function isResult(r: any): r is Result {
  return !!r && typeof r === 'object' && time(r.until) && Number.isInteger(r.missing) && r.missing >= 0 && typeof r.done === 'boolean' && typeof r.unsure === 'boolean'
    && maybe(r.filled, time) && maybe(r.later, time) && maybe(r.deep, (d: any) => num(d?.price) && time(d.at)) && maybe(r.hit, (h: any) => ['stop', 'target', 'both'].includes(h?.how) && time(h.at));
}
export function isRetest(t: any): t is Retest {
  return !!t && typeof t === 'object' && typeof t.id === 'string' && /^[\w-]{8,64}$/.test(t.id) && ['long', 'short'].includes(t.side) && num(t.createdAt, 1) && num(t.updatedAt, 1)
    && time(t.at) && typeof t.late === 'boolean' && [t.entry, t.stop, t.target, t.vah, t.poc, t.val].every((v) => num(v)) && sidesOk(t.side, t.entry, t.stop, t.target) && t.val < t.poc && t.poc < t.vah
    && ['P', 'b', 'D', 'unklar'].includes(t.form) && typeof t.note === 'string' && t.note.length <= 300 && maybe(t.result, isResult);
}

/** Die Datei mit den Kerzen der letzten 14 Tage (scripts/pbd-linien.mjs). */
export function parseBars(x: unknown): { checked: number; bars: Candle[] } {
  const j = x as { checked?: unknown; bars?: unknown } | null;
  if (!j || !num(j.checked, 1e12) || !Array.isArray(j.bars)) throw new Error('Kerzen: unerwarteter Aufbau');
  const bars = (j.bars as number[][]).map((r): Candle => ({ timestamp: r?.[0]!, open: r?.[1]!, high: r?.[2]!, low: r?.[3]!, close: r?.[4]!, volume: 0 }));
  if (!bars.every((b, i) => isCandle(b) && (!i || b.timestamp > bars[i - 1]!.timestamp))) throw new Error('Kerzen: unerwarteter Aufbau');
  return { checked: j.checked, bars };
}
