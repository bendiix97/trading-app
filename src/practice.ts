// Übungen aus echten Kerzen. Richtig ist, was die Regeln in signals.ts sagen. Kein Zugriff auf Anzeige oder Netz.
import type { Fees } from './calc';
import type { LessonId, PracticeId } from './lessons';
import type { AverageName, Marks } from './schoolChart';
import { atr, checkSetup, ema, HOUR, marketPhase, swings, type Bar, type Phase, type PhaseInfo } from './signals';

interface Base { ask: string; good: string; bad: string; lesson: LessonId; after: Marks; before?: Marks; rows?: [string, string][]; until?: number; lines?: Line[] } // before: Marken schon während der Frage · rows: Angaben zur Frage · until: so weit sind die Kerzen hier zu sehen · lines: Linien nach der Antwort
interface Line { values: number[]; name: AverageName }
export type Step = Base & ({ kind: 'choice'; options: [string, string][]; right: string } | { kind: 'pick'; low: boolean; right: number; ok: (i: number) => boolean });
/** bars: alle Kerzen. Zu sehen ist from bis cut, erst am Ende auch until. Alle Nummern in Marken und Schritten zählen ab from. */
export interface Task { id: PracticeId; frame: 1 | 4 | 24; bars: Bar[]; from: number; cut: number; until: number; averages: Line[]; intro: string; steps: Step[]; end: string }
type Money = (n: number) => string;
type Random = () => number;

const NEED = 150; // so viele Kerzen Vorlauf, damit die EMA 50 stimmt
const shuffle = (n: number, from: number, r: Random) => { const a = Array.from({ length: Math.max(0, n - from) }, (_, i) => from + i); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; };
/** Welche Lösung gesucht wird. Alle Arten kommen gemischt dran, auch die seltenen. */
export const WANTS = { trend: ['up', 'down', 'range', 'unclear'], trade: ['wait', 'yes', 'yes', 'no'], range: ['edge', 'edge', 'middle'] } as const;
const APART = 24; // Abstand zu schon gezeigten Stellen in Kerzen, im 4-Stunden-Chart die Hälfte (2 Tage)
/** Die Kerzen kommen von Kraken Futures, also gelten in der Übung auch diese Gebühren (Tier 1, Market und Limit). */
export const PRACTICE_FEES: Fees = { entry: 0.05, stop: 0.05, target: 0.02, open: 0 };
/** Nimmt die erste Stelle, die passt. seen: Beginn der letzten sichtbaren Kerze früherer Aufgaben. */
function search<T>(bars: Bar[], n: number, r: Random, seen: number[], make: (cut: number) => T | null): T | null {
  const step = bars[1]!.t - bars[0]!.t, far = (step === HOUR ? APART : APART / 2) * step;
  for (const cut of shuffle(n, NEED, r)) {
    const t0 = bars[cut - 1]!.t;
    if (seen.some((s) => Math.abs(s - t0) < far)) continue;
    const t = make(cut);
    if (t) return t;
  }
  return null;
}
const averages = (bars: Bar[], from: number, until: number) => ([20, 50] as const).map((n) => ({ name: n, values: ema(bars.slice(0, until).map((b) => b.c), n).slice(from) }));

