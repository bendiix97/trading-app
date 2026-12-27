// @ts-expect-error: Node-Baustein, die App selbst braucht keine Node-Typen
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: Skript ohne Typen
import { candles, collect, linesOfDay } from '../scripts/pbd-linien.mjs';
import { formName, gaps, linesNow, merge, parseLines, readFuture, reason, stoppedSince, STOPPED_AFTER, yesterday } from '../src/linien';
import { linesOf, type Form } from '../src/pbd';
import { readSettings, type Candle } from '../src/chartTools';

const DAY = 86400, D = Date.UTC(2026, 11, 26) / 1000, NOW = (D + DAY + 8 * 3600 + 420) * 1000, Q = 900_000; // 27.12. 08:07 UTC
const price = (i: number) => 50000 + Math.round(Math.sin(i / 200) * 400);
const raw = (t: number, i: number) => ({ time: t * 1000, open: String(price(i)), high: String(price(i) + 9), low: String(price(i) - 9), close: String(price(i + 1) > price(i) + 9 ? price(i) : price(i)), volume: '1.5' });
const list = (from: number, step: number, n: number) => ({ candles: Array.from({ length: n }, (_, i) => raw(from + i * step, i)), more_candles: false });
const kraken = (now: number, drop: (c: { time: number }) => boolean = () => false) => async (url: string) => {
  if (!url.includes('futures.kraken')) throw new Error('nicht da');
  const [, step, from, to] = /(1m|15m)\?from=(\d+)&to=(\d+)/.exec(url)!, s = step === '1m' ? 60 : 900, end = Math.min(Number(to), now / 1000), j = list(Number(from), s, Math.ceil((end + 1 - Number(from)) / s));
  return { ...j, candles: j.candles.filter((c) => !drop(c)) };
};
const bar = (t: number, close = 100): Candle => ({ timestamp: t, open: 100, high: 110, low: 90, close, volume: 1 });

describe('Linien von gestern: Rechnung bei GitHub', () => {
  it('Linien und Form sind an allen Tagen dieselben wie im Backtest', () => {
    let n = 0;
    for (const y of [2023, 2024, 2025, 2026]) {
      for (const d of JSON.parse(readFileSync(`daten/pbd/${y}.json`, 'utf8')) as { t: number; missing: number; areas: Record<string, [number, number, number]>; bars: number[][] }[]) {
        if (d.missing) continue;
        const high = Math.max(...d.bars.map((b) => b[1]!)), low = Math.min(...d.bars.map((b) => b[2]!)), l = linesOf(d.bars[0]![0]!, high, low, d.areas['50']!);
        // derselbe Weg wie in der App: Datei schreiben, lesen, prüfen, am Folgetag zeigen
        const now = (d.t + DAY + 3600) * 1000, f = parseLines(JSON.parse(JSON.stringify({ run: now, checked: now, day: d.t * 1000, missing: 0, lines: l, bars: d.bars.map((b, i) => [(d.t + i * 900) * 1000, ...b]) })));
        expect(linesNow(f, now)).toEqual(l);
        expect(gaps(merge(f.bars, [], now), now)).toEqual([{ from: (d.t + DAY) * 1000, to: now, count: 4, end: true }]);
        const why = reason(l);
        expect(why).toContain(l.form === 'D' ? 'mittleren' : l.form === 'P' ? 'oberen Drittel der Tagesspanne, der Tag begann im unteren' : l.form === 'b' ? 'unteren Drittel der Tagesspanne, der Tag begann im oberen' : 'keiner Form');
        n++;
      }
    }
    expect(n).toBe(1456);
  });
  it('ein ganzer Tag ergibt Linien, eine fehlende Minute keine', async () => {
    const all = await collect(NOW, kraken(NOW));
    expect(all).toMatchObject({ day: D * 1000, missing: 0, run: NOW, checked: NOW });
    expect(linesNow(parseLines(all), NOW)).not.toBeNull();
    expect(all.bars.length).toBe(96 + 32); // die laufende Kerze fehlt absichtlich
    const less = await collect(NOW, kraken(NOW, (c) => c.time === (D + 600 * 60) * 1000));
    expect(less).toMatchObject({ missing: 1, lines: null });
    expect(linesNow(parseLines(less), NOW)).toBeNull();
    expect(linesOfDay([])).toBeNull();
  });
  it('kurz nach Mitternacht zählt die letzte Minute erst, wenn sie sicher fertig ist. Der nächste Lauf holt alles nach', async () => {
    const early = (D + DAY + 30) * 1000, later = (D + DAY + 5 * 3600) * 1000;
    expect(await collect(early, kraken(early))).toMatchObject({ day: D * 1000, lines: null });
    expect((await collect(later, kraken(later))).lines).not.toBeNull(); // der Lauf um 00:07 fiel aus
  });
  it('fehlende 15-Minuten-Kerzen bleiben weg', async () => {
    const t = (D + DAY + 7200) * 1000, r = parseLines(await collect(NOW, kraken(NOW, (c) => c.time === t)));
    expect(r.bars.some((b) => b.timestamp === t)).toBe(false);
    expect(gaps(r.bars, NOW)).toEqual([{ from: t, to: t + Q, count: 1, end: false }]);
  });
  it('unmögliche oder unvollständige Antworten sind ein Fehler', () => {
    const ok = raw(D, 0), read = (c: object, more = false) => () => candles({ candles: [c], more_candles: more }, 60, D, D + DAY, D + DAY * 2);
    expect(read(ok)()).toHaveLength(1);
    for (const x of [{ low: '60000' }, { high: '1' }, { open: 'x' }, { volume: '-1' }, { time: (D + 7) * 1000 }]) expect(read({ ...ok, ...x })).toThrow();
    expect(read(ok, true)).toThrow();
    expect(() => candles({}, 60, D, D + DAY, NOW)).toThrow();
  });
  it('Kraken weg: letzter Stand mit altem Datum, aber neuem Lauf. Ganz ohne Stand keine Datei', async () => {
    const old = await collect(NOW - DAY * 1000, kraken(NOW - DAY * 1000)), got = await collect(NOW, async (u: string) => { if (u.includes('futures')) throw new Error('weg'); return old; });
    expect(got).toEqual({ ...old, run: NOW });
    expect(linesNow(parseLines(got), NOW)).toBeNull();
    expect(await collect(NOW, async () => { throw new Error('weg'); })).toBeNull();
  });
});

