// Handelszeiten der großen Aktienbörsen für die kleine Anzeige im Chart. Kein Zugriff auf Anzeige oder Netz.
import { DASH } from './format';

/** Zeiten und Tage nach der Uhr am Ort der Börse. closed: Feiertage auf Wochentagen, early: kürzerer Handel mit Schluss. Außerhalb von from bis until gilt nichts als bekannt. */
export interface Market { id: string; name: string; short: string; zone: string; sessions: [open: string, close: string][]; closed: Record<string, string>; early: Record<string, string>; from: string; until: string; source?: string }
/** at: Schluss, solange offen ist, sonst der nächste Start. */
export interface Status { open: boolean; at: number }

/** Feiertage und Zeiten stehen auf den Seiten in source und sind von Hand übernommen. Sie werden nur einmal im Jahr länger, siehe CLAUDE.md. */
export const CHECKED = '31.12.2026';
export const MARKETS: Market[] = [
  {
    id: 'tokio', name: 'Tokio', short: 'Tokio', zone: 'Asia/Tokyo', sessions: [['09:00', '11:30'], ['12:30', '15:30']], from: '2026-12-31', until: '2027-12-31',
    source: 'https://www.jpx.co.jp/english/corporate/about-jpx/calendar/index.html', early: {},
    closed: {
      '2026-12-31': 'Jahresende', '2027-01-01': 'Neujahr', '2027-01-11': 'Tag der Volljährigkeit', '2027-02-11': 'Staatsgründung', '2027-02-23': 'Geburtstag des Kaisers', '2027-03-22': 'Frühlingsanfang',
      '2027-04-29': 'Showa-Tag', '2027-05-03': 'Verfassungstag', '2027-05-04': 'Tag des Grüns', '2027-05-05': 'Kindertag', '2027-07-19': 'Tag des Meeres', '2027-08-11': 'Tag des Berges',
      '2027-09-20': 'Tag der Älteren', '2027-09-23': 'Herbstanfang', '2027-10-11': 'Tag des Sports', '2027-11-03': 'Tag der Kultur', '2027-11-23': 'Tag der Arbeit', '2027-12-31': 'Jahresende',
    },
  },
  {
    id: 'london', name: 'London', short: 'London', zone: 'Europe/London', sessions: [['08:00', '16:30']], from: '2026-12-31', until: '2029-01-01',
    source: 'https://www.londonstockexchange.com/equities-trading/business-days',
    early: { '2026-12-31': '12:30', '2027-12-24': '12:30', '2027-12-31': '12:30', '2028-12-22': '12:30', '2028-12-29': '12:30' },
    closed: {
      '2027-01-01': 'Neujahr', '2027-03-26': 'Karfreitag', '2027-03-29': 'Ostermontag', '2027-05-03': 'Maifeiertag', '2027-05-31': 'Frühlingsfeiertag', '2027-08-30': 'Sommerfeiertag', '2027-12-27': 'Weihnachten', '2027-12-28': 'Weihnachten',
      '2028-01-03': 'Neujahr', '2028-04-14': 'Karfreitag', '2028-04-17': 'Ostermontag', '2028-05-01': 'Maifeiertag', '2028-05-29': 'Frühlingsfeiertag', '2028-08-28': 'Sommerfeiertag', '2028-12-25': 'Weihnachten', '2028-12-26': 'Weihnachten',
      '2029-01-01': 'Neujahr',
    },
  },
  {
    id: 'newyork', name: 'New York', short: 'NY', zone: 'America/New_York', sessions: [['09:30', '16:00']], from: '2026-12-31', until: '2029-12-31',
    source: 'https://www.nyse.com/trade/hours-calendars',
    early: { '2027-11-26': '13:00', '2028-07-03': '13:00', '2028-11-24': '13:00', '2029-07-03': '13:00', '2029-11-23': '13:00', '2029-12-24': '13:00' },
    closed: {
      '2027-01-01': 'Neujahr', '2027-01-18': 'Martin-Luther-King-Tag', '2027-02-15': 'Washingtons Geburtstag', '2027-03-26': 'Karfreitag', '2027-05-31': 'Memorial Day', '2027-06-18': 'Juneteenth', '2027-07-05': 'Unabhängigkeitstag', '2027-09-06': 'Labor Day', '2027-11-25': 'Thanksgiving', '2027-12-24': 'Weihnachten',
      '2028-01-17': 'Martin-Luther-King-Tag', '2028-02-21': 'Washingtons Geburtstag', '2028-04-14': 'Karfreitag', '2028-05-29': 'Memorial Day', '2028-06-19': 'Juneteenth', '2028-07-04': 'Unabhängigkeitstag', '2028-09-04': 'Labor Day', '2028-11-23': 'Thanksgiving', '2028-12-25': 'Weihnachten',
      '2029-01-01': 'Neujahr', '2029-01-15': 'Martin-Luther-King-Tag', '2029-02-19': 'Washingtons Geburtstag', '2029-03-30': 'Karfreitag', '2029-05-28': 'Memorial Day', '2029-06-19': 'Juneteenth', '2029-07-04': 'Unabhängigkeitstag', '2029-09-03': 'Labor Day', '2029-11-22': 'Thanksgiving', '2029-12-25': 'Weihnachten',
    },
  },
];

