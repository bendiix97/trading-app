import { describe, expect, it } from 'vitest';
import { unpack } from '../src/archive';
import day from '../public/training/day-btc-7.json';
import eth from '../public/training/trend-eth.json';
import ampel from '../public/training/ampel.json';
import type { Bar } from '../src/signals';
import { trendFollow, usStart } from '../src/strategies';
import { atrAt, closes, readLights, signal } from '../src/training';

const m = (n: number) => String(n), quarters = unpack(day, 900).bars, days = unpack(eth, 86400).bars, lights = readLights(ampel);
const btc: Bar[] = lights.c.map((c, i) => ({ t: lights.t + i * 86400, o: c, h: c, l: c, c, v: 0 }));

describe('US-Start live', () => {
  it('meldet genau dann, wenn das Training einen Einstieg sieht', () => {
    let ready = 0;
    for (let i = 200; i < 1400; i++) {
      const s = usStart(quarters.slice(0, i + 1), true, m), want = signal('day', quarters, i, lights);
      expect(s.side).toBe(want);
      expect(s.verdict === 'ready').toBe(want !== null);
      if (want) { ready++; expect(Math.abs(s.entry - s.stop!) / atrAt(quarters, i)).toBeCloseTo(3, 6); expect(s.show).toMatchObject({ t: quarters[i]!.t, side: want }); } else expect(s.stop).toBeNull();
    }
    expect(ready).toBeGreaterThan(5);
  });
  it('sagt je Tageszeit, was fehlt, und rechnet Winter und Sommer um', () => {
    const at = (date: string, minutes: number) => { const t = Date.parse(date) / 1000 + minutes * 60; return usStart(Array.from({ length: 200 }, (_, k) => ({ t: t - (199 - k) * 900, o: 100, h: 101, l: 99, c: 100, v: 0 })), true, m); };
    expect(at('2026-01-14T00:00:00Z', 600).text).toBe('Die US-Spanne beginnt um 14:30 Uhr.');
    expect(at('2026-07-14T00:00:00Z', 600).text).toBe('Die US-Spanne beginnt um 15:30 Uhr.');
    expect(at('2026-01-14T00:00:00Z', 795).text).toBe('Die US-Spanne beginnt um 14:30 Uhr.');
    expect(at('2026-01-14T00:00:00Z', 810).text).toBe('Die US-Spanne läuft noch bis 15:30 Uhr.');
    expect(at('2026-01-14T00:00:00Z', 855)).toMatchObject({ text: 'Noch kein Ausbruch aus der US-Spanne.', met: 2, verdict: 'wait', show: null });
    expect(at('2026-01-14T00:00:00Z', 900).conditions[1]!.hint).toBe('Nötig: Schluss über 101 oder unter 99');
  });
  it('ein Termin oder ein vergangener Ausbruch verhindert das Setup', () => {
    const i = quarters.findIndex((_, k) => k > 200 && signal('day', quarters, k, lights) !== null && (quarters[k]!.t % 86400) / 60 < 1380);
    expect(usStart(quarters.slice(0, i + 1), false, m).verdict).toBe('wait');
    expect(usStart(quarters.slice(0, i + 1), null, m).verdict).toBe('wait');
    const later = usStart(quarters.slice(0, i + 2), true, m);
    if (!later.side) { expect(later.text).toMatch(/ist vorbei/); expect(later.show!.t).toBe(quarters[i]!.t); }
  });
});
describe('Trendfolge live', () => {
  it('meldet genau dann, wenn das Training einen Einstieg sieht', () => {
    let ready = 0;
    for (let i = 75; i < days.length; i++) {
      const t = days[i]!.t, s = trendFollow(btc.filter((b) => b.t <= t), days.slice(0, i + 1), m, m)!;
      expect(s.verdict === 'ready').toBe(signal('trend', days, i, lights) !== null);
      if (s.verdict === 'ready') { ready++; expect(s.stop).toBe(closes(days, i, 20).low); }
    }
    expect(ready).toBeGreaterThan(5);
  });
  it('rechnet nicht mit verschiedenen Tagen oder zu wenig Kerzen', () => {
    const last = days.at(-1)!.t, same = btc.filter((b) => b.t <= last);
    expect(trendFollow(same, days, m, m)).not.toBeNull();
    expect(trendFollow(same.slice(0, -1), days, m, m)).toBeNull();
    expect(trendFollow(same.slice(-199), days, m, m)).toBeNull();
    expect(trendFollow(same, days.slice(-55), m, m)).toBeNull();
  });
});