describe('Linien von gestern: Anzeige', () => {
  const l = linesOf(80, 120, 80, [10, 5, 20]), file = { run: NOW, checked: NOW, day: D * 1000, missing: 0, lines: l, bars: [[D * 1000, 100, 110, 90, 105, 1]] };
  it('nur gültig bis zum nächsten Tageswechsel in UTC', () => {
    const f = parseLines(file), end = (D + 2 * DAY) * 1000;
    expect([linesNow(f, D * 1000 + 1), linesNow(f, end - 1), linesNow(f, end), linesNow(null, NOW)]).toEqual([null, l, null, null]);
  });
  it('kaputte Dateien werden abgelehnt', () => {
    for (const x of [null, {}, { ...file, day: D * 1000 + 5 }, { ...file, bars: null }, { ...file, bars: [[1]] }, { ...file, bars: [file.bars[0], file.bars[0]] }, { ...file, missing: 3 }, { ...file, missing: undefined },
      { ...file, lines: { ...l, poc: 'x' } }, { ...file, lines: { ...l, poc: l.vah + 1 } }, { ...file, lines: { ...l, form: 'X' } }, { ...file, lines: { ...l, vah: 200 } }]) expect(() => parseLines(x)).toThrow();
  });
  it('Lücken: innen, am Anfang und am Ende; nichts wird ergänzt', () => {
    const y = yesterday(NOW), at = [1, 3].map((i) => bar(y + i * Q)), g = gaps(at, y + DAY * 1000 + 1000);
    expect(g.map((x) => [x.count, x.end])).toEqual([[1, false], [1, false], [92, true]]);
    expect(merge(at, [], NOW)).toEqual(at);
  });
  it('die Datei geht vor, Live-Kerzen füllen nur auf, Älteres und Künftiges fällt weg', () => {
    const y = yesterday(NOW), live = [bar(y, 101), bar(y + Q, 102), bar(y - Q), bar(NOW - (NOW % Q) + Q)];
    expect(merge([bar(y, 99)], live, NOW)).toEqual([bar(y, 99), bar(y + Q, 102)]);
  });
  it('merkt, wenn GitHub nicht mehr läuft', () => {
    const f = parseLines(file);
    expect([stoppedSince(null, NOW), stoppedSince(f, NOW + STOPPED_AFTER), stoppedSince(f, NOW + STOPPED_AFTER + 1)]).toEqual([null, null, NOW]);
  });
  it('liest nur echte Kerzen von PF_XBTUSD', () => {
    const candle = { time: D * 1000, open: '49621', high: '49866', low: '49570', close: '49733', volume: '152.05' }, m = { feed: 'candles_trade_15m_snapshot', product_id: 'PF_XBTUSD', candle };
    expect(readFuture(m)).toEqual({ timestamp: D * 1000, open: 49621, high: 49866, low: 49570, close: 49733, volume: 152.05 });
    for (const x of [null, 5, {}, { ...m, feed: 'heartbeat' }, { ...m, product_id: 'PF_ETHUSD' }, { ...m, candle: null }, { ...m, candle: { ...candle, close: '' } }, { ...m, candle: { ...candle, high: '1' } }, { ...m, candle: { ...candle, time: 5 } }]) expect(readFuture(x)).toBeNull();
  });
  it('Namen der Formen und Einstellung', () => {
    expect((['P', 'b', 'D', 'unklar'] as Form[]).map(formName)).toEqual(['Form P', 'Form b', 'Form D', 'Form unklar']);
    expect([null, { lines: 'ja' }, { lines: true }, { lines: true, view: 'aus' }, { view: 'trend' }, { view: 'x' }].map((s) => readSettings(s).view)).toEqual(['aus', 'aus', 'linien', 'aus', 'trend', 'aus']);
  });
});