export const PHASE: Record<Phase, string> = { up: 'Aufwärts', down: 'Abwärts', range: 'Seitwärts', unclear: 'Unklar' };
export function why(i: PhaseInfo, m: Money): string {
  const { highs, lows, close, ema50 } = i;
  if (i.phase === 'up') return `Das letzte Hoch und das letzte Tief liegen höher als die davor. Der Kurs liegt über der EMA 50 (${m(ema50)}).`;
  if (i.phase === 'down') return `Das letzte Hoch und das letzte Tief liegen tiefer als die davor. Der Kurs liegt unter der EMA 50 (${m(ema50)}).`;
  if (i.phase === 'range') return `Die EMAs sind flach. Oben hat der Kurs ${i.range!.topTouches}-mal gedreht, unten ${i.range!.bottomTouches}-mal.`;
  if (!highs || !lows) return 'Hochs und Tiefs sind noch nicht klar zu erkennen.';
  const up = highs[1] > highs[0], rising = lows[1] > lows[0];
  if (up && rising) return close <= lows[1] ? 'Die Hochs und Tiefs waren höher, aber der Kurs hat das letzte Tief gebrochen.' : `Die Hochs und Tiefs sind höher, aber der Kurs liegt unter der EMA 50 (${m(ema50)}).`;
  if (highs[1] < highs[0] && lows[1] < lows[0]) return close >= highs[1] ? 'Die Hochs und Tiefs waren tiefer, aber der Kurs hat das letzte Hoch gebrochen.' : `Die Hochs und Tiefs sind tiefer, aber der Kurs liegt über der EMA 50 (${m(ema50)}).`;
  return !up && rising ? 'Die Hochs steigen nicht mehr, aber die Tiefs steigen: Der Kurs wird enger.' : up && !rising ? 'Das Hoch ist höher, das Tief aber nicht: Es gibt keine klare Richtung.' : 'Hochs und Tiefs ergeben keine klare Richtung.';
}

export function trendTask(h4: Bar[], m: Money, r: Random, seen: number[], want: (typeof WANTS.trend)[number] | null): Task | null {
  const VIEW = 64, AFTER = 20;
  const make = (cut: number): Task | null => {
    const bars = h4.slice(0, cut), info = marketPhase(bars), from = cut - VIEW;
    if (want && info.phase !== want) return null;
    const s = swings(bars), last = [...s.filter((x) => x.high).slice(-2), ...s.filter((x) => !x.high).slice(-2)];
    if (last.length < 4 || last.some((x) => x.i < from)) return null;
    const names = (high: boolean, i: number) => (i === 0 ? (high ? 'Hoch' : 'Tief') : high ? (info.highs![1] > info.highs![0] ? 'höheres Hoch' : 'tieferes Hoch') : info.lows![1] > info.lows![0] ? 'höheres Tief' : 'tieferes Tief');
    const after: Marks = info.phase === 'range' ? { levels: [{ y: info.range!.top, text: 'oberer Rand', tone: 'down' }, { y: info.range!.bottom, text: 'unterer Rand', tone: 'up' }] }
      : { points: last.map((x, i) => ({ i: x.i - from, high: x.high, text: names(x.high, i % 2) })) };
    const text = why(info, m);
    return {
      id: 'trend', frame: 4, bars: h4, from, cut, until: cut + AFTER, averages: averages(h4, from, cut + AFTER), intro: '4-Stunden-Chart. Blau ist die EMA 20, orange die EMA 50.',
      steps: [{ kind: 'choice', ask: 'Welche Marktphase ist das?', options: Object.entries(PHASE), right: info.phase, good: text, bad: text, lesson: info.phase === 'range' ? 'seitwaerts' : info.phase === 'unclear' ? (info.lows![1] > info.lows![0] && info.highs![1] < info.highs![0] ? 'dreieck' : 'wechsel') : 'trend', after }],
      end: 'So ging es weiter. Die Phase beschreibt nur, was bis dahin war.',
    };
  };
  return search(h4, h4.length - AFTER, r, seen, make);
}

/** Was zuerst kam. Treffen Stop und Ziel dieselbe Kerze, ist die Reihenfolge nicht zu erkennen. */
export function outcome(after: Bar[], long: boolean, stop: number, target: number): 'stop' | 'target' | 'both' | 'open' {
  for (const b of after) {
    const s = long ? b.l <= stop : b.h >= stop, t = long ? b.h >= target : b.l <= target;
    if (s || t) return s && t ? 'both' : s ? 'stop' : 'target';
  }
  return 'open';
}
const told = (o: ReturnType<typeof outcome>, count: number) => ({
  stop: 'Der Stop wurde zuerst erreicht.', target: 'Das Ziel wurde zuerst erreicht.', both: 'Stop und Ziel lagen in derselben Kerze. Was zuerst kam, ist nicht zu erkennen.', open: `In den ${count} Kerzen danach wurde weder Stop noch Ziel erreicht.`,
})[o];
const ONE = ' Ein einzelner Ausgang sagt nichts über die Regel.';

