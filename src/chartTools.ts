// Reine Rechen- und Prüfregeln für den Chart. Kein Zugriff auf Anzeige oder Netz.
import { MIN_CRV, pct, perCoin, type Fees, type Side } from './calc';
import { readPlace, type Place } from './chartBar';
import { COINS, type Coin } from './coins';
import { ema, type Bar } from './signals';
import { dec } from './format';

export type Candle = { timestamp: number; open: number; high: number; low: number; close: number; volume: number; vwap?: number }; // Beginn in Millisekunden, vwap: Durchschnittspreis, falls bekannt
export const toCandle = (b: Bar): Candle => ({ timestamp: b.t * 1000, open: b.o, high: b.h, low: b.l, close: b.c, volume: b.v, ...(b.a === undefined ? {} : { vwap: b.a }) });

export const FRAMES = { '1m': 1, '5m': 5, '15m': 15, '1h': 60, '4h': 240, '1T': 1440, '1W': 10080 } as const; // Minuten
export type Frame = keyof typeof FRAMES;
/** Knöpfe „1 Tag“ und „2 Tage“: So viel Zeit füllt den Chart, bis zum neuesten Kurs. „Vortag“: nur der Tag davor. */
export type Days = 1 | 2 | 'vortag';
export const DENSE = 0.5; // Kerzenabstand, bis zu dem man noch etwas erkennt, wie bei TradingView
const GAP = 12, WIDEST = 50; // frei neben der letzten Kerze · breiteste Kerze, die der Baukasten zulässt
const barsIn = (frame: Frame, days: Days) => ((days === 2 ? 2 : 1) * 1440) / FRAMES[frame];
export function daysView(frame: Frame, days: Days, width: number): { bar: number; gap: number } {
  const n = barsIn(frame, days), bar = Math.min(WIDEST, (width - GAP) / n);
  return { bar, gap: width - n * bar };
}
/** Die Zeiteinheit bleibt, wenn der Zeitraum damit geht. 1m reicht bei Kraken nur 12 Stunden zurück, unter 12 Kerzen sieht man nichts mehr. */
export function daysFrame(frame: Frame, days: Days, width: number): Frame {
  const fits = (f: Frame) => barsIn(f, days) >= 12 && barsIn(f, days) <= 700 && daysView(f, days, width).bar >= DENSE;
  return fits(frame) ? frame : FRAMES[frame] > 60 ? '1h' : fits('5m') ? '5m' : '15m';
}
const german24 = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', dateStyle: 'short', timeStyle: 'medium' });
/** 0 Uhr deutscher Zeit an dem Tag, zu dem t gehört, auch rund um die Zeitumstellung. */
export function midnight(t: number): number {
  const ahead = (x: number) => Date.parse(`${german24.format(x).replace(' ', 'T')}Z`) - Math.floor(x / 1000) * 1000, day = Math.floor((t + ahead(t)) / 86_400_000) * 86_400_000;
  return day - ahead(day - ahead(t));
}
/** Der Vortag von 0 bis 24 Uhr deutscher Zeit, wie die Zeitachse. Ergebnis: Platz der ersten und der letzten Kerze. */
export function dayBefore(list: { timestamp: number }[], now: number): [number, number] | null {
  const end = midnight(now), start = midnight(end - 1), from = list.findIndex((c) => c.timestamp >= start), next = list.findIndex((c) => c.timestamp >= end), to = (next < 0 ? list.length : next) - 1;
  return from >= 0 && to >= from && list[0]!.timestamp <= start ? [from, to] : null;
}
export const AVERAGES = [9, 20, 50, 100, 200];
export const INDICATORS = {
  VP: { name: 'Volumen-Profil', params: [], below: false },
  BOLL: { name: 'Bollinger-Bänder', params: [20, 2], below: false },
  VOL: { name: 'Volumen', params: [20], below: true },
  RSI: { name: 'RSI', params: [14], below: true },
  MACD: { name: 'MACD', params: [12, 26, 9], below: true },
  STOCH: { name: 'Stochastik', params: [14, 3, 3], below: true },
  ATR: { name: 'ATR', params: [14], below: true },
  DMI: { name: 'ADX und DMI', params: [14, 14], below: true },
  CCI: { name: 'CCI', params: [20], below: true },
  OBV: { name: 'OBV', params: [30], below: true },
  WR: { name: 'Williams %R', params: [14], below: true },
} as const;
export type IndicatorId = keyof typeof INDICATORS;
export const MAX_BELOW = 3;
/** Höhe eines Felds unter den Kerzen. Zusammen nie die halbe Höhe, quer höchstens ein Fünftel je Feld. */
export const paneHeight = (width: number, height: number, count: number) => Math.round(Math.min(90, (height * 0.45) / count, width > height * 1.2 ? height * 0.2 : Infinity));
/** points: wie oft man tippt, 0 heißt mit dem Finger ziehen, Infinity so oft man will. */
export const TOOLS = {
  long: { name: 'Long', points: 1 }, short: { name: 'Short', points: 1 },
  segment: { name: 'Trendlinie', points: 2 }, rayLine: { name: 'Strahl', points: 2 }, straightLine: { name: 'Gerade', points: 2 },
  horizontalStraightLine: { name: 'Waagerechte Linie', points: 1 }, horizontalRayLine: { name: 'Waagerechter Strahl', points: 1 },
  verticalStraightLine: { name: 'Senkrechte Linie', points: 1 }, parallelStraightLine: { name: 'Kanal', points: 3 },
  arrow: { name: 'Pfeil', points: 2 }, path: { name: 'Pfad', points: Infinity },
  fib: { name: 'Fibonacci', points: 2 }, fibExtension: { name: 'Fib-Erweiterung', points: 3 }, measure: { name: 'Messen', points: 2 },
  box: { name: 'Rechteck', points: 2 }, circle: { name: 'Kreis', points: 2 }, brush: { name: 'Stift', points: 0 }, note: { name: 'Text', points: 1 },
} as const;
export type Tool = keyof typeof TOOLS;
export const MAX_PATH = 30;
/** So stehen die Werkzeuge im Blatt. */
export const GROUPS: { name: string; tools: Tool[] }[] = [
  { name: 'Long und Short', tools: ['long', 'short'] },
  { name: 'Fibonacci und Messen', tools: ['fib', 'fibExtension', 'measure'] },
  { name: 'Linien', tools: ['segment', 'rayLine', 'straightLine', 'horizontalStraightLine', 'horizontalRayLine', 'verticalStraightLine', 'parallelStraightLine'] },
  { name: 'Pfeile, Formen und Text', tools: ['arrow', 'path', 'box', 'circle', 'brush', 'note'] },
];
/** Magnet: Eröffnung, Hoch, Tief oder Schluss der Kerze, wenn einer davon höchstens so nah ist wie reach. y rechnet Preis in Bildpunkte um. */
export function magnet(at: number, c: Pick<Candle, 'open' | 'high' | 'low' | 'close'> | undefined, y: (price: number) => number, reach = 8): number | null {
  if (!c) return null;
  const near = [c.high, c.low, c.close, c.open].map((v) => ({ v, d: Math.abs(y(v) - at) })).sort((a, b) => a.d - b.d)[0]!;
  return near.d <= reach ? near.v : null;
}
const SIDE = 2; // so viele Kerzen links und rechts dürfen nicht höher oder tiefer sein
/** Magnet beim Zielen: erst die Kerze unter dem Kreuz, dazu Hochs und Tiefs in der Nähe. Die ziehen von weiter weg, bis reach Bildpunkte. x und y rechnen in Bildpunkte um. */
export function pull(at: { x: number; y: number }, index: number, bars: readonly Pick<Candle, 'open' | 'high' | 'low' | 'close'>[], x: (index: number) => number, y: (price: number) => number, reach: number): { index: number; price: number } | null {
  const own = magnet(at.y, bars[index], y), wide = Math.ceil(reach / Math.max(1, Math.abs(x(1) - x(0))));
  let best = own === null ? null : { index, price: own }, score = own === null ? 1 : Math.abs(y(own) - at.y) / 8;
  const offer = (i: number, price: number) => { const s = Math.hypot(x(i) - at.x, y(price) - at.y) / reach; if (s < score) { score = s; best = { index: i, price }; } };
  if (reach) for (let i = Math.max(0, index - wide); i <= Math.min(bars.length - 1, index + wide); i++) {
    const bar = bars[i]!, near = bars.slice(Math.max(0, i - SIDE), i + SIDE + 1);
    if (near.every((b) => b.high <= bar.high)) offer(i, bar.high);
    if (near.every((b) => b.low >= bar.low)) offer(i, bar.low);
  }
  return best;
}
export const isPosition = (t: string): t is Side => t === 'long' || t === 'short';

