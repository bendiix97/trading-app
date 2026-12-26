import { age, bigUsd, clock, DASH, dec, esc, eur, signedPct } from './format';
import { change24h, SOURCES, type SourceId } from './sources';
import { get, type View } from './store';

const badge = (v: View<SourceId>) => (v.status === 'stale' ? '<span class="badge">veraltet</span>' : '');
function meta(id: SourceId, v: View<SourceId>, now: number): string {
  const src = `Quelle: ${SOURCES[id].name}`;
  if (v.time === null) return v.failed && !v.loading ? `${src} · gerade nicht erreichbar` : `${src} · wird geladen …`;
  const fail = v.failed ? ' · Aktualisierung fehlgeschlagen' : '';
  return `${src} · ${v.fromSource ? 'Stand' : 'abgerufen'} ${clock(v.time, now)} (${age(v.time, now)})${fail}`;
}
function card(title: string, id: SourceId, v: View<SourceId>, now: number, value: string, text: string): string {
  return `<section class="card ${v.status}"><h2>${title}${badge(v)}</h2>${value}<p>${text}</p><small>${meta(id, v, now)}</small></section>`;
}
const big = (s: string) => `<div class="big">${s}</div>`;
const NONE = 'Zurzeit liegt kein Wert vor. Die App zeigt lieber nichts als etwas Falsches.';

function priceCard(title: string, coin: 'btc' | 'eth', now: number): string {
  const v = get('ticker', now);
  const c = get(coin === 'btc' ? 'btcCandles' : 'ethCandles', now);
  const p = v.data?.[coin] ?? null;
  // Alter Kurs gegen neue Kerze wäre falsch: immer zum Zeitpunkt des Kurses vergleichen.
  const ch = p !== null && c.data && v.time !== null ? change24h(p, c.data, v.time) : null;
  const cls = ch === null || ch === 0 ? '' : ch > 0 ? 'up' : 'down';
  const value = `${big(p === null ? DASH : eur(p))}<div class="change ${cls}">${ch === null ? DASH : signedPct(ch)} <span>24 Std.</span></div>`;
  const text = p === null ? NONE
    : ch === null ? 'Der Vergleichskurs von vor 24 Stunden fehlt gerade, deshalb steht dort ein Strich.'
      : `So viel kostet 1 ${coin.toUpperCase()} auf Kraken. Der Prozentwert vergleicht mit dem Kurs vor 24 Stunden.`;
  return card(title, 'ticker', v, now, value, text);
}

const FNG: Record<string, [string, string]> = {
  'extreme fear': ['Extreme Angst', 'Viele Anleger haben gerade große Angst. Kurse schwanken dann oft heftig.'],
  fear: ['Angst', 'Die Stimmung am Markt ist eher ängstlich.'],
  neutral: ['Neutral', 'Die Stimmung ist ausgeglichen, weder Angst noch Gier überwiegt.'],
  greed: ['Gier', 'Viele Anleger sind zuversichtlich und kaufen gern.'],
  'extreme greed': ['Extreme Gier', 'Viele Anleger sind sehr gierig. Vorsicht vor FOMO.'],
};
export function gauge(value: number): string {
  const a = Math.PI * (1 - value / 100);
  const x = 100 + 80 * Math.cos(a), y = 100 - 80 * Math.sin(a);
  return `<svg class="gauge" viewBox="0 0 200 112" aria-hidden="true"><defs><linearGradient id="g"><stop offset="0" stop-color="#ea3943"/><stop offset=".5" stop-color="#f3d42f"/><stop offset="1" stop-color="#16c784"/></linearGradient></defs><path d="M20 100A80 80 0 0 1 180 100" fill="none" stroke="url(#g)" stroke-width="12" stroke-linecap="round"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10" class="knob"/></svg>`;
}

const link = (title: string, text: string, url: string, name: string) =>
  `<section class="card missing"><h2>${title}</h2>${big(DASH)}<p>${text} Dafür gibt es keine kostenlose offizielle Datenquelle, deshalb zeigt die App keinen Wert.</p><a class="button ghost" href="${url}" target="_blank" rel="noopener noreferrer">Bei ${name} ansehen ↗</a></section>`;

export function renderMarket(now = Date.now()): string {
  const g = get('global', now), f = get('fearGreed', now), a = get('altSeason', now);
  const mood = f.data ? FNG[f.data.label.toLowerCase()] : undefined;
  const alt = a.data?.value ?? null;
  return [
    priceCard('Bitcoin (BTC)', 'btc', now),
    priceCard('Ethereum (ETH)', 'eth', now),
    card('Angst & Gier', 'fearGreed', f, now,
      f.data ? `<div class="gaugebox">${gauge(f.data.value)}<div class="big">${dec(f.data.value, 0)}</div><b>${mood?.[0] ?? esc(f.data.label)}</b></div>` : big(DASH),
      f.data ? `${mood?.[1] ?? ''} 0 heißt extreme Angst, 100 extreme Gier.` : NONE),
    card('Marktkapitalisierung', 'global', g, now, big(g.data ? bigUsd(g.data.marketCap) : DASH),
      g.data ? 'So viel sind alle Kryptowährungen zusammen wert, in US-Dollar.' : NONE),
    card('Bitcoin-Dominanz', 'global', g, now,
      g.data ? `${big(`${dec(g.data.dominance, 1)} %`)}<progress max="100" value="${g.data.dominance}"></progress>` : big(DASH),
      g.data ? 'Dieser Anteil am gesamten Kryptomarkt steckt in Bitcoin. Steigt er, läuft Bitcoin besser als der Rest.' : NONE),
    card('Altcoin-Saison', 'altSeason', a, now,
      alt === null ? big(DASH) : `${big(`${dec(alt, 0)} <span>von 100</span>`)}<progress max="100" value="${alt}"></progress>`,
      alt === null ? NONE : `${alt >= 75 ? 'In den letzten 90 Tagen liefen die meisten großen Altcoins besser als Bitcoin.' : alt <= 25 ? 'In den letzten 90 Tagen lief Bitcoin besser als die meisten großen Altcoins.' : 'Weder Bitcoin noch Altcoins liegen klar vorn.'} Ab 75 spricht man von Altcoin-Saison, bis 25 von Bitcoin-Saison.`),
    link('Liquidationen (Long/Short)', 'Zeigt, wie viele gehebelte Trades zwangsweise geschlossen wurden.', 'https://www.coinglass.com/pro/futures/Liquidations', 'CoinGlass'),
    link('ETF-Zuflüsse', 'Zeigt, wie viel Geld in Bitcoin-Fonds hinein- oder herausfließt.', 'https://www.coinglass.com/currencies/BTC/etf', 'CoinGlass'),
    link('Liquidations-Zonen', 'Zeigt Kursbereiche, in denen viele gehebelte Trades zwangsweise geschlossen würden.', 'https://www.coinglass.com/LiquidationHeatMap/BTC', 'CoinGlass'),
  ].join('');
}