export function tradeTask(h1: Bar[], h4: Bar[], fees: Fees, tick: number, m: Money, r: Random, seen: number[], want: (typeof WANTS.trade)[number] | null): Task | null {
  const VIEW = 60, AFTER = 24;
  const make = (cut: number): Task | null => {
    const bars = h1.slice(0, cut), from = cut - VIEW, end = bars.at(-1)!.t + HOUR, big = h4.filter((b) => b.t + 4 * HOUR <= end);
    if (big.length < NEED || end - (big.at(-1)!.t + 4 * HOUR) >= 4 * HOUR) return null;
    const s = checkSetup(big, bars.slice(-300), fees, true, m, tick);
    if (s.phase !== 'up' && s.phase !== 'down') return null;
    const state = (id: string) => s.conditions.find((c) => c.id === id)!.state;
    if (state('pullback') !== 'yes') return null;
    const long = s.side === 'long', last = bars.length - 1, prev = bars[last - 1]!, confirmed = state('confirm') === 'yes';
    if (want && (want === 'wait') === confirmed) return null;
    const until = cut + AFTER, level = long ? prev.h : prev.l, tone = long ? 'up' : 'down';
    const base = { id: 'trade' as const, frame: 1 as const, bars: h1, from, cut, until, averages: averages(h1, from, until).slice(0, 1), intro: `1-Stunden-Chart. Im 4-Stunden-Chart läuft ein ${long ? 'Aufwärtstrend, du suchst einen Long' : 'Abwärtstrend, du suchst einen Short'}. Der Pullback an die EMA 20 (blau) ist da.` };
    const edge = long ? 'über dem Hoch' : 'unter dem Tief', c = bars[last]!.c, crossed = long ? c > level : c < level;
    const first: Step = {
      kind: 'choice', ask: 'Ist die letzte Kerze eine Bestätigungskerze?', options: [['ja', 'Ja'], ['nein', 'Nein, warten']], right: confirmed ? 'ja' : 'nein', lesson: 'pullback',
      good: '', bad: '', after: { band: { i: last - from, tone: confirmed ? tone : 'text' }, levels: [{ y: level, text: '', from: last - 1 - from }] },
    };
    first.good = first.bad = confirmed ? `Sie schloss bei ${m(c)}, also ${edge} der Kerze davor (${m(level)}).`
      : crossed ? `Sie schloss zwar ${edge} der Kerze davor, aber noch auf der falschen Seite der EMA 20 (${m(s.ema20h)}).` : `Sie schloss bei ${m(c)}, also nicht ${edge} der Kerze davor (${m(level)}).`;
    if (!confirmed) return { ...base, steps: [first], end: 'So ging es weiter. Ohne Bestätigung gibt es keinen Einstieg, auch wenn der Kurs danach gut gelaufen wäre.' };

    // Einstieg, Stop und Ziel über Kerzen: das letzte Tief für den Stop, das letzte Hoch als Grenze fürs Ziel.
    if (s.stop === null || s.need === null) return null;
    const same = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.abs(b);
    const low = long ? s.stop + 0.1 * s.atrH : s.stop - 0.1 * s.atrH, wall = long ? s.info.lastHigh : s.info.lastLow;
    const find = (v: number, high: boolean) => { for (let i = last; i >= from; i--) if (same(high ? bars[i]!.h : bars[i]!.l, v)) return i; return -1; };
    const iStop = find(low, !long), iWall = find(wall, long);
    const free = long ? wall <= s.entry : wall >= s.entry; // kein Hoch mehr im Weg
    if (iStop < 0 || (!free && (iWall < 0 || iWall >= iStop))) return null;
    if (!free && bars.slice(iWall + 1).some((b) => (long ? b.h > wall : b.l < wall))) return null; // danach kam ein neueres Hoch
    const room = state('room') === 'yes';
    if ((want === 'yes' && !room) || (want === 'no' && room)) return null;
    const near = 0.1 * s.atrH, H = long ? 'Hoch' : 'Tief', T = long ? 'Tief' : 'Hoch';
    const lines = { entry: { y: s.entry, text: 'Einstieg', from: 0 }, stop: { y: s.stop, text: 'Stop', tone: 'down' as const, from: 0 }, wall: { y: wall, text: `letztes ${H}`, from: Math.max(0, iWall - from - 6) }, target: { y: s.need, text: 'Ziel für 1 : 2', tone: 'up' as const, from: 0 } };
    const shown: Marks = { levels: [lines.entry, lines.stop, ...(free ? [] : [lines.wall]), lines.target] }, nothing = `Der Kurs schloss schon ${long ? 'über' : 'unter'} dem letzten ${H} aus dem 4-Stunden-Chart (${m(wall)}). Dem Ziel (${m(s.need)}) ist nichts im Weg.`;
    const result = outcome(h1.slice(cut, until), long, s.stop, s.need);
    return {
      ...base,
      steps: [
        { ...first, after: { ...first.after, levels: [lines.entry] } },
        { kind: 'pick', low: long, ask: `Einstieg ist der Schlusskurs. Hinter welche Kerze kommt der Stop?`, right: iStop - from, ok: (i) => Math.abs((long ? bars[from + i]!.l : bars[from + i]!.h) - low) <= near, lesson: 'stop-ziel',
          good: `Das letzte ${T} liegt bei ${m(low)}. Der Stop kommt knapp dahinter: ${m(s.stop)}.`, bad: `Gemeint ist das letzte ${T} vor dem Einstieg, bei ${m(low)}. Der Stop kommt knapp dahinter: ${m(s.stop)}.`, after: { levels: [lines.entry, lines.stop], points: [{ i: iStop - from, high: !long, text: `letztes ${T}` }] } },
        ...(free ? [] : [{ kind: 'pick', low: !long, ask: `Welche Kerze ist das letzte ${H}, das dem Ziel im Weg sein kann?`, right: iWall - from, ok: (i) => Math.abs((long ? bars[from + i]!.h : bars[from + i]!.l) - wall) <= near, lesson: 'zonen',
          good: `Das letzte ${H} aus dem 4-Stunden-Chart liegt bei ${m(wall)}.`, bad: `Gemeint ist das letzte ${H} aus dem 4-Stunden-Chart, bei ${m(wall)}.`, after: { levels: [lines.entry, lines.stop, lines.wall, lines.target] } } satisfies Step as Step]),
        { kind: 'choice', ask: 'Das Ziel für 1 : 2 nach Gebühren (Kraken Futures) ist eingezeichnet. Ist genug Platz?', options: [['ja', 'Ja'], ['nein', 'Nein, kein Trade']], right: room ? 'ja' : 'nein', lesson: 'stop-ziel', before: shown,
          good: free ? nothing : room ? `Das Ziel (${m(s.need)}) liegt vor dem letzten ${H} (${m(wall)}).` : `Das letzte ${H} (${m(wall)}) liegt vor dem Ziel (${m(s.need)}) und damit im Weg.`,
          bad: free ? nothing : room ? `Das Ziel (${m(s.need)}) liegt vor dem letzten ${H} (${m(wall)}). Der Weg ist frei.` : `Das letzte ${H} (${m(wall)}) liegt vor dem Ziel (${m(s.need)}) und damit im Weg.`, after: shown },
      ],
      end: `${told(result, AFTER)}${room ? '' : ' Nach Regel wäre das kein Trade gewesen.'}${ONE}`,
    };
  };
  return search(h1, h1.length - AFTER, r, seen, make);
}

