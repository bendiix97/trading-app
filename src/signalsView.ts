import { trafficLight } from './calendar';
import { savedSettings } from './calculator';
import { clock, DASH, dec, esc, eur } from './format';
import { newsWarning } from './news';
import { checkSetup, closedBars, HOUR, moves, type Setup } from './signals';
import { get } from './store';

const PHASES: Record<Setup['phase'], string> = { up: 'Aufwärtstrend', down: 'Abwärtstrend', range: 'Seitwärts', unclear: 'Marktphase unklar' };
const VERDICT: Record<Setup['verdict'], [string, string]> = {
  ready: ['Setup erfüllt', 'Alle Bedingungen passen. Prüf den Trade jetzt selbst im Rechner.'],
  wait: ['Warten', 'Noch passt nicht alles.'],
  none: ['Kein Trade', 'Die Marktphase im 4-Stunden-Chart ist unklar.'],
};
const ICON = { yes: ['✓', 'erfüllt'], no: ['✕', 'nicht erfüllt'], unknown: [DASH, 'nicht prüfbar'] } as const;
const HOW: [string, string][] = [
  ['Trend', 'Im 4-Stunden-Chart sind das letzte Hoch und das letzte Tief höher als die davor, und der Kurs liegt über der EMA 50. Abwärts gilt es umgekehrt.'],
  ['Hoch und Tief', 'Ein Hoch zählt, wenn die 3 Kerzen davor und danach niedriger sind. Bei Tiefs umgekehrt.'],
  ['Seitwärts', 'EMA 20 und EMA 50 sind flach, und der Kurs hat in den letzten 10 Tagen oben und unten je mindestens 2-mal gedreht.'],
  ['Pullback', 'Im 1-Stunden-Chart hat der Kurs in den letzten 5 Stunden die EMA 20 berührt. Seitwärts zählt der Rand.'],
  ['Bestätigung', 'Die letzte geschlossene 1-Stunden-Kerze schließt über dem Hoch der Kerze davor. Bei Short unter dem Tief.'],
  ['Platz', 'Der Stop liegt knapp hinter dem letzten Tief im 1-Stunden-Chart. Das Ziel für 1 : 2 nach Gebühren muss vor dem letzten Hoch im 4-Stunden-Chart liegen.'],
];

export function renderSignals(now = Date.now()): string {
  const v1 = get('bars1h', now), v4 = get('bars4h', now), fg = get('fearGreed', now);
  const fresh = v1.status === 'fresh' && v4.status === 'fresh';
  const h1 = fresh && v1.data ? closedBars(v1.data, HOUR, now) : null, h4 = fresh && v4.data ? closedBars(v4.data, 4 * HOUR, now) : null;
  const light = trafficLight(get('calendar', now).data, now).color;
  const { fees, spot } = savedSettings();

  const warnings: string[] = [];
  const news = newsWarning(now);
  if (news) warnings.push(news);
  const f = fg.status === 'fresh' ? fg.data!.value : null;
  if (f === null) warnings.push('Angst & Gier ist gerade nicht aktuell und wird hier nicht geprüft.');
  else if (f > 75) warnings.push(`Angst & Gier steht bei ${dec(f, 0)}: extreme Gier. Vorsicht vor FOMO.`);
  else if (f < 20) warnings.push(`Angst & Gier steht bei ${dec(f, 0)}: extreme Angst. Kurse schwanken dann oft heftig.`);
  if (h1) {
    const m = moves(h1, v1.data!.at(-1)!.c, eur);
    if (m.strong) warnings.push(m.strong);
    if (m.tooLate) warnings.push(m.tooLate);
  }
  const top = warnings.length ? `<section class="card notes"><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></section>` : '';

  const how = `<details class="card help" data-k="how"><summary>So prüft die App</summary>${HOW.map(([k, x]) => `<p><b>${k}:</b> ${x}</p>`).join('')}
    <p>Es zählen nur geschlossene Kerzen. Die Maße sind feste Rechenregeln. Dein eigener Blick auf den Chart kann zu einem anderen Ergebnis kommen.</p></details>`;
  const later = '<section class="card soon"><h2>Indikator-Übersicht</h2><p>RSI, MACD, Volumen, Funding und mehr.</p><span class="badge">Kommt als Nächstes</span></section>';

  if (!h1 || !h4) {
    const loading = v1.loading || v4.loading;
    return `${top}<section class="card setup unknown"><h2>Meine Strategie</h2><div class="big">${DASH}</div><p>${loading ? 'Die Kerzen werden geladen …' : 'Es gibt gerade keine aktuellen Kerzen von Kraken. Ohne sie prüft die App nichts.'}</p><small>Kraken BTC/EUR</small></section>${how}${later}`;
  }
  const s = checkSetup(h4, h1, fees, light === 'unknown' ? null : light === 'green', eur);
  const [title, text] = VERDICT[s.verdict];
  const end1 = (h1.at(-1)!.t + HOUR) * 1000, end4 = (h4.at(-1)!.t + 4 * HOUR) * 1000;
  return `${top}
  <section class="card setup ${s.verdict}"><h2>Meine Strategie <span class="spacer"></span><span class="phase">${PHASES[s.phase]}${s.side ? `, ${s.side === 'long' ? 'Long ↗' : 'Short ↘'}` : ''}</span></h2>
    <div class="score"><div class="big">${title}</div><strong>${s.met}/${s.conditions.length}</strong></div>
    <div class="dots" aria-hidden="true">${s.conditions.map((c) => `<i class="${c.state}"></i>`).join('')}</div>
    <p>${text}${s.side === 'short' && spot ? ' Short geht nur mit Margin, im Rechner steht „Ohne Hebel“.' : ''}</p>
    <small>Kraken BTC/EUR · 1-Std.-Kerze bis ${clock(end1, now)} · 4-Std.-Kerze bis ${clock(end4, now)}</small></section>
  <section class="card conditions">${s.conditions.map((c) => `<details data-k="${c.id}"><summary><i class="${c.state}" aria-hidden="true">${ICON[c.state][0]}</i><span>${esc(c.title)}<span class="sr">, ${ICON[c.state][1]}</span></span></summary><p>${esc(c.value)}</p></details>`).join('')}</section>
  ${s.verdict === 'ready' ? '<a class="button main" href="#rechner">Im Rechner prüfen</a>' : ''}
  <p class="fine">Das ist keine Empfehlung. Die Entscheidung liegt bei dir.</p>${how}${later}`;
}
