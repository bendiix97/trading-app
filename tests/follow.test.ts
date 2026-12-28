import { describe, expect, it } from 'vitest';
import { follow, seenBetween, stitch, type Step } from '../src/follow';
import { fromFile, isTrade, monthGoal, toFile, type Trade } from '../src/journal';

const T = 1_790_000_040 - (1_790_000_040 % 86400); // Tagesanfang in Sekunden
const make = (over: Partial<Trade> = {}): Trade => ({
  id: 'trade-abcdef', kind: 'uebung', mode: 'spot', side: 'long', date: '2026-09-21', createdAt: (T + 30) * 1000, updatedAt: 1,
  entry: 100, stop: 95, target: 110, volume: 1, leverage: 1, fees: { entry: 0, stop: 0, target: 0, open: 0 }, reason: '', ruleBreak: false, exit: null, ...over,
});
const short = (over: Partial<Trade> = {}) => make({ side: 'short', mode: 'margin', leverage: 2, stop: 105, target: 90, ...over });
/** Kerzen ab T, je [Eröffnung, Hoch, Tief, Schluss]. */
const bars = (list: number[][], minutes = 1, t = T): Step[] => list.map(([o, h, l, c], i) => ({ t: t + i * minutes * 60, o: o!, h: h!, l: l!, c: c!, v: 1, minutes }));
const flat = [100, 101, 99, 100];

describe('Übungs-Trade verfolgen', () => {
  it('Ziel zuerst', () => expect(follow(make(), bars([flat, flat, [100, 111, 99, 110], [110, 110, 90, 90]])).hit).toEqual({ how: 'target', at: (T + 120) * 1000, minutes: 1, both: false }));
  it('Stop zuerst', () => expect(follow(make(), bars([flat, [100, 100, 95, 96], [96, 120, 96, 120]])).hit).toMatchObject({ how: 'stop', at: (T + 60) * 1000 }));
  it('Short', () => {
    expect(follow(short(), bars([flat, [100, 104, 90, 91]])).hit?.how).toBe('target');
    expect(follow(short(), bars([flat, [100, 105, 91, 91]])).hit?.how).toBe('stop');
  });
  it('beides in einer Kerze: Stop, mit Hinweis', () => expect(follow(make(), bars([flat, [100, 111, 94, 100]])).hit).toMatchObject({ how: 'stop', both: true }));
  it('läuft noch', () => expect(follow(make(), bars([flat, flat]))).toEqual({ watch: { filled: (T + 30) * 1000, until: (T + 60) * 1000, seen: [99, 101] }, hit: null, unclear: false }));
  it('Einstieg nie erreicht: weder Gewinn noch Verlust', () => {
    const f = follow(make(), bars([[104, 105, 103, 104], [104, 112, 103, 111]]));
    expect(f).toMatchObject({ hit: null, unclear: false, watch: { filled: null } });
  });
  it('Einstieg später erreicht, Ziel davor zählt nicht', () => {
    const f = follow(make(), bars([[104, 105, 103, 104], [104, 112, 103, 104], [104, 104, 99, 99], [99, 99, 94, 94]]));
    expect(f).toMatchObject({ hit: { how: 'stop', at: (T + 180) * 1000 }, watch: { filled: (T + 120) * 1000 } });
  });
  it('Sprung über den Einstieg zählt als erreicht', () => expect(follow(make(), bars([[104, 105, 103, 104], [98, 99, 97, 98]])).watch.filled).toBe((T + 60) * 1000));
  it('Einstieg und Marke in derselben Kerze: nur wenn die Reihenfolge sicher ist', () => {
    const start = [104, 105, 103, 104];
    expect(follow(make(), bars([start, [104, 104, 94, 95]])).hit?.how).toBe('stop');
    expect(follow(make(), bars([start, [104, 111, 99, 100]]))).toMatchObject({ hit: null, unclear: true });
  });
  it('Kurse von vor dem Eintragen zählen nie', () => {
    expect(follow(make(), bars([[100, 101, 94, 100], flat]))).toMatchObject({ hit: null, unclear: true });
    expect(follow(make(), bars([flat, flat], 60))).toMatchObject({ hit: null, unclear: true });
    const old = make({ createdAt: (T + 120) * 1000 });
    expect(follow(old, bars([[100, 120, 90, 100], [100, 120, 90, 100], flat, flat])).hit).toBeNull();
  });
  it('macht dort weiter, wo zuletzt geprüft wurde', () => {
    const t = make({ watch: { filled: (T + 30) * 1000, until: (T + 7200) * 1000 } });
    expect(follow(t, bars([[100, 101, 94, 100], flat, [100, 101, 99, 100], [100, 112, 99, 110]], 60)).hit).toMatchObject({ how: 'target', at: (T + 10800) * 1000 });
  });
  it('fehlt der Anfang, gibt es kein Ergebnis', () => {
    expect(follow(make(), bars([[100, 120, 100, 120]], 1, T + 600)).unclear).toBe(true);
    expect(follow(make(), []).unclear).toBe(true);
  });
});

