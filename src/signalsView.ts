import { trafficLight } from './calendar';
import { savedSettings } from './calculator';
import { clock, DASH, dec, esc, moneyIn } from './format';
import { badge, meta } from './market';
import { newsWarning } from './news';
import { checkSetup, closedBars, HOUR, moves, type Setup } from './signals';
import { indicators, summarize, type Vote } from './indicators';
import { COINS, pairOf, type Coin } from './coins';
import { currency, get, quote, signalChoice, type View } from './store';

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

export const coinSwitch = `<div class="switch three" role="group" aria-label="Coin wählen">${Object.entries(COINS).map(([id, c]) => `<button type="button" data-coin="${id}">${c.name}</button>`).join('')}</div><div id="bell"></div><div id="signals"></div>`;

/** Rückblick auf Trades nach 6/6. Zahlen und Methode: CLAUDE.md. */
const lookBack = (perp: boolean) => `<section class="card warn"><b>6/6 war bisher kein Vorteil</b><p>Im Rückblick gewannen nach 6/6 nur ${perp ? 32 : 22} von 100 Trades. Nötig sind 34, um nicht zu verlieren. ${perp ? 'Im Schnitt kam pro Trade etwa null heraus (−0,04 R).' : 'Im Schnitt gingen 0,35 R pro Trade verloren.'}</p><small>Eigener Test mit ${perp ? 'K-Perp-Gebühren (0,02 % und 0,05 %, ohne Funding)' : 'Spot-Gebühren (Market-Einstieg)'}: ${perp ? 983 : 351} Trades, alle drei Coins, März 2022 bis Dezember 2026, Kerzen von Kraken Futures, ohne Wirtschaftstermine</small></section>`;
const ARROW: Record<Vote, [string, string]> = { up: ['↗', 'nach oben'], down: ['↘', 'nach unten'], flat: ['→', 'neutral'], none: [DASH, 'nicht prüfbar'] };

function overview(now: number, id: Coin, money: (n: number) => string): string {
  const coin = COINS[id], pair = pairOf(id, currency.value).label, end = currency.value === 'usd' ? 'Usd' : '';
  const bars = (v: View<`${Coin}${'15m' | '1h' | '4h' | '1d'}${'' | 'Usd'}`>, step: number) => (v.status === 'fresh' && v.data ? closedBars(v.data, step, now) : null);
  const fu = get(`${id}Futures`, now), fg = get('fearGreed', now);
  const views = [get(`${id}15m${end}`, now), get(`${id}1h${end}`, now), get(`${id}4h${end}`, now), get(`${id}1d${end}`, now)] as const;
  const list = indicators({
    m15: bars(views[0], HOUR / 4), h1: bars(views[1], HOUR), h4: bars(views[2], 4 * HOUR), d1: bars(views[3], 24 * HOUR),
    futures: fu.status === 'fresh' ? fu.data : null, fearGreed: fg.status === 'fresh' ? fg.data!.value : null,
  }, money, coin, pair);
  const s = summarize(list);
  const loading = [...views, fu].some((v) => v.loading && !v.data);
  if (s.total < 6) return `<section class="card"><h2>Indikator-Übersicht</h2><div class="big">${DASH}</div><p>${loading ? 'Die Daten werden geladen …' : 'Es fehlen gerade zu viele Daten für eine Übersicht.'}</p></section>`;
  const strong = s.count * 2 > s.total;
  const [arrow, name] = s.direction === 'mixed' ? ['→', 'Gemischt'] : s.direction === 'up' ? ['↗', strong ? 'Nach oben' : 'Eher nach oben'] : ['↘', strong ? 'Nach unten' : 'Eher nach unten'];
  const times = views.map((v) => v.time).filter((t): t is number => t !== null);
  return `<section class="card overview"><h2>Indikator-Übersicht</h2>
    <div class="score"><div class="big ${s.direction}">${arrow} ${name}</div>${s.direction === 'mixed' ? '' : `<strong>${s.count}/${s.total}</strong>`}</div>
    <p>${s.up} nach oben, ${s.down} nach unten, ${s.flat} neutral${s.none ? `, ${s.none} nicht prüfbar` : ''}.</p>
    <small>Kraken ${pair}, Kraken Futures, CoinMarketCap · abgerufen ${times.length ? clock(Math.min(...times), now) : DASH}</small>
    <details data-k="all" class="conditions-in"><summary>Alle ${list.length} ansehen</summary><div class="conditions">${list.map((i) => `<details data-k="i-${i.id}"><summary><i class="${i.vote === 'up' ? 'yes' : i.vote === 'down' ? 'no' : ''}" aria-hidden="true">${ARROW[i.vote][0]}</i><span>${esc(i.title)}<span class="sr">, ${ARROW[i.vote][1]}</span></span></summary><p>${esc(i.value)}</p><p>${esc(i.meaning)}</p></details>`).join('')}</div>
      <p><b>Open Interest:</b> ${fu.status === 'fresh' ? `${dec(fu.data!.openInterest, 0)} ${coin.symbol} stecken bei Kraken in offenen Futures.` : `${DASH} (gerade nicht verfügbar).`} Zählt nicht mit.</p></details>
    <p class="fine">Nur zur Einordnung, keine Wahrscheinlichkeit. Für deine Trades zählt allein „Meine Strategie“.</p></section>`;
}

