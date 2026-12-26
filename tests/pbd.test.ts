// @ts-expect-error: Node-Baustein, die App selbst braucht keine Node-Typen
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { berlinHours, DAY, formOf, linesOf, playDay, profile, rOf, settle, stats, STEP, valueArea, wholeDay, type Form, type Lines, type Setup, type Signal } from '../src/pbd';
import type { Bar } from '../src/signals';

const T = Date.UTC(2024, 0, 10) / 1000; // Winter: 17 Uhr ist 16 Uhr UTC, also schließt Kerze 63 um 17 Uhr
const lines = (form: Form, x: Partial<Lines> = {}): Lines => ({ open: 100, high: 120, low: 80, poc: 100, vah: 105, val: 95, form, ...x });
const quiet = (n: number, v = 10): Bar[] => Array.from({ length: n }, (_, i) => ({ t: T - (n - i) * STEP, o: 100, h: 100, l: 100, c: 100, v }));
type Row = [o: number, h: number, l: number, c: number, v?: number];
/** Ein Tag, der bei start ruht. Ab Kerze at kommen die angegebenen Kerzen, danach ruht er beim letzten Schluss. */
function day(start: number, at: number, rows: Row[]): Bar[] {
  let last = start;
  return Array.from({ length: 96 }, (_, i) => { const r = rows[i - at] ?? [last, last, last, last]; last = r[3]; return { t: T + i * STEP, o: r[0], h: r[1], l: r[2], c: r[3], v: r[4] ?? 10 }; });
}
const mirror = (list: Bar[]): Bar[] => list.map((b) => ({ ...b, o: 200 - b.o, h: 200 - b.l, l: 200 - b.h, c: 200 - b.c }));
const flip = (rows: Row[]): Row[] => rows.map(([o, h, l, c, v]) => [200 - o, 200 - l, 200 - h, 200 - c, v]);
const play = (form: Form, start: number, at: number, rows: Row[], x?: Partial<Lines>) => playDay(lines(form, x), quiet(21), day(start, at, rows), berlinHours(T));
const of = (r: { signals: Signal[] }, s: Setup) => r.signals.filter((x) => x.setup === s);

describe('Volumenprofil', () => {
  it('Prüfwerte: POC, VAH und VAL (Balken von oben, ab 1 gezählt)', () => {
    const at = (v: number[]) => valueArea(v).map((n) => n + 1);
    expect(at([6, 14, 24, 20, 13, 8, 6, 5, 4])).toEqual([3, 2, 5]);
    expect(at([3, 4, 5, 7, 10, 15, 25, 19, 12])).toEqual([7, 6, 9]);
    expect(at([3, 7, 12, 17, 23, 16, 11, 7, 4])).toEqual([5, 3, 7]);
  });
  it('verteilt das Volumen gleichmäßig und verliert nichts', () => {
    const b = (h: number, l: number, v: number): Bar => ({ t: 0, o: l, h, l, c: h, v });
    expect(profile([b(10, 0, 100)], 10).every((v) => Math.abs(v - 10) < 1e-9)).toBe(true);
    expect(profile([b(10, 0, 0), b(3, 1, 8), b(10, 10, 1), b(0, 0, 2)], 10)).toEqual([1, 0, 0, 0, 0, 0, 0, 4, 4, 2]);
    expect(profile([b(10, 0, 5), b(7.7, 3.1, 9)], 50).reduce((s, v) => s + v, 0)).toBeCloseTo(14, 9);
  });
  it('Linien: POC in der Mitte der Stufe, VAH und VAL am Rand', () => expect(linesOf(80, 120, 80, [2, 1, 4], 10)).toMatchObject({ poc: 110, vah: 116, val: 100, form: 'P' }));
  it('Form nach der festen Regel', () => {
    expect([formOf(81, 120, 80, 119), formOf(119, 120, 80, 81), formOf(81, 120, 80, 100), formOf(119, 120, 80, 100), formOf(100, 120, 80, 119), formOf(119, 120, 80, 119), formOf(80, 80, 80, 80)])
      .toEqual(['P', 'b', 'D', 'D', 'unklar', 'unklar', 'unklar']);
  });
});

