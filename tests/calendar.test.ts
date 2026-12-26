import { describe, expect, it } from 'vitest';
import { parseCalendar, trafficLight, type Calendar } from '../src/calendar';
// @ts-expect-error reines JavaScript ohne Typen
import { bls, collect, parseBea, parseEcb, parseFed, parseFedNews, zoned } from '../scripts/termine.mjs';

const iso = (t: number) => new Date(t).toISOString().slice(0, 16);
const H = 3_600_000, now = Date.UTC(2026, 11, 26, 13);
const row = (m: string, d: string) => `<div class="fomc-meeting__month x"><strong>${m}</strong></div><div class="fomc-meeting__date y">${d}</div>`;
const FED = `<h4><a id="1">2026 FOMC Meetings</a></h4>${row('January', '27-28')}<h4><a id="2">2027 FOMC Meetings</a></h4>${[
  ['January', '26-27'], ['March', '16-17*'], ['Apr/May', '30-1'], ['June', '8-9*'], ['June', '22 (notation vote)'], ['July', '27-28'], ['September', '14-15*'], ['October', '26-27'], ['November', '16-17*']].map(([m, d]) => row(m!, d!)).join('')}`;
const ECB = `<dt>\n03/02/2027</dt><dd>Governing Council of the ECB: monetary policy meeting in Frankfurt (Day 1)<br></dd>
<dt>\n04/02/2027 </dt>\n<dd>Governing Council of the ECB: monetary policy meeting in Frankfurt (Day 2), followed by press conference<br></dd>
<dt>24/02/2027</dt><dd>Governing Council of the ECB: non-monetary policy meeting (virtual), press conference</dd>
<dt>22/07/2027</dt><dd>Governing Council of the ECB: monetary policy meeting in Frankfurt (Day 2), followed by press conference</dd>`;
const BEA = 'BEGIN:VEVENT\r\nSUMMARY:GDP (Advance Esti\r\n mate)\\, 4th Quarter\r\nDTSTART;VALUE=DATE-TIME:20270128T133000Z\r\nEND:VEVENT\nBEGIN:VEVENT\nSUMMARY:Personal Income and Outlays\\, December 2026\nDTSTART:20270128T133000Z\nEND:VEVENT\nBEGIN:VEVENT\nSUMMARY:GDP by County\nDTSTART:20270201T133000Z\nEND:VEVENT';
const RSS = '<rss><item><title>Fed &amp; Zinsen</title><link><![CDATA[https://www.federalreserve.gov/a.htm]]></link><pubDate><![CDATA[Wed, 9 Dec 2026 19:00:00 GMT]]></pubDate></item></rss>';

