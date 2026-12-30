// Die Karte „Trendfolge“ unter dem Chart: Tatsachen aus den Tageskerzen, keine Einstiege und keine Richtung. Was gezeigt werden darf, entscheidet trendChart.ts.
import { COINS, type Coin, type Currency } from './coins';
import { clock, dec, moneyIn } from './format';
import { yesterday, type TrendView } from './trendChart';

const utc = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', day: '2-digit', month: '2-digit' });
/** Tag einer Tageskerze, z. B. 12.11. */
export const dayOf = (t: number) => utc.format(t * 1000);
const side = (close: number, mark: number) => (close > mark ? 'über' : close < mark ? 'unter' : 'genau auf');

/** Kurz neben der Auswahl */
export function trendShort(v: TrendView | null, loading: boolean): { text: string; bad: boolean } {
  if (!v && loading) return { text: 'lädt …', bad: false };
  return v?.levels ? { text: `${side(v.last.c, v.levels.ema200.at(-1)![1])} EMA200`, bad: false } : { text: 'keine aktuellen Daten', bad: true };
}

/** In Euro kommt alles vom Spotmarkt. spot: Paar der Kerzen im Chart, wenn sie in Dollar nicht von Kraken Futures kommen */
export function trendCard(v: TrendView | null, coin: Coin, loading: boolean, fetched: number | null, now: number, spot: string | null = null, cur: Currency = 'usd'): string {
  const info = COINS[coin], euro = cur === 'eur', m = (n: number) => moneyIn(cur)(n, euro ? info.tick : info.perpDigits).replace(' ', '\u00a0'), head = '<h2>Trendfolge</h2>';
  const foot = `${spot ? `<p class="fine">Kerzen im Chart: Kraken Spotmarkt (${spot}). Marken: Kraken Futures. Die Preise können etwas abweichen.</p>` : ''}<p class="fine">Nur Werte aus vergangenen Kursen, keine Empfehlung.${fetched ? `<br>Quelle: ${euro ? `Kraken Spotmarkt (${info.symbol}/EUR)` : `Kraken Futures (${info.future})`}, abgerufen ${clock(fetched, now)}` : ''}</p>`;
  if (!v) return loading ? `${head}<p>Wird geladen …</p>` : `${head}<p><b>Keine aktuellen Daten.</b> Die Tageskerzen sind gerade nicht erreichbar. Die App versucht es weiter.</p>${foot}`;
  if (!v.levels) return `${head}<p><b>Keine aktuellen Daten.</b> ${v.fresh === 'late' ? `Die Tageskerze vom ${dayOf(yesterday(now))} fehlt noch. Sie kommt automatisch, oft mit Verspätung.` : `Die letzte Tageskerze ist vom ${dayOf(v.last.t)}.`} Deshalb gibt es gerade keine Marken.</p>${foot}`;
  const c = v.last.c, row = (name: string, n: number) => `<div class="row"><span>${name}<small>${dec(Math.abs(n / c - 1) * 100, 1)} % ${n >= c ? 'über' : 'unter'} dem Tagesschluss</small></span><b>${m(n)}</b></div>`;
  const { high20, low20, ema200 } = v.levels, ema = ema200.at(-1)![1];
  return `${head}<p><b>Tagesschluss vom ${dayOf(v.last.t)}: ${m(c)}</b>, ${side(c, ema)} der EMA200.</p>${row('20-Tage-Hoch', high20.at(-1)![1])}${row('20-Tage-Tief', low20.at(-1)![1])}${row('EMA200', ema)}${foot}`;
}
