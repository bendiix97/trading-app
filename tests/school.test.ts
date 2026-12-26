import { describe, expect, it } from 'vitest';
import { fourHours, readPiece } from '../src/archive';
import old from '../public/kerzen/btc-0.json';
import piece from '../public/kerzen/btc-10.json';
import type { Fees } from '../src/calc';
import { LESSONS, pullbackBars } from '../src/lessons';
import { outcome, rangeTask, tradeTask, trendTask, why, type Task } from '../src/practice';
import { draw, slotOf } from '../src/schoolChart';
import { checkSetup, HOUR, marketPhase, type Bar } from '../src/signals';

const random = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
// Zufällige, aber immer gleiche Kerzen: erst 1 Stunde, daraus 4 Stunden wie bei Kraken
function market(seed: number, wave: number): { h1: Bar[]; h4: Bar[] } {
  const r = random(seed), h1: Bar[] = [];
  let p = 1000;
  for (let i = 0; i < 2880; i++) {
    const o = p;
    p = Math.max(200, o + (r() - 0.5) * 8 + Math.cos(i / 7) * wave + Math.cos(i / 150) * 1.2);
    h1.push({ t: i * HOUR, o, c: p, h: Math.max(o, p) + r() * 2, l: Math.min(o, p) - r() * 2, v: 1 });
  }
  const h4 = Array.from({ length: 720 }, (_, i) => { const x = h1.slice(i * 4, i * 4 + 4); return { t: x[0]!.t, o: x[0]!.o, c: x[3]!.c, h: Math.max(...x.map((b) => b.h)), l: Math.min(...x.map((b) => b.l)), v: 4 }; });
  return { h1: h1.slice(-720), h4 };
}
const fees: Fees = { entry: 0.05, stop: 0.05, target: 0.02, open: 0 }, m = (n: number) => n.toFixed(1);
const all = (make: (seen: number[]) => Task | null) => { const seen: number[] = [], out: Task[] = []; for (let t = make(seen); t; t = make(seen)) { seen.push(t.bars[t.cut - 1]!.t); out.push(t); } return out; };
const sets = [1, 2, 3, 4, 5, 6].map((s) => market(s * 77, 1 + s / 2));

describe('Übungen', () => {
  it('Marktphase: Lösung ist, was die Signale zum damaligen Zeitpunkt sagen', () => {
    const tasks = sets.flatMap(({ h4 }) => all((s) => trendTask(h4, m, random(5), s, null)));
    expect(tasks.length).toBeGreaterThan(40);
    for (const t of tasks) {
      const s = t.steps[0]!;
      expect(s.kind === 'choice' && s.right).toBe(marketPhase(t.bars.slice(0, t.cut)).phase);
      expect(t.until).toBeLessThanOrEqual(t.bars.length);
      for (const p of s.after.points ?? []) expect(p.i).toBeGreaterThanOrEqual(0);
    }
    expect(new Set(tasks.map((t) => (t.steps[0] as { right: string }).right)).size).toBeGreaterThanOrEqual(3);
  });
  it('Trade: Lösung passt zur Prüfung der Signale, die Zukunft fließt nicht ein', () => {
    let full = 0;
    for (const { h1, h4 } of sets) for (const t of all((s) => tradeTask(h1, h4, fees, 1, m, random(9), s, null))) {
      const cut = t.bars.slice(0, t.cut), end = cut.at(-1)!.t + HOUR, s = checkSetup(h4.filter((b) => b.t + 4 * HOUR <= end), cut, fees, true, m, 1);
      const yes = (id: string) => s.conditions.find((c) => c.id === id)!.state === 'yes';
      const [a, stop] = t.steps as any[], room = t.steps.at(-1) as any, wall = t.steps.length === 4 ? (t.steps[2] as any) : null; // eslint-disable-line
      expect(a.right).toBe(yes('confirm') ? 'ja' : 'nein');
      expect(yes('confirm') ? [3, 4] : [1]).toContain(t.steps.length);
      if (!stop) continue;
      full++;
      const long = s.side === 'long', at = (i: number) => t.bars[t.from + i]!;
      expect(long ? at(stop.right).l : at(stop.right).h).toBeCloseTo(s.stop! + (long ? 0.1 : -0.1) * s.atrH, 6);
      expect(stop.ok(stop.right)).toBe(true);
      if (wall) {
        expect(long ? at(wall.right).h : at(wall.right).l).toBe(long ? s.info.lastHigh : s.info.lastLow);
        expect(wall.ok(wall.right)).toBe(true);
        expect(stop.ok(wall.right)).toBe(false);
      } else expect(room.right).toBe('ja');
      expect(room.right).toBe(yes('room') ? 'ja' : 'nein');
    }
    expect(full).toBeGreaterThan(3);
  });
  it('Range: Stop außerhalb, Ziel am anderen Rand', () => {
    const wave = (i: number) => 1000 + 40 * Math.sin(i / 2);
    const h4 = Array.from({ length: 400 }, (_, i): Bar => { const o = wave(i - 1), c = wave(i); return { t: i * 4 * HOUR, o, c, h: Math.max(o, c) + 1, l: Math.min(o, c) - 1, v: 1 }; });
    const tasks = [3, 4, 5, 6].flatMap((seed) => all((s) => rangeTask(h4, m, random(seed), s, null)));
    const kinds = tasks.map((t) => (t.steps[0] as { right: string }).right);
    expect(new Set(kinds)).toEqual(new Set(['unten', 'oben', 'mitte']));
    for (const t of tasks) if (t.steps.length > 1) {
      const [, stop, target] = t.steps as [any, any, any]; // eslint-disable-line
      const [entry, s, z] = target.after.levels.map((l: { y: number }) => l.y);
      expect((entry - s) * (z - entry)).toBeGreaterThan(0);
      expect(stop.ok(target.right)).toBe(false);
    }
  });
  it('was zuerst kam', () => {
    const b = (l: number, h: number): Bar => ({ t: 0, o: l, c: h, h, l, v: 0 });
    expect(outcome([b(95, 105), b(80, 99)], true, 90, 110)).toBe('stop');
    expect(outcome([b(95, 111), b(80, 99)], true, 90, 110)).toBe('target');
    expect(outcome([b(80, 111)], true, 90, 110)).toBe('both');
    expect(outcome([b(95, 105)], true, 90, 110)).toBe('open');
    expect(outcome([b(95, 111)], false, 110, 90)).toBe('stop');
  });
  it('begründet eine unklare Phase', () => {
    const i = { ...marketPhase(sets[0]!.h4), phase: 'unclear' as const, highs: [10, 9] as [number, number], lows: [1, 2] as [number, number] };
    expect(why(i, m)).toContain('enger');
  });
});

