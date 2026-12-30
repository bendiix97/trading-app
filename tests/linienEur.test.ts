// Linien von gestern in Euro: aus allen Trades, vollständig oder gar nicht
import { describe, expect, it } from 'vitest';
// @ts-expect-error: Skript ohne Typen
import { collect, linesOfTrades, tradesOf } from '../scripts/linien-eur.mjs';
import { linesNow, parseLines } from '../src/linien';
import { linesOf, profile, valueArea } from '../src/pbd';
import { SOURCES, unused } from '../src/sources';

const DAY = 86400, D = Date.UTC(2026, 11, 26) / 1000, NOW = (D + DAY + 420) * 1000; // 27.12. 00:07 UTC
type Row = [price: string, size: string, time: number, side: string, kind: string, misc: string, id: number];
/** 2.600 Trades über gestern, dazu welche von heute */
const rows: Row[] = Array.from({ length: 2700 }, (_, i) => [String(46000 + Math.round(Math.sin(i / 90) * 700) + (i % 7)), String(0.01 + (i % 13) / 50), D + (i * DAY) / 2600, 'b', 'l', '', 5000 + i]);
/** Wie Kraken: höchstens 1000 je Seite, die nächste beginnt mit dem letzten Trade der alten */
const kraken = (list: Row[], live: unknown = null) => async (url: string) => {
  if (url.includes('github')) { if (live) return live; throw new Error('Status 404'); }
  const since = Number(/since=(\d+)$/.exec(url)![1]) / 1e9, page = list.filter((r) => r[2] >= since - 1e-4).slice(0, 1000);
  return { error: [], result: { XXBTZEUR: page, last: String(Math.round(page.at(-1)![2] * 1e6)) + '000' } };
};
const yesterday = rows.filter((r) => r[2] < D + DAY);

describe('Trades eines Tages', () => {
  it('alle Seiten, nichts doppelt, nichts von heute', async () => {
    const got = await tradesOf(D, D + DAY, kraken(rows), 0);
    expect(got).toEqual(yesterday.map((r) => [Number(r[0]), Number(r[1])]));
  });
  it('fehlt ein Trade, gibt es keine Linien', async () => {
    expect(await tradesOf(D, D + DAY, kraken(rows.filter((r) => r[6] !== 6500)), 0)).toBeNull();
    const f = parseLines(await collect(NOW, kraken(rows.filter((r) => r[6] !== 6500)), 0));
    expect(linesNow(f, NOW)).toBeNull();
  });
  it('unmögliche Werte: Abbruch statt falscher Linien', async () => {
    for (const bad of [{ 0: '0' }, { 1: '-1' }, { 2: D - 5 }, { 6: 1.5 }]) {
      const page = async () => ({ result: { XXBTZEUR: [Object.assign([...rows[0]!], bad)], last: '1798243200000000000' } });
      await expect(tradesOf(D, D + DAY, page, 0)).rejects.toThrow('unmöglicher Wert');
    }
  });
});

describe('Linien in Euro', () => {
  it('dieselbe Rechnung wie in Dollar', () => {
    const list = yesterday.map((r): [number, number] => [Number(r[0]), Number(r[1])]), p = list.map((x) => x[0]), high = Math.max(...p), low = Math.min(...p);
    const same = linesOf(p[0]!, high, low, valueArea(profile(list.map(([v, size], i) => ({ t: i, o: v, h: v, l: v, c: v, v: size })))));
    const got = linesOfTrades(list);
    for (const k of ['open', 'high', 'low', 'poc', 'vah', 'val'] as const) expect(got[k]).toBeCloseTo(same[k], 6);
    expect(got.form).toBe(same.form);
  });
  it('die App liest die Datei und zeigt sie nur am Folgetag', async () => {
    const f = parseLines(JSON.parse(JSON.stringify(await collect(NOW, kraken(rows), 0))));
    expect(linesNow(f, NOW)).toMatchObject({ low: expect.any(Number) });
    expect(linesNow(f, NOW + DAY * 1000)).toBeNull();
  });
  it('fertiger Tag wird nicht neu geholt, nach einem Ausfall bleibt der alte Stand', async () => {
    const done = await collect(NOW, kraken(rows), 0), calls: string[] = [];
    const again = await collect(NOW + 1_800_000, async (u: string) => { calls.push(u); return kraken(rows, done)(u); }, 0);
    expect(calls).toHaveLength(1);
    expect(again).toEqual({ ...done, run: NOW + 1_800_000 });
    const next = NOW + DAY * 1000, down = async (u: string) => { if (u.includes('github')) return done; throw new Error('weg'); };
    expect(linesNow(parseLines(await collect(next, down, 0)), next)).toBeNull(); // von vorgestern, also keine Linien
    expect(await collect(NOW, async () => { throw new Error('weg'); }, 0)).toBeNull();
  });
  it('kurz nach Mitternacht gilt der Tag noch nicht als fertig', async () => expect(await collect((D + DAY + 60) * 1000, kraken(rows), 0)).toBeNull());
  it('die Datei wird nur in Euro geladen', () => expect([unused('eur', 'linienEur'), unused('usd', 'linienEur'), unused('eur', 'linien'), SOURCES.linienEur.name]).toEqual([false, true, false, 'Kraken']));
});
