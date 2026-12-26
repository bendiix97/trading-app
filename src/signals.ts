// Prüft das Regelwerk am Chart. Nur geschlossene Kerzen zählen. Kein Zugriff auf Anzeige oder Netz.
import { targetForRule, type Fees, type Side } from './calc';

export interface Bar { t: number; o: number; h: number; l: number; c: number; v: number } // t: Beginn in Sekunden
export const HOUR = 3600;

const GRACE = 300;
/**
 * Lässt die letzte Kerze immer weg: Sie lief beim Abruf noch, auch wenn ihre Stunde inzwischen vorbei ist.
 * Ist die jüngste geschlossene Kerze zu alt oder fehlt eine dazwischen: null.
 */
export function closedBars(bars: Bar[], interval: number, now: number): Bar[] | null {
  const closed = bars.slice(0, -1);
  const last = closed.at(-1);
  if (!last || closed.length < 100) return null;
  const since = now / 1000 - (last.t + interval);
  if (since < -GRACE || since >= interval + GRACE) return null;
  return closed.every((b, i) => i === 0 || b.t - closed[i - 1]!.t === interval) ? closed : null;
}

/** Gleitender Durchschnitt (EMA), gestartet mit dem einfachen Durchschnitt der ersten n Werte. */
export function ema(values: number[], n: number): number[] {
  const out: number[] = [];
  let e = 0;
  values.forEach((v, i) => {
    if (i < n) e += v / n; else e += (v - e) * (2 / (n + 1));
    out.push(i < n - 1 ? NaN : e);
  });
  return out;
}
/** Übliche Kerzenlänge (ATR, 14 Kerzen nach Wilder). */
export function atr(bars: Bar[], n = 14): number {
  let a = 0;
  for (let i = 1; i < bars.length; i++) {
    const b = bars[i]!, p = bars[i - 1]!.c;
    const tr = Math.max(b.h, p) - Math.min(b.l, p);
    a = i <= n ? a + tr / n : a + (tr - a) / n;
  }
  return a;
}

export interface Swing { i: number; price: number; high: boolean }
/** Hochs und Tiefs: k Kerzen links und rechts liegen nicht darüber bzw. darunter. Immer abwechselnd Hoch und Tief. */
export function swings(bars: Bar[], k = 3): Swing[] {
  const out: Swing[] = [];
  for (let i = k; i < bars.length - k; i++) {
    for (const high of [true, false]) {
      const p = (b: Bar) => (high ? b.h : -b.l);
      const mine = p(bars[i]!);
      let is = true;
      for (let j = 1; j <= k; j++) if (p(bars[i - j]!) >= mine || p(bars[i + j]!) > mine) is = false;
      if (!is) continue;
      const s = { i, price: high ? bars[i]!.h : bars[i]!.l, high };
      const last = out.at(-1);
      if (last?.high === high) { if (high ? s.price > last.price : s.price < last.price) out[out.length - 1] = s; } else out.push(s);
    }
  }
  return out;
}

export type Phase = 'up' | 'down' | 'range' | 'unclear';
export interface PhaseInfo {
  phase: Phase; close: number; ema20: number; ema50: number; atr: number; flat: boolean;
  highs: [number, number] | null; lows: [number, number] | null; // je vorletztes, letztes
  lastHigh: number; lastLow: number; // letztes Hoch/Tief samt allem, was danach kam
  range: { top: number; bottom: number; topTouches: number; bottomTouches: number } | null;
}
const RANGE_BARS = 60; // 10 Tage im 4-Stunden-Chart

