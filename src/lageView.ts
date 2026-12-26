// Anzeige des Tabs „Lage“: Termine, Bewegung und große Richtung für alle drei Coins. Nur Fakten, keine Einstiege.
import { COINS, type Coin } from './coins';
import { clock, DASH, dec, moneyIn } from './format';
import { changeOver, DAYS, extremes, longTerm, movement, volume } from './lage';
import { badge, meta } from './market';
import { lightCard } from './news';
import { closedBars, HOUR } from './signals';
import { currency, get, quote } from './store';

const pct = (n: number) => `${dec(Math.abs(n), 1)} %`;
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${pct(n)}`;
const row = (title: string, small: string, value: string, warn = false) => `<div class="row"><span><b>${title}</b><small>${small}</small></span><strong class="${warn ? 'warnt' : ''}">${value}</strong></div>`;

function card(id: Coin, now: number): string {
  const coin = COINS[id], end = currency.value === 'usd' ? 'Usd' : '', format = moneyIn(currency.value);
  const { source, view, price } = quote(id, now), h = get(`${id}1h${end}`, now), d = get(`${id}1d${end}`, now);
  const h1 = h.status === 'fresh' && h.data ? closedBars(h.data, HOUR, now) : null, d1 = d.status === 'fresh' && d.data ? closedBars(d.data, 24 * HOUR, now) : null;
  const m = h1 ? movement(h1, h.data!.at(-1)!.c) : null, l = d1 ? longTerm(d1) : null;
  const vol = h1 ? volume(h1) : null, week = d1 ? changeOver(d1, 7) : null, month = d1 ? changeOver(d1, 30) : null, x = d1 ? extremes(d.data!, d.data!.at(-1)!.c) : null;
  const missing = (v: { loading: boolean; data: unknown }) => (v.loading && !v.data ? 'Wird geladen …' : 'Gerade keine aktuellen Kerzen von Kraken');
  return `<section class="card lage ${view.status}"><div class="which"><i class="${id}" aria-hidden="true">${coin.icon}</i><h2>${coin.name}</h2><div><strong>${price === null ? DASH : format(price)}</strong>${badge(view)}<small>${meta(source, view, now)}</small></div></div>
    ${m ? row('Bewegung in 24 Stunden', `${pct(m.range)} zwischen Hoch und Tief, üblich sind ${pct(m.usual)}${m.fast === null ? '' : `. In rund 3 Stunden ${signed(m.fast)}`}`, m.strong ? 'Stark' : 'Normal', m.strong) : row('Bewegung in 24 Stunden', missing(h), DASH)}
    ${vol !== null ? row('Handelsvolumen in 24 Stunden', '100 % ist ein üblicher Tag', `${dec(vol * 100, 0)} %`) : row('Handelsvolumen in 24 Stunden', missing(h), DASH)}
    ${week !== null && month !== null ? row('Veränderung in 30 Tagen', `In 7 Tagen ${signed(week)}`, signed(month)) : row('Veränderung in 30 Tagen', missing(d), DASH)}
    ${x ? row('30-Tage-Hoch', `${format(x.high, coin.digits)}, wichtig für Long-Ziele`, `${pct(x.up)} höher`) + row('30-Tage-Tief', `${format(x.low, coin.digits)}, wichtig für Short-Ziele`, `${pct(x.down)} tiefer`) : row('30-Tage-Hoch und -Tief', missing(d), DASH)}
    ${l ? row('200-Tage-Schnitt', format(l.mean, coin.digits), `${pct(l.away)} ${l.away >= 0 ? 'darüber' : 'darunter'}`) : row('200-Tage-Schnitt', missing(d), DASH)}</section>`;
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
      <p><b>200-Tage-Schnitt:</b> Verglichen wird der letzte Tagesschluss. Es zeigt, wo der Coin langfristig steht, und sagt nicht voraus, wohin er geht.</p></details>`;
}