describe('Setups', () => {
  const dip: Row[] = [[101, 101, 98, 99], [99, 99.5, 97, 98], [98, 101, 98, 100.5]];
  for (const [setup, form, turn] of [['A', 'P', false], ['B', 'b', true]] as const) it(`${setup}: Rücksetzer und Schluss zurück über den POC`, () => {
    const t = (r: Row[]) => (turn ? flip(r) : r), s = turn ? 99 : 101, stop = turn ? 103 * 1.0005 : 97 * 0.9995;
    const r = play(form, s, 64, t([...dip, [100.5, 121, 100, 120]]));
    expect(of(r, setup)).toEqual([{ i: 66, setup, side: turn ? 'short' : 'long', entry: turn ? 99.5 : 100.5, stop, target: turn ? 80 : 120, fail: null }]);
    expect(r.trades).toMatchObject([{ how: 'target', out: 67, price: turn ? 80 : 120 }]);
    expect(of(play(turn ? 'P' : 'b', s, 64, t(dip)), setup)[0]!.fail).toBe('Form');
    expect(of(play(form, s, 64, t([[101, 101, 94, 94.5], ...dip])), setup)[0]!.fail, 'Schluss hinter der Value Area').toBe('VAL/VAH');
    expect(of(play(form, s, 64, t([[101, 101, 94, 99], ...dip])), setup)[0]!.fail, 'nur der Docht').toBeNull();
  });
  const fall: Row[] = [[96, 96, 94, 94.5, 10], [94.5, 95, 93.5, 94, 15]];
  for (const [setup, form, turn] of [['C', 'P', false], ['D', 'b', true]] as const) it(`${setup}: zwei Schlüsse außerhalb mit Volumen`, () => {
    const t = (r: Row[]) => (turn ? flip(r) : r), s = turn ? 104 : 96, x = { poc: turn ? 96 : 104 }; // POC abseits, damit A und B nicht stören
    const r = play(form, s, 64, t(fall), x);
    expect(of(r, setup)).toEqual([{ i: 65, setup, side: turn ? 'long' : 'short', entry: turn ? 106 : 94, stop: turn ? 105 * 0.9995 : 95 * 1.0005, target: turn ? 120 : 80, fail: null }]);
    const vol = (a: number, b: number) => of(play(form, s, 64, t(fall.map((q, i) => [q[0], q[1], q[2], q[3], i ? b : a])), x), setup)[0]!.fail;
    expect(vol(10, 14.9)).toBe('Volumen');
    expect(vol(15, 10), 'eine der beiden Kerzen genügt').toBeNull();
    expect(of(play(form, s, 64, t(fall.slice(0, 1)).concat([[s, s, s, s]]), x), setup)).toHaveLength(0);
  });
  for (const [setup, turn] of [['E', false], ['F', true]] as const) it(`${setup}: Docht über den Rand, Schluss zurück`, () => {
    const t = (r: Row[]) => (turn ? flip(r) : r), s = turn ? 96 : 104, wick: Row = [104, 105.5, 104, 104.5], back: Row = [104.5, 104.6, 99, 104];
    const r = play('D', s, 64, t([wick, back]));
    expect(of(r, setup)).toEqual([{ i: 64, setup, side: turn ? 'long' : 'short', entry: turn ? 95.5 : 104.5, stop: turn ? 94.5 * 0.9995 : 105.5 * 1.0005, target: 100, fail: null }]);
    expect(r.trades).toMatchObject([{ how: 'target', price: 100 }]);
    expect(of(play('D', s, 64, t([wick, back, wick, back, wick, back])), setup).map((q) => q.fail)).toEqual([null, null, '2 je Rand']);
    const out: Row = [105, 106, 105, 105.6];
    expect(of(play('D', s, 5, t([out, out, wick])), setup).at(-1)!.fail, 'zwei Schlüsse außerhalb, schon am Morgen').toBe('D vorbei');
    expect(of(play('D', s, 5, t([out, wick])), setup).at(-1)!.fail).toBe('Uhrzeit');
  });
  it('1,5-Regel: genau 1,5 reicht, knapp darunter nicht', () => {
    const wick: Row[] = [[104, 105.5, 104, 104]], stop = 105.5 * 1.0005, need = 104 - 1.5 * (stop - 104);
    expect(of(play('D', 104, 64, wick, { poc: need - 1e-9 }), 'E')[0]!.fail).toBeNull();
    expect(of(play('D', 104, 64, wick, { poc: need + 0.001 }), 'E')[0]!.fail).toBe('1,5-Regel');
  });
  it('nur eine Position gleichzeitig', () => {
    const w: Row = [104, 105.5, 104, 104.5];
    const r = play('D', 104, 64, [w, w]); // gleiche Spitze, der Stop liegt knapp darüber
    expect(r.signals.map((s) => s.fail)).toEqual([null, 'Position offen']);
  });
});

