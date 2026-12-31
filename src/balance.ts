// Bilanz eines offenen Trades beim aktuellen Kurs: Rechnung und Text. Kein Zugriff auf Netz oder Speicher.
import { COINS, pairOf } from './coins';
import { age, clock, dec, moneyIn } from './format';
import type { Candle } from './chartTools';
import { coinOf, positionOf, resultAt, type Trade } from './journal';
import { startNow, type Start } from './practice';
import { journey } from './review';
import { DAY, follow, fundingOf, nextExit, type How, type Trend, type TrendCoin } from './trend';
import type { Look } from './watch';

export const sign = (n: number) => (n > 0.004 ? '+' : n < -0.004 ? '−' : '');
export const inR = (n: number) => `${sign(n)}${dec(Math.abs(n))}R`;
export const cls = (n: number) => (n > 0.004 ? 'up' : n < -0.004 ? 'down' : '');
export const moneyOf = (t: Trade) => moneyIn(t.currency ?? 'eur');
export const labelOf = (t: Trade) => pairOf(t.coin ?? 'btc', t.currency ?? 'eur').label;
export const pairName = (t: Trade) => `Kraken ${labelOf(t)}${t.mode === 'futures' ? ' (der K-Perp-Kurs weicht leicht ab)' : ''}`;

/** Echte K-Perps bekommen ihren eigenen Kurs. Übungen nicht, weil die App sie mit Kerzen vom Spotmarkt prüft. */
export const perpOf = (t: Trade): string | null => (t.kind === 'echt' && t.mode === 'futures' && t.currency === 'usd' ? COINS[t.coin ?? 'btc'].future : null);
/** Handelspaar oder Kontrakt, unter dem der Live-Kurs steht */
export const priceKey = (t: Trade) => perpOf(t) ?? labelOf(t);

export interface Balance { r: number; money: number; atStop: number; atTarget: number; move: number; place: number; start: number } // move: Kurs seit dem Einstieg in Prozent · place, start: Kurs und Einstieg auf dem Weg vom Stop (0) zum Ziel (1)
export function balance(t: Trade, price: number): Balance {
  const goal = t.target!, now = resultAt(t, price, 'market'), way = (p: number) => Math.min(1, Math.max(0, (p - t.stop) / (goal - t.stop)));
  return { r: now.r, money: now.eur, atStop: resultAt(t, t.stop, 'market').eur, atTarget: resultAt(t, goal, 'limit').eur, move: (price / t.entry - 1) * 100, place: way(price), start: way(t.entry) };
}

export interface Live { price: number; time: number }
const FRESH = 10_000; // Kraken meldet sich jede Sekunde
const OLD = 3 * 60_000; // geprüft wird jede Minute
export const isFresh = (live: Live | undefined, now: number): live is Live => !!live && now - live.time < FRESH;

/** Der Live-Kurs hat Einstieg, Stop oder Ziel erreicht, die Prüfung mit Kerzen weiß es aber noch nicht. */
export function reached(t: Trade, look: Look, price: number): 'entry' | 'stop' | 'target' | null {
  const long = t.side === 'long';
  if (!t.watch?.filled) return look.price !== null && (look.price - t.entry) * (price - t.entry) <= 0 ? 'entry' : null;
  return (long ? price <= t.stop : price >= t.stop) ? 'stop' : (long ? price >= t.target! : price <= t.target!) ? 'target' : null;
}
/** Was passiert, wenn die wartende Übung jetzt startet. null: läuft schon, oder der Kurs ist gerade nicht sicher bekannt. */
export function startOffer(t: Trade, look: Look, live: Live | undefined, trades: readonly Trade[], now: number): Start | null {
  return t.kind !== 'uebung' || t.trend || t.exit || t.since !== undefined || t.watch?.filled || look.state !== 'ok' || !isFresh(live, now) || now - look.time! > OLD || reached(t, look, live.price) ? null : startNow(t, live.price, trades, now);
}
function startText(s: Start | null): string {
  if (!s) return '';
  if (!s.trade) return '<p class="warnt">Starten geht gerade nicht: Der Kurs liegt nicht zwischen Stop und Ziel.</p><p>Gab es den Trade schon? Lösch diese Übung und tipp im Chart das Werkzeug an. Beginnt es links an der Kerze von damals, kannst du den Trade nachträglich eintragen.</p>';
  return `<p>Startest du selbst, zählt der Kurs von jetzt als Einstieg. Nach Gebühren sind das ${s.net > 0 ? `<b class="${s.net < 2 - 1e-6 ? 'down' : 'up'}">1\u00a0:\u00a0${dec(Math.floor(s.net * 100 + 1e-6) / 100)}</b>` : '<b class="down">kein Gewinn am Ziel</b>'}.${s.breaks.length ? ` <span class="warnt">Zählt als Regelbruch. ${s.breaks.join(' ')}</span>` : ''}</p>`;
}
const REACHED = { entry: 'Einstieg erreicht', stop: 'Stop erreicht', target: 'Ziel erreicht' };
const COSTS = { spot: 'nach Gebühren', margin: 'nach Gebühren, ohne laufende Margin-Gebühr', futures: 'nach Gebühren, ohne Funding' };