/** Auswahl über dem Chart, immer nur eine. */
export const VIEWS = { aus: { name: 'Aus', frame: null, small: 'Nur der Chart' }, trend: { name: 'Trendfolge', frame: null, small: 'Auf allen Zeiteinheiten' }, linien: { name: 'Linien von gestern', frame: '15m', small: 'Nur für Bitcoin, 15 Minuten' } } as const;
export type View = keyof typeof VIEWS;
export const viewFits = (v: View, coin: Coin) => v !== 'linien' || coin === 'btc';

export interface Settings { coin: Coin; frame: Frame; ema: number[]; sma: number[]; indicators: IndicatorId[]; hidden: boolean; favorites: Tool[]; view: View; bar: Place; details: boolean; magnet: boolean; days: Days | 0 } // details: Feld bei Long und Short ganz aufgeklappt
const known = <T extends string>(set: object, v: unknown): v is T => typeof v === 'string' && Object.hasOwn(set, v);
const list = <T>(v: unknown, ok: (x: unknown) => boolean, fallback: T[]): T[] => (Array.isArray(v) ? [...new Set(v.filter(ok))] as T[] : fallback);
export function readSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  let below = 0;
  return {
    coin: known<Coin>(COINS, r.coin) ? r.coin : 'btc', frame: known<Frame>(FRAMES, r.frame) ? r.frame : '1h',
    ema: list(r.ema, (n) => AVERAGES.includes(n as number), [20, 50, 200]), sma: list(r.sma, (n) => AVERAGES.includes(n as number), []),
    indicators: list<IndicatorId>(r.indicators, (i) => known(INDICATORS, i), ['VOL']).filter((i) => !INDICATORS[i].below || ++below <= MAX_BELOW),
    hidden: r.hidden === true, view: known<View>(VIEWS, r.view) ? r.view : r.lines === true ? 'linien' : 'aus', // lines: so hieß es vor der Auswahl
    favorites: list<Tool>(r.favorites, (t) => known(TOOLS, t), ['long', 'short', 'segment', 'horizontalStraightLine', 'fib']),
    bar: readPlace(r.bar),
    details: r.details === true, magnet: r.magnet !== false, days: r.days === 1 || r.days === 2 ? r.days : 0,
  };
}