describe('Ausstieg', () => {
  const s: Signal = { i: 0, setup: 'A', side: 'long', entry: 100, stop: 98, target: 104, fail: null }, short: Signal = { ...s, side: 'short', stop: 102, target: 96 };
  const b = (o: number, h: number, l: number, c: number): Bar => ({ t: 0, o, h, l, c, v: 1 });
  it('Stop und Ziel in derselben Kerze: Stop', () => { expect(settle(s, b(100, 105, 97, 104), 1, false)).toMatchObject({ how: 'stop', price: 98 }); expect(settle(short, b(100, 103, 95, 96), 1, true)).toMatchObject({ how: 'stop', price: 102 }); });
  it('Sprung über den Stop: schlechtere Eröffnung', () => { expect(settle(s, b(97, 97.5, 96, 97), 1, false)!.price).toBe(97); expect(settle(short, b(103, 104, 102.5, 103), 1, false)!.price).toBe(103); });
  it('sonst offen, am Ende zum Schlusskurs', () => { expect(settle(s, b(100, 103, 99, 101), 1, false)).toBeNull(); expect(settle(s, b(100, 103, 99, 101), 1, true)).toMatchObject({ how: 'time', price: 101 }); });
  it('R nach Gebühren', () => {
    expect(rOf({ ...s, price: 104 }, 0)).toBe(2);
    expect(rOf({ ...s, price: 104 })).toBeCloseTo(2 - 0.102 / 2, 9);
    expect(rOf({ ...short, price: 102 })).toBeCloseTo(-1 - 0.101 / 2, 9);
  });
  it('Auswertung mit größtem Rückgang', () => { expect(stats([1, -1, -1, 3, -2])).toMatchObject({ n: 5, wins: 2, sum: 0, drawdown: 2 }); expect(stats([-1, -1]).drawdown).toBe(2); expect(stats([])).toMatchObject({ n: 0, mean: 0, error: null }); });
});

describe('Uhrzeit', () => {
  it('17 bis 23 Uhr deutscher Zeit, Sommer, Winter und Umstellung', () => {
    const at = (y: number, m: number, d: number) => { const t = Date.UTC(y, m - 1, d) / 1000, h = berlinHours(t); return [(h.from - t) / 3600, (h.to - t) / 3600]; };
    expect(at(2024, 1, 10)).toEqual([16, 22]);
    expect(at(2024, 7, 10)).toEqual([15, 21]);
    expect([at(2024, 3, 30), at(2024, 3, 31), at(2024, 10, 26), at(2024, 10, 27)]).toEqual([[16, 22], [15, 21], [15, 21], [16, 22]]);
  });
  it('Die Signalkerze selbst muss ab 17 Uhr und vor 23 Uhr schließen', () => {
    const fail = (i: number) => of(play('D', 104, i, [[104, 105.5, 104, 104.5]]), 'E')[0]!.fail;
    expect([62, 63, 86, 87].map(fail)).toEqual(['Uhrzeit', null, null, 'Uhrzeit']);
  });
  it('um 23 Uhr ist Schluss, ohne Uhrzeit-Regel am Ende des UTC-Tages', () => {
    const bars = day(104, 80, [[104, 105.5, 104, 104.5]]);
    expect(play('D', 104, 80, [[104, 105.5, 104, 104.5]]).trades).toMatchObject([{ how: 'time', out: 87 }]);
    const r = playDay(lines('D'), quiet(21), bars, wholeDay(T));
    expect(r.trades).toMatchObject([{ how: 'time', out: 95 }]);
    expect(r.open).toBeNull();
  });
  it('Tageswechsel UTC: Eine Kerze um 23:45 UTC zählt zum Vortag, die um 0 Uhr zum neuen Tag', () => {
    expect(Math.floor((T - STEP) / DAY)).toBe(T / DAY - 1);
    for (const d of days.slice(0, 40)) { expect(d.t % DAY).toBe(0); expect(d.bars).toHaveLength(96); }
    days.slice(1).forEach((d, i) => expect(d.t - days[i]!.t).toBe(DAY));
  });
});

