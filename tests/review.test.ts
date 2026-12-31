import { describe, expect, it } from 'vitest';
import { around, course, frameFor, groups, journey, months, seenUntil, spanOf, turned, unsaved } from '../src/review';
import type { Trade } from '../src/journal';

const DAY = 86_400_000, now = Date.UTC(2026, 11, 28, 12);
let n = 0;
const make = (over: Partial<Trade> = {}): Trade => ({
  id: `trade-${++n}-abcdef`, kind: 'uebung', mode: 'spot', side: 'long', date: '2026-11-01', createdAt: n, updatedAt: n,
  entry: 50000, stop: 49000, target: 54000, volume: 0.01, leverage: 1, fees: { entry: 0, stop: 0, target: 0, open: 0 }, reason: '', ruleBreak: false, exit: null, ...over,
});
const withR = (r: number, date: string, over: Partial<Trade> = {}, rulesKept: boolean | null = true) =>
  make({ ...over, exit: { price: over.side === 'short' ? 50000 - r * 1000 : 50000 + r * 1000, order: 'market', date, at: ++n, rulesKept, feeling: '' } });
const short = { side: 'short', stop: 51000, target: 46000 } as const;

describe('Verlauf', () => {
  it('leer und nur offene Trades', () => expect(course([make()])).toEqual({ steps: [], drop: 0 }));
  it('nach Enddatum, nicht nach Eingabe', () => {
    const c = course([withR(-1, '2026-12-03'), withR(2, '2026-12-01'), withR(-1, '2026-12-02'), withR(3, '2026-12-04'), make()]);
    expect(c.steps.map((s) => +s.sum.toFixed(9))).toEqual([2, 1, 0, 3]);
    expect(c.drop).toBeCloseTo(2, 9);
  });
  it('Verluste ganz am Anfang zählen als Rückgang vom Start', () => expect(course([withR(-1, '2026-12-01'), withR(-0.5, '2026-12-02')]).drop).toBeCloseTo(1.5, 9));
  it('nur Gewinne: kein Rückgang', () => expect(course([withR(1, '2026-12-01'), withR(2, '2026-12-02')]).drop).toBe(0));
});

describe('Aufteilung', () => {
  it('nach eigenem Stichwort, häufigstes zuerst, der Rest als „Ohne Stichwort“', () => {
    const g = groups([withR(2, '2026-12-01', { tag: 'Ausbruch' }), withR(-1, '2026-12-02', { tag: 'Rücklauf' }), withR(1, '2026-12-03', { tag: 'Rücklauf' }), withR(-1, '2026-12-04'), make({ tag: 'Offen' })]).find((x) => x.name === 'Stichwort')!;
    expect(g.rows.map((r) => [r.label, r.count, +r.expectancy!.toFixed(9)])).toEqual([['Rücklauf', 2, 0], ['Ausbruch', 1, 2], ['Ohne Stichwort', 1, -1]]);
  });
  it('nur ein Stichwort und nichts daneben: nichts zu vergleichen', () => expect(groups([withR(2, '2026-12-01', { tag: 'A' }), withR(1, '2026-12-02', { tag: 'A' })])).toEqual([]));
  it('ohne Vergleich keine Gruppe', () => {
    expect(groups([])).toEqual([]);
    expect(groups([withR(1, '2026-12-01'), withR(-1, '2026-12-02')])).toEqual([]);
  });
  it('Coin, Richtung und Regeln', () => {
    const g = groups([withR(2, '2026-12-01'), withR(-1, '2026-12-02', { coin: 'eth', ...short }), withR(-1, '2026-12-03', { ruleBreak: true }), withR(-1, '2026-12-04', {}, false), make({ coin: 'sol' })]);
    expect(g.map((x) => x.name)).toEqual(['Coin', 'Richtung', 'Regeln']);
    expect(g[0]!.rows.map((r) => [r.label, r.count, +r.sum.toFixed(9)])).toEqual([['Bitcoin', 3, 0], ['Ethereum', 1, -1]]);
    expect(g[1]!.rows.map((r) => [r.label, r.count])).toEqual([['Long', 3], ['Short', 1]]);
    expect(g[2]!.rows.map((r) => [r.label, r.count, +r.expectancy!.toFixed(9)])).toEqual([['Eingehalten', 2, 0.5], ['Gebrochen', 2, -1]]);
  });
  it('Regelfrage noch offen: zählt weder als eingehalten noch als gebrochen', () => {
    const g = groups([withR(1, '2026-12-01'), withR(-1, '2026-12-02', {}, false), withR(5, '2026-12-03', {}, null)]);
    expect(g.find((x) => x.name === 'Regeln')!.rows.map((r) => r.count)).toEqual([1, 1]);
  });
});

