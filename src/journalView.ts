import { parseNumber } from './calc';
import { cls, inR, isFresh, moneyOf, openHtml, pairName, perpOf, priceKey, reached, realHtml, sign, startOffer, trendNow, type Live } from './balance';
import { age, clock as when, DASH, dec, esc, usd } from './format';
import { berlinDay, cleanTag, coinOf, fromFile, isDay, keptRules, monthGoal, resultAt, resultOf, stats, TAG_MAX, tagsOf, toFile, type Exit, type Kind, type Trade } from './journal';
import { journey, months, seenUntil } from './review';
import { bindCurve, day, statRow, statsHtml, trades as count } from './statsView';
import { followJournal } from './drawings';
import { journal } from './journalStore';
import { COINS } from './coins';
import { openFutures, type FuturesFeed } from './futuresFeed';
import { openTickers, PERPS, SPOT } from './livePrices';
import { keepOpen, retestsHtml, watchRetests } from './retestView';
import { get } from './store';
import { DAY, isLate, type How, type TrendCoin } from './trend';
import { trendStanding } from './trendJournal';
import { catchUp, checkSoon, lookAt, watchTrades } from './watch';

const clock = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
const monthName = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' });

interface Draft { id: string; how: 'stop' | 'target' | 'own' | null; price: string; date: string; rulesKept: boolean | null; feeling: string }
let kind: Kind = 'uebung';
let draft: Draft | null = null;
let tagging: string | null = null; // Trade, dessen Stichwort gerade eingetragen wird
let message = '';

const draftPrice = (t: Trade, d: Draft) => (d.how === 'stop' ? t.stop : d.how === 'target' ? t.target! : parseNumber(d.price));
const orderOf = (d: Draft): Exit['order'] => (d.how === 'target' ? 'limit' : 'market');
function draftProblem(t: Trade, d: Draft): string {
  const p = draftPrice(t, d);
  if (!d.how) return 'Wähle, wie der Trade geendet hat.';
  if (p === null || p <= 0) return 'Trag den Ausstiegskurs ein.';
  if (p > t.entry * 2 || p < t.entry / 2) return 'Der Ausstiegskurs ist sehr weit vom Einstieg weg. Bitte prüfen.';
  if (!isDay(d.date) || d.date < t.date || d.date > berlinDay(Date.now())) return `Das Datum muss zwischen ${day(t.date)} und heute liegen.`;
  if (!t.ruleBreak && d.rulesKept === null) return 'Sag ehrlich: Hast du alle Regeln eingehalten?';
  return '';
}

