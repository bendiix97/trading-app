// Übungen zur Trendfolge an echten alten Tageskursen. Richtig ist, was die Regeln in trend.ts sagen. Kein Zugriff auf Anzeige oder Netz.
import { perCoin, type Side } from './calc';
import { dec } from './format';
import type { LessonId, TrendId } from './lessons';
import type { AverageName, Marks } from './schoolChart';
import type { Bar } from './signals';
import { facts, strategy, type Closed, type Facts, type Position } from './trend';

interface Base { ask: string; good: string; bad: string; lesson: LessonId; after: Marks; before?: Marks; rows?: [string, string][]; until?: number; lines?: Line[] } // before: Marken schon während der Frage · rows: Angaben zur Frage · until: so weit sind die Kerzen hier zu sehen · lines: Linien nach der Antwort
interface Line { values: number[]; name: AverageName }
export type Step = Base & ({ kind: 'choice'; options: [string, string][]; right: string } | { kind: 'pick'; low: boolean; right: number; ok: (i: number) => boolean });
/** bars: alle Kerzen. Zu sehen ist from bis cut, erst am Ende auch until. Alle Nummern in Marken und Schritten zählen ab from. */
export interface Task { id: TrendId; bars: Bar[]; from: number; cut: number; until: number; averages: Line[]; intro: string; steps: Step[]; end: string }

export interface Series { key: string; name: string; bars: Bar[]; all: (Facts | null)[]; done: Closed[]; open: Position | null }
export function series(key: string, name: string, bars: Bar[]): Series { const all = facts(bars); return { key, name, bars, all, ...strategy(bars, all) }; }
/** key: diese Stelle, damit sie erst wiederkommt, wenn alles dran war. kind: gesuchte Lösung. */
export interface Candidate { key: string; kind: string; make: (m: (n: number) => string, r: () => number) => Task }
/** Welche Lösungen gemischt drankommen. */
export const KINDS: Record<TrendId, readonly string[]> = { 'tf-regeln': ['long', 'short', 'keine'], 'tf-serie': ['ja'], 'tf-halten': ['nein', 'nein', 'nein', 'ja'], 'tf-wieder': ['ja', 'nein'] };

const FEES = { entry: 0.05, stop: 0.05, target: 0.02, open: 0 }; // wie im Backtest, je Seite 0,05 %
/** Ergebnis in R nach Gebühren. Funding gibt es für alte Jahre nicht, deshalb fehlt es hier. */
export function rOf(p: Position, price: number): number {
  const { openFee, loss } = perCoin(p.entry, p.stop, FEES);
  return ((p.side === 'long' ? price - p.entry : p.entry - price) - openFee - (price * FEES.stop) / 100) / loss;
}
export const signedR = (r: number) => `${r < -0.004 ? '−' : r > 0.004 ? '+' : ''}${dec(Math.abs(r))} R`;
const day = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', dateStyle: 'medium' });
export const dayOf = (t: number) => day.format(t * 1000);
const word = (s: Side) => (s === 'long' ? 'Long' : 'Short');
const ENDS = { stop: 'Stop berührt', trail: '10-Tage-Ausstieg' } as const;
const COST = 'nach Gebühren, ohne Funding';
const ONE = 'Ein einzelner Ausgang sagt nichts über die Regel.';

