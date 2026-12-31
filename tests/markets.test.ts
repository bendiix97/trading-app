import { describe, expect, it } from 'vitest';
import { hoursOn, longText, MARKETS, nextSpecial, shortText, status, wait, type Market } from '../src/markets';

const at = (iso: string) => Date.parse(iso), iso = (t: number) => new Date(t).toISOString().slice(0, 16);
const market = (more: Partial<Market>): Market => ({ id: 'x', name: 'Test', short: 'T', zone: 'America/New_York', sessions: [['09:30', '16:00']], closed: {}, early: {}, from: '2026-12-01', until: '2028-12-31', ...more });
const ny = market({ closed: { '2027-01-01': 'Neujahr' }, early: { '2027-11-26': '13:00' } });
const london = market({ zone: 'Europe/London', sessions: [['08:00', '16:30']], early: { '2026-12-31': '12:30' }, closed: { '2027-01-01': 'Neujahr' } });
const tokyo = market({ zone: 'Asia/Tokyo', sessions: [['09:00', '11:30'], ['12:30', '15:30']], closed: { '2026-12-31': 'Jahresende', '2027-01-01': 'Neujahr' } });

describe('Marktzeiten', () => {
  const see = (m: Market, now: string) => { const s = status(m, at(now)); return s && [s.open, iso(s.at)]; };
  it('vor dem Start, währenddessen und danach', () => {
    expect(see(ny, '2026-12-30T14:29:59Z')).toEqual([false, '2026-12-30T14:30']);
    expect(see(ny, '2026-12-30T14:30:00Z')).toEqual([true, '2026-12-30T21:00']);
    expect(see(ny, '2026-12-30T21:00:00Z')).toEqual([false, '2026-12-31T14:30']);
  });
  it('Wochenende und Feiertag werden übersprungen', () => {
    expect(see(ny, '2026-12-31T21:30:00Z')).toEqual([false, '2027-01-04T14:30']); // Freitag ist Neujahr
    expect(see(tokyo, '2026-12-30T07:00:00Z')).toEqual([false, '2027-01-04T00:00']);
  });
  it('kürzerer Handel vor Feiertagen', () => {
    expect(see(london, '2026-12-31T12:00:00Z')).toEqual([true, '2026-12-31T12:30']);
    expect(see(london, '2026-12-31T12:30:00Z')).toEqual([false, '2027-01-04T08:00']);
    expect(see(ny, '2027-11-26T17:00:00Z')).toEqual([true, '2027-11-26T18:00']);
  });
  it('Mittagspause in Tokio: zu, bis es weitergeht', () => {
    expect(see(tokyo, '2027-01-05T01:00:00Z')).toEqual([true, '2027-01-05T02:30']);
    expect(see(tokyo, '2027-01-05T03:00:00Z')).toEqual([false, '2027-01-05T03:30']);
    expect(see(tokyo, '2027-01-05T06:00:00Z')).toEqual([true, '2027-01-05T06:30']);
  });
  it('Tokio ist einen Tag voraus: Sonntagabend zählt schon der Montag', () => {
    expect(see(tokyo, '2027-01-17T22:00:00Z')).toEqual([false, '2027-01-18T00:00']);
    expect(see(tokyo, '2027-01-16T00:30:00Z')).toEqual([false, '2027-01-18T00:00']); // in Tokio schon Samstag
  });
  it('Die USA stellen die Uhr früher um als Europa: dann öffnet New York um 14:30 Uhr deutscher Zeit', () => {
    const opens = (now: string) => shortText(status(ny, at(now)), at(now)).text;
    expect(['2027-03-12T08:00:00Z', '2027-03-15T08:00:00Z', '2027-03-29T08:00:00Z', '2027-11-01T08:00:00Z', '2027-11-08T08:00:00Z'].map(opens)).toEqual(['ab 15:30', 'ab 14:30', 'ab 15:30', 'ab 14:30', 'ab 15:30']);
  });
  it('außerhalb der eingetragenen Feiertage: unbekannt statt geraten', () => {
    expect(status(ny, at('2028-12-31T12:00:00Z'))).toBeNull();
    expect(status(ny, at('2026-11-30T12:00:00Z'))).toBeNull();
    expect(status(market({ until: '2026-12-31' }), at('2026-12-31T21:30:00Z'))).toBeNull(); // der nächste Handelstag liegt dahinter
    expect(shortText(null, 0)).toEqual({ text: '–', soon: false });
  });
  it('kurzer Text: heute nur die Uhrzeit, sonst der Tag, in der letzten Stunde die Minuten', () => {
    const say = (m: Market, now: string) => shortText(status(m, at(now)), at(now));
    expect(say(ny, '2026-12-31T10:00:00Z')).toEqual({ text: 'ab 15:30', soon: false });
    expect(say(ny, '2026-12-31T13:30:00Z')).toEqual({ text: 'in 60 Min.', soon: true });
    expect(say(ny, '2026-12-31T14:29:01Z')).toEqual({ text: 'in 1 Min.', soon: true });
    expect(say(ny, '2026-12-31T15:00:00Z')).toEqual({ text: 'bis 22:00', soon: false });
    expect(say(ny, '2026-12-31T21:30:00Z')).toEqual({ text: 'ab Mo 15:30', soon: false });
    expect(say(tokyo, '2026-12-30T12:00:00Z')).toEqual({ text: 'ab Mo 01:00', soon: false });
  });
  it('mehr als sechs Tage bis zum nächsten Handel: Datum statt Wochentag', () => {
    const now = at('2026-12-28T12:00:00Z'), m = market({ zone: 'Asia/Tokyo', sessions: [['09:00', '15:30']], closed: Object.fromEntries(['29', '30', '31'].map((d) => [`2026-12-${d}`, 'frei']).concat([['2027-01-01', 'frei']])) });
    expect(shortText(status(m, now), now).text).toBe('ab 4.1.');
  });
  it('Wartezeit in Worten', () => {
    expect([90, 3600, 3661, 9000, 90_000, 200_000].map((s) => wait(s * 1000))).toEqual(['2 Min.', '1 Std.', '1 Std. 2 Min.', '2 Std. 30 Min.', '1 Tag 1 Std.', '2 Tagen 7 Std.']);
  });
  it('ganzer Satz für die Übersicht', () => {
    const say = (m: Market, now: string) => longText(status(m, at(now)), at(now));
    expect(say(ny, '2026-12-31T10:00:00Z')).toBe('Öffnet heute um 15:30 Uhr, in 4 Std. 30 Min.');
    expect(say(ny, '2026-12-31T21:30:00Z')).toBe('Öffnet Mo 4.1. um 15:30 Uhr, in 3 Tagen 17 Std.');
    expect(say(london, '2026-12-31T10:00:00Z')).toBe('Offen bis 13:30 Uhr, noch 2 Std. 30 Min.');
    expect(longText(null, 0)).toBe('Zeiten zurzeit nicht bekannt');
  });
  it('Zeiten eines Tages in deutscher Zeit', () => {
    expect(hoursOn(tokyo, at('2027-01-04T00:00:00Z'))).toBe('01:00 bis 03:30 und 04:30 bis 07:30');
    expect(hoursOn(london, at('2026-12-31T08:00:00Z'))).toBe('09:00 bis 13:30');
    expect(hoursOn(tokyo, at('2027-07-06T00:00:00Z'))).toBe('02:00 bis 04:30 und 05:30 bis 08:30');
  });
  it('nächster besonderer Tag, auch der laufende', () => {
    expect(nextSpecial(london, at('2026-12-31T09:00:00Z'))).toBe('Do 31.12. nur bis 13:30 Uhr');
    expect(nextSpecial(london, at('2026-12-31T13:00:00Z'))).toBe('Fr 1.1. geschlossen, Neujahr');
    expect(nextSpecial(ny, at('2027-02-01T13:00:00Z'))).toBe('Fr 26.11. nur bis 19:00 Uhr');
    expect(nextSpecial(ny, at('2027-12-01T13:00:00Z'))).toBeNull();
  });
});

