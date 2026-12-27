import { describe, expect, it } from 'vitest';
// @ts-expect-error: Skript ohne Typen
import { lines, meter, mirrored, period, random, summary } from '../scripts/pbd-hoeher.mjs';
// @ts-expect-error: Skript ohne Typen
import { pack, unpack } from '../scripts/pbd-minuten.mjs';
import { linesOf, profile, valueArea } from '../src/pbd';

const s = (x: string) => Date.parse(`${x}T00:00:00Z`) / 1000;
const flat = (...p: [number, number][]) => new Float64Array(p.flatMap(([l, h]) => [(l + h) / 2, h, l, (l + h) / 2, 1])); // je Minute Tief und Hoch
const pad = (n: number, l: number, h: number): [number, number][] => Array(n).fill([l, h]);

describe('Test der höheren Linien', () => {
  it('Zeiträume: Woche ab Montag, Monat, Quartal, Jahreswechsel, Schaltjahr', () => {
    expect(period('Woche', s('2026-12-27') + 86399)).toEqual([s('2026-12-21'), s('2026-12-28')]);
    expect(period('Woche', s('2026-12-28'))).toEqual([s('2026-12-28'), s('2027-01-04')]);
    expect(period('Monat', s('2024-02-29'))).toEqual([s('2024-02-01'), s('2024-03-01')]);
    expect(period('Monat', s('2026-12-05'))).toEqual([s('2026-12-01'), s('2027-01-01')]);
    expect(period('Quartal', s('2022-12-31'))).toEqual([s('2022-10-01'), s('2023-01-01')]);
    expect(period('Quartal', s('2026-08-15'))).toEqual([s('2026-07-01'), s('2026-10-01')]);
  });
  it('Profil wie in der App, eine fehlende Minute heißt keine Linien', () => {
    const rnd = random(5), d = new Float64Array(3000 * 5), bars = [];
    for (let i = 0, p = 50000; i < 3000; i++) { const o = p, c = p + (rnd() - 0.5) * 60, h = Math.max(o, c) + rnd() * 20, l = Math.min(o, c) - rnd() * 20, v = rnd(); d.set([o, h, l, c, v], i * 5); bars.push({ t: i * 60, o, h, l, c, v }); p = c; }
    const high = Math.max(...bars.map((b) => b.h)), low = Math.min(...bars.map((b) => b.l));
    expect(lines(d, 0, 3000, 100)).toEqual(linesOf(bars[0]!.o, high, low, valueArea(profile(bars, 100)), 100));
    d[1500 * 5] = NaN;
    expect(lines(d, 0, 3000, 100)).toBeNull();
    expect(lines(d, -1, 10, 100)).toBeNull();
  });
  it('erste Berührung von oben: gedreht oder durch', () => {
    const run = (p: [number, number][], price = 100, to = p.length) => meter(flat(...p))(0, to, price);
    expect(run([[102, 103], [99.9, 101], [100, 101.1]])).toBe('gedreht');
    expect(run([[102, 103], [99.9, 101.5], [99.5, 100.9], [98.9, 100]])).toBe('durch'); // Hoch in der Berührungsminute zählt nicht
    expect(run([[102, 103], [98.9, 102]])).toBe('durch');
    expect(run([[102, 103], [99.9, 100.5], [98, 102]])).toBe('unklar');
    expect(run([[102, 103], [99.9, 100.5]])).toBe('offen');
    expect(run([[102, 103], [100.1, 103]])).toBeNull();
  });
  it('von unten gespiegelt, Entscheidung auch nach dem Folgezeitraum, lange Strecken', () => {
    const bars: [number, number][] = [...pad(130, 97, 98), [98, 100], ...pad(400, 99.5, 100.5), [98.9, 99.5]];
    expect(meter(flat(...bars))(0, bars.length, 100)).toBe('gedreht');
    expect(meter(flat(...bars))(0, 200, 100)).toBe('gedreht');
    expect(meter(flat(...bars))(0, 130, 100)).toBeNull();
    expect(meter(flat(...bars.slice(0, -1), [100, 101]))(0, 200, 100)).toBe('durch');
  });
  it('Zusammenfassung: Quote, Vergleich, zu wenige Fälle', () => {
    const c = (i: number, result: string | null) => ({ group: 'Monat', at: i, result, random: [[0.2, 0.4], null] }), list = Array.from({ length: 40 }, (_, i) => c(i, i % 4 ? 'gedreht' : 'durch'));
    const r = summary([...list, c(99, null), c(98, 'offen')]);
    expect(r).toMatchObject({ lines: 42, n: 40, periods: 40, rate: 0.75, chance: 0.5, diff: 0.25, few: false, open: 1 });
    expect(r.diffRange[0]).toBeGreaterThan(0.05);
    expect(summary(list.slice(0, 20)).few).toBe(true);
    expect(summary(list.map((x) => ({ ...x, at: x.at % 10 }))).few).toBe(true);
    expect(summary(list, 1)).toMatchObject({ periods: 0, few: true, alone: 40 });
  });
  it('gepackte Minuten kommen genau so zurück, auch krumme Werte', () => {
    const d = new Float64Array([28319, 28320, 28310, 28315, 1.2345, 28315, 28319.01027283563, 28300.5, 28301, 0, 28301, 28301, 28200, 28200, 46479.1234]);
    expect([...unpack(pack(d))]).toEqual([...d]);
    expect(() => pack(new Float64Array(5).fill(NaN))).toThrow('passt nicht');
    const sol = new Float64Array([9.94, 9.95, 9.93, 9.95, 27705.96, 9.95, 9.9945, 9.95, 9.99, 250000.5]);
    expect([...unpack(pack(sol, 100, 100), 100, 100)]).toEqual([...sol]); // Coins mit anderem Kursschritt
  });
  it('Gegenprobe: gespiegelte Minuten behalten Spanne und Volumen und schließen aneinander an', () => {
    const x = mirrored(new Float64Array([100, 102, 99, 101, 5, 101, 103, 101, 102, 6]), () => 0.9);
    expect(x[2]).toBeCloseTo(100 / 1.02, 9);
    expect(x[5]).toBeCloseTo(x[3]!, 9);
    expect(x[4]).toBe(5);
  });
});
