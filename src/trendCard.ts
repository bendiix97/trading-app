// Die Karte „Trendfolge“ unter dem Chart. Was gezeigt werden darf, entscheidet trendChart.ts.
import { COINS, type Coin } from './coins';
import type { Trade } from './journal';
import type { trendStanding } from './trendJournal';
import { clock, dec, usd } from './format';
import { DAY } from './trend';
import { mine, yesterday, type TrendView } from './trendChart';

const utc = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', day: '2-digit', month: '2-digit' });
const berlinDay = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit' }), berlinTime = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
/** Tag einer Tageskerze, z. B. 12.11. */
export const dayOf = (t: number) => utc.format(t * 1000);
/** Wann eine Tageskerze schließt, in deutscher Zeit */
export const closeAt = (t: number) => { const at = (t + DAY) * 1000; return `${berlinDay.format(at)} um ${berlinTime.format(at).replace(/^0/, '')} Uhr`; };
const SIDE = { long: 'Long', short: 'Short' };
const row = (name: string, value: string, small = '', pale = false) => `<div class="row${pale ? ' pale' : ''}"><span>${name}${small ? `<small>${small}</small>` : ''}</span><b>${value}</b></div>`;
const inR = (r: number) => `${r < 0 ? '−' : '+'}${dec(Math.abs(r), 1)} R`, tone = (r: number) => (r < 0 ? 'down' : 'up');

/** Kurz neben der Auswahl */
export function trendShort(v: TrendView | null, loading: boolean): { text: string; bad: boolean } {
  if (!v) return loading ? { text: 'lädt …', bad: false } : { text: 'keine aktuellen Daten', bad: true };
  if (v.fresh !== 'ok') return { text: 'keine aktuellen Daten', bad: true };
  return { text: v.touched ? 'Not-Stop berührt' : v.isNew ? `Neues Signal: ${SIDE[v.position!.side]}` : v.position ? `${SIDE[v.position.side]} offen` : 'Kein Trade offen', bad: false };
}

