// Holt amtliche Termine und Meldungen und schreibt sie nach public/data/termine.json.
// Läuft in GitHub Actions vor jedem Bau. Fällt eine Quelle aus, bleibt deren letzter Stand samt altem Datum.
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const LIVE = 'https://bendiix97.github.io/trading-app/data/termine.json';
const FED = 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm';
const FED_RSS = 'https://www.federalreserve.gov/feeds/press_monetary.xml';
const ECB = 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html';
const BEA = 'https://www.bea.gov/news/schedule/ics/online-calendar-subscription.ics';
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** Ortszeit in einer Zeitzone als Zeitpunkt (Millisekunden). Beachtet Sommer- und Winterzeit des Ortes. */
export function zoned(y, m, d, h, min, timeZone) {
  const guess = Date.UTC(y, m - 1, d, h, min);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
    .formatToParts(guess).map((x) => [x.type, Number(x.value)]));
  return guess - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - guess);
}
const ny = (y, m, d, h, min) => zoned(y, m, d, h, min, 'America/New_York');
const strip = (s) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

/** Fed: jedes Jahr hat acht reguläre Sitzungen. Weniger heißt: Aufbau der Seite geändert, also Fehler statt Lücke. */
export function parseFed(html, year) {
  const events = [];
  let until = 0;
  for (const part of html.split(/(?=<h4>\s*<a[^>]*>\s*\d{4} FOMC Meetings)/).slice(1)) {
    const y = Number(part.match(/(\d{4}) FOMC Meetings/)[1]);
    if (y < year) continue;
    const rows = [...part.matchAll(/fomc-meeting__month[^>]*>([\s\S]*?)<\/div>[\s\S]*?fomc-meeting__date[^>]*>([\s\S]*?)<\/div>/g)];
    let count = 0;
    for (const [, monthHtml, dateHtml] of rows) {
      const date = strip(dateHtml).match(/^(\d{1,2})\s*-\s*(\d{1,2})\*?$/);
      if (!date) continue; // schriftliche Abstimmungen und Ähnliches
      const names = strip(monthHtml).toLowerCase().split('/');
      const m = MONTHS.findIndex((x) => x.startsWith(names.at(-1).trim().slice(0, 3))) + 1;
      if (!m) throw new Error('Fed: Monat unlesbar');
      const d = Number(date[2]);
      events.push({ at: ny(y, m, d, 14, 0), title: 'US-Zinsentscheid', kind: 'zins-us' }, { at: ny(y, m, d, 14, 30), title: 'Pressekonferenz der US-Notenbank', kind: 'presse-us' });
      count++;
    }
    if (count < 8) throw new Error(`Fed: nur ${count} Sitzungen für ${y} gefunden`);
    until = Math.max(until, ny(y, 12, 31, 23, 59));
  }
  if (!events.length) throw new Error('Fed: keine Termine');
  return { events, until };
}

export function parseEcb(html, now) {
  const events = [];
  for (const [, d, m, y, text] of html.matchAll(/<dt>\s*(\d{2})\/(\d{2})\/(\d{4})\s*<\/dt>\s*<dd>([\s\S]*?)<\/dd>/g)) {
    if (!/(^|[^-])monetary policy meeting/.test(strip(text).replace(/non-monetary/g, 'non-')) || !/press conference/.test(text)) continue;
    const at = (h, min) => zoned(+y, +m, +d, h, min, 'Europe/Berlin');
    events.push({ at: at(14, 15), title: 'EZB-Zinsentscheid', kind: 'zins-ezb' }, { at: at(14, 45), title: 'Pressekonferenz der EZB', kind: 'presse-ezb' });
  }
  const until = Math.max(0, ...events.map((e) => e.at));
  if (until < now) throw new Error('EZB: keine kommenden Termine');
  return { events, until };
}

export function parseBea(ics, now) {
  const events = [];
  for (const block of ics.replace(/\r?\n[ \t]/g, '').split('BEGIN:VEVENT').slice(1)) {
    const summary = (block.match(/^SUMMARY:(.*)$/m)?.[1] ?? '').replace(/\\/g, '').trim();
    const kind = /^(GDP \(|Gross Domestic Product, )/.test(summary) ? 'bip' : /^Personal Income and Outlays/.test(summary) ? 'pce' : null;
    if (!kind) continue;
    const t = block.match(/^DTSTART[^:]*:(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})\d{2}Z/m);
    if (!t) throw new Error('BEA: Uhrzeit unlesbar');
    events.push({ at: Date.UTC(+t[1], t[2] - 1, +t[3], +t[4], +t[5]), title: kind === 'bip' ? 'US-Wirtschaft (BIP)' : 'US-Inflation (PCE)', kind });
  }
  const until = Math.max(0, ...events.map((e) => e.at));
  if (until < now || !['bip', 'pce'].every((k) => events.some((e) => e.kind === k && e.at > now))) throw new Error('BEA: kommende Termine fehlen');
  return { events, until };
}