it('Monate: nach dem Ende sortiert, neuestes zuerst, Summe und Regelbrüche je Monat', () => {
  const list = months([withR(1, '2026-11-30'), withR(2, '2026-12-01'), withR(-1, '2026-12-27', {}, false), withR(-1, '2027-01-02'), make()]);
  expect(list.map((m) => [m.month, m.trades.length, +m.sum.toFixed(9), m.breaks])).toEqual([['2027-01', 1, -1, 0], ['2026-12', 2, 1, 1], ['2026-11', 1, 1, 0]]);
  expect(list[1]!.trades.map((t) => t.exit!.date)).toEqual(['2026-12-27', '2026-12-01']);
});

describe('Sicherung', () => {
  const at = (...ago: number[]) => ago.map((d) => ({ updatedAt: now - d * DAY }));
  it('nichts da', () => expect(unsaved([], null, now)).toEqual({ count: 0, due: false }));
  it('wenige neue: noch kein Hinweis, ab fünf schon', () => {
    expect(unsaved(at(1, 1, 1, 1), null, now)).toEqual({ count: 4, due: false });
    expect(unsaved(at(1, 1, 1, 1, 0), null, now)).toEqual({ count: 5, due: true });
  });
  it('ein einziger reicht nach zwei Wochen', () => { expect(unsaved(at(13), null, now).due).toBe(false); expect(unsaved(at(15), null, now).due).toBe(true); });
  it('was in der Sicherung steckt, zählt nicht mehr', () => expect(unsaved(at(40, 30, 20, 19, 18, 2), now - 10 * DAY, now)).toEqual({ count: 1, due: false }));
});

describe('Ausschnitt für den Chart', () => {
  const t0 = Date.UTC(2026, 11, 20, 10), at = t0 + 3 * 3_600_000;
  it('Anfang: Einstieg, sonst Eintrag', () => {
    expect(spanOf(make({ createdAt: 5 }))).toEqual({ from: 5, to: null, exact: false });
    expect(spanOf(make({ createdAt: 5, watch: { filled: t0, until: t0 } })).from).toBe(t0);
  });
  it('Ende: von der App gefunden ist genau, von Hand am selben Tag ungefähr, sonst nur der Tag', () => {
    const base = { createdAt: t0, watch: { filled: t0, until: at } }, exit = { price: 49000, order: 'market' as const, date: '2026-12-20', at, rulesKept: true, feeling: '' };
    expect(spanOf(make({ ...base, exit: { ...exit, auto: { minutes: 1, both: false } } }))).toEqual({ from: t0, to: at, exact: true });
    expect(spanOf(make({ ...base, exit }))).toEqual({ from: t0, to: at, exact: false });
    expect(spanOf(make({ ...base, exit: { ...exit, date: '2026-12-22' } }))).toEqual({ from: t0, to: Date.UTC(2026, 11, 22, 22), exact: false });
    expect(spanOf(make({ createdAt: Date.UTC(2026, 11, 20, 22, 30), exit: { ...exit, at: Date.UTC(2026, 11, 25) } })).to).toBe(Date.UTC(2026, 11, 20, 22, 30)); // nie vor dem Anfang
  });
  it('Zeiteinheit: ganzer Trade im Bild und noch in den letzten 720 Kerzen', () => {
    const h = 3_600_000;
    expect(frameFor(now - 0.5 * h, now, now)).toBe('1m');
    expect(frameFor(now - 3 * h, null, now)).toBe('5m');
    expect(frameFor(now - 20 * h, now - 19.5 * h, now)).toBe('5m'); // für 1 Minute zu lange her
    expect(frameFor(now - 5 * DAY, now - 5 * DAY + 2 * h, now)).toBe('15m');
    expect(frameFor(now - 40 * DAY, now - 38 * DAY, now)).toBe('4h');
    expect(frameFor(now - 300 * DAY, now - 290 * DAY, now)).toBe('1T');
    expect(frameFor(now - 900 * DAY, now - 890 * DAY, now)).toBe('1W');
  });
  it('Preisachse: Platz für den Trade, aber nie platte Kerzen', () => {
    expect(around(100, 200, [130, 150], 200)).toEqual([100, 200]); // passt schon
    const [a, b] = around(100, 200, [50, 260], 200);
    expect(a).toBeCloseTo(50 - 24 * 1.05, 9);
    expect(b).toBeCloseTo(260 + 40 * 1.05, 9);
    const [c, d] = around(100, 101, [50, 200], 200);
    expect(d - c).toBeCloseTo(4, 9); // Kerzen behalten ein Viertel
    expect(c).toBeLessThan(100);
    expect(d).toBeGreaterThan(101);
  });
});