it('Kerzen zusammensetzen: lückenlos, nicht doppelt', () => {
  const fine = bars(Array(10).fill(flat), 1, T + 720), rough = bars(Array(5).fill(flat), 5);
  const all = stitch([{ minutes: 1, bars: fine }, { minutes: 5, bars: rough }]);
  expect(all.map((b) => [(b.t - T) / 60, b.minutes])).toEqual([[0, 5], [5, 5], [10, 5], ...[15, 16, 17, 18, 19, 20, 21].map((m) => [m, 1])]);
});

describe('Journal mit automatischem Ergebnis', () => {
  const auto = make({ watch: { filled: 5, until: 6 }, exit: { price: 110, order: 'limit', date: '2026-09-21', at: 7, rulesKept: null, feeling: '', auto: { minutes: 1, both: false } } });
  it('offene Regelfrage ist kein Regelbruch', () => {
    expect(monthGoal([auto], 1, '2026-09-30').breaks).toBe(0);
    expect(monthGoal([{ ...auto, ruleBreak: true }], 1, '2026-09-30').breaks).toBe(1);
  });
  it('übersteht Sichern und Laden, Unsinn wird abgelehnt', () => {
    expect(fromFile(toFile(6, [auto])).trades).toEqual([auto]);
    expect(isTrade({ ...auto, watch: { filled: 'x', until: 6 } })).toBe(false);
    expect(isTrade({ ...auto, exit: { ...auto.exit!, auto: { minutes: 0, both: false } } })).toBe(false);
  });
});

describe('Wie weit ging es unterwegs?', () => {
  const at = (i: number) => (T + i * 60) * 1000;
  it('zählt nur Kerzen zwischen Einstieg und Ausstieg', () => {
    const f = follow(make({ createdAt: at(0) }), bars([[104, 109, 103, 104], [104, 108, 99, 100], [100, 106, 97, 104], [104, 105, 98, 99], [99, 109, 94, 95]]));
    expect(f).toMatchObject({ hit: { how: 'stop', at: at(4) }, watch: { filled: at(1), seen: [97, 106] } });
  });
  it('sammelt über mehrere Prüfungen, auch mit gröberen Kerzen', () => {
    const t = make({ createdAt: at(0) }), first = follow(t, bars([flat, [100, 103, 98, 102]])).watch;
    expect(first.seen).toEqual([98, 103]);
    const next = follow({ ...t, watch: first }, bars([[100, 107, 96, 100], [100, 104, 99, 100]], 5));
    expect(next.watch.seen).toEqual([98, 104]); // die erste grobe Kerze enthält den Einstieg
  });
  it('noch keine ganze Kerze: null, ohne Einstieg nichts', () => {
    expect(follow(make(), bars([flat])).watch.seen).toBeNull();
    expect(follow(make(), bars([[104, 105, 103, 104]])).watch).not.toHaveProperty('seen');
  });
  it('erst später beobachtet: bleibt unbekannt', () => expect(follow(make({ watch: { filled: at(0), until: at(1) } }), bars([flat, flat, flat])).watch).not.toHaveProperty('seen'));
  it('nachholen: nur ganze Kerzen dazwischen', () => {
    const steps = bars([[100, 120, 80, 100], [100, 104, 99, 103], [103, 106, 98, 99], [99, 130, 70, 95]]);
    expect(seenBetween(steps, at(0), at(3))).toEqual([98, 106]);
    expect(seenBetween(steps, at(0), at(1))).toBeNull();
    expect(seenBetween(steps, at(0) - 1000, at(3))).toBeUndefined(); // reicht nicht so weit zurück
  });
  it('Sicherung: beschädigte Werte werden abgelehnt', () => {
    const w = (seen: unknown) => isTrade(make({ watch: { filled: at(0), until: at(1), seen } as Trade['watch'] }));
    expect([w([98, 104]), w(null), w(undefined), w([104, 98]), w([1]), w('x'), w([-1, 5])]).toEqual([true, true, true, false, false, false, false]);
  });
});