describe('Archiv', () => {
  it('liest die Kerzen so, wie Kraken sie liefert', () => {
    const { h1, h4 } = readPiece(piece);
    expect(readPiece(old).h1[0]).toEqual({ t: 1582718400, o: 9193.5, h: 9279.5, l: 9186.5, c: 9269.5, v: 0 }); // PI_XBTUSD, 26.02.2020, 12 Uhr UTC
    expect(h1.every((b, i) => b.l > 0 && b.l <= Math.min(b.o, b.c) && b.h >= Math.max(b.o, b.c) && (!i || b.t - h1[i - 1]!.t === HOUR))).toBe(true);
    expect(h4.every((b) => b.t % (4 * HOUR) === 0)).toBe(true);
  });
  it('fasst nur volle vier Stunden zusammen', () => {
    const b = (i: number): Bar => ({ t: i * HOUR, o: i, c: i + 1, h: i + 2, l: i - 1, v: 0 });
    expect(fourHours([3, 4, 5, 6, 7, 8, 9].map(b))).toEqual([{ t: 4 * HOUR, o: 4, c: 8, h: 9, l: 3, v: 0 }]);
  });
  it('lehnt Kaputtes ab', () => { for (const x of [null, {}, { ...piece, d: [1, 2, 3] }, { ...piece, t: 5 }, { ...piece, d: ['1', 1, 1, 1] }]) expect(() => readPiece(x)).toThrow(); });
});

describe('Lektionen', () => {
  it('Beispiel zur Bestätigungskerze erfüllt die Regel', () => expect(pullbackBars.at(-1)!.c).toBeGreaterThan(pullbackBars.at(-2)!.h));
  it('jedes Bild lässt sich zeichnen, nirgends „kaufen“', () => {
    for (const l of Object.values(LESSONS)) {
      for (const p of l.pictures) expect(draw(p)).not.toMatch(/NaN|undefined|Infinity/);
      expect(JSON.stringify(l)).not.toMatch(/(?<!Ver)kaufen|verkaufen/i);
    }
  });
  it('Finger zu Kerze', () => { expect(slotOf(0, 340, 10, false)).toBe(0); expect(slotOf(339, 340, 10, false)).toBe(9); expect(slotOf(999, 340, 60, true)).toBe(59); });
});
