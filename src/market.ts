import { age, bigUsd, clock, DASH, dec, esc, eur, signedPct, usd } from './format';
import { COINS, type Coin } from './coins';
import { change24h, last24h, SOURCES, type Candle, type SourceId } from './sources';
import { lightCard } from './news';
import { stoppedSince } from './linien';
import { currency, get, isLive, type View } from './store';

export const badge = (v: View<SourceId>) => (v.status === 'stale' ? '<span class="badge">veraltet</span>' : '');
/** Quelle und Alter, möglichst kurz. Ältere Werte zeigen zusätzlich die Uhrzeit. */
export function meta(id: SourceId, v: View<SourceId>, now: number): string {
  const src = SOURCES[id].name;
  if (v.time === null) return v.failed && !v.loading ? `${src} · gerade nicht erreichbar` : `${src} · wird geladen …`;
  const when = v.status === 'stale' ? `${clock(v.time, now)}, ${age(v.time, now)}` : age(v.time, now).replaceAll(' ', '\u00a0');
  return `${src} · ${when}${v.failed ? ' · Aktualisierung fehlgeschlagen' : ''}`;
}
const tile = (title: string, id: SourceId, v: View<SourceId>, now: number, value: string) =>
  `<section class="card tile ${v.status}"><h2>${title}${badge(v)}</h2><div class="value">${value}</div><small>${meta(id, v, now)}</small></section>`;
const big = (s: string) => `<div class="big">${s}</div>`;
/** Linie aus echten Kraken-Kursen (5-Minuten-Kerzen), der letzte Punkt ist der angezeigte Kurs. */
function sparkline(list: Candle[], current: number, money: typeof eur): string {
  if (!list.length) return '';
  const values = [...list.map(([, p]) => p), current];
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 300, 58 - ((v - min) / span) * 52] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  return `<svg class="spark" viewBox="0 0 300 64" preserveAspectRatio="none" role="img" aria-label="Letzte 24 Stunden: Tief ${money(min, max < 1000 ? 2 : 0)}, Hoch ${money(max, max < 1000 ? 2 : 0)}"><path class="area" d="${line}L300 64L0 64Z"/><path class="line" d="${line}"/></svg>`;
}

export function priceCard(coin: Coin, now: number): string {
  const { name, symbol } = COINS[coin];
  const dollar = currency.value === 'usd', money = dollar ? usd : eur;
  const v = get(dollar ? 'tickerUsd' : 'ticker', now);
  const c = get(`${coin}Candles${dollar ? 'Usd' : ''}`, now);
  const p = v.data?.[coin] ?? null;
  // Alter Kurs gegen neue Kerze wäre falsch: immer zum Zeitpunkt des Kurses vergleichen.
  const ch = p !== null && c.data && v.time !== null ? change24h(p, c.data, v.time) : null;
  const cls = ch === null || ch === 0 ? '' : ch > 0 ? 'up' : 'down';
  return `<a class="card coin ${v.status}" href="#chart" data-price="${coin}" data-coin="${coin}"><h2>${name} <span>${symbol}</span><b aria-hidden="true">›</b>${badge(v)}</h2>
    <div class="quote"><div>${big(p === null ? DASH : money(p))}<div class="change ${cls}">${ch === null ? DASH : signedPct(ch)} <span>24 Std.</span></div></div>
    <div class="${cls}">${ch === null || !c.data ? '' : sparkline(last24h(c.data, v.time!), p!, money)}</div></div>
    <small>${isLive(now) ? 'Kraken · live' : meta('ticker', v, now)}${p !== null && ch === null ? ' · Vergleich mit gestern fehlt' : ''}</small></a>`;
}

const FNG: Record<string, string> = {
  'extreme fear': 'Extreme Angst', fear: 'Angst', neutral: 'Neutral', greed: 'Gier', 'extreme greed': 'Extreme Gier',
};
export function gauge(value: number): string {
  const a = Math.PI * (1 - value / 100);
  const x = 100 + 80 * Math.cos(a), y = 100 - 80 * Math.sin(a);
  return `<svg class="gauge" viewBox="0 0 200 112" aria-hidden="true"><defs><linearGradient id="g"><stop offset="0" stop-color="#ea3943"/><stop offset=".5" stop-color="#f3d42f"/><stop offset="1" stop-color="#16c784"/></linearGradient></defs><path d="M20 100A80 80 0 0 1 180 100" fill="none" stroke="url(#g)" stroke-width="12" stroke-linecap="round"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10" class="knob"/></svg>`;
}