describe('Eingetragene Feiertage', () => {
  const find = (id: string) => MARKETS.find((m) => m.id === id)!, [tk, ln, us] = ['tokio', 'london', 'newyork'].map(find) as [Market, Market, Market];
  it('nur Wochentage im bekannten Zeitraum, kein Tag doppelt', () => {
    for (const m of MARKETS) {
      const days = [...Object.keys(m.closed), ...Object.keys(m.early)];
      expect(new Set(days).size).toBe(days.length);
      for (const d of days) expect([d, new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d, [0, 6].includes(new Date(d).getUTCDay()), d >= m.from && d <= m.until]).toEqual([d, true, false, true]);
    }
  });
  it('Zahl der Feiertage und kürzeren Tage je Jahr wie in den amtlichen Listen', () => {
    const count = (m: Market, year: string) => [m.closed, m.early].map((list) => Object.keys(list).filter((d) => d.startsWith(year)).length);
    expect(count(tk, '2027')).toEqual([17, 0]);
    expect([count(ln, '2027'), count(ln, '2028')]).toEqual([[8, 2], [8, 2]]);
    expect([count(us, '2027'), count(us, '2028'), count(us, '2029')]).toEqual([[10, 1], [9, 2], [10, 3]]);
  });
  it('Karfreitag: London und New York zu, Tokio offen', () => {
    const now = at('2027-03-26T00:30:00Z');
    expect(MARKETS.map((m) => iso(status(m, now)!.at))).toEqual(['2027-03-26T02:30', '2027-03-30T07:00', '2027-03-29T13:30']);
  });
  it('Jahreswechsel 2026/2027', () => {
    const now = at('2026-12-31T09:00:00Z');
    expect(MARKETS.map((m) => { const s = status(m, now)!; return [s.open, iso(s.at)]; })).toEqual([[false, '2027-01-04T00:00'], [true, '2026-12-31T12:30'], [false, '2026-12-31T14:30']]);
  });
  it('nach dem letzten eingetragenen Tag unbekannt', () => {
    expect(status(tk, at('2027-12-30T07:00:00Z'))).toBeNull();
    expect(status(ln, at('2027-12-31T13:00:00Z'))).not.toBeNull();
    expect(status(ln, at('2029-01-02T09:00:00Z'))).toBeNull();
  });
});