const DAY = 86_400_000, formats = new Map<string, Intl.DateTimeFormat>();
function local(zone: string, t: number): string { // „2026-12-31 15:30:00“
  if (!formats.has(zone)) formats.set(zone, new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'medium' }));
  return formats.get(zone)!.format(t);
}
const ahead = (zone: string, t: number) => Date.parse(`${local(zone, t).replace(' ', 'T')}Z`) - Math.floor(t / 1000) * 1000;
/** Uhrzeit am Ort als Zeitpunkt. Die Börsen handeln nie in der Stunde der Zeitumstellung. */
function moment(zone: string, date: string, time: string): number {
  const t = Date.parse(`${date}T${time}:00Z`);
  return t - ahead(zone, t - ahead(zone, t));
}
const dateAt = (zone: string, t: number) => local(zone, t).slice(0, 10);
const plusDays = (date: string, n: number) => new Date(Date.parse(date) + n * DAY).toISOString().slice(0, 10);

/** Handel an einem Tag, leer am Wochenende und an Feiertagen. */
function sessions(m: Market, date: string): [number, number][] {
  if ([0, 6].includes(new Date(date).getUTCDay()) || m.closed[date]) return [];
  const end = m.early[date] ?? '24:00';
  return m.sessions.filter(([open]) => open < end).map(([open, close]) => [moment(m.zone, date, open), moment(m.zone, date, close < end ? close : end)]);
}
export function status(m: Market, now: number): Status | null {
  const first = dateAt(m.zone, now);
  for (let date = first; date >= m.from && date <= m.until && date <= plusDays(first, 14); date = plusDays(date, 1)) {
    for (const [open, close] of sessions(m, date)) if (now < close) return now < open ? { open: false, at: open } : { open: true, at: close };
  }
  return null;
}

// ---- Texte, immer in deutscher Zeit ----
const HOME = 'Europe/Berlin', time = (t: number) => local(HOME, t).slice(11, 16);
const weekday = (date: string) => ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][new Date(date).getUTCDay()]!;
const short = (date: string) => `${Number(date.slice(8))}.${Number(date.slice(5, 7))}.`;
/** Für die Zeile im Chart. soon: Der Start ist höchstens eine Stunde weg. */
export function shortText(s: Status | null, now: number): { text: string; soon: boolean } {
  if (!s) return { text: DASH, soon: false };
  if (s.open) return { text: `bis ${time(s.at)}`, soon: false };
  if (s.at - now <= 3_600_000) return { text: `in ${Math.ceil((s.at - now) / 60_000)} Min.`, soon: true };
  const date = dateAt(HOME, s.at), days = (Date.parse(date) - Date.parse(dateAt(HOME, now))) / DAY;
  return { text: `ab ${days > 6 ? short(date) : `${days ? `${weekday(date)} ` : ''}${time(s.at)}`}`, soon: false };
}
/** „in …“: angefangene Minuten zählen ganz. */
export function wait(ms: number): string {
  const all = Math.ceil(ms / 60_000), days = Math.floor(all / 1440), hours = Math.floor(all / 60) % 24, minutes = all % 60;
  if (days) return `${days} ${days === 1 ? 'Tag' : 'Tagen'}${hours ? ` ${hours} Std.` : ''}`;
  return [hours && `${hours} Std.`, (minutes || !hours) && `${minutes} Min.`].filter(Boolean).join(' ');
}
/** Für die Übersicht. */
export function longText(s: Status | null, now: number): string {
  if (!s) return 'Zeiten zurzeit nicht bekannt';
  if (s.open) return `Offen bis ${time(s.at)} Uhr, noch ${wait(s.at - now)}`;
  const date = dateAt(HOME, s.at);
  return `Öffnet ${date === dateAt(HOME, now) ? 'heute' : `${weekday(date)} ${short(date)}`} um ${time(s.at)} Uhr, in ${wait(s.at - now)}`;
}
/** Handel an dem Tag, zu dem t am Ort der Börse gehört. */
export const hoursOn = (m: Market, t: number): string => sessions(m, dateAt(m.zone, t)).map(([a, b]) => `${time(a)} bis ${time(b)}`).join(' und ');
/** Der nächste Feiertag oder Tag mit kürzerem Handel. */
export function nextSpecial(m: Market, now: number): string | null {
  const today = dateAt(m.zone, now), date = [...Object.keys(m.closed), ...Object.keys(m.early)].sort().find((d) => d > today || (d === today && (m.closed[d] || now < moment(m.zone, d, m.early[d]!))));
  if (!date) return null;
  return `${weekday(date)} ${short(date)} ${m.closed[date] ? `geschlossen, ${m.closed[date]}` : `nur bis ${time(moment(m.zone, date, m.early[date]!))} Uhr`}`;
}