/** Woher das automatische Ergebnis kommt. */
function foundText(t: Trade): string {
  const { at, auto } = t.exit!;
  if (!auto) return '';
  const when = auto.minutes >= 1440 ? '' : `, ${clock.format(at)} bis ${clock.format(at + auto.minutes * 60_000)} Uhr`;
  return `Automatisch geprüft: ${pairName(t)}${when}.${auto.both ? ' Stop und Ziel lagen in derselben Kerze. Gezählt wird der Stop.' : ''}`;
}
const HOW: Record<How, string> = { stop: 'Stop berührt', trail: '10-Tage-Ausstieg' };
const hoursText = (n: number) => (n ? ` Für ${n} ${n === 1 ? 'Stunde' : 'Stunden'} fehlt das Funding bei Kraken, sie sind nicht eingerechnet.` : '');
const feeds = new Map<TrendCoin, { since: number; feed: FuturesFeed }>(); // laufende Tageskerze für Trendfolge-Übungen
/** Stand einer offenen Trendfolge-Übung: beim Kurs von jetzt, sonst zum letzten Tagesschluss. */
function trendHtml(t: Trade): string {
  const s = trendStanding(t), v = get('trend'), now = Date.now(), m = (n: number) => usd(n, coinOf(t).perpDigits);
  if (!s) return `<p>${v.loading ? 'Wird mit Tageskerzen geprüft …' : 'Die Tageskerzen sind gerade nicht erreichbar. Die App holt die Prüfung nach.'}</p>`;
  const f = feeds.get(t.coin as TrendCoin), on = f?.feed.live() ?? false, n = f ? trendNow(t, v.data!, f.feed.bars(), now) : null;
  const wait = `Ausstieg: Tagesschluss ${t.side === 'long' ? 'unter' : 'über'} ${m(n && on ? n.exit : s.exit)} oder Stop.`;
  if (n?.end) return `<p><b>${HOW[n.end]}.</b> Der Trade ist zu Ende. Die App trägt das Ergebnis ein, sobald die fertige Tageskerze da ist.</p><small>Kraken ${coinOf(t).symbol} K-Perp, laufende Tageskerze</small>`;
  if (n && on) {
    const until = (x: number) => when(x * 1000, now), got = v.time ? `, abgerufen ${when(v.time, now)}` : '';
    return `<div class="balance"><small>Bilanz jetzt</small><div class="big ${cls(n.r)}">${inR(n.r)} <span>${sign(n.money)}${usd(Math.abs(n.money))}</span></div></div>
      <p>Kurs ${m(n.price)}, ${sign(n.move)}${dec(Math.abs(n.move))}\u00a0% seit dem Einstieg.</p><p>${wait}</p>
      <small>Wenn der Trade jetzt endet: nach Gebühren und Funding.${hoursText(n.missing)} Live, Kraken ${coinOf(t).symbol} K-Perp</small>
      <div><small>${n.closed === n.paid ? `Ausstieg und Funding: Tageskerzen bis ${until(n.closed)}` : `Ausstieg: Tageskerzen bis ${until(n.closed)}, Funding bis ${until(n.paid)}`}${got}</small></div>`;
  }
  if (f && !on && navigator.onLine && now - f.since < 10_000) return '<p>Kurs wird geladen …</p>';
  const old = v.status === 'stale' || isLate(s.last, now), source = `<small>Kraken Perps, Tageskerze bis ${when((s.last + DAY) * 1000, now)}, abgerufen ${when(v.time!, now)}${old ? ' <span class="badge">veraltet</span>' : ''}</small>`;
  const why = on ? 'Die letzte Tageskerze fehlt noch. Bis sie da ist, gibt es keine Bilanz zum Kurs von jetzt.' : 'Der Live-Kurs ist gerade nicht abrufbar.';
  return `<p>${why}</p><p>${s.first ? 'Noch kein Tagesschluss seit dem Einstieg.' : `Beim Tagesschluss ${m(s.close)} wären es <b class="${cls(s.r)}">${inR(s.r)}</b> nach Gebühren und Funding.${hoursText(s.missing)}`}</p><p>${wait}</p>${source}`;
}
const live = new Map<string, Live>(); // letzter Live-Kurs je Handelspaar oder Kontrakt
const lines = new Map<typeof SPOT, { key: string; since: number; stop: () => void }>(); // offene Live-Verbindungen
/** Kurs von jetzt, nur wenn die letzte Prüfung gerade erst war. */
const priceNow = (t: Trade): number | null => {
  const look = lookAt(t.id), l = live.get(priceKey(t)), now = Date.now();
  return look.state !== 'ok' || now - look.time! >= 120_000 ? null : isFresh(l, now) ? l.price : look.price;
};
const offerOf = (t: Trade) => startOffer(t, lookAt(t.id), live.get(priceKey(t)), journal.trades, Date.now());
const waited = (t: Trade) => { const l = lines.get(perpOf(t) ? PERPS : SPOT); return !!l && Date.now() - l.since > 10_000; };
/** Stand eines offenen Trades. */
const liveHtml = (t: Trade) => (t.trend ? trendHtml(t) : t.kind === 'echt' ? realHtml(t, live.get(priceKey(t)), Date.now(), navigator.onLine, waited(t)) : openHtml(t, lookAt(t.id), live.get(priceKey(t)), Date.now(), navigator.onLine, offerOf(t)));