export function trendCard(v: TrendView | null, coin: Coin, trades: Trade[], loading: boolean, fetched: number | null, now: number, stand: typeof trendStanding = () => null, other: { pair: string; frame: string } | null = null): string {
  const info = COINS[coin], m = (n: number) => usd(n, info.perpDigits), p = v?.position ?? null, foot = `${other ? `<p class="fine">Für Signale und die 10-Tage-Marke zählt nur der Tagesschluss, nicht der Schluss einer ${other.frame}-Kerze. Kerzen im Chart: Kraken Spotmarkt (${other.pair}). Marken: Kraken Futures. Die Preise können etwas abweichen.</p>` : ''}<p class="fine">Im Test im Plus, aber kein sicherer Beleg. Zur Übung.${fetched ? `<br>Quelle: Kraken Futures (${info.future}), abgerufen ${clock(fetched, now)}` : ''}</p>`;
  const head = (r: number | null) => `<h2>Trendfolge${r === null ? '' : `<span class="spacer"></span><strong class="${tone(r)}">${inR(r)}</strong>`}</h2>`;
  if (!v) return loading ? `${head(null)}<p>Wird geladen …</p>` : `${head(null)}<p><b>Keine aktuellen Daten.</b> Die Tageskerzen sind gerade nicht erreichbar. Die App versucht es weiter.</p>${foot}`;

  const long = p?.side === 'long', gone = yesterday(now), when = `den Tagesschluss vom ${dayOf(v.next)}, das ist am ${closeAt(v.next)}`;
  const stopRow = p ? row('Not-Stop, bleibt fest', m(p.stop)) : '', touched = v.touched ? '<p class="warnt"><b>Not-Stop heute berührt.</b> Damit ist der Trade nach den Regeln beendet.</p>' : '';
  const ended = v.ended ? `<p>${SIDE[v.ended.side]} vom ${dayOf(v.ended.t)} beendet: ${v.ended.how === 'stop' ? `Not-Stop am ${dayOf(v.ended.out)} berührt` : `Tagesschluss vom ${dayOf(v.ended.out)} ${v.ended.side === 'long' ? 'unter' : 'über'} der 10-Tage-Marke`}.</p>` : '';
  let rule: string;
  if (v.fresh === 'none') rule = `<p><b>Keine aktuellen Daten.</b> Die letzte Tageskerze ist vom ${dayOf(v.last.t)}. Deshalb gibt es gerade keine Marken.</p>`;
  else if (v.fresh === 'late') rule = `<p><b>Keine aktuellen Daten.</b> Die Tageskerze vom ${dayOf(gone)} fehlt noch. Sie kommt automatisch, oft mit Verspätung. Bis dahin gibt es keine neuen Marken.</p>${p ? `${touched}<p><b>${SIDE[p.side]} seit ${dayOf(p.t)}</b> Ob der Trade beim Tagesschluss vom ${dayOf(gone)} endete, steht noch nicht fest.</p>${row('Einstieg', m(p.entry))}${stopRow}` : ''}`;
  else if (p) {
    const mark = m(v.steps.at(-1)![1]);
    rule = `${ended}${touched || `<p><b>${v.isNew ? `Neues Signal: ${SIDE[p.side]} zum Tagesschluss vom ${dayOf(p.t)}` : `${SIDE[p.side]} offen seit ${dayOf(p.t)}`}</b> Raus bei Tagesschluss ${long ? 'unter' : 'über'} ${mark} oder wenn der Not-Stop ${m(p.stop)} berührt wird.</p>`}
      ${row('Einstieg', m(p.entry))}${stopRow}${row('10-Tage-Marke, wandert mit', mark)}
      <p class="fine">Die Marke gilt für ${when}.${v.r === null ? '' : ` Stand in R: Tagesschluss vom ${dayOf(v.last.t)}, vor Kosten.`}</p>`;
  } else {
    const { high20, low20, ema200, side } = v.marks!, up = row('20-Tage-Hoch', m(high20), side === 'long' ? '' : 'Long nur über der EMA200', side !== 'long'), down = row('20-Tage-Tief', m(low20), side === 'short' ? '' : 'Short nur unter der EMA200', side !== 'short');
    const signal = side ? `${SIDE[side]}-Signal bei Tagesschluss ${side === 'long' ? `über ${m(high20)} und über` : `unter ${m(low20)} und unter`} der EMA200.` : 'Der letzte Tagesschluss lag genau auf der EMA200.';
    rule = `${ended}<p><b>Kein Trade offen.</b> ${signal}</p>${side === 'short' ? down : up}${row('EMA200', m(ema200))}${side === 'short' ? up : down}<p class="fine">Die Marken gelten für ${when}.</p>`;
  }

  const own = trades.find((t) => t.trend && t.coin === coin && !t.exit), had = !!p && trades.some((t) => t.trend && t.coin === coin && t.trend.t === p.t), state = mine(v, coin, !!own, had);
  let yours = '';
  if (state === 'offen') {
    const s = v.fresh === 'ok' ? stand(own!) : null, at = own!.trend!.t;
    yours = `<p><b>${SIDE[own!.side]} seit ${dayOf(at)}</b>${s && !s.first ? ` Beim Tagesschluss vom ${dayOf(s.last)} wären es <b class="${tone(s.r)}">${inR(s.r)}</b> nach Kosten.` : ''}</p>${row('Einstieg', m(own!.entry))}${row('Not-Stop, bleibt fest', m(own!.stop))}`;
  } else yours = {
    keine: '<p>Keiner offen.</p>', ohne: `<p>Für ${info.name} gibt es keine Übungs-Trades.</p>`, war: '<p>Dieser Einstieg steht schon im Journal.</p>',
    verpasst: '<p>Läuft ohne dich. Einstieg verpasst, auf das nächste Signal warten.</p>', stop: '<p>Not-Stop schon berührt, kein Einstieg mehr.</p>',
    neu: `<p>Noch nicht übernommen. Das Signal gilt bis ${closeAt(v.next)}.</p><button type="button" class="button main" id="trend-take">In „Lage“ übernehmen</button>`,
  }[state];
  if (state === 'verpasst' && v.fresh === 'late') yours = '<p>Einstieg verpasst, auf das nächste Signal warten.</p>';
  if (state === 'verpasst' && v.touched) yours = '<p>Keiner offen.</p>';
  return `${head(v.touched ? null : v.r)}<h3>Trade nach den Regeln</h3>${rule}<h3>Dein Übungs-Trade</h3>${yours}${foot}`;
}