export function marketPhase(bars: Bar[]): PhaseInfo {
  const closes = bars.map((b) => b.c);
  const e20 = ema(closes, 20), e50 = ema(closes, 50);
  const a = atr(bars), close = closes.at(-1)!;
  const s = swings(bars);
  const hs = s.filter((x) => x.high).slice(-2), ls = s.filter((x) => !x.high).slice(-2);
  const highs = hs.length === 2 ? ([hs[0]!.price, hs[1]!.price] as [number, number]) : null;
  const lows = ls.length === 2 ? ([ls[0]!.price, ls[1]!.price] as [number, number]) : null;
  const flat = Math.abs(e20.at(-1)! - e20.at(-11)!) < 1.5 * a && Math.abs(e50.at(-1)! - e50.at(-11)!) < 0.75 * a;

  const recent = s.filter((x) => x.i >= bars.length - RANGE_BARS);
  const tops = recent.filter((x) => x.high).map((x) => x.price), bottoms = recent.filter((x) => !x.high).map((x) => x.price);
  let range: PhaseInfo['range'] = null;
  if (tops.length && bottoms.length) {
    const top = Math.max(...tops), bottom = Math.min(...bottoms), tol = 0.75 * a;
    range = { top, bottom, topTouches: tops.filter((p) => top - p <= tol).length, bottomTouches: bottoms.filter((p) => p - bottom <= tol).length };
  }
  const base = {
    close, ema20: e20.at(-1)!, ema50: e50.at(-1)!, atr: a, flat, highs, lows, range,
    lastHigh: Math.max(...bars.slice(hs.at(-1)?.i ?? -RANGE_BARS).map((b) => b.h)),
    lastLow: Math.min(...bars.slice(ls.at(-1)?.i ?? -RANGE_BARS).map((b) => b.l)),
  };
  let phase: Phase = 'unclear';
  if (highs && lows) {
    // Ein Schlusskurs hinter dem letzten Tief (bzw. Hoch) beendet den Trend.
    if (highs[1] > highs[0] && lows[1] > lows[0] && close > base.ema50 && close > lows[1]) phase = 'up';
    else if (highs[1] < highs[0] && lows[1] < lows[0] && close < base.ema50 && close < highs[1]) phase = 'down';
    else if (flat && range && range.topTouches >= 2 && range.bottomTouches >= 2 && range.top - range.bottom > 3 * a && close < range.top && close > range.bottom) phase = 'range';
  }
  return { phase, ...base };
}

export type State = 'yes' | 'no' | 'unknown';
export interface Condition { id: 'structure' | 'ema' | 'pullback' | 'confirm' | 'room' | 'news' | 'range' | 'breakout' | 'lights'; state: State; title: string; value: string; hint?: string } // hint: was noch fehlt
export interface Setup { verdict: 'ready' | 'wait' | 'none'; side: Side | null; phase: Phase; met: number; conditions: Condition[]; entry: number; stop: number | null; need: number | null; info: PhaseInfo; ema20h: number; atrH: number; confirm: Confirm | null }
/** Die Bestätigungskerze: Beginn in Sekunden und die Marke, die ihr Schluss überwunden hat. */
export interface Confirm { t: number; level: number; side: Side }
type Money = (n: number) => string;