export const COLORS = 5;
export interface Mark { t: number; v: number }
export interface Drawing { id: string; tool: Tool; points: Mark[]; color: number; text: string; wide?: boolean } // wide: Fibonacci bis zum rechten Rand
export function isDrawing(x: unknown): x is Drawing {
  const d = x as Drawing;
  if (!d || typeof d !== 'object' || typeof d.id !== 'string' || !known(TOOLS, d.tool) || !Array.isArray(d.points) || typeof d.text !== 'string') return false;
  if (!Number.isInteger(d.color) || d.color < 0 || d.color >= COLORS) return false;
  if (d.wide !== undefined && typeof d.wide !== 'boolean') return false;
  const n = isPosition(d.tool) ? 3 : TOOLS[d.tool].points, has = d.points.length;
  if (n === Infinity ? has < 2 || has > MAX_PATH : n ? has !== n : has < 2) return false;
  if (!d.points.every((p) => p && Number.isFinite(p.t) && Number.isFinite(p.v))) return false;
  return !isPosition(d.tool) || sidesOk(d.tool, d.points[0]!.v, d.points[1]!.v, d.points[2]!.v);
}

/** Liegen Stop und Ziel auf der richtigen Seite des Einstiegs? */
export const sidesOk = (side: Side, entry: number, stop: number, target: number) => Math.min(entry, stop, target) > 0 && (side === 'long' ? stop < entry && entry < target : target < entry && entry < stop);

export interface Position { stopPct: number; targetPct: number; crv: number; net: number; ok: boolean }
/** Dieselben Formeln wie im Rechner. Prozente ohne Gebühren, net ist das CRV nach Gebühren. */
export function position(side: Side, entry: number, stop: number, target: number, fees: Fees): Position | null {
  if (!sidesOk(side, entry, stop, target) || Object.values(fees).some((f) => f === null)) return null;
  const { openFee, loss } = perCoin(entry, stop, fees);
  const net = (Math.abs(target - entry) - openFee - target * pct(fees.target)) / loss;
  return { stopPct: (stop / entry - 1) * 100, targetPct: (target / entry - 1) * 100, crv: Math.abs(target - entry) / Math.abs(entry - stop), net, ok: net >= MIN_CRV - 1e-6 };
}

export const ratio = (n: number) => (n > 0 ? `1 : ${dec(Math.floor(n * 100 + 1e-9) / 100)}` : 'kein Gewinn');
/** Passt 1 : 2 nach Gebühren? */
export const netText = (p: { net: number; ok: boolean }) => `netto ${ratio(p.net)} ${p.ok ? '✓' : '✗'}`;

