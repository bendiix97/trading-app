// Anzeige des Tabs „Lage“: Termine, Bewegung und große Richtung für alle drei Coins. Nur Fakten, keine Einstiege.
import { COINS, type Coin } from './coins';
import { clock, DASH, dec, moneyIn, usd } from './format';
import { changeOver, DAYS, extremes, longTerm, movement, volume } from './lage';
import { badge, meta } from './market';
import { lightCard } from './news';
import { closedBars, HOUR } from './signals';
import { currency, get, quote } from './store';
import { trendLock } from './journal';
import { journal } from './journalStore';
import { DAY, isLate, isTrendCoin, standing } from './trend';

const pct = (n: number) => `${dec(Math.abs(n), 1)} %`;
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${pct(n)}`;
const row = (title: string, small: string, value: string, warn = false) => `<div class="row"><span><b>${title}</b><small>${small}</small></span><strong class="${warn ? 'warnt' : ''}">${value}</strong></div>`;

const dayFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', dateStyle: 'medium' });
const closeDay = (t: number) => berlin.format((t + DAY) * 1000); // Tag des Schlusses in deutscher Zeit
const berlin = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium' });
const yes = (b: boolean) => (b ? 'ja' : 'nein');
/** Abstand einer Marke vom Schlusskurs */
const away = (mark: number, close: number) => `${pct((mark / close - 1) * 100)} ${mark >= close ? 'höher' : 'tiefer'}`;
function trend(id: Coin, now: number): string {
  const v = get('trend', now), wrap = (small: string, body: string) => `<details class="trend" data-k="trend-${id}"><summary><span>Trendfolge (Übung)<small>${small}</small></span></summary>${body}</details>`;
  if (!v.data) return wrap(v.loading ? 'Wird geladen …' : `${DASH} Gerade keine Tageskerzen`, `<p>${DASH} ${v.loading ? 'Die Tageskerzen werden geladen.' : 'Die Tageskerzen sind gerade nicht erreichbar.'}</p>`);
  const { facts: f, position: p, exit, fresh } = standing(v.data, id, now), coin = COINS[id], m = (n: number) => usd(n, coin.perpDigits), old = v.status === 'stale' || isLate(f.t, now);
  const state = p ? `Strategie: ${p.side === 'long' ? 'Long' : 'Short'} offen seit ${closeDay(p.t)}` : 'Strategie: keine Position offen';
  const locked = fresh && isTrendCoin(id) ? trendLock([...journal.trades], id, fresh.t) : null;
  return wrap(`Long ${f.long.met}/2 · Short ${f.short.met}/2${old ? ' <span class="badge">veraltet</span>' : ''}<br>${state}`, `
    <p class="fine">Tageskerze vom ${dayFmt.format(f.t * 1000)}, Schluss ${clock((f.t + DAY) * 1000, now)}</p>
    ${p ? `<h3>${state}</h3>${row('Einstieg', `Tagesschluss ${clock((p.t + DAY) * 1000, now)}`, m(p.entry))}${row('Stop', 'Bleibt fest, gilt bei Berührung', m(p.stop))}${row('Ausstieg', `Tagesschluss ${p.side === 'long' ? 'unter dem 10-Tage-Tief' : 'über dem 10-Tage-Hoch'}, Stand für den nächsten Tagesschluss`, m(exit!))}` : `<h3>${state}</h3>`}
    ${fresh && isTrendCoin(id) ? (locked ? `<p class="fine">${locked}</p>` : `<button type="button" class="button ghost" data-take="${id}">Als Übung in den Rechner</button>`) : ''}
    ${row('Schlusskurs', 'Letzte abgeschlossene Tageskerze', m(f.close))}
    <h3>Long: Bedingungen ${f.long.met}/2</h3>
    ${row('Schluss über 20-Tage-Hoch', m(f.high20), yes(f.long.breakout))}${row('Schluss über EMA200', m(f.ema200), yes(f.long.side))}
    <h3>Short: Bedingungen ${f.short.met}/2</h3>
    ${row('Schluss unter 20-Tage-Tief', m(f.low20), yes(f.short.breakout))}${row('Schluss unter EMA200', m(f.ema200), yes(f.short.side))}
    <h3>Ausstieg nach dem letzten Tagesschluss</h3>
    ${row('Long: Schluss unter 10-Tage-Tief', m(f.low10), yes(f.exitLong))}${row('Short: Schluss über 10-Tage-Hoch', m(f.high10), yes(f.exitShort))}
    <h3>Abstände vom Schlusskurs</h3>
    ${row('20-Tage-Hoch', m(f.high20), away(f.high20, f.close))}${row('20-Tage-Tief', m(f.low20), away(f.low20, f.close))}${row('ATR(20)', 'Übliche Tagesspanne', `${m(f.atr)}`)}
    <p class="fine">Kraken Perps (${coin.future}), abgerufen ${clock(v.time!, now)}. Übung. Backtest kein Beweis.</p>`);
}

function card(id: Coin, now: number): string {
  const coin = COINS[id], end = currency.value === 'usd' ? 'Usd' : '', format = moneyIn(currency.value);
  const { source, view, price } = quote(id, now), h = get(`${id}1h${end}`, now), d = get(`${id}1d${end}`, now);
  const h1 = h.status === 'fresh' && h.data ? closedBars(h.data, HOUR, now) : null, d1 = d.status === 'fresh' && d.data ? closedBars(d.data, 24 * HOUR, now) : null;
  const m = h1 ? movement(h1, h.data!.at(-1)!.c) : null, l = d1 ? longTerm(d1) : null;
  const vol = h1 ? volume(h1) : null, week = d1 ? changeOver(d1, 7) : null, month = d1 ? changeOver(d1, 30) : null, x = d1 ? extremes(d.data!, d.data!.at(-1)!.c) : null;
  const missing = (v: { loading: boolean; data: unknown }) => (v.loading && !v.data ? 'Wird geladen …' : 'Gerade keine aktuellen Kerzen von Kraken');
  return `<section class="card lage ${view.status}"><a class="which" href="#chart" data-coin="${id}"><i class="${id}" aria-hidden="true">${coin.icon}</i><h2>${coin.name} <b aria-hidden="true">›</b></h2><div><strong>${price === null ? DASH : format(price)}</strong>${badge(view)}<small>${meta(source, view, now)}</small></div></a>
    ${m ? row('Bewegung in 24 Stunden', `${pct(m.range)} zwischen Hoch und Tief, üblich sind ${pct(m.usual)}${m.fast === null ? '' : `. In rund 3 Stunden ${signed(m.fast)}`}`, m.strong ? 'Stark' : 'Normal', m.strong) : row('Bewegung in 24 Stunden', missing(h), DASH)}
    ${vol !== null ? row('Handelsvolumen in 24 Stunden', '100 % ist ein üblicher Tag', `${dec(vol * 100, 0)} %`) : row('Handelsvolumen in 24 Stunden', missing(h), DASH)}
    ${week !== null && month !== null ? row('Veränderung in 30 Tagen', `In 7 Tagen ${signed(week)}`, signed(month)) : row('Veränderung in 30 Tagen', missing(d), DASH)}
    ${x ? row('30-Tage-Hoch', `${format(x.high, coin.digits)}, wichtig für Long-Ziele`, `${pct(x.up)} höher`) + row('30-Tage-Tief', `${format(x.low, coin.digits)}, wichtig für Short-Ziele`, `${pct(x.down)} tiefer`) : row('30-Tage-Hoch und -Tief', missing(d), DASH)}
    ${l ? row('200-Tage-Schnitt', format(l.mean, coin.digits), `${pct(l.away)} ${l.away >= 0 ? 'darüber' : 'darunter'}`) : row('200-Tage-Schnitt', missing(d), DASH)}
    ${trend(id, now)}</section>`;
}
export function renderLage(now = Date.now()): string {
  const ids = Object.keys(COINS) as Coin[], end = currency.value === 'usd' ? 'Usd' : '';
  const times = ids.flatMap((id) => [get(`${id}1h${end}`, now).time, get(`${id}1d${end}`, now).time]).filter((t): t is number => t !== null);
  return `<a class="plain" href="#news">${lightCard(now)}</a>${ids.map((id) => card(id, now)).join('')}
    <p class="fine">Kerzen von Kraken (${currency.value === 'usd' ? '$' : '€'}), abgerufen ${times.length ? clock(Math.min(...times), now) : DASH}.</p>
    <details class="card help" data-k="how"><summary>Was bedeutet das?</summary>
      <p><b>Termine:</b> Rot heißt, ein großer Termin ist in den nächsten 2 Stunden oder war in der letzten Stunde. Dann springt der Kurs oft.</p>
      <p><b>Bewegung:</b> „Stark“ heißt, mehr als 9 von 10 der letzten ${DAYS} Tage waren ruhiger, oder der Kurs hat sich in den letzten rund 3 Stunden ungewöhnlich schnell bewegt.</p>
      <p><b>Handelsvolumen:</b> So viel wurde bei Kraken gehandelt, verglichen mit einem mittleren Tag der ${DAYS} Tage davor. Bei wenig Volumen ist eine Bewegung weniger breit getragen.</p>
      <p><b>Veränderung:</b> Verglichen werden Tagesschlüsse.</p>
      <p><b>Hoch und Tief:</b> An diesen Marken dreht der Kurs manchmal oder läuft darüber hinaus. Long: Prüf, ob das Hoch zwischen Einstieg und Ziel liegt. Short: Prüf das beim Tief.</p>
      <p><b>200-Tage-Schnitt:</b> Verglichen wird der letzte Tagesschluss. Es zeigt, wo der Coin langfristig steht, und sagt nicht voraus, wohin er geht.</p>
      <p><b>Trendfolge (Übung):</b> Zählt, welche Regeln nach dem letzten Tagesschluss erfüllt sind, für Long und Short gleich. Alle Werte in $ von Krakens Perps, sie weichen etwas vom Kurs oben ab. „Strategie“ zeigt, ob sie nach ihren Regeln gerade im Trade wäre, ohne echtes Geld. Hochs und Tiefs stammen aus den Tagen vor dieser Kerze. Der Tag endet um 0 Uhr UTC, das ist 1 Uhr nachts, im Sommer 2 Uhr. Neue Werte kommen etwas später.</p></details>`;
}