describe('Unterwegs', () => {
  const seen = (low: number, high: number) => ({ watch: { filled: 1, until: 2, seen: [low, high] as [number, number] } });
  it('Einstieg und Ausstieg zählen mit, Short dreht sich um', () => {
    expect(journey(withR(-1, '2026-12-01', seen(49400, 51500)))).toEqual({ low: -1, high: 1.5 });
    expect(journey(withR(2, '2026-12-01', seen(50200, 51500)))).toEqual({ low: 0, high: 2 });
    expect(journey(withR(-1, '2026-12-01', { ...short, ...seen(48800, 50400) }))).toEqual({ low: -1, high: 1.2 });
  });
  it('offen: bis zum Kurs von jetzt', () => expect(journey(make(seen(49500, 50500)), 51000)).toEqual({ low: -0.5, high: 1 }));
  it('nach Gebühren', () => {
    const fees = { entry: 0.05, stop: 0.05, target: 0.02, open: 0 }, w = journey(make({ fees, ...seen(49500, 51000) }), 50000)!;
    expect(w.high).toBeCloseTo((1000 - 25 - 25.5) / (1000 + 25 + 24.5), 9);
  });
  it('unbekannt: nichts statt geraten', () => {
    expect(journey(make())).toBeNull();
    expect(journey(make({ watch: { filled: 1, until: 2 } }), 50500)).toBeNull();
    expect(journey(make({ watch: { filled: 1, until: 2, seen: null } }), 50500)).toBeNull();
  });
  it('Verluste, die vorher bei +1R standen', () => {
    const list = [withR(-1, '2026-12-01', seen(49400, 51000)), withR(-1, '2026-12-01', seen(49400, 50900)), withR(-1, '2026-12-01', { watch: { filled: 1, until: 2, seen: null } }), withR(-1, '2026-12-01'), withR(2, '2026-12-01', seen(49900, 51900))];
    expect(turned(list)).toEqual({ known: 2, count: 1 }); // ohne ganze Kerze weiß es die App nicht
  });
  it('selbst beendet: nur, wenn es gerade eben war', () => {
    const at = Date.UTC(2026, 11, 1, 12), t = make(seen(49500, 50500)), done = withR(1, '2026-12-01', seen(49500, 51000));
    const without = { filled: 1, until: 2 };
    expect(seenUntil(t, '2026-12-01', 50000, 50090, at)).toEqual(t.watch);
    expect(seenUntil(t, '2026-12-01', 50000, 50200, at)).toEqual(without); // schon länger her
    expect(seenUntil(t, '2026-12-01', 50000, null, at)).toEqual(without);
    expect(seenUntil(t, '2026-11-30', 50000, 50000, at)).toEqual(without);
    expect(seenUntil(done, '2026-12-01', 51000, null, at + DAY)).toEqual(done.watch); // nur Gefühl oder Regeln geändert
    expect(seenUntil(done, '2026-12-01', 50500, null, at)).toEqual(without);
    expect(seenUntil({ ...done, exit: { ...done.exit!, auto: { minutes: 1, both: false } } }, '2026-12-01', 51000, 51000, at)).toEqual(without);
  });
});

describe('Nachgetragene Trades', () => {
  it('eigene Zeile in der Aufteilung', () => {
    const g = groups([withR(2, '2026-12-01'), withR(-1, '2026-12-02', { since: 1 }), withR(1, '2026-12-03', { since: 1 })]);
    expect(g.map((x) => [x.name, x.rows.map((r) => [r.label, r.count, r.sum])])).toEqual([['Eingetragen', [['Vorher', 1, 2], ['Nachträglich', 2, 0]]]]);
  });
  it('im Chart beginnt er damals', () => expect(spanOf(make({ createdAt: 500, since: 5 }))).toEqual({ from: 5, to: null, exact: false }));
});