export function candidates(id: TrendId, s: Series): Candidate[] {
  const { bars, all, done, open } = s, index = new Map(bars.map((b, i) => [b.t, i])), at = (t: number) => index.get(t)!;
  const e200 = (from: number, until: number) => [{ name: 200 as const, values: all.slice(from, until).map((f) => f?.ema200 ?? NaN) }];
  /** Mitlaufende Ausstiegsmarke, sichtbar ab dem Tag nach dem Einstieg */
  const marks10 = (side: Side, from: number, start: number, until: number) => [{ name: 10 as const, values: Array.from({ length: until - from }, (_, k) => { const f = all[from + k]; return f && from + k > start ? (side === 'long' ? f.low10 : f.high10) : NaN; }) }];
  const task = (from: number, cut: number, until: number, intro: string, steps: Step[], end: string): Task => ({ id, bars, from, cut, until: Math.min(until, bars.length), averages: e200(from, Math.min(until, bars.length)), intro, steps, end });
  const entryLines = (p: Position, from: number): NonNullable<Marks['levels']> => { const x = Math.max(0, at(p.t) - from); return [{ y: p.entry, text: 'Einstieg', from: x }, { y: p.stop, text: 'Stop', tone: 'down', from: x }]; };
  const range20 = (f: Facts): NonNullable<Marks['levels']> => [{ y: f.high20, text: '20-Tage-Hoch' }, { y: f.low20, text: '20-Tage-Tief' }];
  const compare = (f: Facts, m: (n: number) => string) => `Schluss ${m(f.close)}, 20-Tage-Hoch ${m(f.high20)}, 20-Tage-Tief ${m(f.low20)}, EMA200 ${m(f.ema200)}. Long ${f.long.met}/2, Short ${f.short.met}/2.`;

  if (id === 'tf-regeln') {
    const conditions = (i: number, from: number, m: (n: number) => string): Step => {
      const f = all[i]!, right = f.long.met === 2 ? 'long' : f.short.met === 2 ? 'short' : 'keine';
      return {
        kind: 'choice', ask: 'Liegen die Bedingungen für einen Einstieg vor?', options: [['long', 'Long 2/2'], ['short', 'Short 2/2'], ['keine', 'Weder noch']], right, lesson: 'tf-einstieg',
        rows: [['Tagesschluss', m(f.close)], ['EMA200', m(f.ema200)]], before: { points: [{ i: i - 20 - from, high: true, text: 'ab hier 20 Tage' }] }, good: compare(f, m), bad: compare(f, m), after: { levels: range20(f) },
      };
    };
    const out: Candidate[] = done.filter((d) => at(d.out) - at(d.t) >= 3 && at(d.out) - at(d.t) <= 45).map((d) => ({
      key: `${s.key}-${d.t}`, kind: d.side, make: (m, r) => {
        const i = at(d.t), o = at(d.out), from = i - 24, f = all[i]!, x = all[o]!, long = d.side === 'long', sign = long ? 1 : -1, until = Math.min(o + 5, bars.length), lines = entryLines(d, from), b = bars[o]!;
        const wrong = [d.entry - sign * f.atr, d.entry + sign * 2 * f.atr, d.entry - sign * 4 * f.atr].filter((v) => v > 0);
        const options = [d.stop, ...wrong].map((v, k): [string, string] => [k ? `x${k}` : 'stop', m(v)]).map((v) => [r(), v] as const).sort((a, c) => a[0] - c[0]).map(([, v]) => v);
        const stopText = `2 × ATR sind ${m(2 * f.atr)}. ${word(d.side)}: ${m(d.entry)} ${long ? 'minus' : 'plus'} ${m(2 * f.atr)} = ${m(d.stop)}.`;
        const mark = long ? x.low10 : x.high10, exitText = d.how === 'stop'
          ? `Am ${dayOf(d.out)} berührte das ${long ? 'Tief' : 'Hoch'} (${m(long ? b.l : b.h)}) den Stop (${m(d.stop)}).`
          : `Am ${dayOf(d.out)} schloss der Kurs bei ${m(b.c)} und damit ${long ? 'unter dem 10-Tage-Tief' : 'über dem 10-Tage-Hoch'} (${m(mark)}). Die gestrichelte Linie zeigt diese Marke.`;
        return task(from, i + 1, until, 'Tageschart. Du siehst den Stand nach dem letzten Tagesschluss. Die Linie ist die EMA200, wenn sie in der Nähe liegt.', [
          conditions(i, from, m),
          { kind: 'choice', ask: 'Wo liegt der Stop?', options, right: 'stop', lesson: 'tf-stop', rows: [['Einstieg (Tagesschluss)', m(d.entry)], ['ATR(20)', m(f.atr)]], before: { levels: lines.slice(0, 1) }, good: stopText, bad: stopText, after: { levels: lines } },
          { kind: 'pick', low: long, ask: 'Wann endet der Trade? Tippe auf die Kerze.', right: o - from, ok: (k) => k === o - from, lesson: 'tf-ausstieg', until, before: { levels: lines }, good: exitText, bad: exitText, after: { levels: lines, band: { i: o - from, tone: rOf(d, d.price) > 0 ? 'up' : 'down' } }, lines: marks10(d.side, from, i, until) },
        ], `${ENDS[d.how]}: ${signedR(rOf(d, d.price))} ${COST}. ${ONE}`);
      },
    }));
    // Tage ohne Einstieg, die knapp aussehen: Ausbruch auf der falschen Seite der EMA200 oder Schluss kurz vor der Marke
    all.forEach((f, i) => {
      if (!f || f.long.met === 2 || f.short.met === 2 || i + 15 >= bars.length) return;
      if (!f.long.breakout && !f.short.breakout && f.high20 - f.close > 0.4 * f.atr && f.close - f.low20 > 0.4 * f.atr) return;
      out.push({ key: `${s.key}-${f.t}`, kind: 'keine', make: (m) => task(i - 24, i + 1, i + 15, 'Tageschart. Du siehst den Stand nach dem letzten Tagesschluss. Die Linie ist die EMA200, wenn sie in der Nähe liegt.', [conditions(i, i - 24, m)], 'So ging es weiter. Ohne 2/2 gibt es keinen Einstieg, auch wenn der Kurs danach gut gelaufen wäre.') });
    });
    return out;
  }

  if (id === 'tf-serie') {
    // Jede Stelle mit 5 bis 7 Verlusten davor, auch wenn danach wieder ein Verlust kam. Nur beendete Serien zu zeigen, wäre geschönt: Danach käme immer ein Gewinn.
    let lost = 0;
    return done.flatMap((d, k): Candidate[] => {
      const n = lost, before = done.slice(k - n, k);
      lost = rOf(d, d.price) <= 0 ? lost + 1 : 0;
      if (n < 5 || n > 7) return [];
      return [{ key: `${s.key}-${d.t}`, kind: 'ja', make: () => {
        const i = at(d.t), o = at(d.out), from = i - 30, until = o + 4, f = all[i]!, lines = entryLines(d, from);
        const text = `Die Bedingungen sind erfüllt, also steigt die Strategie ein. Die Regel fragt nicht, wie die letzten Trades ausgingen.`;
        return task(from, i + 1, until, `Die letzten ${n} Trades der Strategie waren alle Verluste. Heute sind die Bedingungen ${word(d.side)} 2/2.`, [{
          kind: 'choice', ask: 'Nimmst du den nächsten Einstieg?', options: [['ja', 'Ja'], ['nein', 'Nein']], right: 'ja', lesson: 'tf-dranbleiben',
          rows: [...before.map((x): [string, string] => [`${word(x.side)}, ${dayOf(x.t)}`, signedR(rOf(x, x.price))]), ['Zusammen', signedR(before.reduce((a, x) => a + rOf(x, x.price), 0))]],
          before: { levels: range20(f) }, good: text, bad: text, after: { levels: lines }, lines: marks10(d.side, from, i, Math.min(until, bars.length)),
        }], `${ENDS[d.how]}: ${signedR(rOf(d, d.price))} ${COST}. ${rOf(d, d.price) > 0 ? 'Diesmal ein Gewinn. Es hätte auch der nächste Verlust sein können.' : 'Wieder ein Verlust. Auch das gehört zur Strategie.'}`);
      } }];
    });
  }

  if (id === 'tf-halten') return done.flatMap((d) => {
    const i = at(d.t), o = at(d.out), final = rOf(d, d.price);
    const first = (goal: number) => { for (let k = i + 1; k < o; k++) if (rOf(d, bars[k]!.c) >= goal) return k; return null; };
    const make = (k: number, exit: boolean) => (m: (n: number) => string): Task => {
      const long = d.side === 'long', from = i - 10, now = rOf(d, bars[k]!.c), f = all[k]!, mark = long ? f.low10 : f.high10, until = o + (exit ? 16 : 4), lines = entryLines(d, from), side = long ? 'unter' : 'über', M = `10-Tage-${long ? 'Tief' : 'Hoch'}`;
      const text = exit ? `Der Tag schloss bei ${m(f.close)}, also ${side} dem ${M} (${m(mark)}). Die Ausstiegsregel ist erreicht.` : `Der Tag schloss bei ${m(f.close)}, also nicht ${side} dem ${M} (${m(mark)}). Auch der Stop ist nicht erreicht. Die Regel hält den Trade.`;
      return task(from, k + 1, until, `Ein ${word(d.side)}-Trade der Strategie läuft seit ${k - i} Tagen.`, [{
        kind: 'choice', ask: 'Steigst du jetzt aus?', options: [['ja', 'Ja, aussteigen'], ['nein', 'Nein, halten']], right: exit ? 'ja' : 'nein', lesson: 'tf-ausstieg', rows: [['Stand jetzt', signedR(now)], ['Tagesschluss', m(f.close)], [M, m(mark)]],
        before: { levels: lines }, good: text, bad: text, after: { levels: lines }, lines: marks10(d.side, from, i, Math.min(until, bars.length)),
      }], exit ? `Endergebnis: ${signedR(final)} ${COST}. Rechts siehst du, wie der Kurs danach weiterlief.` : `${ENDS[d.how]} am ${dayOf(d.out)}. Endergebnis: ${signedR(final)} ${COST}. Beim Zwischenstand waren es ${signedR(now)}, der Trade endete also ${final > now ? 'höher' : 'tiefer'}. ${ONE}`);
    };
    // Ausgewählt nach dem Zwischenstand, nicht nach dem Ende: So sind auch Trades dabei, die danach wieder abgaben.
    const out = [3, 5, 10].flatMap((g): Candidate[] => { const k = first(g); return k === null ? [] : [{ key: `${s.key}-${d.t}-${g}`, kind: 'nein', make: make(k, false) }]; });
    return out.length && d.how === 'trail' ? [...out, { key: `${s.key}-${d.t}-ende`, kind: 'ja', make: make(o, true) }] : out;
  });

  // Wiedereinstieg: der Stop wurde heute berührt. Schließt der Tag trotzdem mit 2/2, beginnt sofort der nächste Trade.
  return done.flatMap((d, k): Candidate[] => {
    const o = at(d.out), next: Position | null = done[k + 1] ?? open, again = next?.t === d.out, f = all[o]!;
    if (d.how !== 'stop' || (!again && o + 15 >= bars.length)) return [];
    return [{ key: `${s.key}-${d.out}`, kind: again ? 'ja' : 'nein', make: (m) => {
      const from = Math.max(o - 45, Math.min(at(d.t) - 5, o - 25)), side = again ? next!.side : null, end = again ? done[k + 1] ?? null : null, until = again ? (end ? at(end.out) + 4 : bars.length) : o + 15;
      const text = `${compare(f, m)} ${again ? 'Der alte Trade ist vorbei und 2/2 erfüllt. Deshalb zählt schon derselbe Tagesschluss als neuer Einstieg.' : 'Ohne 2/2 gibt es keinen neuen Einstieg.'}`;
      const ending = again ? (end ? `Der neue Trade: ${ENDS[end.how]} am ${dayOf(end.out)}, ${signedR(rOf(end, end.price))} ${COST}. ${ONE}` : 'Der neue Trade läuft am Ende der Daten noch.') : next ? `Der nächste Einstieg der Strategie war ein ${word(next.side)} am ${dayOf(next.t)}.` : 'Bis zum Ende der Daten kam kein neuer Einstieg.';
      return task(from, o + 1, until, `Heute wurde der Stop eines ${word(d.side)}-Trades berührt: ${signedR(rOf(d, d.price))}. Jetzt ist der Tag zu Ende.`, [{
        kind: 'choice', ask: 'Steigst du zu diesem Tagesschluss neu ein?', options: [['long', 'Ja, Long'], ['short', 'Ja, Short'], ['nein', 'Nein']], right: side ?? 'nein', lesson: 'tf-einstieg',
        rows: [['Tagesschluss', m(f.close)], ['20-Tage-Hoch', m(f.high20)], ['20-Tage-Tief', m(f.low20)], ['EMA200', m(f.ema200)]],
        before: { levels: [{ y: d.stop, text: 'alter Stop', tone: 'down', from: Math.max(0, at(d.t) - from) }] }, good: text, bad: text, after: { levels: again ? entryLines(next!, from) : range20(f) }, ...(again ? { lines: marks10(next!.side, from, o, Math.min(until, bars.length)) } : {}),
      }], ending);
    } }];
  });
}
/** Das bekannte Beispiel kommt beim Wiedereinstieg zuerst: Bitcoin, 20.06.2023. */
export const FIRST = `btc-${Date.UTC(2023, 5, 20) / 1000}`;