export function parseFedNews(xml) {
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, x]) => {
    const g = (k) => strip(x.match(new RegExp(`<${k}[^>]*>([\\s\\S]*?)</${k}>`))?.[1] ?? '');
    return { title: g('title'), url: g('link'), at: Date.parse(g('pubDate')) };
  });
  if (!items.length || items.some((i) => !i.title || !i.url.startsWith('https://www.federalreserve.gov/') || !Number.isFinite(i.at))) throw new Error('Fed-Meldungen: unerwarteter Aufbau');
  return items.sort((a, b) => b.at - a.at).slice(0, 5);
}

// Die BLS verbietet automatische Abrufe. Deshalb von Hand übernommen aus dem amtlichen Jahresplan (8:30 Uhr New York).
// Quelle: whitehouse.gov, „Schedule of Release Dates for Principal Federal Economic Indicators“ für 2026 und 2027. Jeden Herbst ergänzen, den letzten Dezember stehen lassen.
const BLS = {
  checked: Date.UTC(2026, 11, 26, 12), until: ny(2027, 12, 31, 23, 59),
  jobs: ['2026-12-04', '2027-01-08', '2027-02-05', '2027-03-05', '2027-04-02', '2027-05-07', '2027-06-04', '2027-07-02', '2027-08-06', '2027-09-03', '2027-10-08', '2027-11-05', '2027-12-03'],
  cpi: ['2026-12-10', '2027-01-13', '2027-02-11', '2027-03-10', '2027-04-13', '2027-05-12', '2027-06-10', '2027-07-14', '2027-08-11', '2027-09-14', '2027-10-14', '2027-11-10', '2027-12-10'],
};
export function bls() {
  const make = (list, title, kind) => list.map((x) => ({ at: ny(...x.split('-').map(Number), 8, 30), title, kind }));
  return { events: [...make(BLS.jobs, 'US-Arbeitsmarktbericht', 'jobs'), ...make(BLS.cpi, 'US-Inflation (CPI)', 'cpi')], until: BLS.until };
}

// Am 17.12.2026 entschied die EZB, bevor die Datei Vergangenes behielt (ecb.europa.eu, „Monetary policy decisions“). Kann ab Februar 2027 weg.
const LATE = { ezb: [{ at: zoned(2026, 12, 17, 14, 15, 'Europe/Berlin'), title: 'EZB-Zinsentscheid', kind: 'zins-ezb' }, { at: zoned(2026, 12, 17, 14, 45, 'Europe/Berlin'), title: 'Pressekonferenz der EZB', kind: 'presse-ezb' }] };

async function load(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; trade-check-kalender)' } });
  if (!r.ok) throw new Error(`Status ${r.status}`);
  return r.text();
}

export async function collect(now, get = load) {
  let old = null;
  const previous = async () => (old ??= JSON.parse(await get(LIVE)));
  const auto = async (id, name, url, page, parse) => {
    try {
      return { id, name, url: page, checked: now, manual: false, ...parse(await get(url)) };
    } catch (e) {
      console.warn(`${id}: ${e.message}. Nehme den letzten veröffentlichten Stand.`);
      const s = (await previous()).sources.find((x) => x.id === id);
      if (!s) throw new Error(`${id}: auch kein alter Stand vorhanden`);
      return s;
    }
  };
  const sources = await Promise.all([
    auto('fed', 'US-Notenbank', FED, FED, (t) => parseFed(t, new Date(now).getUTCFullYear())),
    auto('ezb', 'EZB', ECB, ECB, (t) => parseEcb(t, now)),
    auto('bea', 'BEA', BEA, 'https://www.bea.gov/news/schedule', (t) => parseBea(t, now)),
  ]);
  sources.push({ id: 'bls', name: 'BLS', url: 'https://www.bls.gov/schedule/2027/home.htm', checked: BLS.checked, manual: true, ...bls() });
  let news;
  try { news = { checked: now, items: parseFedNews(await get(FED_RSS)) }; } catch (e) {
    console.warn(`Meldungen: ${e.message}`);
    news = (await previous()).news;
  }
  // Vergangenes zeigt der Chart. Die EZB nimmt es von ihrer Seite, dann kommt es aus dem letzten veröffentlichten Stand.
  const before = await previous().catch((e) => { console.warn(`Vergangene Termine: ${e.message}`); return null; });
  const all = (s) => {
    const past = [...(before?.sources.find((x) => x.id === s.id)?.events ?? []), ...(LATE[s.id] ?? [])].filter((e) => e.at < now && !s.events.some((x) => x.at === e.at && x.kind === e.kind));
    return [...new Map([...past, ...s.events].map((e) => [`${e.at} ${e.kind}`, e])).values()].filter((e) => e.at > now - 35 * 86400_000);
  };
  return { sources: sources.map((s) => ({ ...s, events: all(s) })), news };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = await collect(Date.now());
  await mkdir('public/data', { recursive: true });
  await writeFile('public/data/termine.json', JSON.stringify(data));
  for (const s of data.sources) console.log(s.id, s.events.length, 'Termine, geprüft', new Date(s.checked).toISOString(), 'reicht bis', new Date(s.until).toISOString().slice(0, 10));
  console.log('Meldungen', data.news.items.length);
}