function wayHtml(b: Balance, color: string): string {
  const x = (n: number) => `${dec(3 + n * 94, 2).replace(',', '.')}%`, at = Math.min(0.9, Math.max(0.1, b.start));
  return `<svg class="way ${color}" aria-hidden="true"><text x="${x(at)}" y="11">Einstieg</text><line x1="3%" x2="97%" y1="24" y2="24"/><line class="done" x1="${x(b.start)}" x2="${x(b.place)}" y1="24" y2="24"/><line class="mark" x1="${x(b.start)}" x2="${x(b.start)}" y1="17" y2="31"/><circle cx="${x(b.place)}" cy="24" r="7"/></svg>`;
}

/** Stand eines offenen Übungs-Trades. look: letzte Prüfung mit Kerzen, live: letzter Kurs der Live-Verbindung. */
export function openHtml(t: Trade, look: Look, live: Live | undefined, now: number, online = true, start: Start | null = null): string {
  const money = moneyOf(t), digits = coinOf(t).digits, fresh = isFresh(live, now);
  const checked = look.time === null ? '' : `<small>${pairName(t)}, geprüft ${age(look.time, now)}</small>`;
  if (look.state === 'unclear') return `<p class="down">Aus den Kerzen lässt sich nicht sicher sagen, was zuerst kam. Schau im Chart nach und schließ den Trade selbst ab.</p>${checked}`;
  const late = look.time === null || now - look.time > OLD; // dazwischen kann der Trade schon geendet haben
  if (look.state === 'failed' && late) return `<p class="down">Kraken-Kurse sind gerade nicht abrufbar. Die App holt die Prüfung nach.</p>${checked}`;
  if (look.price === null || (late && online)) return '<p>Wird mit Kraken-Kursen geprüft …</p>';
  const price = fresh ? live.price : look.price, hit = fresh ? reached(t, look, price) : null;
  const source = fresh ? `Live, ${pairName(t)}` : `${pairName(t)}, geprüft ${age(look.time!, now)}${late ? ' <span class="badge">veraltet</span>' : ''}`;
  if (hit) return `<p><b>${REACHED[hit]}.</b> Die App prüft das gerade mit Kraken-Kerzen …</p><small>${source}</small>`;
  if (!t.watch?.filled) {
    const gap = t.entry - price;
    return `<div class="balance"><small>Kurs jetzt</small><div class="big">${money(price, digits)}</div></div>
      <p>${t.since === undefined ? 'Wartet auf den Einstieg.' : `Seit ${clock(t.since, now)} war der Kurs noch nicht am Einstieg.`}${gap ? ` Dafür muss der Kurs noch ${money(Math.abs(gap), digits)} (${dec((Math.abs(gap) / price) * 100)}\u00a0%) ${gap > 0 ? 'steigen' : 'fallen'}.` : ''} Die Bilanz beginnt mit dem Einstieg.</p>${startText(start)}<small>${source}</small>`;
  }
  return balanceHtml(t, price, source);
}
function balanceHtml(t: Trade, price: number, source: string): string {
  const b = balance(t, price), way = journey(t, price), color = cls(b.r), money = moneyOf(t), digits = coinOf(t).digits, cash = (n: number) => `${sign(n)}${money(Math.abs(n))}`;
  return `<div class="balance"><small>Bilanz jetzt</small><div class="big ${color}">${inR(b.r)} <span>${cash(b.money)}</span></div>${wayHtml(b, color)}<div class="ends"><span>Stop ${cash(b.atStop)}</span><span>Ziel ${cash(b.atTarget)}</span></div></div>
    <p>Kurs ${money(price, digits)}, ${sign(b.move)}${dec(Math.abs(b.move))}\u00a0% seit dem Einstieg.${way ? ` Bisher ging es von ${inR(way.low)} bis ${inR(way.high)}.` : ''}</p>
    <small>Wenn der Trade jetzt endet: ${COSTS[t.mode]}. ${source}</small>`;
}