describe('Zeitzonen', () => {
  it('Winter, Sommer und die Wochen mit verschobener Umstellung', () => {
    expect(iso(zoned(2027, 1, 27, 14, 0, 'America/New_York'))).toBe('2027-01-27T19:00');
    expect(iso(zoned(2027, 3, 17, 14, 0, 'America/New_York'))).toBe('2027-03-17T18:00');
    expect(iso(zoned(2027, 7, 22, 14, 15, 'Europe/Berlin'))).toBe('2027-07-22T12:15');
  });
});
describe('amtliche Seiten lesen', () => {
  it('Fed: zweiter Tag, auch über Monatsgrenzen, ohne schriftliche Abstimmungen', () => {
    const d = parseFed(FED, 2027).events.filter((e: { kind: string }) => e.kind === 'zins-us').map((e: { at: number }) => iso(e.at).slice(0, 10));
    expect(d).toEqual(['2027-01-27', '2027-03-17', '2027-05-01', '2027-06-09', '2027-07-28', '2027-09-15', '2027-10-27', '2027-11-17']);
  });
  it('Fed: fehlt eine Sitzung, ist das ein Fehler', () => expect(() => parseFed(FED.replace('14-15*', ''), 2027)).toThrow('nur 7'));
  it('EZB: nur der Tag mit Entscheid', () => expect(parseEcb(ECB, now).events.map((e: { at: number }) => iso(e.at))).toEqual(['2027-02-04T13:15', '2027-02-04T13:45', '2027-07-22T12:15', '2027-07-22T12:45']));
  it('BEA: BIP und PCE, keine Regionaldaten', () => expect(parseBea(BEA, now).events.map((e: { kind: string }) => e.kind)).toEqual(['bip', 'pce']));
  it('BEA/EZB: leer ist ein Fehler', () => { expect(() => parseBea('', now)).toThrow(); expect(() => parseEcb('', now)).toThrow(); });
  it('BLS: 24 Termine an Werktagen, 8:30 Uhr New York', () => {
    const list = bls().events as { at: number }[];
    expect(list).toHaveLength(24);
    for (const e of list) expect([1, 2, 3, 4, 5]).toContain(new Date(e.at).getUTCDay());
    expect(iso(list[0]!.at)).toBe('2027-01-08T13:30');
  });
  it('Meldungen: nur Links zur Fed', () => {
    expect(parseFedNews(RSS)[0]).toMatchObject({ title: 'Fed & Zinsen', url: 'https://www.federalreserve.gov/a.htm' });
    expect(() => parseFedNews(RSS.replace('www.federalreserve.gov', 'evil.example'))).toThrow();
  });
});
describe('sammeln', () => {
  const page = (u: string) => (u.includes('fomccal') ? FED.replaceAll('2026 FOMC', '2025 FOMC') : u.includes('ecb') ? ECB : u.includes('bea') ? BEA : u.includes('feeds') ? RSS : null);
  const at27 = Date.UTC(2027, 0, 2);
  it('Ausfall einer Quelle: alter Stand mit altem Datum', async () => {
    const good = await collect(at27, async (u: string) => page(u)!);
    const later = await collect(at27 + 5 * H, async (u: string) => { if (u.includes('ecb')) throw new Error('aus'); return page(u) ?? JSON.stringify(good); });
    const c = parseCalendar(later);
    expect(c.time).toBe(at27);
    expect(c.events.length).toBe(parseCalendar(good).events.length);
  });
  it('kein alter Stand: Fehler statt Lücke', async () => { await expect(collect(at27, async (u: string) => { if (u.includes('ecb') || u.includes('github')) throw new Error('aus'); return page(u)!; })).rejects.toThrow(); });
});
describe('Ampel', () => {
  const t = now + 100 * H;
  const cal = (over: Partial<Calendar> = {}): Calendar => ({ time: t - H, until: t + 9999 * H, events: [{ at: t, title: 'A', kind: 'x', source: 'q' }], sources: [], news: { checked: t, items: [] }, ...over });
  it('rot von 2 Stunden vorher bis 1 Stunde nachher', () => {
    expect(trafficLight(cal(), t - 2 * H - 1).color).toBe('green');
    expect(trafficLight(cal(), t - 2 * H).color).toBe('red');
    expect(trafficLight(cal(), t + H)).toMatchObject({ color: 'red', until: t + H });
    expect(trafficLight(cal(), t + H + 1).color).toBe('green');
  });
  it('Pressekonferenz verlängert Rot', () => {
    const c = cal({ events: [{ at: t, title: 'A', kind: 'x', source: 'q' }, { at: t + H / 2, title: 'B', kind: 'x', source: 'q' }] });
    expect(trafficLight(c, t - 2 * H).until).toBe(t + 1.5 * H);
  });
  it('ohne, mit alten oder zu kurz reichenden Daten nie grün', () => {
    expect(trafficLight(null, t).color).toBe('unknown');
    expect(trafficLight(cal({ time: t - 100 * H, events: [] }), t).color).toBe('unknown');
    expect(trafficLight(cal({ until: t + H, events: [] }), t).color).toBe('unknown');
  });
  it('alte Daten, aber Termin steht an: trotzdem rot', () => expect(trafficLight(cal({ time: t - 100 * H }), t).color).toBe('red'));
});
describe('Datei prüfen', () => {
  it('Kaputtes fällt auf', () => { for (const x of [null, {}, { sources: [] }]) expect(() => parseCalendar(x)).toThrow(); });
});
