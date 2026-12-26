// Indikator-Übersicht: Jeder Punkt gibt höchstens eine Stimme ab. Nur geschlossene Kerzen. Kein Zugriff auf Anzeige oder Netz.
import { atr, ema, swings, type Bar } from './signals';

export type Vote = 'up' | 'down' | 'flat' | 'none'; // none: gerade nicht prüfbar, zählt nicht mit
export interface Indicator { id: string; title: string; vote: Vote; value: string; meaning: string }
export interface FuturesData { funding: number; openInterest: number } // Funding in Prozent je Stunde, Open Interest in BTC
export interface Input { m15: Bar[] | null; h1: Bar[] | null; h4: Bar[] | null; d1: Bar[] | null; futures: FuturesData | null; fearGreed: number | null }
type Money = (n: number, digits?: number) => string;
const de = (n: number, d = 1) => n.toFixed(d).replace('.', ',').replace('-', '−');

/** RSI nach Wilder, 14 Kerzen. */
export function rsi(closes: number[], n = 14): number {
  let up = 0, down = 0;
  for (let i = 1; i < closes.length; i++) {
    const d = closes[i]! - closes[i - 1]!, u = Math.max(d, 0), w = Math.max(-d, 0);
    if (i <= n) { up += u / n; down += w / n; } else { up += (u - up) / n; down += (w - down) / n; }
  }
  return down === 0 ? (up === 0 ? 50 : 100) : 100 - 100 / (1 + up / down);
}
/** Abstand des MACD (12/26) zu seiner Signallinie (9). */
export function macdGap(closes: number[]): number {
  const a = ema(closes, 12), b = ema(closes, 26);
  const line = closes.map((_, i) => a[i]! - b[i]!).slice(25);
  return line.at(-1)! - ema(line, 9).at(-1)!;
}

export function structure(bars: Bar[]): { vote: Vote; highs: number[]; lows: number[] } {
  const s = swings(bars), c = bars.at(-1)!.c;
  const highs = s.filter((x) => x.high).slice(-2).map((x) => x.price), lows = s.filter((x) => !x.high).slice(-2).map((x) => x.price);
  if (highs.length < 2 || lows.length < 2) return { vote: 'none', highs, lows };
  const up = highs[1]! > highs[0]! && lows[1]! > lows[0]! && c > lows[1]!, down = highs[1]! < highs[0]! && lows[1]! < lows[0]! && c < highs[1]!;
  return { vote: up ? 'up' : down ? 'down' : 'flat', highs, lows };
}

export interface Pattern { name: string; vote: Vote; level: number | null }
const RECENT = 6; // so viele 4-Stunden-Kerzen gilt ein Ausbruch als frisch
const flip = (bars: Bar[]): Bar[] => bars.map((b) => ({ ...b, o: -b.o, h: -b.l, l: -b.h, c: -b.c }));