const link = (title: string, url: string) =>
  `<a class="row" href="${url}" target="_blank" rel="noopener noreferrer"><b>${title}</b><strong aria-hidden="true">›</strong></a>`;

const HELP: [string, string][] = [
  ['Angst & Gier', '0 heißt extreme Angst, 100 extreme Gier. Bei beidem schwanken Kurse oft heftig.'],
  ['Altcoin-Saison', 'Vergleicht die letzten 90 Tage. Ab 75 liefen die meisten großen Altcoins besser als Bitcoin, bis 25 lief Bitcoin besser.'],
  ['Marktwert', 'So viel sind alle Kryptowährungen zusammen wert, in US-Dollar.'],
  ['BTC-Dominanz', 'Dieser Anteil am gesamten Kryptomarkt steckt in Bitcoin.'],
  ['Liquidationen', 'Gehebelte Trades, die zwangsweise geschlossen wurden.'],
  ['ETF-Zuflüsse', 'So viel Geld fließt in Bitcoin-Fonds hinein oder heraus.'],
  ['Liquidations-Zonen', 'Kurse, bei denen viele gehebelte Trades geschlossen würden.'],
];

/** GitHub schaltet Zeitpläne nach 60 Tagen ohne Änderung am Projekt ab. Das soll man in der App merken. */
export const stoppedHtml = (since: number, now: number) => `<p class="warnt"><b>Die automatische Aktualisierung steht seit ${clock(since, now)}.</b> Termine, Tageskerzen und Linien werden alt. GitHub schaltet den Zeitplan nach 60 Tagen ohne Änderung am Projekt ab. So geht es weiter: <a href="https://github.com/bendiix97/trading-app/actions/workflows/pages.yml" target="_blank" rel="noopener noreferrer">Seite „Actions“ öffnen</a>, anmelden, „Enable workflow“ antippen.</p>`;
export function renderMarket(now = Date.now()): string {
  const g = get('global', now), f = get('fearGreed', now), a = get('altSeason', now);
  const alt = a.data?.value ?? null;
  const bar = (n: number) => `<progress max="100" value="${n}"></progress>`;
  const stopped = stoppedSince(get('linien', now).data, now);
  return `${stopped ? `<section class="card">${stoppedHtml(stopped, now)}</section>` : ''}<a class="plain" href="#news">${lightCard(now, true)}</a>${(Object.keys(COINS) as Coin[]).map((c) => priceCard(c, now)).join('')}
  <div class="tiles">
    ${tile('Angst & Gier', 'fearGreed', f, now, f.data ? `<div class="gaugebox">${gauge(f.data.value)}${big(dec(f.data.value, 0))}<b>${FNG[f.data.label.toLowerCase()] ?? esc(f.data.label)}</b></div>` : big(DASH))}
    ${tile('Altcoin-Saison', 'altSeason', a, now, alt === null ? big(DASH) : `${big(`${dec(alt, 0)} <span>von 100</span>`)}${bar(alt)}<b>${alt >= 75 ? 'Altcoins vorn' : alt <= 25 ? 'Bitcoin vorn' : 'Ausgeglichen'}</b>`)}
    ${tile('Marktwert', 'global', g, now, big(g.data ? bigUsd(g.data.marketCap) : DASH))}
    ${tile('BTC-Dominanz', 'global', g, now, g.data ? `${big(`${dec(g.data.dominance, 1)} %`)}${bar(g.data.dominance)}` : big(DASH))}
  </div>
  <section class="card links"><h2>Auf CoinGlass ansehen</h2>
    ${link('Liquidationen (Long/Short)', 'https://www.coinglass.com/pro/futures/Liquidations')}
    ${link('ETF-Zuflüsse', 'https://www.coinglass.com/currencies/BTC/etf')}
    ${link('Liquidations-Zonen', 'https://www.coinglass.com/LiquidationHeatMap/BTC')}</section>
  <details class="card help"><summary>Was bedeuten die Werte?</summary>${HELP.map(([k, x]) => `<p><b>${k}:</b> ${x}</p>`).join('')}</details>`;
}
