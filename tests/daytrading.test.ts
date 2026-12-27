import { describe, expect, it } from 'vitest';
import { berlinHours } from '../src/pbd';
import { atrLine, strategy } from '../src/trend';
// @ts-expect-error: Skript ohne Typen
import { beyond, costOf, down, frames, nyRange, passed, range99, run, verdict2, weeksOf } from '../scripts/daytrading.mjs';

const DAY = 86400, s = (x: string) => Date.parse(`${x}Z`) / 1000, FIRST = s('2024-01-01T00:00'), D = s('2024-02-07T00:00'), N = 50 * 1440; // D: Mittwoch
type Path = (time: string) => number;
/** Ruhige Tage: Kurs 100, um 0:30 Uhr einmal Hoch 102 und Tief 98. Spanne und ATR sind also 4. Am Testtag gilt path (Uhrzeit UTC), Hoch und Tief nur aus Eröffnung und Schluss. */
function data(path: Path, day = D, first = FIRST) {
  const d = new Float64Array(N * 5);
  for (let i = 0, before = 100; i < N; i++) {
    const t = first + i * 60, today = t >= day && t < day + DAY, c = today ? path(new Date(t * 1000).toISOString().slice(11, 16)) : 100, o = t % DAY ? before : 100, wild = !today && t % DAY === 1800;
    d.set([o, wild ? 102 : Math.max(o, c), wild ? 98 : Math.min(o, c), c, 1], i * 5);
    before = c;
  }
  return d;
}
const play = (idea: number, path: Path, day = D, first = FIRST) => run(idea, frames(data(path, day, first), first), day, day + DAY);
const at = (list: { at: number }[]) => list.map((t) => new Date(t.at * 1000).toISOString().slice(11, 16));

