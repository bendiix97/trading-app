// @ts-expect-error -- Node nur im Test
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- reines JavaScript
import { archive } from '../scripts/tageskerzen.mjs';
import index from '../public/training/index.json';
import { unpack } from '../src/archive';
import { LESSONS, type TrendId } from '../src/lessons';
import type { Step } from '../src/practice';
import { draw } from '../src/schoolChart';
import type { Bar } from '../src/signals';
import { DAY } from '../src/trend';
import { candidates, FIRST, KINDS, rOf, series, signedR, type Series } from '../src/trendTasks';

const m = (n: number) => String(n), end = Date.UTC(2026, 11, 25) / 1000;
const own = await Promise.all((['btc', 'eth', 'sol'] as const).map(async (c) => series(c, c, ((await archive(c)) as Bar[]).filter((b) => b.t < end).map((b) => ({ ...b, v: 0 })))));
const others = Object.keys(index.trend).map((k) => series(k, k, unpack(JSON.parse(readFileSync(new URL(`../public/training/trend-${k}.json`, import.meta.url), 'utf8')), DAY).bars));
const make = (id: TrendId, list: Series[]) => list.flatMap((s) => candidates(id, s).map((c) => ({ s, c, t: c.make(m, () => 0.4) })));
const right = (s: Step) => (s.kind === 'choice' ? s.right : s.right);
const iso = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
/** Regeln hier noch einmal unabhängig: Hoch und Tief aus den Tagen davor, EMA200 aus allen Schlusskursen. */
const span = (b: Bar[], i: number, n: number) => ({ high: Math.max(...b.slice(i - n, i).map((x) => x.h)), low: Math.min(...b.slice(i - n, i).map((x) => x.l)) });
const ema200 = (b: Bar[], i: number) => { let e = b.slice(0, 200).reduce((a, x) => a + x.c, 0) / 200; for (let k = 200; k <= i; k++) e += ((b[k]!.c - e) * 2) / 201; return e; };
const met = (b: Bar[], i: number) => { const c = b[i]!.c, x = span(b, i, 20), e = ema200(b, i); return c > x.high && c > e ? 'long' : c < x.low && c < e ? 'short' : 'keine'; };

describe('Übungen zur Trendfolge', () => {
  it('jede Aufgabe ist vollständig und lässt sich zeichnen', () => {
    for (const id of Object.keys(KINDS) as TrendId[]) for (const { s, c, t } of make(id, [...own, ...others.slice(0, 6)])) {
      expect(KINDS[id]).toContain(c.kind);
      expect(t.from).toBeGreaterThanOrEqual(0);
      expect(t.until).toBeLessThanOrEqual(s.bars.length);
      expect(t.cut).toBeLessThan(t.until + 1);
      for (const x of t.steps) {
        expect(Object.hasOwn(LESSONS, x.lesson)).toBe(true);
        if (x.kind === 'choice') { expect(x.options.filter(([o]) => o === x.right)).toHaveLength(1); expect(new Set(x.options.map(([, text]) => text)).size).toBe(x.options.length); }
        else expect(x.right).toBeLessThan(x.until! - t.from);
      }
    }
    const t = make('tf-regeln', own)[0]!.t;
    expect(draw({ bars: t.bars.slice(t.from, t.until), label: '', ...t.steps[2]!.after, averages: t.steps[2]!.lines!, price: m })).not.toContain('NaN');
  });
  it('Bedingungen, Stop und Ausstieg stimmen mit einer zweiten Rechnung überein', () => {
    const tasks = make('tf-regeln', own), pick = [...tasks.filter((x) => x.c.kind !== 'keine'), ...tasks.filter((x) => x.c.kind === 'keine').slice(0, 60)];
    expect(new Set(tasks.map((x) => x.c.kind))).toEqual(new Set(['long', 'short', 'keine']));
    for (const { s, t } of pick) {
      const i = t.cut - 1, side = met(s.bars, i);
      expect(right(t.steps[0]!)).toBe(side);
      expect(t.steps).toHaveLength(side === 'keine' ? 1 : 3);
      if (side === 'keine') continue;
      const long = side === 'long', stopStep = t.steps[1] as Step & { options: [string, string][] }, stop = Number(stopStep.options.find(([o]) => o === 'stop')![1]);
      expect(long ? stop < s.bars[i]!.c : stop > s.bars[i]!.c).toBe(true);
      let k = i + 1;
      for (; ; k++) { const b = s.bars[k]!, x = span(s.bars, k, 10); if (long ? b.l <= stop || b.c < x.low : b.h >= stop || b.c > x.high) break; }
      expect(right(t.steps[2]!)).toBe(k - t.from);
    }
  });
  it('Verlustserie: alle 11 Stellen, danach 6 Gewinne und 5 weitere Verluste, richtig ist immer Ja', () => {
    const tasks = make('tf-serie', own);
    expect(tasks).toHaveLength(11);
    expect(tasks.filter(({ t }) => t.end.includes('Diesmal ein Gewinn'))).toHaveLength(6);
    for (const { t } of tasks) {
      const rows = t.steps[0]!.rows!.slice(0, -1);
      expect(right(t.steps[0]!)).toBe('ja');
      expect(rows.length).toBeGreaterThanOrEqual(5);
      expect(rows.length).toBeLessThanOrEqual(7);
      expect(rows.every(([, r]) => r.startsWith('−'))).toBe(true);
      expect(t.steps[0]!.ask + t.intro).not.toMatch(/Gewinn/); // verrät den Ausgang nicht
    }
  });
  it('Gewinner halten: Nein, solange die Regel nicht erreicht ist, am Ausstiegstag Ja', () => {
    const tasks = make('tf-halten', own), hold = tasks.filter((x) => x.c.kind === 'nein');
    expect(hold.filter(({ t }) => t.end.includes('höher')).length).toBeGreaterThan(5);
    expect(hold.filter(({ t }) => t.end.includes('tiefer')).length).toBeGreaterThan(5);
    for (const { s, c, t } of tasks) {
      const i = t.cut - 1, long = t.intro.includes('Long'), x = span(s.bars, i, 10), out = long ? s.bars[i]!.c < x.low : s.bars[i]!.c > x.high;
      expect(out).toBe(c.kind === 'ja');
      expect(right(t.steps[0]!)).toBe(c.kind);
    }
  });
  it('Wiedereinstieg: Bitcoin 20.06.2023 und 23.08.2024 sind dabei, das erste kommt zuerst', () => {
    const tasks = make('tf-wieder', own), again = tasks.filter((x) => x.c.kind === 'ja');
    expect(again.map(({ s, t }) => `${s.key} ${iso(t.bars[t.cut - 1]!.t)}`)).toEqual(['btc 2023-06-20', 'btc 2024-08-23']);
    expect(again[0]!.c.key).toBe(FIRST);
    for (const { s, t } of tasks) { const side = met(s.bars, t.cut - 1); expect(right(t.steps[0]!)).toBe(side === 'keine' ? 'nein' : side); }
    expect(make('tf-wieder', others).filter((x) => x.c.kind === 'ja').length).toBeGreaterThan(20);
  });
  it('Ergebnis in R: Stop ist −1, Vorzeichen für Long und Short', () => {
    expect(rOf({ side: 'long', t: 0, entry: 100, stop: 90 }, 90)).toBeCloseTo(-1, 12);
    expect(rOf({ side: 'short', t: 0, entry: 100, stop: 110 }, 110)).toBeCloseTo(-1, 12);
    expect(signedR(rOf({ side: 'short', t: 0, entry: 100, stop: 110 }, 80))).toBe('+1,97 R');
  });
});