/** toChart: einen Trade im Chart zeigen. */
export function mountJournal(root: HTMLElement, toChart: (t: Trade) => void): { show: (kind?: Kind) => void; toTests: () => void; toTrade: (id: string) => void; watch: () => void; changed: () => void } {
  const pressed = (on: boolean) => `aria-pressed="${on}"`;
  // Aufgeklapptes bleibt beim Neuzeichnen offen
  const folds = new Map<string, boolean>(), fold = (key: string, open = false) => `data-k="${key}" ${folds.get(key) ?? open ? 'open' : ''}`;
  root.addEventListener('toggle', (e) => { const d = e.target as HTMLDetailsElement; if (d.dataset.k && d.isConnected) folds.set(d.dataset.k, d.open); }, true);

  function form(t: Trade, d: Draft): string {
    const how = (id: Draft['how'], label: string) => `<button type="button" data-how="${id}" ${pressed(d.how === id)}>${label}</button>`;
    return `<div class="close" data-id="${t.id}"><b>Wie ist der Trade ausgegangen?</b>
      <div class="switch three">${how('stop', 'Stop erreicht')}${how('target', 'Ziel erreicht')}${how('own', 'Anderer Kurs')}</div>
      ${d.how === 'own' ? `<label class="field"><span>Ausstiegskurs</span><div class="input"><input id="exit-price" inputmode="decimal" autocomplete="off" value="${esc(d.price)}"><i>${t.currency === 'usd' ? '$' : '€'}</i></div></label>` : ''}
      <label class="field"><span>Beendet am</span><div class="input"><input id="exit-date" type="date" min="${t.date}" max="${berlinDay(Date.now())}" value="${esc(d.date)}"></div></label>
      ${t.ruleBreak ? '<p>Zählt als Regelbruch, weil der Trade beim Eintragen oder Starten gesperrt war.</p>'
        : `<div class="field"><span>Alle Regeln eingehalten?</span><div class="switch"><button type="button" data-rules="1" ${pressed(d.rulesKept === true)}>Ja</button><button type="button" data-rules="0" ${pressed(d.rulesKept === false)}>Nein</button></div></div>`}
      <label class="field"><span>Wie hast du dich gefühlt?</span><textarea id="exit-feeling" rows="2" maxlength="300" placeholder="Ein Satz reicht">${esc(d.feeling)}</textarea></label>
      <p id="exit-preview" class="need"></p>
      ${t.mode === 'spot' ? '' : `<small>Nicht enthalten: ${t.mode === 'margin' ? 'Krakens laufende Margin-Gebühr alle 4 Stunden' : 'das Funding'}.</small>`}
      <button type="button" class="button main" data-act="save">Trade abschließen</button>
      <button type="button" class="button ghost" data-act="cancel">Abbrechen</button></div>`;
  }

  const sideOf = (t: Trade) => (t.side === 'long' ? 'Long ↗' : 'Short ↘');
  const modeOf = (t: Trade) => (t.trend ? 'Trendfolge' : t.mode === 'margin' ? `${t.leverage}x` : t.mode === 'futures' ? `K-Perp ${t.leverage}x` : 'ohne Hebel');
  const levels = (list: [string, string][]) => `<div class="levels">${list.map(([name, value]) => `<div><small>${name}</small>${value}</div>`).join('')}</div>`;

  function trendBody(t: Trade): string {
    const res = resultOf(t), m = (n: number) => usd(n, coinOf(t).perpDigits), x = t.exit;
    return `${levels([['Einstieg', m(t.entry)], ['Stop', m(t.stop)], ['Ausstieg', x ? m(x.price) : DASH]])}
      ${x ? `<p>${HOW[x.trend!.how]} am ${day(x.date)}. ${sign(res!.eur)}${usd(Math.abs(res!.eur))} nach Gebühren und Funding.${hoursText(x.trend!.missing)}</p><small>Automatisch geprüft: Kraken Perps, Tageskerzen.${x.trend!.how === 'stop' ? ' Das Funding zählt für den ganzen Stop-Tag.' : ''}</small>` : `<div data-live>${trendHtml(t)}</div>`}
      <div class="actions"><button type="button" data-act="delete">Löschen</button></div>`;
  }

  /** Eigenes Stichwort, das die Statistik aufteilt. Schon benutzte gibt es zum Antippen. */
  function tagHtml(t: Trade): string {
    if (tagging !== t.id) return `<div class="tag">${t.tag ? `<span>Stichwort: <b>${esc(t.tag)}</b></span>` : ''}<button type="button" class="link" data-act="tag">${t.tag ? 'Ändern' : 'Stichwort hinzufügen'}</button></div>`;
    const known = tagsOf(journal.trades).filter((k) => k !== t.tag).slice(0, 8);
    return `<div class="field tagging"><label><span>Stichwort</span><div class="input"><input data-tag maxlength="${TAG_MAX}" autocomplete="off" enterkeyhint="done" value="${esc(t.tag ?? '')}" placeholder="Dein eigenes Wort"></div></label>
      ${known.length ? `<div class="chips" role="group" aria-label="Schon benutzt">${known.map((k) => `<button type="button" data-use="${esc(k)}">${esc(k)}</button>`).join('')}</div>` : ''}
      <small>Die Statistik zeigt dann unter „Aufgeteilt“, wie Trades mit diesem Stichwort laufen.</small></div>`;
  }
  function tradeBody(t: Trade): string {
    if (t.trend) return trendBody(t);
    const res = resultOf(t), way = res && journey(t), coin = coinOf(t), money = moneyOf(t), editing = draft?.id === t.id;
    return `${levels([['Einstieg', money(t.entry, coin.digits)], ['Stop', money(t.stop, coin.digits)], ['Ziel', money(t.target!, coin.digits)]])}
      ${res ? `<p>Ausstieg ${money(t.exit!.price)} am ${day(t.exit!.date)}, ${sign(res.eur)}${money(Math.abs(res.eur))} nach Gebühren</p>
        ${way ? `<p>Unterwegs ging es von ${inR(way.low)} bis ${inR(way.high)}.</p>` : ''}
        ${t.exit!.auto || way ? `<small>${foundText(t)}${way ? ' Unterwegs zählen nur ganze Kerzen zwischen Einstieg und Ausstieg.' : ''}</small>` : ''}
        ${t.exit!.rulesKept === null && !t.ruleBreak ? (editing ? '' : '<div class="field"><span>Alle Regeln eingehalten?</span><div class="switch"><button type="button" data-answer="1">Ja</button><button type="button" data-answer="0">Nein</button></div></div>')
          : `<p class="${keptRules(t) ? 'up' : 'down'}">${keptRules(t) ? '✓ Regeln eingehalten' : '✕ Regel gebrochen'}</p>`}${t.exit!.feeling ? `<p>Gefühl: ${esc(t.exit!.feeling)}</p>` : ''}`
        : t.ruleBreak ? `<p class="down">✕ ${t.manual || t.since ? 'Zählt als Regelbruch' : 'War beim Eintragen gesperrt'}</p>` : ''}
      ${!res && !editing ? `<div data-live>${liveHtml(t)}</div>${t.kind === 'echt' || t.watch?.filled || t.since ? '' : `<button type="button" class="button main" data-act="start" ${offerOf(t)?.trade ? '' : 'disabled'}>Jetzt selbst starten</button>`}` : ''}
      ${t.manual ? `<small>Selbst gestartet: ${when(t.manual.at, Date.now())}. Geplant war der Einstieg bei ${money(t.manual.planned, coin.digits)}.</small>` : ''}
      ${t.since ? `<small>Nachträglich eingetragen: ${when(t.createdAt, Date.now())}. Zählt ab ${when(t.since, Date.now())}.</small>` : ''}
      ${t.reason ? `<p>Grund: ${esc(t.reason)}</p>` : ''}
      ${editing ? '' : tagHtml(t)}
      ${editing ? form(t, draft!) : `<div class="actions">${t.kind === 'uebung' || !t.exit ? '<button type="button" class="wide" data-act="chart">Im Chart zeigen</button>' : ''}<button type="button" data-act="edit">${res ? 'Bearbeiten' : t.kind === 'uebung' ? 'Selbst beenden' : 'Abschließen'}</button><button type="button" data-act="delete">Löschen</button></div>`}`;
  }
  /** Offen oder Regelfrage noch nicht beantwortet: ganze Karte. */
  function tradeCard(t: Trade): string {
    const res = resultOf(t), state = t.trend || t.kind === 'echt' ? 'offen' : t.watch?.filled ? 'läuft' : 'wartet';
    return `<section class="card" data-trade="${t.id}"><h2>${coinOf(t).name} · ${day(t.date)} · ${sideOf(t)} · ${modeOf(t)}<span class="spacer"></span>${res ? `<strong class="${cls(res.r)}">${inR(res.r)}</strong>` : `<span class="badge">${state}</span>`}</h2>${tradeBody(t)}</section>`;
  }
  /** Fertig: eine Zeile, antippen zeigt den Rest. Unter einem Monat reicht das Datum ohne Jahr. */
  function doneRow(t: Trade, year = false): string {
    const { r } = resultOf(t)!;
    return `<details class="done" data-trade="${t.id}" ${fold(t.id, draft?.id === t.id)}><summary><span>${coinOf(t).name} ${sideOf(t)}<small>${day(t.exit!.date).slice(0, year ? 10 : 6)}, ${modeOf(t)}${t.since ? ', nachträglich' : ''}${t.tag ? `, ${esc(t.tag)}` : ''}${keptRules(t) ? '' : ', <b class="down">Regelbruch</b>'}</small></span><strong class="${cls(r)}">${inR(r)}</strong></summary>${tradeBody(t)}</details>`;
  }

  function preview(): void {
    const t = journal.trades.find((x) => x.id === draft?.id);
    const box = root.querySelector('#exit-preview');
    if (!t || !draft || !box) return;
    const p = draftPrice(t, draft), money = moneyOf(t);
    const bad = draftProblem(t, draft);
    const res = p !== null && p > 0 ? resultAt(t, p, orderOf(draft)) : null;
    box.textContent = `${res ? `Ergebnis nach Gebühren: ${inR(res.r)} (${sign(res.eur)}${money(Math.abs(res.eur))}). ` : ''}${bad}`;
    root.querySelector<HTMLButtonElement>('[data-act=save]')!.disabled = bad !== '';
  }

  let waiting = false; // neues Ergebnis da, aber der Nutzer tippt gerade
  const typing = () => draft !== null || (root.contains(document.activeElement) && document.activeElement!.matches('input,textarea'));
  const visible = () => !root.hidden && document.visibilityState === 'visible';
  const drawn = new Map<Element, string>();
  function repaint(): void {
    if (root.hidden) { waiting = false; return; } // beim Öffnen wird ohnehin neu gezeichnet
    if (waiting && !typing()) return render();
    root.querySelectorAll<HTMLElement>('[data-live]').forEach((box) => {
      const t = journal.trades.find((x) => x.id === box.closest<HTMLElement>('[data-trade]')!.dataset.trade);
      const html = t && !t.exit ? liveHtml(t) : null;
      if (html !== null && drawn.get(box) !== html) { box.innerHTML = html; drawn.set(box, html); }
      const start = box.parentElement!.querySelector<HTMLButtonElement>('[data-act=start]'); // bleibt stehen, damit kein Tipp verloren geht
      if (t && start) start.disabled = !offerOf(t)?.trade;
    });
  }
  let lookFor: string | null = null; // gerade nachgetragen: Das Ergebnis zeigen, sobald es da ist, außer der Nutzer tippt inzwischen selbst
  root.addEventListener('pointerdown', () => { lookFor = null; });
  const got = (changed: boolean) => {
    waiting ||= changed;
    repaint();
    if (lookFor && !root.hidden && journal.trades.some((t) => t.id === lookFor && t.exit)) toTrade(lookFor);
  };
  const check = () => void watchTrades(() => draft?.id ?? null, got).then(() => catchUp(got));
  /** Live-Kurse nur, solange das Journal sichtbar ist und dort ein Trade offen ist. */
  const followed = () => journal.trades.filter((t) => t.kind === kind && !t.trend && !t.exit);
  function connect(): void {
    const open = visible() ? followed() : [], list = (perps: boolean) => [...new Set(open.filter((t) => !!perpOf(t) === perps).map(priceKey))].sort();
    for (const [feed, labels] of [[SPOT, list(false)], [PERPS, list(true)]] as const) {
      const line = lines.get(feed), key = labels.join();
      if ((line?.key ?? '') === key) continue;
      line?.stop();
      if (!key) { lines.delete(feed); continue; }
      lines.set(feed, { key, since: Date.now(), stop: openTickers(feed, labels, (prices, time) => {
        if (!visible()) return connect();
        for (const [label, price] of Object.entries(prices ?? {})) live.set(label, { price, time });
        const now = Date.now(), hit = followed().filter((t) => { const l = live.get(priceKey(t)); return t.kind === 'uebung' && isFresh(l, now) && lookAt(t.id).state === 'ok' && reached(t, lookAt(t.id), l.price); });
        hit.forEach((t) => checkSoon(t.id));
        if (hit.length) check();
        repaint();
      }) });
    }
  }
  /** Laufende Tageskerze je Coin, solange dort eine Trendfolge-Übung offen ist */
  function connectDays(): void {
    const coins = new Set(visible() && kind === 'uebung' ? journal.trades.filter((t) => t.trend && !t.exit).map((t) => t.coin as TrendCoin) : []);
    for (const [coin, { feed }] of feeds) if (!coins.has(coin)) { feed.close(); feeds.delete(coin); }
    for (const coin of coins) if (!feeds.has(coin)) {
      let told = 0;
      feeds.set(coin, { since: Date.now(), feed: openFutures(() => {
        if (!visible()) return connectDays();
        if (Date.now() - told < 1000) return; // Kraken meldet jeden Trade
        told = Date.now();
        repaint();
      }, COINS[coin].future, '1d') });
    }
  }
  function watch(): void {
    connect();
    connectDays();
    repaint();
    if (document.visibilityState !== 'visible' || !navigator.onLine) return;
    void watchRetests(got);
    check();
  }

  const entries = (n: number) => (n === 1 ? '1 Eintrag ist' : `${n} Einträge sind`);
  function render(showKind?: Kind): void {
    waiting = false;
    drawn.clear();
    keepOpen(root);
    if (showKind) { kind = showKind; draft = tagging = null; message = ''; }
    const now = Date.now();
    const mine = journal.trades.filter((t) => t.kind === kind);
    const own = mine.filter((t) => !t.trend), four = stats(mine.filter((t) => t.trend)); // Trendfolge zählt getrennt
    const goal = monthGoal(own, journal.goal, berlinDay(now));
    const newest = (a: Trade, b: Trade) => (b.exit?.date ?? b.date).localeCompare(a.exit?.date ?? a.date) || b.createdAt - a.createdAt;
    const asks = (t: Trade) => !t.exit || (t.exit.rulesKept === null && !t.ruleBreak); // offen oder Regelfrage fehlt: steht oben
    const open = mine.filter(asks).sort(newest), done = months(own.filter((t) => !asks(t))), trendDone = months(mine.filter((t) => t.trend)).flatMap((m) => m.trades), backup = journal.unsaved(now);
    const width = Math.max(0, Math.min(100, (goal.sum / journal.goal) * 100));
    root.innerHTML = `
      <div class="switch kind" role="group" aria-label="Art der Trades"><button type="button" data-kind="uebung" ${pressed(kind === 'uebung')}>Übung</button><button type="button" data-kind="echt" ${pressed(kind === 'echt')}>Echt</button></div>
      ${journal.problem ? `<section class="card warn"><b>⚠ ${esc(journal.problem)}</b></section>` : ''}
      ${message ? `<section class="card" role="status"><p>${esc(message)}</p></section>` : ''}
      <div class="cols"><div>${open.map(tradeCard).join('')}
      ${backup.due ? `<section class="card save"><p>${backup.count === 1 ? '1 Eintrag' : `${backup.count} Einträge`} noch nicht gesichert.</p><button type="button" data-act="export">Jetzt sichern</button></section>` : ''}
      <section class="card"><h2>Ziel für diesen Monat</h2><div class="big ${cls(goal.sum)}">${inR(goal.sum)} <span>von +${dec(journal.goal, 1, 0)}R</span></div>
        <progress max="100" value="${width}"></progress>
        <p>${goal.reached ? '✓ Ziel erreicht, ohne Regelbruch.' : goal.breaks ? `${goal.breaks === 1 ? '1 Regelbruch' : `${goal.breaks} Regelbrüche`} in diesem Monat. Das Ziel gilt nur ohne Regelbruch.` : 'Bisher kein Regelbruch in diesem Monat.'}</p>
        <label class="field"><span>Mein Ziel im Monat</span><div class="input"><input id="goal" inputmode="decimal" autocomplete="off" value="${dec(journal.goal, 1, 0)}"><i>R</i></div></label></section>
      ${statsHtml(own, own.filter(keptRules), kind, fold)}</div><div>
      ${done.length ? `<h3>Abgeschlossen</h3>${done.map((m, i) => `<details class="card month" ${fold(m.month, !i)}><summary><span>${monthName.format(Date.parse(m.month))}<small>${count(m.trades.length)}${m.breaks ? `, ${m.breaks === 1 ? '1 Regelbruch' : `${m.breaks} Regelbrüche`}` : ''}</small></span><strong class="${cls(m.sum)}">${inR(m.sum)}</strong></summary>${m.trades.map((t) => doneRow(t)).join('')}</details>`).join('')}` : ''}
      ${kind === 'uebung' ? `<section class="card"><h2>Trendfolge (Übung)</h2>${four.count ? `
        ${statRow('Abgeschlossene Trades', String(four.count), `${four.wins} Gewinner`)}
        ${statRow('Trefferquote', `${dec(four.hitRate! * 100, 0)} %`, 'So viele waren im Plus')}
        ${statRow('Gesamt', inR(four.sum), 'Nach Gebühren und Funding', cls(four.sum))}
        ${statRow('Pro Trade', inR(four.expectancy!), 'Im Schnitt', cls(four.expectancy!))}
        <details ${fold('trendfolge')}><summary>${count(four.count)} ansehen</summary>${trendDone.map((t) => doneRow(t, true)).join('')}</details>` : '<p>Noch keine abgeschlossenen Trades.</p>'}
        <p class="fine">Zählt nicht zum Monatsziel und nicht zur Statistik oben. Übung. Backtest kein Beweis.</p></section>${retestsHtml(now)}` : ''}
      <section class="card"><h2>Sicherung</h2><p>Dein Journal liegt nur auf diesem Gerät. Löschst du die App, ist es ohne Sicherung weg. In der Datei stehen Übung und Echt zusammen.</p>
        <p><b>Letzte Sicherung: ${journal.lastBackup ? age(journal.lastBackup, now) : 'noch nie'}</b>${journal.lastBackup && backup.count ? `<br>${entries(backup.count)} seitdem dazugekommen oder geändert.` : ''}</p>
        <button type="button" class="button ghost" data-act="export" ${journal.trades.length || journal.tests.length ? '' : 'disabled'}>Als Datei sichern</button>
        <label class="button ghost filebutton">Sicherung laden<input type="file" id="import" accept=".json,application/json"></label>
        <small>Beim Laden kommen Trades dazu. Gelöscht wird nichts.</small></section></div></div>`;
    preview();
    connect();
    connectDays();
  }

  async function backup(): Promise<void> {
    const file = new File([toFile(journal.goal, [...journal.trades], [...journal.tests])], `trade-journal-${berlinDay(Date.now())}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); } catch (e) {
        message = (e as Error).name === 'AbortError' ? 'Sicherung abgebrochen.' : 'Die Sicherung hat nicht geklappt. Versuch es noch einmal.';
        return render();
      }
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    }
    journal.markBackup();
    message = 'Sicherung erstellt. Prüf bitte, ob die Datei dort liegt, wo du sie haben willst.';
    render();
  }

  async function restore(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > 5_000_000) throw new Error('Die Datei ist zu groß für eine Sicherung.');
      const m = journal.load(fromFile(await file.text()));
      message = m ? `Geladen: ${m.added} neue und ${m.updated} aktualisierte Trades${m.tests ? `, ${m.tests} Retest-Tests` : ''}.` : '';
    } catch (e) { message = (e as Error).message; }
    draft = null;
    render();
    scrollTo(0, 0);
  }

  const setTag = (t: Trade, text: string): void => {
    const tag = cleanTag(text, tagsOf(journal.trades.filter((x) => x.id !== t.id))), { tag: old, ...rest } = t;
    if (tag !== old) journal.put({ ...rest, ...(tag ? { tag } : {}), updatedAt: Date.now() });
  };
  root.addEventListener('keydown', (e) => { const el = e.target as HTMLElement; if (e.key === 'Enter' && el.dataset.tag !== undefined) el.blur(); });
  root.addEventListener('focusout', (e) => {
    const el = e.target as HTMLInputElement, t = journal.trades.find((x) => x.id === tagging);
    if (el.dataset.tag === undefined || !t || !el.isConnected) return;
    setTag(t, el.value);
    // Erst danach neu zeichnen: Der Tipp, der das Feld verlässt, gilt oft einem Knopf
    setTimeout(() => { if (tagging === t.id && !typing()) { tagging = null; if (root.hidden) return; render(); } }, 400);
  });
  root.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    const { act, how, rules, answer, kind: k } = b.dataset;
    const t = journal.trades.find((x) => x.id === b.closest<HTMLElement>('[data-trade]')?.dataset.trade);
    if (act === 'export') return void backup();
    message = '';
    if (k) return render(k as Kind);
    if (act === 'delete-test') {
      if (!confirm('Diesen Test wirklich löschen? Das lässt sich nicht rückgängig machen.')) return;
      journal.removeTest(b.closest<HTMLElement>('[data-test]')!.dataset.test!);
      return render();
    }
    if (!t) return;
    if (act === 'chart') return toChart(t);
    if (act === 'tag') {
      tagging = t.id;
      render();
      const box = root.querySelector('.tagging');
      box?.scrollIntoView({ block: 'nearest' }); // nicht hinter der Leiste
      if (box && !box.querySelector('.chips')) box.querySelector('input')!.focus(); // sonst verdeckt die Tastatur die Vorschläge
      return;
    }
    tagging = null;
    if (b.dataset.use !== undefined) { setTag(t, b.dataset.use); return render(); }
    if (answer && t.exit) journal.put({ ...t, updatedAt: Date.now(), exit: { ...t.exit, rulesKept: answer === '1' } });
    else if (act === 'start') {
      const s = offerOf(t)?.trade;
      if (!s) return repaint(); // Kurs gerade nicht sicher bekannt oder schon gelaufen
      if (journal.put(s)) { checkSoon(t.id); followJournal(); message = 'Gestartet. Ab jetzt läuft die Bilanz.'; }
    } else if (act === 'edit') {
      const x = t.exit, current = !x && t.watch?.filled ? priceNow(t) : null;
      draft = {
        id: t.id, how: !x ? (current ? 'own' : null) : x.price === t.stop && x.order === 'market' ? 'stop' : x.order === 'limit' ? 'target' : 'own',
        price: x ? dec(x.price, 2, 0) : current ? dec(current, 2, 0) : '', date: x?.date ?? berlinDay(Date.now()), rulesKept: x?.rulesKept ?? null, feeling: x?.feeling ?? '',
      };
    } else if (act === 'cancel') draft = null;
    else if (act === 'delete') {
      if (!confirm('Diesen Trade wirklich löschen? Das lässt sich nicht rückgängig machen.')) return;
      journal.remove(t.id);
      draft = null;
    } else if (draft && how) draft.how = how as Draft['how'];
    else if (draft && rules) draft.rulesKept = rules === '1';
    else if (draft && act === 'save') {
      if (draftProblem(t, draft)) return;
      const x = t.exit, price = draftPrice(t, draft)!;
      const same = x?.auto && x.price === price && x.order === orderOf(draft) && x.date === draft.date;
      const ok = journal.put({
        ...t, updatedAt: Date.now(), watch: same ? t.watch : seenUntil(t, draft.date, price, priceNow(t), Date.now()),
        exit: { price, order: orderOf(draft), date: draft.date, at: t.exit?.at ?? Date.now(), rulesKept: !t.ruleBreak && draft.rulesKept === true, feeling: draft.feeling.trim(), ...(same ? { auto: x.auto } : {}) },
      });
      if (ok) draft = null;
    }
    render();
  });
  bindCurve(root, () => journal.trades.filter((t) => t.kind === kind && !t.trend));
  root.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (!draft) return;
    if (el.id === 'exit-price') draft.price = el.value;
    if (el.id === 'exit-date') draft.date = el.value;
    if (el.id === 'exit-feeling') draft.feeling = el.value;
    preview();
  });
  root.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.dataset.note !== undefined) {
      const t = journal.tests.find((x) => x.id === el.closest<HTMLElement>('[data-test]')?.dataset.test);
      if (t && !journal.putTest({ ...t, note: el.value.trim(), updatedAt: Date.now() })) render();
    }
    if (el.id === 'import') void restore(el);
    if (el.id === 'goal') {
      const g = parseNumber(el.value);
      if (g !== null && g >= 0.1 && g <= 100) journal.setGoal(g);
      else message = 'Das Monatsziel muss zwischen 0,1 und 100 R liegen.';
      render();
    }
  });
  /** Die App hat eine Trendfolge-Übung beendet oder ergänzt. */
  const changed = () => { waiting = true; watch(); };
  const toTests = () => { render('uebung'); root.querySelector('#retests')!.scrollIntoView(); };
  /** Aus dem Chart zurück zu genau diesem Trade. */
  const toTrade = (id: string) => {
    const t = journal.trades.find((x) => x.id === id);
    if (!t) return;
    lookFor = t.since && !t.exit ? id : null;
    if (t.exit) { folds.set(t.exit.date.slice(0, 7), true); folds.set(id, true); }
    render(t.kind);
    root.querySelector(`[data-trade="${id}"]`)?.scrollIntoView();
  };
  return { show: render, toTests, toTrade, watch, changed };
}