describe('Daytrading-Suche', () => {
  it('Kerzen und ATR wie im Rest des Projekts', () => {
    const f = frames(data(() => 100), FIRST);
    expect([f.m15.length, f.h4.length, f.d1.length]).toEqual([N / 15, N / 240, 50]);
    expect(f.d1[3]).toMatchObject({ t: FIRST + 3 * DAY, o: 100, h: 102, l: 98, c: 100 });
    expect(f.atrD[25]).toBeCloseTo(4, 9);
    expect(f.atrD.map((x: number) => x.toFixed(6))).toEqual(atrLine(f.d1).map((x) => x.toFixed(6)));
  });
  it('Idee 1: neuer Ausbruch über 0,5 Vortagesspannen, Einstieg nächste Eröffnung, Schluss 23 Uhr', () => {
    const [t, ...rest] = play(1, (x) => (x < '16:20' ? 100 : x < '21:59' ? 102.5 : 103));
    expect(rest).toEqual([]);
    expect(t).toMatchObject({ side: 'long', at: D + 16.5 * 3600, entry: 102.5, price: 103, how: 'time', until: D + 22 * 3600 });
    expect(t.stop).toBeCloseTo(100.5, 9);
    expect(play(1, (x) => (x < '16:20' ? 100 : 97.5))).toMatchObject([{ side: 'short', entry: 97.5 }]);
    expect(play(1, (x) => (x < '16:20' ? 100 : 102))).toEqual([]); // genau die Grenze reicht nicht
  });
  it('Genau an der Grenze zählt nicht, auch nicht durch Rundung im Rechner (ETH, 30.10.2023 und 19.12.2024)', () => {
    expect(beyond(3476.7, 3625.3, 0.5 * (3912.0 - 3614.8))).toBe(0);
    expect(beyond(1821.4, 1796.5, 0.5 * 49.799999999999955)).toBe(0);
    expect([beyond(102.1, 100, 2), beyond(97.9, 100, 2), beyond(101, 100, 2)]).toEqual([1, -1, 0]);
  });
  it('Idee 1: Ein alter Ausbruch zählt nicht, ein erneuter schon', () => {
    expect(play(1, (x) => (x < '14:00' ? 100 : 102.5))).toEqual([]);
    expect(at(play(1, (x) => (x < '14:00' ? 100 : x >= '17:00' && x < '17:15' ? 101 : 102.5)))).toEqual(['17:30']);
  });
  it('Zeitfenster: 17:00 und 21:00 Uhr zählen mit, davor und danach nicht. Auch im Sommer', () => {
    const from = (a: string) => (x: string) => (x < a ? 100 : 102.5);
    expect(at(play(1, from('15:45')))).toEqual(['16:00']);
    expect(play(1, from('15:44'))).toEqual([]);
    expect(at(play(1, from('19:46')))).toEqual(['20:00']);
    expect(play(1, from('20:00'))).toEqual([]);
    const S = s('2024-07-10T00:00'), F = S - 37 * DAY, [t] = play(1, from('14:50'), S, F);
    expect(t).toMatchObject({ at: S + 15 * 3600, until: S + 21 * 3600 });
    expect(berlinHours(S)).toEqual({ from: S + 15 * 3600, to: S + 21 * 3600 });
  });
  it('Höchstens ein Trade am Tag, auch nach einem Stop. Der Stop gilt ab der Einstiegsminute', () => {
    const list = play(1, (x) => (x < '16:20' ? 100 : x < '16:31' ? 102.5 : x < '17:20' ? 100 : 103));
    expect(list).toMatchObject([{ how: 'stop', until: D + 16.5 * 3600 + 120 }]);
    expect(list[0].price).toBeCloseTo(100.5, 9);
  });
  it('Sprung über den Stop: die schlechtere Eröffnung zählt', () => {
    const d = data((x) => (x < '16:20' ? 100 : 102.5)), i = (D + 17 * 3600 - FIRST) / 60;
    d.set([99, 99.5, 98, 99, 1], i * 5);
    expect(run(1, frames(d, FIRST), D, D + DAY)).toMatchObject([{ how: 'stop', price: 99 }]);
  });
  it('Idee 2: Spanne 9:30 bis 10:30 New York, Stop am anderen Ende, nur Montag bis Freitag', () => {
    const path: Path = (x) => (x === '14:40' ? 101 : x === '15:20' ? 99 : x < '16:20' ? 100 : 101.5);
    expect(play(2, path)).toMatchObject([{ side: 'long', at: D + 16.5 * 3600, entry: 101.5, stop: 99 }]);
    expect(play(2, path, D + 3 * DAY)).toEqual([]);
    expect(play(2, (x) => (x === '15:30' || x === '14:28' ? 110 : path(x)))).toMatchObject([{ stop: 99 }]); // außerhalb der Stunde zählt nicht
  });
  it('New Yorker Uhrzeit, auch wenn die Zeitumstellungen auseinanderliegen', () => {
    const utc = (d: string) => new Date(nyRange(s(`${d}T00:00`)) * 1000).toISOString().slice(11, 16);
    expect([utc('2024-02-07'), utc('2024-03-13'), utc('2024-07-10'), utc('2024-10-30'), utc('2024-11-05')]).toEqual(['14:30', '13:30', '13:30', '13:30', '14:30']);
  });
  it('Stop näher als 1 %: kein Trade, und der Tag ist vorbei', () => {
    const near: Path = (x) => (x === '14:40' ? 100.1 : x === '15:20' ? 99.9 : x < '16:20' ? 100 : x < '17:00' ? 100.5 : x < '17:20' ? 100 : 103);
    expect(play(2, near)).toEqual([]);
    expect(play(2, (x) => (x >= '16:20' && x < '17:00' ? 100 : near(x)))).toHaveLength(1);
  });
  it('Idee 3: nur um 17 Uhr, dafür auch ohne neuen Ausbruch', () => {
    expect(play(3, (x) => (x < '10:00' ? 100 : 97))).toMatchObject([{ side: 'short', at: D + 16 * 3600, entry: 97, stop: 99, how: 'time' }]);
    expect(play(3, (x) => (x < '16:05' ? 100 : 97))).toEqual([]);
    expect(play(3, (x) => (x < '10:00' ? 100 : 98))).toEqual([]);
  });
  it('Idee 4: gegen eine Bewegung von mehr als 1 ATR in 4 Stunden, Ziel in der Mitte', () => {
    const [t] = play(4, (x) => (x < '16:20' ? 100 : x < '18:00' ? 95 : 98));
    expect(t).toMatchObject({ side: 'long', at: D + 16.5 * 3600, entry: 95, target: 97.5, how: 'target', price: 97.5 });
    expect(t.stop).toBeCloseTo(93, 9);
    expect(play(4, (x) => (x < '16:20' ? 100 : 105))).toMatchObject([{ side: 'short', entry: 105, target: 102.5 }]);
    expect(play(4, (x) => (x < '16:20' ? 100 : 96))).toEqual([]);
    const slow: Path = (x) => (x < '12:00' ? 100 : x < '16:20' ? 97 : 95); // 5 vom Tagesbeginn, aber nur 2 bis 5 in 4 Stunden
    expect(play(4, slow)).toEqual([]);
  });
  it('Idee 4: Stop und Ziel in derselben Minute, der Stop zählt', () => {
    const d = data((x) => (x < '16:20' ? 100 : 95));
    d.set([95, 98, 92, 95, 1], ((D + 17 * 3600 - FIRST) / 60) * 5);
    const [t] = run(4, frames(d, FIRST), D, D + DAY);
    expect(t.how).toBe('stop');
    expect(t.price).toBeCloseTo(93, 9);
  });
  /** Zufälliger Kurs ohne Sprünge */
  const wander = (days: number, seed: number) => {
    const d = new Float64Array(days * 1440 * 5);
    let x = seed, p = 100, drift = 0, burst = 0; // burst: kurze heftige Bewegungen
    const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < days * 1440; i++) {
      if (i % 9000 === 0) drift = (rnd() - 0.5) * 0.0002;
      if (i % 700 === 0) burst = (rnd() - 0.5) ** 3 * 0.008;
      const c = p * (1 + drift + (i % 700 < 150 ? burst : 0) + (rnd() - 0.5) * 0.003);
      d.set([p, Math.max(p, c) * 1.0002, Math.min(p, c) * 0.9998, c, 1], i * 5);
      p = c;
    }
    return d;
  };
  it('Idee 5: gleiche Trades wie src/trend.ts, wenn Schluss gleich nächste Eröffnung ist', () => {
    const f = frames(wander(500, 7), FIRST), { done, open } = strategy(f.h4), mine = run(5, f, FIRST, FIRST + 500 * DAY);
    expect(done.length).toBeGreaterThan(15);
    expect(Math.min(...done.map((t) => Math.abs(t.stop / t.entry - 1)))).toBeGreaterThan(0.01);
    expect(new Set(done.map((t) => t.side + t.how)).size).toBe(4);
    const all = [...done, ...(open ? [{ ...open, price: f.h4.at(-1).c, how: 'time' }] : [])].filter((t) => t.t + 14400 < FIRST + 500 * DAY);
    expect(mine.map((t: { at: number; side: string; how: string }) => [t.at, t.side, t.how])).toEqual(all.map((t) => [t.t + 14400, t.side, t.how]));
    mine.forEach((t: { entry: number; stop: number; price: number }, i: number) => { for (const k of ['entry', 'stop', 'price'] as const) expect(t[k]).toBeCloseTo(all[i]![k], 6); });
  });
  it('Idee 5: Phase beginnt ohne Position und schließt am Ende', () => {
    const f = frames(wander(200, 7), FIRST), all = run(5, f, FIRST, FIRST + 200 * DAY), cut = Math.ceil(all[4].at / 14400) * 14400 + 14400, short = run(5, f, FIRST, cut);
    expect(all[4].until).toBeGreaterThan(cut);
    expect(short.at(-1)).toMatchObject({ at: all[4].at, how: 'time', until: cut });
    expect(run(5, f, cut, FIRST + 200 * DAY)[0].at).toBeGreaterThanOrEqual(cut);
  });
  it('Kein Blick in die Zukunft: Andere Kurse nach dem Einstieg ändern den Einstieg nicht', () => {
    const d = wander(360, 11);
    for (const idea of [1, 2, 3, 4, 5]) {
      const list = run(idea, frames(d, FIRST), FIRST + 40 * DAY, FIRST + 360 * DAY);
      expect(list.length).toBeGreaterThan(2);
      for (const t of list.slice(0, 3)) {
        const x = d.slice(), i = (t.at - FIRST) / 60;
        for (let k = i * 5 + 1; k < x.length; k++) if (k % 5 < 4) x[k]! *= 1.5;
        x[i * 5 + 2] = Math.min(x[i * 5]!, x[i * 5 + 2]!);
        const same = run(idea, frames(x, FIRST), FIRST + 40 * DAY, FIRST + 360 * DAY).find((y: { at: number }) => y.at === t.at);
        expect(same && [same.side, same.entry, same.stop, same.target]).toEqual([t.side, t.entry, t.stop, t.target]);
      }
    }
  });
  it('Kosten: 0,07 % je Seite, Funding fest für beide Richtungen, danach echt', () => {
    const t = { side: 'long', at: D, until: D + DAY / 2, entry: 100, stop: 98, price: 104 }, none = new Map();
    expect(costOf(t, none)).toMatchObject({ gross: 2, funding: 0.015, real: 0 });
    expect(costOf(t, none).net).toBeCloseTo((4 - 204 * 0.0007 - 0.015) / 2, 9);
    expect(costOf({ ...t, side: 'short', stop: 102 }, none)).toMatchObject({ gross: -2, funding: 0.015 });
    const L = s('2026-01-05T10:30'), real = new Map([[L - 1800, 0.02], [L + 1800, 0.04]]), x = { ...t, at: L, until: L + 3600 };
    expect(costOf(x, real).funding).toBeCloseTo(0.03, 9);
    expect(costOf({ ...x, side: 'short' }, real).funding).toBeCloseTo(-0.03, 9);
    expect(costOf({ ...x, until: L + 2 * 3600 }, real)).toMatchObject({ holes: 1 });
    expect(costOf({ ...x, until: L + 2 * 3600 }, real).funding).toBeCloseTo(0.01 + 0.04 + (0.03 / 24) * 0.5, 9);
  });
  const t = (net: number, year: number, coin: string, until = 0) => ({ net, coin, until, at: Date.UTC(year, 5, 1) / 1000 });
  it('Phase 1: Jede Bedingung kann allein durchfallen', () => {
    const base = [...Array(50)].flatMap((_, i) => [t(0.1, 2023, 'btc', i), t(0.1, 2024, 'eth', i)]);
    expect(passed(base).ok).toBe(true);
    expect(passed(base.slice(1))).toMatchObject({ ok: false, count: false, years: true, coins: true, best: true });
    expect(passed([...base, t(-6, 2024, 'btc')])).toMatchObject({ ok: false, years: false });
    expect(passed(base.map((x) => ({ ...x, coin: 'btc' })))).toMatchObject({ ok: false, count: true, years: true, coins: false, best: true });
    expect(passed(base.map((x, i) => ({ ...x, net: i < 4 ? 30 : -0.5 })))).toMatchObject({ ok: false, years: true, coins: true, best: false });
  });
  it('Rückgang nach Ausstieg sortiert', () => { expect(down([t(-3, 2023, 'btc', 30), t(2, 2023, 'btc', 10), t(-1, 2023, 'eth', 20), t(5, 2023, 'btc', 40)])).toBe(4); });
  it('Phase 2: Bereich aus ganzen Wochen und Urteil', () => {
    const weeks = weeksOf(s('2025-01-01T00:00'), s('2026-12-27T00:00'));
    expect(weeks[0]).toBe(s('2024-12-30T00:00'));
    expect(weeks.at(-1)).toBe(s('2026-12-21T00:00'));
    expect(weeks).toHaveLength(104);
    const one = weeks.map((w: number) => ({ net: 0.5, at: w + 3 * DAY }));
    expect(range99(one, weeks)).toEqual([0.5, 0.5]);
    const pairs = one.flatMap((x: { at: number }, i: number) => [1, 2, 3].map(() => ({ ...x, net: i % 2 ? 1 : -1 }))); // drei Coins gleichzeitig zählen wie einer
    const [a, b] = range99(pairs, weeks);
    expect(b - a).toBeGreaterThan(0.4);
    expect([verdict2(0.2, [0.01, 0.4]), verdict2(0.2, [-0.1, 0.4]), verdict2(-0.2, [-0.5, 0.1])]).toEqual(['Bestanden', 'Kandidat', 'durchgefallen']);
  });
});