/** Stand eines offenen echten Trades. Die App prüft und beendet ihn nie, sie rechnet nur ab dem Einstieg im Journal. waited: Die Live-Verbindung liefert seit einer Weile nichts. */
export function realHtml(t: Trade, live: Live | undefined, now: number, online: boolean, waited: boolean): string {
  const down = !online || waited, old = !!live && now - live.time > 60_000;
  if (!live || (old && !down)) return down ? '<p class="down">Kraken-Kurse sind gerade nicht abrufbar.</p>' : '<p>Kurs wird geladen …</p>';
  const name = perpOf(t) ? `Kraken ${coinOf(t).symbol} K-Perp` : pairName(t), long = t.side === 'long', { price, time } = live;
  const at = (long ? price <= t.stop : price >= t.stop) ? 'Stop' : (long ? price >= t.target! : price <= t.target!) ? 'Ziel' : '';
  return `${balanceHtml(t, price, isFresh(live, now) ? `Live, ${name}` : `${name}, Stand ${age(time, now)}${old ? ' <span class="badge">veraltet</span>' : ''}`)}
    ${at ? `<p class="warnt">Der Kurs hat ${at === 'Stop' ? 'deinen Stop' : 'dein Ziel'} erreicht. Ist der Trade beendet, trag das Ergebnis unter „Abschließen“ ein.</p>` : ''}
    <div><small>Gerechnet ab dem Einstieg oben. Ob der Trade bei Kraken läuft, sieht die App nicht.</small></div>`;
}

export interface TrendNow { end: How | null; price: number; r: number; money: number; move: number; exit: number; missing: number; closed: number; paid: number } // end: nach den Regeln schon zu Ende · closed: letzter Tagesschluss · paid: Funding bis dahin eingerechnet (Sekunden)
/** Trendfolge-Übung beim Kurs von jetzt. days: Tageskerzen der Live-Verbindung samt der laufenden von heute. null: Zwischen den fertigen Kerzen und heute fehlt ein Tag, dann ist nicht sicher, ob der Trade noch läuft. */
export function trendNow(t: Trade, data: Trend, days: readonly Candle[], now: number): TrendNow | null {
  const coin = t.coin as TrendCoin, p = positionOf(t), done = data.coins[coin], from = done.at(-1)!.t;
  const more = days.map((c) => ({ t: c.timestamp / 1000, o: c.open, h: c.high, l: c.low, c: c.close, v: 0 })).filter((b) => b.t > from).sort((a, b) => a.t - b.t);
  const today = more.pop(), bars = [...done, ...more];
  if (!today || today.t !== Math.floor(now / 1000 / DAY) * DAY || bars.at(-1)!.t !== today.t - DAY || more.some((b, i) => b.t !== from + (i + 1) * DAY) || today.t <= p.t) return null;
  const { cost, missing } = fundingOf(p, data.funding[coin], from), { r, eur } = resultAt(t, today.c, 'market', cost);
  const end = follow(p, bars)?.how ?? ((t.side === 'long' ? today.l <= p.stop : today.h >= p.stop) ? 'stop' : null);
  return { end, price: today.c, r, money: eur, move: (today.c / p.entry - 1) * 100, exit: nextExit(t.side, bars), missing, closed: today.t, paid: from + DAY };
}
