// Ansicht „News & Kalender“ und der Hinweis für den Rechner.
import { trafficLight, type CalendarEvent } from './calendar';
import { age, clock, DASH, esc } from './format';
import { get } from './store';

const HELP: Record<string, string> = {
  'zins-us': 'Die US-Notenbank gibt den Leitzins bekannt.', 'presse-us': 'Die Notenbank erklärt ihren Entscheid. Dabei schwankt der Kurs oft noch einmal.',
  'zins-ezb': 'Die Europäische Zentralbank gibt den Leitzins bekannt.', 'presse-ezb': 'Die EZB erklärt ihren Entscheid.',
  cpi: 'So stark sind die Preise in den USA gestiegen.', pce: 'Auf dieses Inflationsmaß achtet die US-Notenbank besonders.',
  jobs: 'So viele neue Stellen gibt es in den USA.', bip: 'So stark wächst die US-Wirtschaft.',
};
const TZ = 'Europe/Berlin';
const dayFmt = new Intl.DateTimeFormat('de-DE', { timeZone: TZ, weekday: 'short', day: '2-digit', month: '2-digit' });
const timeFmt = new Intl.DateTimeFormat('de-DE', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const dateFmt = new Intl.DateTimeFormat('de-DE', { timeZone: TZ, dateStyle: 'medium' });
const isoDay = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ });
const time = (t: number) => `${timeFmt.format(t)} Uhr`;

function countdown(t: number, now: number): string {
  const days = Math.round((Date.parse(isoDay.format(t)) - Date.parse(isoDay.format(now))) / 86_400_000);
  if (days > 1) return `in ${days} Tagen`;
  if (days === 1) return 'morgen';
  const min = Math.round((t - now) / 60_000);
  return min < 0 ? `vor ${-min < 60 ? `${-min} Min.` : `${Math.floor(-min / 60)} Std.`}` : min < 60 ? `in ${min} Min.` : `in ${Math.floor(min / 60)} Std.`;
}

/** Warnung für den Rechner. null: gerade ist kein großer Termin nah. */
export function newsWarning(now: number): string | null {
  const l = trafficLight(get('calendar', now).data, now);
  if (l.color === 'green') return null;
  if (l.color === 'unknown') return 'Die App hat gerade keine aktuellen Termine. Prüf selbst, ob bald ein großer Termin ansteht.';
  return `Großer Termin in der Nähe: ${l.events.map((e) => `${e.title} (${time(e.at)})`).join(', ')}. Nach deinen Regeln wartest du bis ${time(l.until!)}.`;
}

/** Kommende Termine kurz, heutige mit Erklärung. Geschützter Bindestrich, damit „US-“ nicht allein in der Zeile steht. */
const row = (e: CalendarEvent, today: boolean, now: number) => `<div class="row event"><time>${today ? '' : `${dayFmt.format(e.at)}<br>`}<b>${timeFmt.format(e.at)}</b></time>
  <div><b>${esc(e.title).replaceAll('-', '\u2011')}</b><small>${countdown(e.at, now)}${today ? `<br>${HELP[e.kind] ?? ''}` : ''}</small></div></div>`;

/** Ampel mit dem nächsten Termin. */
export function lightCard(now: number, small = false): string {
  const v = get('calendar', now), c = v.data, l = trafficLight(c, now), next = c?.events.find((e) => e.at > now);
  const text = l.color === 'red' ? ['Jetzt lieber warten', `${l.events.map((e) => esc(e.title)).join(', ')}. Pause bis ${time(l.until!)}.`]
    : l.color === 'green' ? ['Kein großer Termin nah', next ? `Nächster: ${esc(next.title)}, ${countdown(next.at, now)}.` : '']
      : ['Unbekannt', c ? 'Die Termine sind zu alt. Prüf sie bitte selbst.' : v.loading ? 'Die Termine werden geladen …' : 'Die Termine sind gerade nicht erreichbar. Prüf sie bitte selbst.'];
  return `<section class="card light ${small ? 'small ' : ''}${l.color}"><i aria-hidden="true"></i><div><h2>${text[0]}</h2><p>${text[1]}</p></div></section>`;
}

export function renderNews(now = Date.now()): string {
  const v = get('calendar', now), c = v.data;
  const l = trafficLight(c, now);
  const today = isoDay.format(now);
  const todays = c?.events.filter((e) => isoDay.format(e.at) === today) ?? [];
  const next = c?.events.filter((e) => isoDay.format(e.at) > today) ?? [];
  return `<a class="back" href="#mehr">‹ Zurück</a>
  ${lightCard(now)}
  <div class="cols"><div><section class="card"><h2>Heute</h2>${!c ? `<div class="big">${DASH}</div>` : todays.length ? todays.map((e) => row(e, true, now)).join('') : l.color === 'unknown' ? `<p>${DASH} Keine aktuellen Daten</p>` : '<p>Heute steht kein großer Termin an.</p>'}</section>
  ${next.length ? `<section class="card"><h2>Demnächst</h2>${next.slice(0, 6).map((e) => row(e, false, now)).join('')}
    <details><summary>Weitere Termine</summary>${next.slice(6, 30).map((e) => row(e, false, now)).join('')}</details></section>` : ''}
  </div><div><section class="card links"><h2>Erwartung und Ergebnis</h2>
    <a class="row" href="https://tradingeconomics.com/calendar" target="_blank" rel="noopener noreferrer"><b>Trading Economics (Englisch)</b><strong aria-hidden="true">›</strong></a></section>
  <section class="card links"><h2>Meldungen der US-Notenbank</h2>
    ${c?.news.items.map((n) => `<a class="row" href="${esc(n.url)}" target="_blank" rel="noopener noreferrer"><div><b lang="en">${esc(n.title)}</b><small>${dateFmt.format(n.at)}</small></div></a>`).join('') ?? `<div class="big">${DASH}</div>`}
    <small>${c ? `US-Notenbank · geprüft ${age(c.news.checked, now)} · auf Englisch` : 'Gerade nicht erreichbar'}</small></section>
  <section class="card links"><h2>Bitcoin-News</h2>
    <a class="row" href="https://www.btc-echo.de/" target="_blank" rel="noopener noreferrer"><b>BTC-ECHO öffnen</b><strong aria-hidden="true">›</strong></a></section>
  ${c ? `<details class="card help"><summary>Woher kommen die Termine?</summary>${c.sources.map((s) => `<p><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a>: ${s.manual ? `Stand ${dateFmt.format(s.checked)}. Spätere Verschiebungen fehlen hier.` : `geprüft ${age(s.checked, now)} (${clock(s.checked, now)})`}</p>`).join('')}
    <p>Alle Uhrzeiten sind deutsche Zeit. Gezeigt werden nur Zinsentscheide, Inflation, Arbeitsmarkt und Wirtschaftswachstum. Überraschende Meldungen kennt die Ampel nicht.</p></details>` : ''}</div></div>`;
}
