import { trafficLight } from './calendar';
import { savedSettings } from './calculator';
import { clock, DASH, dec, esc, eur } from './format';
import { badge, meta } from './market';
import { newsWarning } from './news';
import { checkSetup, closedBars, HOUR, moves, type Setup } from './signals';
import { indicators, summarize, type Vote } from './indicators';
import { get, type View } from './store';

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

const ARROW: Record<Vote, [string, string]> = { up: ['↗', 'nach oben'], down: ['↘', 'nach unten'], flat: ['→', 'neutral'], none: [DASH, 'nicht prüfbar'] };

function overview(now: number): string {
  const bars = (v: View<'bars1h' | 'bars4h' | 'bars15m' | 'bars1d'>, step: number) => (v.status === 'fresh' && v.data ? closedBars(v.data, step, now) : null);
  const fu = get('futures', now), fg = get('fearGreed', now);
  const views = [get('bars15m', now), get('bars1h', now), get('bars4h', now), get('bars1d', now)] as const;
  const list = indicators({
    m15: bars(views[0], HOUR / 4), h1: bars(views[1], HOUR), h4: bars(views[2], 4 * HOUR), d1: bars(views[3], 24 * HOUR),
    futures: fu.status === 'fresh' ? fu.data : null, fearGreed: fg.status === 'fresh' ? fg.data!.value : null,
  }, eur);
  const s = summarize(list);
  const loading = [...views, fu].some((v) => v.loading && !v.data);
  if (s.total < 6) return `<section class="card"><h2>Indikator-Übersicht</h2><div class="big">${DASH}</div><p>${loading ? 'Die Daten werden geladen …' : 'Es fehlen gerade zu viele Daten für eine Übersicht.'}</p></section>`;
  const strong = s.count * 2 > s.total;
  const [arrow, name] = s.direction === 'mixed' ? ['→', 'Gemischt'] : s.direction === 'up' ? ['↗', strong ? 'Nach oben' : 'Eher nach oben'] : ['↘', strong ? 'Nach unten' : 'Eher nach unten'];
  const times = views.map((v) => v.time).filter((t): t is number => t !== null);
  return `<section class="card overview"><h2>Indikator-Übersicht</h2>
    <div class="score"><div class="big ${s.direction}">${arrow} ${name}</div>${s.direction === 'mixed' ? '' : `<strong>${s.count}/${s.total}</strong>`}</div>
    <p>${s.up} nach oben, ${s.down} nach unten, ${s.flat} neutral${s.none ? `, ${s.none} nicht prüfbar` : ''}.</p>
    <small>Kraken BTC/EUR, Kraken Futures, CoinMarketCap · abgerufen ${times.length ? clock(Math.min(...times), now) : DASH}</small>
    <details data-k="all" class="conditions-in"><summary>Alle ${list.length} ansehen</summary><div class="conditions">${list.map((i) => `<details data-k="i-${i.id}"><summary><i class="${i.vote === 'up' ? 'yes' : i.vote === 'down' ? 'no' : ''}" aria-hidden="true">${ARROW[i.vote][0]}</i><span>${esc(i.title)}<span class="sr">, ${ARROW[i.vote][1]}</span></span></summary><p>${esc(i.value)}</p><p>${esc(i.meaning)}</p></details>`).join('')}</div>
      <p><b>Open Interest:</b> ${fu.status === 'fresh' ? `${dec(fu.data!.openInterest, 0)} BTC. ` : `${DASH} `}So viele Bitcoin stecken bei Kraken in offenen Futures. Das zählt nicht mit, denn ein einzelner Wert zeigt keine Richtung.</p></details>
    <details data-k="why" class="conditions-in"><summary>Warum nur ${list.length} Stimmen?</summary><p>Manche Indikatoren messen fast dasselbe. Zählt man sie einzeln, sieht das Ergebnis sicherer aus, als es ist. Deshalb gilt:</p>
      <ul><li>EMA 20, 50 und 200 geben zusammen eine Stimme je Chart.</li><li>RSI und MACD messen beide den Schwung und teilen sich eine Stimme.</li><li>Ein Kanal ist schon in der Marktstruktur enthalten.</li></ul>
      <p>Auch die übrigen hängen zusammen: In einem starken Trend zeigen viele in dieselbe Richtung. 9 von 12 heißt also nicht 75 % Wahrscheinlichkeit.</p></details>
    <p class="fine">Nur zur Einordnung. Für deine Trades zählt allein „Meine Strategie“.</p></section>`;
}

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
  // Der Kurs bleibt immer in Euro, weil auch der geprüfte Chart BTC/EUR ist.
  const t = get('ticker', now), p = t.data?.btc ?? null;
  const coin = `<section class="card which ${t.status}"><i aria-hidden="true">₿</i><h2>Bitcoin <span>BTC/EUR</span></h2><div><strong>${p === null ? DASH : eur(p)}</strong>${badge(t)}<small>${meta('ticker', t, now)}</small></div></section>`;
  const top = coin + (warnings.length ? `<section class="card notes"><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></section>` : '');

  const how = `<details class="card help" data-k="how"><summary>So prüft die App</summary>${HOW.map(([k, x]) => `<p><b>${k}:</b> ${x}</p>`).join('')}
    <p>Es zählen nur geschlossene Kerzen. Die Maße sind feste Rechenregeln. Dein eigener Blick auf den Chart kann zu einem anderen Ergebnis kommen.</p></details>`;
  const later = overview(now);

  if (!h1 || !h4) {
    const loading = v1.loading || v4.loading;
    return `${top}<section class="card setup unknown"><h2>Meine Strategie</h2><div class="big">${DASH}</div><p>${loading ? 'Die Kerzen werden geladen …' : 'Es gibt gerade keine aktuellen Kerzen von Kraken. Ohne sie prüft die App nichts.'}</p><small>Kraken BTC/EUR</small></section>${later}${how}`;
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
  <p class="fine">Das ist keine Empfehlung. Die Entscheidung liegt bei dir.</p>${later}${how}`;
}
