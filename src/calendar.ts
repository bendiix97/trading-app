// Große Wirtschaftstermine: Prüfung der Datei und Ampel für das Handelsfenster.
export interface CalendarEvent { at: number; title: string; kind: string; source: string }
export interface CalendarSource { name: string; url: string; checked: number; until: number; manual: boolean }
export interface NewsItem { title: string; url: string; at: number }
export interface Calendar { time: number; until: number; events: CalendarEvent[]; sources: CalendarSource[]; news: { checked: number; items: NewsItem[] } }

const HOUR = 3_600_000;
const MAX_AGE = 3 * 24 * HOUR;
const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 1.6e12 && v < 4e12;
const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length < 400;

export function parseCalendar(j: any): Calendar { // eslint-disable-line -- wird hier geprüft
  const fail = () => { throw new Error('Kalender: unerwarteter Aufbau'); };
  if (!Array.isArray(j?.sources) || !['fed', 'ezb', 'bea', 'bls'].every((id) => j.sources.some((s: { id: string }) => s.id === id))) fail();
  const events: CalendarEvent[] = [];
  const sources = j.sources.map((s: any): CalendarSource => { // eslint-disable-line
    if (!isText(s.name) || !isText(s.url) || !s.url.startsWith('https://') || !isTime(s.checked) || !isTime(s.until) || !Array.isArray(s.events)) fail();
    for (const e of s.events) {
      if (!isTime(e.at) || !isText(e.title) || !isText(e.kind)) fail();
      events.push({ at: e.at, title: e.title, kind: e.kind, source: s.name });
    }
    return { name: s.name, url: s.url, checked: s.checked, until: s.until, manual: s.manual === true };
  });
  const items = j.news?.items;
  if (!isTime(j.news?.checked) || !Array.isArray(items) || !items.every((i: NewsItem) => isText(i.title) && isTime(i.at) && isText(i.url) && i.url.startsWith('https://www.federalreserve.gov/'))) fail();
  return {
    time: Math.min(...sources.filter((s: CalendarSource) => !s.manual).map((s: CalendarSource) => s.checked)),
    until: Math.min(...sources.map((s: CalendarSource) => s.until)),
    events: events.sort((a, b) => a.at - b.at), sources, news: { checked: j.news.checked, items },
  };
}

export interface Light { color: 'red' | 'green' | 'unknown'; events: CalendarEvent[]; until: number | null }
/** Rot: großer Termin in den nächsten 2 Stunden oder vor höchstens 1 Stunde. Grün nur mit frischen, vollständigen Daten. */
export function trafficLight(c: Calendar | null, now: number): Light {
  const near = c?.events.filter((e) => e.at - now <= 2 * HOUR && now - e.at <= HOUR) ?? [];
  if (near.length) {
    // Folgt direkt der nächste Termin, bleibt es durchgehend rot.
    let end = near.at(-1)!.at + HOUR;
    for (const e of c!.events) if (e.at > near.at(-1)!.at && e.at - 2 * HOUR <= end) end = e.at + HOUR;
    return { color: 'red', events: near, until: end };
  }
  if (!c || now - c.time > MAX_AGE || c.until < now + 2 * HOUR) return { color: 'unknown', events: [], until: null };
  return { color: 'green', events: [], until: null };
}

const SHORT: Record<string, string> = { 'zins-us': 'US-Zinsen', 'zins-ezb': 'EZB-Zinsen', cpi: 'US-Inflation', pce: 'US-Inflation', jobs: 'US-Arbeitsmarkt', bip: 'BIP' }; // die Pressekonferenz folgt eine halbe Stunde nach den Zinsen
export interface Mark { at: number; text: string }
/** Termine für den Chart, bis zwei Tage voraus. Sind die Daten alt, fehlen kommende Termine: Sie können verschoben sein. */
export function chartMarks(c: Calendar | null, from: number, now: number): Mark[] {
  const all = new Map<number, string[]>();
  for (const { at, kind } of c?.events ?? []) if (SHORT[kind] && at >= from && at <= (now - c!.time > MAX_AGE ? now : now + 48 * HOUR)) all.set(at, [...(all.get(at) ?? []), SHORT[kind]!]);
  return [...all].map(([at, names]) => ({ at, text: [...new Set(names.sort((a, b) => b.length - a.length))].join(', ') }));
}
