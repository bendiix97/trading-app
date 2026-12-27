import { describe, expect, it } from 'vitest';
// @ts-expect-error: Skript ohne Typen
import { load, playRetest, run } from '../scripts/pbd-retest.mjs';
import { berlinHours, linesOf, STEP, wholeDay, type Lines } from '../src/pbd';
import type { Bar } from '../src/signals';

const T = Date.UTC(2024, 0, 10) / 1000; // Winter: Kerze 63 schließt um 17 Uhr
type Row = [o: number, h: number, l: number, c: number, v?: number];
const flipRow = ([o, h, l, c, v]: Row): Row => [200 - o, 200 - l, 200 - h, 200 - c, v];
const quiet: Bar[] = Array.from({ length: 21 }, (_, i) => ({ t: T - (21 - i) * STEP, o: 100, h: 100, l: 100, c: 100, v: 10 }));
const out: Row[] = [[104, 106.2, 104, 106, 10], [106, 107, 105.6, 106.5, 15]]; // zwei Schlüsse über dem VAH (105), eine Kerze laut
const test: Row = [106.5, 106.6, 104.9, 105.8]; // berührt den VAH, schließt darüber
for (const turn of [false, true]) describe(`Retest-${turn ? 'Short nach gescheitertem P' : 'Long nach gescheitertem b'}`, () => {
  const l = (form: string) => ({ open: 100, high: 120, low: 80, poc: turn ? 104 : 96, vah: 105, val: 95, form }) as Lines;
  const play = (at: number, rows: Row[], { form = turn ? 'P' : 'b', whole = true } = {}) => {
    let last = turn ? 96 : 104;
    const r = turn ? rows.map(flipRow) : rows, day = Array.from({ length: 96 }, (_, i): Bar => { const q = r[i - at] ?? [last, last, last, last]; last = q[3]; return { t: T + i * STEP, o: q[0], h: q[1], l: q[2], c: q[3], v: q[4] ?? 10 }; });
    return playRetest(l(form), quiet, day, whole ? wholeDay(T) : berlinHours(T));
  };
  const ends = (r: { events: { end: string }[] }) => r.events.map((e) => e.end);
  it('Einstieg erst beim Retest, Stop hinter der Einstiegskerze, Ziel am Vortagesrand', () => {
    const r = play(30, [...out, [106.5, 107, 106, 106.4], test, [106, 121, 105.7, 119]]);
    expect(r.trades).toMatchObject([{ i: 33, from: 31, side: turn ? 'short' : 'long', entry: turn ? 94.2 : 105.8, stop: turn ? 95.1 * 1.0005 : 104.9 * 0.9995, target: turn ? 80 : 120, how: 'target', out: 34 }]);
  });
  it('genau berühren reicht, knapp daneben nicht', () => {
    expect(ends(play(30, [...out, [106.5, 106.6, 105, 105.8]]))).toEqual(['Trade']);
    expect(ends(play(30, [...out, [106.5, 106.6, 105.01, 105.8]]))).toEqual(['kein Retest']);
  });
  it('Schluss auf der falschen Seite: verfallen, auch wenn später ein Retest käme', () => expect(ends(play(30, [...out, [106.5, 106.6, 104, 104.5], [104.5, 106, 104.4, 105.8]]))).toEqual(['verfallen']));
  it('ohne Volumen, mit nur einem Schluss oder bei anderer Form: nichts', () => {
    expect(ends(play(30, [out[0]!, [106, 107, 105.6, 106.5, 14.9], test]))).toEqual([]);
    expect(ends(play(30, [[104, 106.2, 104, 106, 30], [106, 106, 104, 104.5], test]))).toEqual([]);
    for (const form of ['D', 'unklar', turn ? 'b' : 'P']) expect(play(30, [...out, test], { form }).trades).toEqual([]);
  });
  it('1,5-Regel; der erste Retest verbraucht die Idee', () => expect(ends(play(30, [...out, [106.5, 119, 104.9, 118], [118, 118, 104.9, 105.8]]))).toEqual(['1,5-Regel']));
  it('Variante 1: Ausbruch vor 17 Uhr erlaubt, Einstieg erst ab 17 Uhr, Schluss um 23 Uhr', () => {
    expect(play(61, [...out, test], { whole: false }).trades).toMatchObject([{ i: 63, from: 62, how: 'time', out: 87 }]);
    expect(ends(play(60, [...out, test, test], { whole: false }))).toEqual(['Uhrzeit']);
    expect(ends(play(85, [...out, test], { whole: false }))).toEqual(['Uhrzeit']);
  });
  it('eine Position gleichzeitig', () => expect(ends(play(30, [...out, test, [105.8, 105.9, 104.86, 104.95], ...[[105, 106.2, 104.95, 106, 30], [106, 107, 105.6, 106.5, 30], [106.5, 106.6, 104.95, 105.8]] as Row[]]))).toEqual(['Trade', 'Position offen']));
});
it('kein Blick in die Zukunft: Mit abgeschnittenen Tagen bleibt alles Bisherige gleich', async () => {
  const days = await load();
  let n = 0;
  for (let d = 1; d < days.length; d++) {
    const p = days[d - 1].bars as Bar[], l = linesOf(p[0]!.o, Math.max(...p.map((b) => b.h)), Math.min(...p.map((b) => b.l)), days[d - 1].areas[50]), hours = wholeDay(days[d].t), full = playRetest(l, p, days[d].bars, hours);
    for (const t of full.trades) {
      const cut = (days[d].bars as Bar[]).map((b, i) => (i <= t.i ? b : { ...b, o: t.entry, h: t.entry, l: t.entry, c: t.entry }));
      expect(playRetest(l, p, cut, hours).trades.some((x: typeof t) => x.i === t.i && x.entry === t.entry && x.stop === t.stop)).toBe(true);
      n++;
    }
  }
  expect(n).toBe(run(days, wholeDay).trades.length);
});