/** Muster an der Oberseite. Für die Unterseite werden die Kerzen gespiegelt. */
function topPattern(bars: Bar[]): { kind: 'fake' | 'retest' | 'break' | 'double' | 'maybe'; level: number } | null {
  const a = atr(bars), last = bars.at(-1)!;
  const before = bars.slice(-60 - RECENT, -RECENT), recent = bars.slice(-RECENT);
  const tops = swings(before).filter((x) => x.high).map((x) => x.price);
  const top = Math.max(...tops), touches = tops.filter((p) => top - p <= 0.75 * a).length;
  if (touches >= 2 && before.at(-1)!.c <= top) {
    const out = recent.findIndex((b) => b.c > top + 0.1 * a);
    if (out >= 0) {
      if (last.c <= top) return { kind: 'fake', level: top };
      // Retest: Der Kurs kommt wirklich zurück (tieferes Tief als die Kerze davor) und erreicht die Marke.
      return { kind: recent.some((b, i) => i > out && b.l < recent[i - 1]!.l && b.l <= top + 0.5 * a) ? 'retest' : 'break', level: top };
    }
  }
  const [h1, h2] = swings(bars).filter((x) => x.high).slice(-2);
  if (h1 && h2 && Math.abs(h1.price - h2.price) <= 0.5 * a && h2.i - h1.i >= 5 && bars.length - h2.i <= 30 && last.c <= Math.max(h1.price, h2.price)) {
    const neck = Math.min(...bars.slice(h1.i, h2.i + 1).map((b) => b.l));
    if (Math.min(h1.price, h2.price) - neck >= 2 * a) return { kind: last.c < neck ? 'double' : 'maybe', level: neck };
  }
  return null;
}
export function pattern(bars: Bar[]): Pattern {
  const hit = [{ p: topPattern(bars), top: true }, { p: topPattern(flip(bars)), top: false }].filter((x) => x.p);
  for (const kind of ['fake', 'retest', 'break', 'double'] as const) {
    const x = hit.find((y) => y.p!.kind === kind);
    if (!x) continue;
    const dir = x.top ? 'oben' : 'unten', level = Math.abs(x.p!.level);
    if (kind === 'fake') return { name: `Fehlausbruch nach ${dir}`, vote: x.top ? 'down' : 'up', level };
    if (kind === 'double') return { name: x.top ? 'Doppeltop' : 'Doppelboden', vote: x.top ? 'down' : 'up', level };
    return { name: `Ausbruch nach ${dir}${kind === 'retest' ? ' mit Retest' : ''}`, vote: x.top ? 'up' : 'down', level };
  }
  const maybe = hit.find((y) => y.p!.kind === 'maybe');
  if (maybe) return { name: `Mögliches ${maybe.top ? 'Doppeltop' : 'Doppelboden'}, noch nicht bestätigt`.replace('Mögliches Doppelboden', 'Möglicher Doppelboden'), vote: 'flat', level: Math.abs(maybe.p!.level) };
  const s = swings(bars), a = atr(bars), hs = s.filter((x) => x.high).slice(-2), ls = s.filter((x) => !x.high).slice(-2);
  if (hs.length === 2 && ls.length === 2) {
    const dh = hs[1]!.price - hs[0]!.price, dl = ls[1]!.price - ls[0]!.price, c = bars.at(-1)!.c;
    if (dh < -0.3 * a && dl > 0.3 * a && c < hs[1]!.price && c > ls[1]!.price) return { name: 'Dreieck', vote: 'flat', level: null };
    const q = dh / (hs[1]!.i - hs[0]!.i) / (dl / (ls[1]!.i - ls[0]!.i));
    if (q > 0.6 && q < 1.67) return { name: dh > 0 ? 'Kanal aufwärts' : 'Kanal abwärts', vote: 'flat', level: null };
  }
  return { name: 'Kein klares Muster', vote: 'flat', level: null };
}

// 5 % der Stunden im letzten Jahr lagen darüber bzw. darunter (Kraken, 26.12.2025 bis 26.12.2026).
export const FUNDING_HIGH = 0.002, FUNDING_LOW = -0.001;