type Stored = { t: number; missing: number; areas: Record<'30' | '50' | '100', [number, number, number]>; bars: [number, number, number, number, number][] };
const days = (JSON.parse(readFileSync(new URL('../daten/pbd/2023.json', import.meta.url), 'utf8')) as Stored[]).map((d) => {
  const bars = d.bars.map(([o, h, l, c, v], i): Bar => ({ t: d.t + i * STEP, o, h, l, c, v }));
  return { t: d.t, bars, lines: linesOf(bars[0]!.o, Math.max(...bars.map((b) => b.h)), Math.min(...bars.map((b) => b.l)), d.areas[50]) };
});
describe('kein Blick in die Zukunft', () => {
  it('Egal was nach einer Kerze kommt: Alles bis dahin bleibt gleich (echte Tage 2023, an jeder Kerze)', () => {
    let seed = 7, found = 0;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let d = 1; d < days.length; d += 6) for (const form of ['P', 'b', 'D'] as const) {
      const l = { ...days[d - 1]!.lines, form }, before = days[d - 1]!.bars, bars = days[d]!.bars, hours = wholeDay(days[d]!.t), full = playDay(l, before, bars, hours);
      for (let cut = 1; cut < 96; cut += 5) {
        const other = bars.map((b, i) => { if (i < cut) return b; const o = l.low + random() * (l.high - l.low), c = l.low + random() * (l.high - l.low); return { t: b.t, o, c, h: Math.max(o, c) * 1.002, l: Math.min(o, c) * 0.998, v: random() * 5000 }; });
        const upTo = (r: typeof full) => ({ s: r.signals.filter((s) => s.i < cut), t: r.trades.filter((t) => t.out < cut) }), want = upTo(full);
        expect(upTo(playDay(l, before, other, hours))).toEqual(want);
        expect(upTo(playDay(l, before, bars.slice(0, cut), hours)), 'nur die bekannten Kerzen').toEqual(want);
        found += want.t.length;
      }
    }
    expect(found).toBeGreaterThan(50);
  });
  it('Gegenprobe: Der Vergleich merkt es, wenn sich eine bekannte Kerze ändert', () => {
    const w: Row = [104, 105.5, 104, 104.5];
    expect(play('D', 104, 64, [w]).signals).not.toEqual(play('D', 104, 64, [[104, 105.6, 104, 104.5]]).signals);
  });
  it('Gespiegelte Kurse ergeben gespiegelte Setups', () => {
    const rows: Row[] = [[101, 101, 98, 99], [98, 101, 98, 100.5], [100, 107, 94, 106], [106, 107, 105.5, 106, 30], [106, 106, 99, 99.5]], a = day(101, 60, rows), other = { A: 'B', B: 'A', C: 'D', D: 'C', E: 'F', F: 'E' };
    const x = playDay(lines('P'), quiet(21), a, wholeDay(T)), y = playDay(lines('b'), quiet(21), mirror(a), wholeDay(T));
    expect(x.signals.length).toBeGreaterThan(2);
    const kinds = (list: Signal[], f: (s: Setup) => string) => list.map((s) => `${s.i}${f(s.setup)}${s.fail}`).sort();
    expect(kinds(y.signals, (s) => s)).toEqual(kinds(x.signals, (s) => other[s]));
  });
});
