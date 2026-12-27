// „Linien von gestern“ im Chart: prüft die Datei von GitHub (scripts/pbd-linien.mjs) und entscheidet, was gezeigt werden darf. Kein Zugriff auf Anzeige oder Netz.
import type { Candle } from './chartTools';
import { DAY, type Form, type Lines } from './pbd';

export const PRODUCT = 'PF_XBTUSD';
const DAY_MS = DAY * 1000, STEP_MS = 900_000;
/** So lange ohne neuen Lauf gilt die automatische Aktualisierung als stehen geblieben. Verspätungen von GitHub liegen weit darunter. */
export const STOPPED_AFTER = 6 * 3_600_000;
/** run: letzter Lauf bei GitHub. checked: Stand der Kraken-Daten. day: Beginn des Tages, aus dem die Linien stammen. bars: nur geschlossene Kerzen. */
export interface LineFile { run: number; checked: number; day: number; missing: number; lines: Lines | null; bars: Candle[] }

export const today = (now: number) => Math.floor(now / DAY_MS) * DAY_MS;
export const yesterday = (now: number) => today(now) - DAY_MS;
const positive = (...n: unknown[]) => n.every((x) => typeof x === 'number' && Number.isFinite(x) && x > 0);
export function isCandle(c: Candle): boolean {
  return positive(c.timestamp, c.open, c.high, c.low, c.close) && Number.isFinite(c.volume) && c.volume >= 0 && c.timestamp % STEP_MS === 0 && c.high >= Math.max(c.open, c.close) && c.low <= Math.min(c.open, c.close);
}

export function parseLines(x: unknown): LineFile {
  const j = x as { run?: unknown; checked?: unknown; day?: unknown; missing?: unknown; lines?: Lines | null; bars?: unknown } | null, fail = () => new Error('Linien: unerwarteter Aufbau');
  if (!j || !positive(j.run, j.checked, j.day) || (j.day as number) % DAY_MS || !Number.isInteger(j.missing) || (j.missing as number) < 0 || !Array.isArray(j.bars)) throw fail();
  const bars = (j.bars as number[][]).map((r): Candle => ({ timestamp: r?.[0]!, open: r?.[1]!, high: r?.[2]!, low: r?.[3]!, close: r?.[4]!, volume: r?.[5]! }));
  if (!bars.every((b, i) => isCandle(b) && (!i || b.timestamp > bars[i - 1]!.timestamp))) throw fail();
  const l = j.lines ?? null;
  if (l && (j.missing || !positive(l.open, l.high, l.low, l.poc, l.vah, l.val) || !['P', 'b', 'D', 'unklar'].includes(l.form) || !(l.low <= l.val + 0.01 && l.val < l.poc && l.poc < l.vah && l.vah <= l.high + 0.01))) throw fail();
  return { run: j.run as number, checked: j.checked as number, day: j.day as number, missing: j.missing as number, lines: l, bars };
}

/** Linien nur, wenn sie wirklich von gestern (Tag ab 0 Uhr UTC) sind. */
export const linesNow = (f: LineFile | null, now: number): Lines | null => (f && f.day === yesterday(now) ? f.lines : null);
/** Seit wann GitHub nicht mehr aktualisiert. null: alles in Ordnung oder unbekannt. */
export const stoppedSince = (f: LineFile | null, now: number): number | null => (f && now - f.run > STOPPED_AFTER ? f.run : null);

/** Kerzen von gestern und heute. Die Datei geht vor. Fehlendes bleibt weg. */
export function merge(file: Candle[], live: Candle[], now: number): Candle[] {
  const all = new Map([...live, ...file].map((c) => [c.timestamp, c]));
  return [...all.values()].filter((c) => c.timestamp >= yesterday(now) && c.timestamp <= now).sort((a, b) => a.timestamp - b.timestamp);
}
export interface Gap { from: number; to: number; count: number; end: boolean } // end: bis jetzt, danach kommt noch keine Kerze
/** Wo Kerzen fehlen: seit gestern 0 Uhr UTC bis zur laufenden Kerze. Die laufende selbst zählt nicht als fehlend. */
export function gaps(bars: Candle[], now: number): Gap[] {
  const out: Gap[] = [], stop = Math.floor(now / STEP_MS) * STEP_MS;
  let next = yesterday(now);
  const add = (to: number, end: boolean) => { if (to > next) out.push({ from: next, to, count: (to - next) / STEP_MS, end }); };
  for (const b of bars) { add(b.timestamp, false); next = b.timestamp + STEP_MS; }
  add(stop, true);
  return out;
}

/** Eine Meldung des Futures-WebSockets. Fremdes oder Unmögliches: null. */
export function readFuture(x: unknown, product = PRODUCT, frame: '15m' | '1d' = '15m'): Candle | null {
  const m = x as { feed?: unknown; product_id?: unknown; candle?: Record<string, unknown> } | null, c = m?.candle;
  if (!m || (m.feed !== `candles_trade_${frame}` && m.feed !== `candles_trade_${frame}_snapshot`) || m.product_id !== product || !c || typeof c !== 'object') return null;
  const n = (k: string) => (typeof c[k] === 'string' && c[k] !== '' ? Number(c[k]) : NaN);
  const out: Candle = { timestamp: typeof c.time === 'number' ? c.time : NaN, open: n('open'), high: n('high'), low: n('low'), close: n('close'), volume: n('volume') };
  return isCandle(out) && (frame === '15m' || out.timestamp % DAY_MS === 0) ? out : null;
}

const NAME = { oben: 'oberen', mitte: 'mittleren', unten: 'unteren' };
/** Begründung der Form in Worten. Dieselben Drittel wie formOf in pbd.ts. */
export function reason({ open, high, low, poc, form }: Lines): string {
  const third = (p: number) => { const x = (p - low) / (high - low); return x > 2 / 3 ? 'oben' : x < 1 / 3 ? 'unten' : 'mitte'; };
  const p = `Der POC liegt im ${NAME[third(poc)]} Drittel der Tagesspanne`, o = `der Tag begann im ${NAME[third(open)]} Drittel`;
  return form === 'D' ? `${p}.` : form === 'unklar' ? `${p}, ${o}. Das passt zu keiner Form.` : `${p}, ${o}.`;
}
export const formName = (f: Form) => (f === 'unklar' ? 'Form unklar' : `Form ${f}`);