export function indicators(x: Input, money: Money): Indicator[] {
  const m = (n: number) => money(n, 0);
  const out: Indicator[] = [];
  const add = (id: string, title: string, meaning: string, r: { vote: Vote; value: string } | null) =>
    void out.push({ id, title, meaning, ...(r ?? { vote: 'none', value: 'Gerade keine aktuellen Daten. Zählt nicht mit.' }) });

  for (const [id, title, bars] of [['ema15', '15 Min.', x.m15], ['ema1', '1 Std.', x.h1], ['ema4', '4 Std.', x.h4], ['emaD', '1 Tag', x.d1]] as const) {
    let r = null;
    if (bars && bars.length >= 250) {
      const closes = bars.map((b) => b.c), c = closes.at(-1)!, e = [20, 50, 200].map((n) => ema(closes, n).at(-1)!);
      r = { vote: (e.every((v) => c > v) ? 'up' : e.every((v) => c < v) ? 'down' : 'flat') as Vote, value: `Kurs ${m(c)}. EMA 20: ${m(e[0]!)}, EMA 50: ${m(e[1]!)}, EMA 200: ${m(e[2]!)}.` };
    }
    add(id, `EMA-Lage, ${title}`, 'Die EMA ist der Durchschnittskurs der letzten Kerzen. Es zählt nur, wenn der Kurs über oder unter allen drei liegt.', r);
  }
  for (const [id, title, bars] of [['str4', '4 Std.', x.h4], ['strD', '1 Tag', x.d1]] as const) {
    const s = bars && structure(bars);
    add(id, `Marktstruktur, ${title}`, 'Höhere Hochs und höhere Tiefs zeigen nach oben, tiefere nach unten.',
      s && s.vote !== 'none' ? { vote: s.vote, value: `Hochs: ${m(s.highs[0]!)}, dann ${m(s.highs[1]!)}. Tiefs: ${m(s.lows[0]!)}, dann ${m(s.lows[1]!)}.` } : null);
  }
  for (const [id, title, bars] of [['mom4', '4 Std.', x.h4], ['momD', '1 Tag', x.d1]] as const) {
    let r = null;
    if (bars) {
      const closes = bars.map((b) => b.c), q = rsi(closes), g = macdGap(closes);
      r = { vote: (q > 50 && g > 0 ? 'up' : q < 50 && g < 0 ? 'down' : 'flat') as Vote,
        value: `RSI: ${de(q)}${q > 70 ? ' (stark gestiegen)' : q < 30 ? ' (stark gefallen)' : ''}. MACD ${g > 0 ? 'über' : 'unter'} der Signallinie (Abstand ${de(g, 0)}).` };
    }
    add(id, `RSI und MACD, ${title}`, 'RSI über 50 und MACD über seiner Signallinie heißt: Die Käufer haben mehr Schwung. Beide müssen sich einig sein.', r);
  }
  {
    let r = null;
    const b = x.h1;
    if (b && b.length >= 24 * 21 + 1) {
      const sum = (l: Bar[]) => l.reduce((s, k) => s + k.v, 0);
      const day = sum(b.slice(-24)), avg = sum(b.slice(-24 * 21, -24)) / 20, q = avg > 0 ? day / avg : 0, ch = (b.at(-1)!.c / b.at(-25)!.c - 1) * 100;
      r = { vote: (q >= 1.2 && ch !== 0 ? (ch > 0 ? 'up' : 'down') : 'flat') as Vote, value: `Letzte 24 Stunden: ${de(day, 0)} BTC, das ist das ${de(q)}-Fache vom Schnitt der 20 Tage davor. Kurs: ${ch > 0 ? '+' : ''}${de(ch)} %.` };
    }
    add('vol', 'Volumen', 'Viel Handel gibt einer Bewegung Gewicht. Es zählt ab dem 1,2-Fachen, in Richtung des Kurses. Gemessen nur bei Kraken in BTC/EUR.', r);
  }
  const p = x.h4 && pattern(x.h4);
  add('pattern', 'Chart-Muster, 4 Std.', 'Es zählen frische Ausbrüche, Fehlausbrüche und bestätigte Doppeltops oder Doppelböden. Ein Dreieck zeigt noch keine Richtung, ein Kanal zählt schon bei der Marktstruktur.',
    p ? { vote: p.vote, value: `${p.name}${p.level ? ` bei ${m(p.level)}` : ''}.` } : null);
  const fu = x.futures;
  add('funding', 'Funding Rate', 'Bei positivem Funding zahlen Long-Trader an Short-Trader. Ist es ungewöhnlich hoch, sind sehr viele long, und es geht oft in die Gegenrichtung. Deshalb zählt es umgekehrt.',
    fu && { vote: fu.funding > FUNDING_HIGH ? 'down' : fu.funding < FUNDING_LOW ? 'up' : 'flat', value: `${de(fu.funding, 4)} % pro Stunde${fu.funding > FUNDING_HIGH ? ', ungewöhnlich hoch' : fu.funding < FUNDING_LOW ? ', ungewöhnlich niedrig' : ', im üblichen Bereich'}.` });
  const f = x.fearGreed;
  add('fear', 'Angst & Gier', 'Bei extremer Stimmung dreht der Markt oft. Deshalb zählt es umgekehrt: unter 20 nach oben, über 75 nach unten.',
    f === null ? null : { vote: f < 20 ? 'up' : f > 75 ? 'down' : 'flat', value: `${de(f, 0)} von 100.` });
  return out;
}

export interface Summary { direction: 'up' | 'down' | 'mixed'; count: number; total: number; up: number; down: number; flat: number; none: number }
/** Eine Richtung gibt es erst ab 3 Stimmen Vorsprung, sonst „gemischt“. */
export function summarize(list: Indicator[]): Summary {
  const n = (v: Vote) => list.filter((i) => i.vote === v).length;
  const up = n('up'), down = n('down'), none = n('none');
  const direction = up - down >= 3 ? 'up' : down - up >= 3 ? 'down' : 'mixed';
  return { direction, count: direction === 'down' ? down : up, total: list.length - none, up, down, flat: n('flat'), none };
}