export function renderSignals(now = Date.now()): string {
  const id = signalChoice.value, coin = COINS[id], pair = pairOf(id, currency.value).label, end = currency.value === 'usd' ? 'Usd' : '';
  const format = moneyIn(currency.value), money = (n: number) => format(n, coin.digits);
  const v1 = get(`${id}1h${end}`, now), v4 = get(`${id}4h${end}`, now), fg = get('fearGreed', now);
  const fresh = v1.status === 'fresh' && v4.status === 'fresh';
  const h1 = fresh && v1.data ? closedBars(v1.data, HOUR, now) : null, h4 = fresh && v4.data ? closedBars(v4.data, 4 * HOUR, now) : null;
  const light = trafficLight(get('calendar', now).data, now).color;
  const { fees, spot, mode } = savedSettings(id);

  const warnings: string[] = [];
  const news = newsWarning(now);
  if (news) warnings.push(news);
  const f = fg.status === 'fresh' ? fg.data!.value : null;
  if (f === null) warnings.push('Angst & Gier ist gerade nicht aktuell und wird hier nicht geprüft.');
  else if (f > 75) warnings.push(`Angst & Gier steht bei ${dec(f, 0)}: extreme Gier. Vorsicht vor FOMO.`);
  else if (f < 20) warnings.push(`Angst & Gier steht bei ${dec(f, 0)}: extreme Angst. Kurse schwanken dann oft heftig.`);
  if (h1) {
    const m = moves(h1, v1.data!.at(-1)!.c, money);
    if (m.strong) warnings.push(m.strong);
    if (m.tooLate) warnings.push(m.tooLate);
  }
  const { source, view: t, price: p } = quote(id, now);
  const head = `<section class="card which ${t.status}"><i class="${id}" aria-hidden="true">${coin.icon}</i><h2>${coin.name} <span>${pair}</span></h2><div><strong>${p === null ? DASH : format(p)}</strong>${badge(t)}<small>${meta(source, t, now)}</small></div></section>`;
  const top = head + (warnings.length ? `<section class="card notes"><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></section>` : '');

  const how = `<details class="card help" data-k="how"><summary>So prüft die App</summary>${HOW.map(([k, x]) => `<p><b>${k}:</b> ${x}</p>`).join('')}
    <p>Es zählen nur geschlossene Kerzen.</p></details>`;
  const later = overview(now, id, money);

  if (!h1 || !h4) {
    const loading = v1.loading || v4.loading;
    return `${top}<section class="card setup unknown"><h2>Meine Strategie</h2><div class="big">${DASH}</div><p>${loading ? 'Die Kerzen werden geladen …' : 'Es gibt gerade keine aktuellen Kerzen von Kraken. Ohne sie prüft die App nichts.'}</p><small>Kraken ${pair}</small></section>${later}${how}`;
  }
  const s = checkSetup(h4, h1, fees, light === 'unknown' ? null : light === 'green', money, coin.tick);
  const [title, text] = VERDICT[s.verdict];
  const end1 = (h1.at(-1)!.t + HOUR) * 1000, end4 = (h4.at(-1)!.t + 4 * HOUR) * 1000;
  return `${top}
  <section class="card setup ${s.verdict}"><h2>Meine Strategie <span class="spacer"></span><span class="phase">${PHASES[s.phase]}${s.side ? `, ${s.side === 'long' ? 'Long ↗' : 'Short ↘'}` : ''}</span></h2>
    <div class="score"><div class="big">${title}</div><strong>${s.met}/${s.conditions.length}</strong></div>
    <div class="dots" aria-hidden="true">${s.conditions.map((c) => `<i class="${c.state}"></i>`).join('')}</div>
    <p>${text}${s.side === 'short' && spot ? ' Short geht nur mit Margin oder K-Perps, im Rechner steht „Ohne Hebel“.' : ''}</p>
    <small>Kraken ${pair} · 1-Std.-Kerze bis ${clock(end1, now)} · 4-Std.-Kerze bis ${clock(end4, now)}</small></section>
  ${lookBack(mode === 'futures')}
  <section class="card conditions">${s.conditions.map((c) => `<details data-k="${c.id}"><summary><i class="${c.state}" aria-hidden="true">${ICON[c.state][0]}</i><span>${esc(c.title)}<span class="sr">, ${ICON[c.state][1]}</span></span></summary><p>${esc(c.value)}</p>${c.id === 'confirm' && s.confirm ? `<button type="button" class="button" data-show='${JSON.stringify({ coin: id, ...s.confirm })}'>Im Chart zeigen</button>` : ''}</details>`).join('')}</section>
  ${s.verdict === 'ready' ? `<a class="button main" href="#rechner" data-check="${id}">Im Rechner prüfen</a>` : ''}
  <p class="fine">Das ist keine Empfehlung. Die Entscheidung liegt bei dir.</p>${later}${how}`;
}