/** Liest eine Live-Nachricht (Kraken WebSocket v2, Kanal „ohlc“). Fremdes oder Unmögliches ergibt eine leere Liste. */
export function readLive(message: unknown, pair: string, minutes: number): Candle[] {
  const m = message as { channel?: string; data?: Record<string, unknown>[] };
  if (m?.channel !== 'ohlc' || !Array.isArray(m.data)) return [];
  return m.data.flatMap((d) => {
    if (d?.symbol !== pair || d.interval !== minutes || typeof d.interval_begin !== 'string') return [];
    const timestamp = Date.parse(`${d.interval_begin.slice(0, 19)}Z`); // Nanosekunden kann nicht jeder Browser lesen
    const { open, high, low, close, volume, vwap } = d as unknown as Candle;
    const ok = [timestamp, open, high, low, close].every((n) => typeof n === 'number' && Number.isFinite(n) && n > 0) && Number.isFinite(volume) && volume >= 0;
    if (!ok || timestamp % (minutes * 60_000) || high < Math.max(open, close, low) || low > Math.min(open, close)) return [];
    return [{ timestamp, open, high, low, close, volume, ...(typeof vwap === 'number' && vwap >= low && vwap <= high ? { vwap } : {}) }];
  });
}
/** Welche Kerzen hinten anzufügen sind. null: Dazwischen fehlt etwas, dann neu laden. */
export function append(last: number | undefined, fresh: Candle[], minutes: number): Candle[] | null {
  if (last === undefined) return null;
  const next = fresh.filter((c) => c.timestamp >= last);
  return next.length && next[0]!.timestamp > last + minutes * 60_000 ? null : next;
}

// Indikatoren, die der Chart-Baukasten nicht oder anders als üblich rechnet
export function macd(closes: number[], [fast, slow, signal]: number[]): { dif?: number; dea?: number; macd?: number }[] {
  const a = ema(closes, fast!), b = ema(closes, slow!), line = closes.map((_, i) => a[i]! - b[i]!), start = slow! - 1;
  const sig = ema(line.slice(start), signal!);
  return line.map((dif, i) => {
    if (i < start) return {};
    const dea = sig[i - start]!;
    return Number.isNaN(dea) ? { dif } : { dif, dea, macd: dif - dea };
  });
}
const mean = (xs: (number | undefined)[], i: number, n: number) => {
  const part = i + 1 < n ? [undefined] : xs.slice(i + 1 - n, i + 1);
  return part.includes(undefined) ? undefined : (part as number[]).reduce((s, x) => s + x, 0) / n;
};
export function stochastic(bars: Candle[], [n, k, d]: number[]): { k?: number; d?: number }[] {
  const raw = bars.map((b, i) => {
    if (i + 1 < n!) return undefined;
    const part = bars.slice(i + 1 - n!, i + 1), high = Math.max(...part.map((x) => x.high)), low = Math.min(...part.map((x) => x.low));
    return high === low ? 50 : ((b.close - low) / (high - low)) * 100;
  });
  const ks = raw.map((_, i) => mean(raw, i, k!));
  return ks.map((v, i) => ({ k: v, d: mean(ks, i, d!) }));
}
export function atrLine(bars: Candle[], [n]: number[]): { atr?: number }[] {
  let value = 0;
  return bars.map((b, i) => {
    if (!i) return {};
    const c = bars[i - 1]!.close, range = Math.max(b.high, c) - Math.min(b.low, c);
    value = i <= n! ? value + range / n! : value + (range - value) / n!;
    return i < n! ? {} : { atr: value };
  });
}

/** Zeit bis zum Schluss der laufenden Kerze. Leer, wenn die Kerze schon vorbei ist oder keine da ist. */
export function untilClose(start: number | undefined, minutes: number, now: number): string {
  const left = start === undefined || now < start ? 0 : Math.ceil((start + minutes * 60_000 - now) / 1000);
  if (!(left > 0)) return '';
  const two = (n: number) => String(n).padStart(2, '0'), h = Math.floor(left / 3600), m = Math.floor(left / 60) % 60;
  return h >= 24 ? `${Math.floor(h / 24)} T ${h % 24} h` : h ? `${h}:${two(m)}:${two(left % 60)}` : `${two(m)}:${two(left % 60)}`;
}

/** Der Baukasten liefert Zahlen als Text mit Punkt als Dezimalzeichen und schickt auch das Ergebnis von bigNumber noch einmal hier durch. */
export function german(v: string | number): string {
  const text = String(v);
  if (!/^-?\d+(\.\d+)?$/.test(text)) return text;
  const [whole, rest] = text.split('.') as [string, string?];
  return whole.replace(/\B(?=(\d{3})+$)/g, '.') + (rest ? `,${rest}` : '');
}
export function bigNumber(v: string | number): string {
  const n = Number(v), size = Math.abs(n), one = (x: number) => String(Math.round(x * 10) / 10).replace('.', ',');
  if (!Number.isFinite(n)) return String(v);
  return size >= 1e6 ? `${one(n / 1e6)} Mio.` : size >= 1e4 ? `${one(n / 1e3)} Tsd.` : String(Math.round(n * 10) / 10);
}
