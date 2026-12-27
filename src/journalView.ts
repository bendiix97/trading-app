import { parseNumber } from './calc';
import { cls, inR, isFresh, moneyOf, openHtml, pairName, perpOf, priceKey, reached, realHtml, sign, startOffer, trendNow, type Live } from './balance';
import { age, clock as when, DASH, dec, esc, usd } from './format';
import { berlinDay, coinOf, fromFile, isDay, keptRules, monthGoal, resultAt, resultOf, stats, toFile, type Exit, type Kind, type Trade } from './journal';
import { followJournal } from './drawings';
import { journal } from './journalStore';
import { COINS } from './coins';
import { openFutures, type FuturesFeed } from './futuresFeed';
import { openTickers, PERPS, SPOT } from './livePrices';
import { keepOpen, retestsHtml, watchRetests } from './retestView';
import { get } from './store';
import { DAY, isLate, type How, type TrendCoin } from './trend';
import { trendStanding } from './trendJournal';
import { checkSoon, lookAt, watchTrades } from './watch';

const clock = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
const day = (d: string) => d.split('-').reverse().join('.');

interface Draft { id: string; how: 'stop' | 'target' | 'own' | null; price: string; date: string; rulesKept: boolean | null; feeling: string }
let kind: Kind = 'uebung';
let draft: Draft | null = null;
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
/** Stand eines offenen Trades. */
const offerOf = (t: Trade) => startOffer(t, lookAt(t.id), live.get(priceKey(t)), journal.trades, Date.now());
const waited = (t: Trade) => { const l = lines.get(perpOf(t) ? PERPS : SPOT); return !!l && Date.now() - l.since > 10_000; };
const liveHtml = (t: Trade) => (t.trend ? trendHtml(t) : t.kind === 'echt' ? realHtml(t, live.get(priceKey(t)), Date.now(), navigator.onLine, waited(t)) : openHtml(t, lookAt(t.id), live.get(priceKey(t)), Date.now(), navigator.onLine, offerOf(t)));