export function rangeTask(h4: Bar[], m: Money, r: Random, seen: number[], want: (typeof WANTS.range)[number] | null): Task | null {
  const VIEW = 64, AFTER = 20;
  const make = (cut: number): Task | null => {
    const bars = h4.slice(0, cut), info = marketPhase(bars), from = cut - VIEW, g = info.range;
    if (info.phase !== 'range' || !g) return null;
    const last = bars.at(-1)!, a = atr(bars), up = (g.top - last.h) / a, down = (last.l - g.bottom) / a;
    // Nur klare Fälle: am Rand heißt höchstens eine halbe übliche Kerze entfernt, Mitte mindestens eine ganze.
    const place = down <= 0.5 && up > 1 ? 'unten' : up <= 0.5 && down > 1 ? 'oben' : up > 1 && down > 1 ? 'mitte' : null;
    if (!place || (want && (want === 'middle') !== (place === 'mitte'))) return null;
    // Ging es zuletzt kurz über den Rand hinaus, zählt diese Spitze. Weit darüber ist es kein klarer Fall.
    const near = bars.slice(-10), hi = Math.max(g.top, ...near.map((b) => b.h)), lo = Math.min(g.bottom, ...near.map((b) => b.l));
    if (hi - g.top > 0.5 * a || g.bottom - lo > 0.5 * a) return null;
    const find = (v: number, high: boolean) => { for (let i = cut - 1; i >= from; i--) if ((high ? bars[i]!.h : bars[i]!.l) === v) return i - from; return -1; };
    const iTop = find(hi, true), iBottom = find(lo, false);
    if (iTop < 0 || iBottom < 0) return null;
    const edges: Marks = { levels: [{ y: g.top, text: 'oberer Rand', tone: 'down' }, { y: g.bottom, text: 'unterer Rand', tone: 'up' }] };
    const first: Step = {
      kind: 'choice', ask: 'Was passt hier zu den Regeln?', options: [['unten', 'Long prüfen'], ['oben', 'Short prüfen'], ['mitte', 'Warten']], right: place, lesson: 'seitwaerts', after: edges,
      good: '', bad: '',
    };
    first.good = first.bad = place === 'mitte' ? 'Der Kurs steht zwischen den Rändern. Dort gibt es keinen Einstieg.' : `Der Kurs ist am ${place === 'unten' ? 'unteren Rand. Dort prüfst du einen Long' : 'oberen Rand. Dort prüfst du einen Short'}.`;
    const until = cut + AFTER, base = { id: 'range' as const, frame: 4 as const, bars: h4, from, cut, until, averages: averages(h4, from, until), intro: '4-Stunden-Chart. Der Markt läuft seitwärts.' };
    if (place === 'mitte') return { ...base, steps: [first], end: 'So ging es weiter.' };
    const long = place === 'unten', stop = long ? lo - 0.25 * a : hi + 0.25 * a, target = long ? g.top : g.bottom;
    const iStop = long ? iBottom : iTop, iTarget = long ? iTop : iBottom, value = (i: number, high: boolean) => (high ? bars[from + i]!.h : bars[from + i]!.l);
    const all: Marks = { levels: [{ y: last.c, text: 'Einstieg', from: 0 }, { y: stop, text: 'Stop', tone: 'down', from: 0 }, { y: target, text: 'Ziel', tone: 'up', from: 0 }] };
    const side = (high: boolean) => (high ? 'oberen' : 'unteren'), extreme = (high: boolean) => (high ? 'höchste Hoch' : 'tiefste Tief');
    return {
      ...base,
      steps: [first,
        { kind: 'pick', low: long, ask: 'Hinter welche Kerze kommt der Stop?', right: iStop, ok: (i) => Math.abs(value(i, !long) - value(iStop, !long)) <= 0.25 * a, lesson: 'seitwaerts', good: `Der Stop kommt knapp außerhalb: ${m(stop)}.`, bad: `Gemeint ist das ${extreme(!long)} am ${side(!long)} Rand. Der Stop kommt knapp außerhalb: ${m(stop)}.`, after: { levels: all.levels!.slice(0, 2) } },
        { kind: 'pick', low: !long, ask: 'Welche Kerze zeigt das Ziel?', right: iTarget, ok: (i) => Math.abs(value(i, long) - target) <= 0.55 * a, lesson: 'seitwaerts', good: `Das Ziel ist der andere Rand bei ${m(target)}.`, bad: `Das Ziel ist der andere Rand, also das ${extreme(long)} bei ${m(target)}.`, after: all }],
      end: `${told(outcome(h4.slice(cut, until), long, stop, target), AFTER)} Vor einem echten Einstieg fehlen noch die Bestätigungskerze im 1-Stunden-Chart und der Platz für 1 : 2 nach Gebühren.${ONE}`,
    };
  };
  return search(h4, h4.length - AFTER, r, seen, make);
}