const clock = (s: number) => new Date(s * 1000).toLocaleTimeString('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
const hours = (t: number) => `${clock(t)} bis ${clock(t + HOUR)} Uhr`;
const LOOKBACK = 5; // Pullback und Bestätigung müssen in den letzten 5 Stunden liegen

/** h4 und h1 enthalten nur geschlossene Kerzen. news: ist die Kalender-Ampel grün? null = unbekannt. */
export function checkSetup(h4: Bar[], h1: Bar[], fees: Fees, news: boolean | null, money: Money, tick = 1): Setup {
  const m = money;
  const info = marketPhase(h4);
  const { phase, highs, lows, range } = info;
  const last = h1.at(-1)!, prev = h1.at(-2)!;
  const e = ema(h1.map((b) => b.c), 20), ema20h = e.at(-1)!, atrH = atr(h1);
  const nearTop = range ? range.top - last.c < last.c - range.bottom : false;
  const side: Side | null = phase === 'up' ? 'long' : phase === 'down' ? 'short' : phase === 'range' ? (nearTop ? 'short' : 'long') : null;
  const long = side === 'long';
  const conditions: Condition[] = [];
  const add = (id: Condition['id'], state: State | boolean, title: string, value: string) => void conditions.push({ id, state: state === true ? 'yes' : state === false ? 'no' : state, title, value });

  const two = (p: [number, number] | null) => (p ? `${m(p[0])}, dann ${m(p[1])}` : 'noch nicht erkennbar');
  const structure = `Letzte Hochs: ${two(highs)}. Letzte Tiefs: ${two(lows)}.`;
  if (phase === 'range') {
    add('structure', true, 'Seitwärts mit klaren Rändern', `Oben ${m(range!.top)} (${range!.topTouches} Berührungen), unten ${m(range!.bottom)} (${range!.bottomTouches} Berührungen).`);
    add('ema', true, 'EMA 20 und EMA 50 sind flach', `EMA 20: ${m(info.ema20)}, EMA 50: ${m(info.ema50)}.`);
  } else {
    const up = !!highs && !!lows && highs[1] > highs[0] && lows[1] > lows[0], down = !!highs && !!lows && highs[1] < highs[0] && lows[1] < lows[0];
    const broken = (up && info.close <= lows![1]) || (down && info.close >= highs![1]);
    add('structure', (up || down) && !broken, up ? 'Höhere Hochs und Tiefs' : down ? 'Tiefere Hochs und Tiefs' : 'Klare Marktstruktur',
      `${structure}${broken ? ` Der Kurs (${m(info.close)}) hat das letzte ${up ? 'Tief' : 'Hoch'} gebrochen, der Trend ist damit fraglich.` : up || down ? '' : ' Das ergibt keinen klaren Trend.'}`);
    const right = up ? info.close > info.ema50 : down ? info.close < info.ema50 : false;
    add('ema', up || down ? right : 'unknown', up ? 'Kurs über der EMA 50' : down ? 'Kurs unter der EMA 50' : 'Kurs auf der richtigen Seite der EMA 50', `Kurs ${m(info.close)}, EMA 50: ${m(info.ema50)}.`);
  }

  let stop: number | null = null, need: number | null = null, confirm: Confirm | null = null;
  if (!side) {
    const skip = 'Wird erst geprüft, wenn die Marktphase klar ist.';
    add('pullback', 'unknown', 'Pullback an die EMA 20', skip);
    add('confirm', 'unknown', 'Bestätigungskerze', skip);
    add('room', 'unknown', 'Platz für 1 : 2 nach Gebühren', skip);
  } else {
    // Rücklauf: Eine der letzten Kerzen hat die EMA 20 (Seitwärts: den Rand) berührt.
    const from = h1.length - LOOKBACK;
    let touch = -1;
    for (let i = from; i < h1.length; i++) {
      const b = h1[i]!;
      const hit = phase === 'range' ? (long ? b.l <= range!.bottom + 0.5 * info.atr : b.h >= range!.top - 0.5 * info.atr) : long ? b.l <= e[i]! + 0.1 * atrH : b.h >= e[i]! - 0.1 * atrH;
      if (hit) touch = i;
    }
    const gap = Math.abs(last.c / ema20h - 1) * 100;
    if (phase === 'range') add('pullback', touch >= 0, `Kurs am ${long ? 'unteren' : 'oberen'} Rand`, `Kurs ${m(last.c)}, Rand ${m(long ? range!.bottom : range!.top)}.`);
    else {
      add('pullback', touch >= 0, 'Pullback an die EMA 20', touch >= 0 ? `Die EMA 20 (${m(ema20h)}) wurde in den letzten ${LOOKBACK} Stunden berührt.` : `EMA 20: ${m(ema20h)}. Der Kurs ist ${gap.toFixed(1).replace('.', ',')} % entfernt und hat sie in den letzten ${LOOKBACK} Stunden nicht berührt.`);
    }
    const level = long ? prev.h : prev.l;
    // Im Trend muss die Kerze auch wieder auf der richtigen Seite der EMA 20 schließen.
    const over = long ? last.c > level : last.c < level;
    const back = phase === 'range' || (long ? last.c > ema20h : last.c < ema20h);
    add('confirm', touch >= 0 && over && back, 'Bestätigungskerze', `${touch >= 0 && over && back ? `Die 1-Stunden-Kerze von ${hours(last.t)} schloss bei ${m(last.c)}, also ${long ? 'über dem Hoch' : 'unter dem Tief'} der Kerze davor (${m(level)}).` : `Die letzte 1-Stunden-Kerze (${hours(last.t)}) schloss bei ${m(last.c)}, ${long ? 'Hoch' : 'Tief'} der Kerze davor: ${m(level)}.`}${touch < 0 ? ' Zählt erst nach einem Pullback.' : over && !back ? ` Der Kurs liegt noch auf der falschen Seite der EMA 20 (${m(ema20h)}).` : ''}`);
    if (touch >= 0 && over && back) confirm = { t: last.t, level, side };

    const lastSwing = swings(h1, 2).filter((x) => x.high !== long).at(-1);
    const since = h1.slice(lastSwing ? Math.min(lastSwing.i, from) : from);
    // Ist der Kurs gerade kurz über den Rand hinaus gelaufen, gehört der Stop auch hinter diese Spitze.
    stop = phase === 'range' ? (long ? Math.min(range!.bottom, ...since.map((b) => b.l)) - 0.25 * info.atr : Math.max(range!.top, ...since.map((b) => b.h)) + 0.25 * info.atr)
      : long ? Math.min(...since.map((b) => b.l)) - 0.1 * atrH : Math.max(...since.map((b) => b.h)) + 0.1 * atrH;
    need = targetForRule({ account: 1, riskPct: 1, side, entry: last.c, stop, target: null, fees, mode: long ? 'spot' : 'margin', tick });
    const wall = phase === 'range' ? (long ? range!.top : range!.bottom) : long ? info.lastHigh : info.lastLow;
    const free = phase !== 'range' && (long ? wall <= last.c : wall >= last.c);
    const ok = need !== null && (free || (long ? need <= wall : need >= wall));
    add('room', need === null ? 'unknown' : ok, 'Platz für 1 : 2 nach Gebühren', need === null ? 'Mit deinen Gebühren im Rechner lässt sich kein Ziel berechnen.'
      : `Einstieg ${m(last.c)}, Stop ${m(stop)}: Das Ziel müsste bei ${m(need)} liegen. ${free ? `Kein ${long ? 'Hoch' : 'Tief'} im Weg.` : `${phase === 'range' ? 'Der andere Rand' : long ? 'Das letzte Hoch' : 'Das letzte Tief'} liegt bei ${m(wall)}${ok ? '.' : ', also im Weg.'}`}`);
  }
  add('news', news ?? 'unknown', 'Kein großer Termin nah', news === null ? 'Die Termine sind gerade nicht aktuell. Prüf sie selbst.' : news ? 'Kein großer Termin in den nächsten 2 Stunden oder in der letzten Stunde.' : 'Ein großer Termin ist nah. Danach eine Stunde Pause.');
  const met = conditions.filter((c) => c.state === 'yes').length;
  return { verdict: met === conditions.length ? 'ready' : side ? 'wait' : 'none', side, phase, met, conditions, entry: last.c, stop, need, info, ema20h, atrH, confirm };
}

export interface MoveInfo { tooLate: string | null; strong: string | null }
/** price: aktueller Kurs. Misst in üblichen Kerzenlängen (ATR), damit es zu ruhigen und wilden Zeiten passt. */
export function moves(h1: Bar[], price: number, money: Money): MoveInfo {
  const a = atr(h1), e = ema(h1.map((b) => b.c), 20).at(-1)!;
  const away = Math.abs(price - e) / a;
  const start = h1.at(-3)!.o, change = price - start; // letzte drei geschlossene Stunden plus die laufende
  const pct = `${(Math.abs(change / start) * 100).toFixed(1).replace('.', ',')} %`;
  return {
    tooLate: away > 2.5 ? `Der Kurs ist weit von der EMA 20 weg (${money(price)} gegen ${money(e)}). Für einen Einstieg ist es vielleicht zu spät.` : null,
    strong: Math.abs(change) > 4 * a ? `Starke Bewegung: ${change > 0 ? '+' : '−'}${pct} in rund 3 Stunden. Prüf, ob News oder Hype dahinterstecken.` : null,
  };
}