export function mountJournal(root: HTMLElement): { show: (kind?: Kind) => void; toTests: () => void; watch: () => void; changed: () => void } {
  const pressed = (on: boolean) => `aria-pressed="${on}"`;
  const stat = (name: string, value: string, help: string, c = '') => `<div class="row"><div><b>${name}</b><small>${help}</small></div><strong class="${c}">${value}</strong></div>`;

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

  function trendCard(t: Trade): string {
    const res = resultOf(t), coin = coinOf(t), m = (n: number) => usd(n, coin.perpDigits), x = t.exit;
    return `<section class="card" data-trade="${t.id}"><h2>${coin.name} · ${day(t.date)} · ${t.side === 'long' ? 'Long ↗' : 'Short ↘'} · Trendfolge<span class="spacer"></span>${res ? `<strong class="${cls(res.r)}">${inR(res.r)}</strong>` : '<span class="badge">offen</span>'}</h2>
      <div class="levels"><div><small>Einstieg</small>${m(t.entry)}</div><div><small>Stop</small>${m(t.stop)}</div><div><small>Ausstieg</small>${x ? m(x.price) : DASH}</div></div>
      ${x ? `<p>${HOW[x.trend!.how]} am ${day(x.date)}. ${inR(res!.r)} (${sign(res!.eur)}${usd(Math.abs(res!.eur))}) nach Gebühren und Funding.${hoursText(x.trend!.missing)}</p><small>Automatisch geprüft: Kraken Perps, Tageskerzen.${x.trend!.how === 'stop' ? ' Das Funding zählt für den ganzen Stop-Tag.' : ''}</small>` : `<div data-live>${trendHtml(t)}</div>`}
      <div class="actions"><button type="button" data-act="delete">Löschen</button></div></section>`;
  }

  function tradeCard(t: Trade): string {
    if (t.trend) return trendCard(t);
    const res = resultOf(t), coin = coinOf(t), money = moneyOf(t);
    const editing = draft?.id === t.id;
    const tags = [t.side === 'long' ? 'Long ↗' : 'Short ↘', t.mode === 'margin' ? `${t.leverage}x` : t.mode === 'futures' ? `K-Perp ${t.leverage}x` : 'ohne Hebel'];
    return `<section class="card" data-trade="${t.id}"><h2>${coin.name} · ${day(t.date)} · ${tags.join(' · ')}<span class="spacer"></span>${
      res ? `<strong class="${cls(res.r)}">${inR(res.r)}</strong>` : `<span class="badge">${t.kind === 'echt' ? 'offen' : t.watch?.filled ? 'läuft' : 'wartet'}</span>`}</h2>
      <div class="levels"><div><small>Einstieg</small>${money(t.entry, coin.digits)}</div><div><small>Stop</small>${money(t.stop, coin.digits)}</div><div><small>Ziel</small>${money(t.target!, coin.digits)}</div></div>
      ${res ? `<p>${inR(res.r)} (${sign(res.eur)}${money(Math.abs(res.eur))}), Ausstieg ${money(t.exit!.price)} am ${day(t.exit!.date)}</p>
        ${t.exit!.auto ? `<small>${foundText(t)}</small>` : ''}
        ${t.exit!.rulesKept === null && !t.ruleBreak ? (editing ? '' : '<div class="field"><span>Alle Regeln eingehalten?</span><div class="switch"><button type="button" data-answer="1">Ja</button><button type="button" data-answer="0">Nein</button></div></div>')
          : `<p class="${keptRules(t) ? 'up' : 'down'}">${keptRules(t) ? '✓ Regeln eingehalten' : '✕ Regel gebrochen'}</p>`}${t.exit!.feeling ? `<p>Gefühl: ${esc(t.exit!.feeling)}</p>` : ''}`
        : t.ruleBreak ? `<p class="down">✕ ${t.manual ? 'Zählt als Regelbruch' : 'War beim Eintragen gesperrt'}</p>` : ''}
      ${!res && !editing ? `<div data-live>${liveHtml(t)}</div>${t.kind === 'echt' || t.watch?.filled ? '' : `<button type="button" class="button main" data-act="start" ${offerOf(t)?.trade ? '' : 'disabled'}>Jetzt selbst starten</button>`}` : ''}
      ${t.manual ? `<small>Selbst gestartet: ${when(t.manual.at, Date.now())}. Geplant war der Einstieg bei ${money(t.manual.planned, coin.digits)}.</small>` : ''}
      ${t.reason ? `<p>Grund: ${esc(t.reason)}</p>` : ''}
      ${editing ? form(t, draft!) : `<div class="actions"><button type="button" data-act="edit">${res ? 'Bearbeiten' : t.kind === 'uebung' ? 'Selbst beenden' : 'Abschließen'}</button><button type="button" data-act="delete">Löschen</button></div>`}</section>`;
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
  const check = () => void watchTrades(() => draft?.id ?? null, (changed) => { waiting ||= changed; repaint(); });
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
    void watchRetests((changed) => { waiting ||= changed; repaint(); });
    check();
  }

  function render(showKind?: Kind): void {
    waiting = false;
    drawn.clear();
    keepOpen(root);
    if (showKind) { kind = showKind; draft = null; message = ''; }
    const now = Date.now();
    const mine = journal.trades.filter((t) => t.kind === kind);
    const own = mine.filter((t) => !t.trend), four = stats(mine.filter((t) => t.trend)); // Trendfolge zählt getrennt
    const all = stats(own), kept = stats(own.filter(keptRules)), goal = monthGoal(own, journal.goal, berlinDay(now));
    const newest = (a: Trade, b: Trade) => (b.exit?.date ?? b.date).localeCompare(a.exit?.date ?? a.date) || b.createdAt - a.createdAt;
    const asks = (t: Trade) => !t.exit || (t.exit.rulesKept === null && !t.ruleBreak); // offen oder Regelfrage fehlt: steht oben
    const open = mine.filter(asks).sort(newest), done = mine.filter((t) => !asks(t)).sort(newest);
    const width = Math.max(0, Math.min(100, (goal.sum / journal.goal) * 100));
    root.innerHTML = `
      <div class="switch kind" role="group" aria-label="Art der Trades"><button type="button" data-kind="uebung" ${pressed(kind === 'uebung')}>Übung</button><button type="button" data-kind="echt" ${pressed(kind === 'echt')}>Echt</button></div>
      ${journal.problem ? `<section class="card warn"><b>⚠ ${esc(journal.problem)}</b></section>` : ''}
      ${message ? `<section class="card" role="status"><p>${esc(message)}</p></section>` : ''}
      ${open.map(tradeCard).join('')}
      <section class="card"><h2>Ziel für diesen Monat</h2><div class="big ${cls(goal.sum)}">${inR(goal.sum)} <span>von +${dec(journal.goal, 1, 0)}R</span></div>
        <progress max="100" value="${width}"></progress>
        <p>${goal.reached ? '✓ Ziel erreicht, ohne Regelbruch.' : goal.breaks ? `${goal.breaks === 1 ? '1 Regelbruch' : `${goal.breaks} Regelbrüche`} in diesem Monat. Das Ziel gilt nur ohne Regelbruch.` : 'Bisher kein Regelbruch in diesem Monat.'}</p>
        <label class="field"><span>Mein Ziel im Monat</span><div class="input"><input id="goal" inputmode="decimal" autocomplete="off" value="${dec(journal.goal, 1, 0)}"><i>R</i></div></label></section>
      ${kind === 'uebung' ? `<section class="card"><h2>Trendfolge (Übung)</h2>
        ${stat('Abgeschlossene Trades', String(four.count), `${four.wins} Gewinner`)}
        ${stat('Trefferquote', four.count ? `${dec(four.hitRate! * 100, 0)} %` : DASH, 'So viele waren im Plus')}
        ${stat('Gesamt', four.count ? inR(four.sum) : DASH, 'Nach Gebühren und Funding', cls(four.sum))}
        ${stat('Pro Trade', four.count ? inR(four.expectancy!) : DASH, 'Im Schnitt', cls(four.expectancy ?? 0))}
        <p class="fine">Zählt nicht zum Monatsziel und nicht zur Statistik unten. Übung. Backtest kein Beweis.</p></section>${retestsHtml(now)}` : ''}
      <section class="card"><h2>Statistik (${kind === 'uebung' ? 'Übung' : 'Echt'})</h2>${all.count ? `
        ${stat('Abgeschlossene Trades', String(all.count), `${all.wins} Gewinner`)}
        ${stat('Trefferquote', `${dec(all.hitRate! * 100, 0)} %`, 'So viele deiner Trades waren im Plus')}
        ${stat('Summe', inR(all.sum), 'Alle Ergebnisse zusammen, nach Gebühren', cls(all.sum))}
        ${stat('Erwartung pro Trade', inR(all.expectancy!), 'So viel bringt dir ein Trade im Schnitt', cls(all.expectancy!))}
        ${stat('Längste Verlustserie', String(all.losingStreak), 'So viele Verluste gab es höchstens hintereinander')}
        ${stat('Nur mit Regeln', kept.count ? inR(kept.sum) : DASH, `${kept.count} Trades, bei denen du alle Regeln eingehalten hast`, cls(kept.sum))}
        ${all.count < 30 ? '<p class="fine">Unter 30 Trades sagen diese Zahlen noch wenig aus. Glück und Pech spielen da eine große Rolle.</p>' : ''}`
        : `<div class="big">${DASH}</div><p>Noch keine abgeschlossenen Trades. Prüf einen Trade im Rechner und tippe dort auf „Ins Journal übernehmen“.</p><a class="button ghost" href="#rechner">Zum Rechner</a>`}
        <details><summary>Was heißt „R“?</summary><p>1R ist der Betrag, den du am Stop verlierst, mit Gebühren. Stop erreicht heißt −1R. Gewinnst du doppelt so viel, sind das +2R. So kannst du Trades vergleichen, egal wie groß dein Konto ist.</p></details></section>
      ${done.length ? `<h3>Abgeschlossen</h3>${done.map(tradeCard).join('')}` : ''}
      <section class="card"><h2>Sicherung</h2><p>Dein Journal liegt nur auf diesem Gerät. Löschst du die App, ist es ohne Sicherung weg. In der Datei stehen Übung und Echt zusammen.</p>
        <p><b>Letzte Sicherung: ${journal.lastBackup ? age(journal.lastBackup, now) : 'noch nie'}</b></p>
        <button type="button" class="button ghost" data-act="export" ${journal.trades.length || journal.tests.length ? '' : 'disabled'}>Als Datei sichern</button>
        <label class="button ghost filebutton">Sicherung laden<input type="file" id="import" accept=".json,application/json"></label>
        <small>Beim Laden kommen Trades dazu. Gelöscht wird nichts.</small></section>`;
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
    if (answer && t.exit) journal.put({ ...t, updatedAt: Date.now(), exit: { ...t.exit, rulesKept: answer === '1' } });
    else if (act === 'start') {
      const s = offerOf(t)?.trade;
      if (!s) return repaint(); // Kurs gerade nicht sicher bekannt oder schon gelaufen
      if (journal.put(s)) { checkSoon(t.id); followJournal(); message = 'Gestartet. Ab jetzt läuft die Bilanz.'; }
    } else if (act === 'edit') {
      const x = t.exit, look = lookAt(t.id), l = live.get(priceKey(t));
      const current = !x && t.watch?.filled && look.state === 'ok' && Date.now() - look.time! < 120_000 ? (isFresh(l, Date.now()) ? l.price : look.price) : null;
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
        ...t, updatedAt: Date.now(),
        exit: { price, order: orderOf(draft), date: draft.date, at: t.exit?.at ?? Date.now(), rulesKept: !t.ruleBreak && draft.rulesKept === true, feeling: draft.feeling.trim(), ...(same ? { auto: x.auto } : {}) },
      });
      if (ok) draft = null;
    }
    render();
  });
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
  return { show: render, toTests, watch, changed };
}
