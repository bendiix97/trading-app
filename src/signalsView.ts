import { trafficLight } from './calendar';
import { savedSettings } from './calculator';
import { clock, DASH, dec, esc, moneyIn } from './format';
import { badge, meta } from './market';
import { newsWarning } from './news';
import { closedBars, HOUR, moves } from './signals';
import { indicators, summarize, type Vote } from './indicators';
import { COINS, pairOf, type Coin } from './coins';
import { targetForRule, type Side } from './calc';
import type { Idea } from './calculator';
import { trendFollow, usStart, type Live, type StrategyId } from './strategies';
import { currency, get, quote, signalChoice, strategyChoice, type View } from './store';

const ICON = { yes: ['✓', 'erfüllt'], no: ['✕', 'nicht erfüllt'], unknown: [DASH, 'nicht prüfbar'] } as const;
const STRATEGIES: Record<StrategyId, { name: string; course: string; rules: string[] }> = {
  us: { name: 'Daytrading', course: 'day', rules: ['Spanne: höchster und tiefster Kurs von 14:30 bis 15:30 Uhr, im Sommer von 15:30 bis 16:30 Uhr.', 'Einstieg: Eine 15-Minuten-Kerze schließt zum ersten Mal am Tag außerhalb der Spanne.', 'Stop: 3 übliche Kerzenlängen (ATR). Ziel: 1:2 nach Gebühren.', 'Nach 24 Stunden ist Schluss.'] },
  trend: { name: 'Trendfolge 1:2', course: 'trend', rules: ['Ampel: Bitcoin schließt über seinem Durchschnitt der letzten 200 Tage.', 'Einstieg: Der Tagesschluss liegt über allen Schlusskursen der 55 Tage davor. Nur Long.', 'Stop: tiefster Schluss der letzten 20 Tage. Ziel: 1:2 nach Gebühren.', 'Gerechnet wird immer mit den Dollar-Paaren.'] },
};
export const signalSwitches = `<div class="switch" role="group" aria-label="Strategie wählen">${Object.entries(STRATEGIES).map(([id, s]) => `<button type="button" data-strategy="${id}">${s.name}</button>`).join('')}</div>
  <div class="switch three scores" role="group" aria-label="Coin wählen">${Object.entries(COINS).map(([id, c]) => `<button type="button" data-coin="${id}">${c.name}<small data-score="${id}">${DASH}</small></button>`).join('')}</div><div id="bell"></div><div id="signals"></div>`;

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
    <p class="fine">Nur zur Einordnung, keine Wahrscheinlichkeit.</p></section>`;
}

interface Result { live: Live | null; phase: string; pair: string; unit: 'eur' | 'usd'; times: string; loading: boolean }
/** Prüft die gewählte Strategie für einen Coin. live null: keine aktuellen Kerzen. */
function check(id: Coin, now: number): Result {
  const strategy = strategyChoice.value, unit = strategy === 'trend' ? 'usd' : currency.value, end = unit === 'usd' ? 'Usd' : '';
  const moneyOf = (c: Coin) => (n: number) => moneyIn(unit)(n, COINS[c].digits), pair = pairOf(id, unit).label;
  const load = (key: `${Coin}${'15m' | '1d'}${'' | 'Usd'}`, step: number) => { const v = get(key, now); return { bars: v.status === 'fresh' && v.data ? closedBars(v.data, step, now) : null, loading: v.loading && !v.data }; };
  const until = (bars: { t: number }[], step: number) => clock((bars.at(-1)!.t + step) * 1000, now);
  const light = trafficLight(get('calendar', now).data, now).color, news = light === 'unknown' ? null : light === 'green';
  const none = (loading: boolean): Result => ({ live: null, phase: '', pair, unit, times: '', loading });
  if (strategy === 'us') {
    const x = load(`${id}15m${end}`, HOUR / 4);
    if (!x.bars) return none(x.loading);
    const live = usStart(x.bars, news, moneyOf(id));
    return { ...none(false), live, phase: sideName(live.side), times: `15-Min.-Kerze bis ${until(x.bars, HOUR / 4)}` };
  }
  const x = load(`${id}1dUsd`, 24 * HOUR), b = load('btc1dUsd', 24 * HOUR), live = x.bars && b.bars ? trendFollow(b.bars, x.bars, moneyOf(id), moneyOf('btc')) : null;
  return live ? { ...none(false), live, phase: live.verdict === 'ready' ? sideName('long') : 'Nur Long', times: `Tageskerze bis ${until(x.bars!, 24 * HOUR)}` } : none(x.loading || b.loading);
}
const sideName = (s: Side | null) => (s === 'long' ? 'Long ↗' : s === 'short' ? 'Short ↘' : '');
/** Kurzer Stand je Coin für die Coin-Auswahl. */
export const scores = (now = Date.now()) => (Object.keys(COINS) as Coin[]).map((id) => {
  const { live } = check(id, now);
  return { id, text: live ? `${live.met}/${live.conditions.length}` : DASH, ready: live?.verdict === 'ready' };
});
/** Kurse für den Rechner, auf Krakens Kursschritt gerundet, Ziel 1:2 nach den eigenen Gebühren. */
function ideaOf(id: Coin, live: Live): Idea | null {
  if (live.verdict !== 'ready' || !live.side || live.stop === null) return null;
  const { fees, mode } = savedSettings(id), tick = COINS[id].tick, round = (n: number) => Number(n.toFixed(tick)), entry = round(live.entry), stop = round(live.stop);
  const target = targetForRule({ account: 1, riskPct: 1, side: live.side, entry, stop, target: null, fees, mode: live.side === 'short' && mode === 'spot' ? 'margin' : mode, tick });
  return target === null ? null : { coin: id, side: live.side, entry, stop, target };
}

export function renderSignals(now = Date.now()): string {
  const id = signalChoice.value, coin = COINS[id], own = pairOf(id, currency.value).label, end = currency.value === 'usd' ? 'Usd' : '', strategy = STRATEGIES[strategyChoice.value];
  const format = moneyIn(currency.value), money = (n: number) => format(n, coin.digits);
  const v1 = get(`${id}1h${end}`, now), fg = get('fearGreed', now), h1 = v1.status === 'fresh' && v1.data ? closedBars(v1.data, HOUR, now) : null;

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
  }
  const { source, view: t, price: p } = quote(id, now);
  const top = `<section class="card which ${t.status}"><i class="${id}" aria-hidden="true">${coin.icon}</i><h2>${coin.name} <span>${own}</span></h2><div><strong>${p === null ? DASH : format(p)}</strong>${badge(t)}<small>${meta(source, t, now)}</small></div></section>`;
  const notes = warnings.length ? `<section class="card notes"><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></section>` : '';
  const how = `<details class="card help" data-k="how"><summary>So prüft die App</summary><ul>${strategy.rules.map((r) => `<li>${r}</li>`).join('')}</ul>
    <p>Es zählen nur geschlossene Kerzen.</p><a class="button" href="#schule-training-${strategy.course}">Im Training üben</a></details>`;

  const { live, phase, pair, unit, times, loading } = check(id, now);
  if (!live) return `${top}<section class="card setup unknown"><h2>${strategy.name}</h2><div class="big">${DASH}</div><p>${loading ? 'Die Kerzen werden geladen …' : 'Es gibt gerade keine aktuellen Kerzen von Kraken. Ohne sie prüft die App nichts.'}</p><small>Kraken ${pair}</small></section>${notes}${overview(now, id, money)}${how}`;
  const title = live.verdict === 'ready' ? 'Setup erfüllt' : 'Warten', idea = ideaOf(id, live);
  const price = (n: number) => moneyIn(unit)(n, coin.tick), way = (n: number) => `${dec(Math.abs(n / live.entry - 1) * 100, 1)} %`;
  const spot = live.side === 'short' && savedSettings(id).spot;
  const plan = idea ? `<div class="row"><span>Einstieg</span><b>${price(idea.entry)}</b></div><div class="row"><span>Stop</span><b>${price(idea.stop)} (${way(idea.stop)})</b></div><div class="row"><span>Ziel 1:2</span><b>${price(idea.target)} (${way(idea.target)})</b></div>
      <a class="button main" href="#rechner" data-idea='${JSON.stringify({ ...idea, currency: unit })}'>Im Rechner prüfen</a>` : '';
  return `${top}
  <section class="card setup ${live.verdict}"><h2>${strategy.name} <span class="spacer"></span><span class="phase">${phase}</span></h2>
    <div class="score"><div class="big">${title}</div><strong>${live.met}/${live.conditions.length}</strong></div>
    ${live.text || spot ? `<p>${live.text}${spot ? ' Short geht nur mit Margin oder K-Perps, im Rechner steht „Ohne Hebel“.' : ''}</p>` : ''}
    <div class="conditions">${live.conditions.map((c) => `<details data-k="${c.id}"><summary><i class="${c.state}" aria-hidden="true">${ICON[c.state][0]}</i><span>${esc(c.title)}<span class="sr">, ${ICON[c.state][1]}</span>${c.hint ? `<small>${esc(c.hint)}</small>` : ''}</span></summary><p>${esc(c.value)}</p>${c.id === 'breakout' && live.show ? `<button type="button" class="button" data-show='${JSON.stringify({ coin: id, ...live.show })}'>Im Chart zeigen</button>` : ''}</details>`).join('')}</div>
    ${plan}<small>Kraken ${pair}, ${times}. Keine Empfehlung.</small></section>
  ${notes}${overview(now, id, money)}${how}`;
}
