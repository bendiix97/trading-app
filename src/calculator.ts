import { checkReason, computeTrade, effectiveFees, parseNumber, targetForRule, type Fees, type TradeInput, type Mode, type Side, type TradeResult } from './calc';
import { age, clock, DASH, dec, esc, moneyIn, usd } from './format';
import { COINS, pairOf, type Coin, type CoinInfo, type Currency } from './coins';
import { berlinDay, journalLocks, trendLock, type Kind, type Trade } from './journal';
import { journal } from './journalStore';
import { newsWarning } from './news';
import { calculatorCoin, currency, get, needTrend, perpQuote, quote, readLocal, refresh, writeLocal } from './store';
import { DAY, isTrendCoin, standing, type TrendCoin } from './trend';

const KEY = 'rechner-v2';
const KRAKEN_FEES: Record<string, string> = { feeMaker: '0,40', feeTaker: '0,80' }; // laut Kraken, unterste Stufe, Stand 26.12.2026
const PERP_FEES: Record<string, string> = { feeMaker: '0,02', feeTaker: '0,05' }; // Kraken Pro, unterste Stufe (Krakens Schnittstelle „feeschedules“, Stand 26.12.2026)
const PERP_APP_FEE = '0,25'; // einfache Kraken-App, gleiche Quelle
const defaultsOf = (m: Mode) => (m === 'futures' ? PERP_FEES : KRAKEN_FEES);
const feeKey = (m: Mode, id: string) => (m === 'futures' ? `${id}Perp` : id); // K-Perps haben eigene gespeicherte Sätze
const modeOf = (s: Record<string, string>): Mode => (s.mode === 'margin' || s.mode === 'futures' ? s.mode : 'spot');
// Der Margin-Zuschlag ist je Coin verschieden, deshalb hat jeder Coin seinen eigenen gespeicherten Satz.
const OPEN_KEY: Record<Coin, string> = { btc: 'feeOpen', eth: 'feeOpenEth', sol: 'feeOpenSol' };
const ACCOUNT_KEY: Record<Currency, string> = { eur: 'account', usd: 'accountUsd' }; // 1.000 € sind nicht 1.000 $
const openDefault = (c: Coin) => dec(COINS[c].openFee, 2);
/** Art zu handeln und Gebühren für Long und Short im Chart, wie im Rechner gespeichert. K-Perps gibt es nur in Dollar, Short nie ohne Hebel. futures: Die Kerzen kommen von Kraken Futures. */
export function chartTrade(coin: Coin, cur: Currency, side: Side, futures: boolean): { mode: Mode; fees: Fees } {
  const s = readLocal<Record<string, string>>(KEY, {}), own = futures ? 'futures' : modeOf(s), base = own === 'futures' && cur === 'eur' ? 'spot' : own, mode = base === 'spot' && side === 'short' ? 'margin' : base;
  const n = (id: string) => parseNumber(s[feeKey(mode, id)] || defaultsOf(mode)[id]!);
  const fees: Fees = { entry: n(s.entryOrder === 'limit' ? 'feeMaker' : 'feeTaker'), stop: n('feeTaker'), target: n('feeMaker'), open: parseNumber(s[OPEN_KEY[coin]] || openDefault(coin)) };
  return { mode, fees: effectiveFees({ fees, mode } as TradeInput) };
}
/** Kontostand, Risiko und Krakens Mindestmenge für eine Übung aus dem Chart */
export function savedAccount(coin: Coin, cur: Currency, mode: Mode): { account: number | null; riskPct: number | null; minVolume: number | null } {
  const s = readLocal<Record<string, string>>(KEY, {}), limits = get('limits');
  return { account: parseNumber(s[ACCOUNT_KEY[cur]] ?? ''), riskPct: parseNumber(s.riskPct || '1'), minVolume: mode === 'futures' ? 10 ** -COINS[coin].perpLot : limits.status === 'fresh' ? limits.data![coin][cur].minVolume : null };
}
const FEES = ['feeMaker', 'feeTaker'] as const; // nur auf dem Gerät
/** Was der Rechner nicht selbst prüfen kann. 1 % Risiko und 1:2 nach Gebühren sperrt er von allein. */
const CHECKS = [
  'Kein großer Termin in den nächsten 2 Stunden oder in der letzten Stunde.',
  'Ich habe keinen anderen Trade offen.',
  'Ich habe heute weniger als 2 Verluste.',
];
const LEVERAGES = [0, 2, 3, 4, 5]; // 0 = automatisch
const field = (id: string, label: string, unit: string, help = '') =>
  `<label class="field"><span>${label}</span><div class="input"><input id="${id}" inputmode="decimal" autocomplete="off" enterkeyhint="done" aria-describedby="${id}-echo"><i>${unit}</i></div><em id="${id}-echo"></em>${help ? `<small>${help}</small>` : ''}</label>`;

export interface Idea { coin: Coin; side: Side; entry: number; stop: number; target: number }
export function mountCalculator(root: HTMLElement, onSaved: (kind: Kind) => void): { update: () => void; setCoin: (c: Coin) => void; take: (t: Idea) => void; trend: (c: TrendCoin) => void; setAccount: (c: Currency, text: string) => void } {
  root.innerHTML = `
  <div class="switch" role="group" aria-label="Art der Prüfung"><button type="button" id="plan-trend">Trendfolge (Übung)</button><button type="button" id="plan-own">Eigener Trade</button></div>
  <div class="switch three coins" role="group" aria-label="Coin wählen">${Object.entries(COINS).map(([id, c]) => `<button type="button" id="coin-${id}">${c.name}</button>`).join('')}</div>
  <div class="cols"><div>
  <section class="card" data-own><details id="checklist" open><summary><span>1. Checkliste<small id="check-count"></small></span></summary><div class="checks">${CHECKS.map((c, i) => `<label class="check"><input type="checkbox" id="check${i}"><span>${c}</span></label>`).join('')}</div></details>
    <label class="field"><span>Warum dieser Trade?</span><textarea id="reason" rows="2" maxlength="300" placeholder="Was siehst du im Chart?"></textarea><em id="reason-echo"></em></label></section>
  <section class="card"><h2 id="pair"></h2>
    <div id="trend-entry" hidden></div>
    <div class="switch three" data-own role="group" aria-label="Art zu handeln"><button type="button" id="spot">Ohne Hebel</button><button type="button" id="margin">Mit Margin</button><button type="button" id="futures">K-Perps</button></div>
    <div class="switch" id="sides" role="group" aria-label="Richtung"><button type="button" id="long">Long ↗</button><button type="button" id="short">Short ↘</button></div>
    <div class="field" id="lev"><span>Hebel</span><div class="switch five" role="group" aria-label="Hebel wählen">${LEVERAGES.map((l) => `<button type="button" id="lev${l}">${l ? `${l}x` : 'Auto'}</button>`).join('')}</div>
    <small>Auto nimmt den kleinsten passenden Hebel. Ein höherer Hebel ändert nicht deine Positionsgröße, er bindet nur weniger von deinem Konto.</small></div>
    <div class="grid">${field('account', 'Kontostand', '€')}${field('riskPct', 'Risiko (höchstens 1)', '%')}</div>
    <div data-own>${field('entry', 'Einstieg', '€')}<button type="button" class="button ghost" id="take"></button>
    <div class="grid">${field('stop', 'Stop', '€')}${field('target', 'Ziel', '€')}</div>
    <p id="need" class="need" hidden></p>
    <div class="field"><span>Wie steigst du ein?</span><div class="switch" role="group" aria-label="Art der Order"><button type="button" id="limit">Limit-Order</button><button type="button" id="market">Sofort kaufen</button></div>
    <small>Limit: Du legst den Kurs fest und wartest. Das kostet weniger Gebühr, wenn die Order nicht sofort ausgeführt wird.</small></div></div></section>
  <section class="card">
    <details id="fees"><summary><span>Kraken-Gebühren<small id="fee-line"></small></span></summary>
      <p id="fee-help"></p>
      <button type="button" class="button ghost" id="kraken-fees"></button><button type="button" class="button ghost" id="app-fees">Normale Kraken-App: ${PERP_APP_FEE} %</button>
      ${field('feeMaker', 'Limit-Order (bei Kraken „Maker“)', '%')}${field('feeTaker', 'Sofort-Order (bei Kraken „Taker“)', '%')}${field('feeOpen', 'Zuschlag für Margin', '%', 'Fällt einmal beim Eröffnen an. Ohne Hebel: 0.')}
      <small>Der Stop ist eine Sofort-Order, das Ziel eine Limit-Order.</small></details></section>
  </div><div>
  <div id="verdict" aria-live="polite"></div><div id="result"></div>
  <section class="card"><h2><span data-own>4. </span>Ins Journal</h2><div class="switch" data-own role="group" aria-label="Art des Trades"><button type="button" id="uebung">Übung</button><button type="button" id="echt">Echt</button></div>
    <button type="button" class="button main" id="to-journal"></button><p id="journal-note"></p></section>
  <button type="button" class="button ghost" id="reset" data-own>Neuer Trade (Eingaben leeren)</button></div></div>`;

  const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const saved = readLocal<Record<string, string>>(KEY, {});
  let side: Side = 'long';
  let trendMode = false; // unten eingeschaltet: Der Rechner startet immer mit der Trendfolge
  let own: Mode = modeOf(saved), mode = own; // own: Art zu handeln beim eigenen Trade. Die Trendfolge rechnet immer mit K-Perps und ändert sie nicht
  let ownCoin: Coin | null = null; // gemerkt, wenn es den Coin in der Trendfolge nicht gibt
  let kind: Kind = saved.kind === 'echt' ? 'echt' : 'uebung';
  let pending: Omit<Trade, 'id' | 'createdAt' | 'updatedAt'> | null = null;
  let coin: Coin = Object.hasOwn(COINS, saved.coin ?? '') ? (saved.coin as Coin) : 'btc';
  const openFees = Object.fromEntries(Object.entries(OPEN_KEY).map(([c, k]) => [c, saved[k] || openDefault(c as Coin)])) as Record<Coin, string>;
  $('feeOpen').value = openFees[coin];
  let cur = currency.value, entryCur = cur; // entryCur: Währung der eingetragenen Kurse. Die Trendfolge rechnet immer in Dollar
  const accounts: Record<Currency, string> = { eur: saved.account ?? '', usd: saved.accountUsd ?? '' };
  $('account').value = accounts[cur];
  let leverage = 0; // wird bewusst nicht gespeichert: jeder Trade startet mit „Auto“
  $('riskPct').value = saved.riskPct || '1';
  const ownFees: Record<string, string> = {}; // beide Gebührensätze: Spot/Margin und K-Perps
  for (const m of ['spot', 'futures'] as const) for (const id of FEES) ownFees[feeKey(m, id)] = saved[feeKey(m, id)] || defaultsOf(m)[id]!;
  const showFees = () => { for (const id of FEES) $(id).value = ownFees[feeKey(mode, id)]!; };
  showFees();
  let entryOrder = saved.entryOrder === 'limit' ? 'limit' : 'market'; // ohne Wahl gilt die teurere Order

  /** Kurs zum Übernehmen: bei K-Perps deren eigener, sonst der vom Handelspaar. */
  const current = (now: number): { price: number | null; time: number | null; fresh: boolean } => {
    if (mode === 'futures') { const q = perpQuote(coin, now); return { price: q.price, time: q.view.time, fresh: q.fresh }; }
    const { view, price } = quote(coin, now);
    return { price, time: view.time, fresh: view.status === 'fresh' && price !== null };
  };
  const PRICES = ['account', 'entry', 'stop', 'target'];
  function read(id: string): number | null {
    const text = $(id).value;
    const n = parseNumber(text);
    const echo = $<HTMLElement>(`${id}-echo`);
    echo.className = text.trim() && n === null ? 'bad' : '';
    // Nur bei Punkt oder Komma zeigen, wie die Zahl verstanden wurde.
    echo.textContent = !text.trim() || (n !== null && !/[.,]/.test(text)) ? '' : n === null ? 'Diese Zahl verstehe ich nicht. Beispiel: 45.821,50' : `= ${dec(n, 4, 0)} ${!PRICES.includes(id) ? '%' : cur === 'usd' ? '$' : '€'}`;
    return n;
  }
  const clearChecks = () => {
    CHECKS.forEach((_, i) => { $(`check${i}`).checked = false; });
    $<HTMLDetailsElement>('checklist').open = true;
  };

  function update(): void {
    const want = trendMode ? 'usd' : currency.value;
    if (cur !== want) {
      accounts[cur] = $('account').value;
      cur = want;
      $('account').value = accounts[cur];
    }
    if (!trendMode && entryCur !== cur) { entryCur = cur; empty(); } // Kurse in der anderen Währung wären falsch
    if (!root.hidden) document.getElementById('currency')!.hidden = trendMode;
    const now = Date.now(), money = moneyIn(cur);
    for (const id of PRICES) $(id).nextElementSibling!.textContent = cur === 'usd' ? '$' : '€';
    const spot = mode === 'spot', perp = mode === 'futures', info = COINS[coin], tick = perp ? info.perpDigits : info.tick;
    for (const c of Object.keys(COINS)) $(`coin-${c}`).setAttribute('aria-pressed', String(c === coin));
    $<HTMLElement>('pair').textContent = `${trendMode ? '' : '2. '}Dein Trade (${perp ? `${info.symbol} K-Perp` : pairOf(coin, cur).label})`;
    $('spot').setAttribute('aria-pressed', String(spot));
    $('margin').setAttribute('aria-pressed', String(mode === 'margin'));
    $('futures').setAttribute('aria-pressed', String(perp));
    $('sides').hidden = spot || trendMode;
    $('lev').hidden = spot;
    for (const l of LEVERAGES) $(`lev${l}`).setAttribute('aria-pressed', String(l === leverage));
    $('feeOpen').closest<HTMLElement>('.field')!.hidden = mode !== 'margin';
    $('app-fees').hidden = !perp;
    $<HTMLElement>('kraken-fees').textContent = perp ? 'Kraken Pro: 0,02 % und 0,05 %' : 'Auf Krakens Angaben zurücksetzen';
    $<HTMLElement>('fee-help').textContent = perp ? 'Voreingestellt sind die Sätze von Kraken Pro, unterste Stufe (Stand: 26.12.2026). Zahlst du andere, trag sie hier ein. In der normalen Kraken-App kostet der Ausstieg mindestens 1 $, das ist nicht eingerechnet.'
      : 'Voreingestellt sind Krakens Sätze für die unterste Stufe (Stand: 26.12.2026). Zahlst du andere, trag sie hier ein.';
    $('long').setAttribute('aria-pressed', String(side === 'long'));
    $('short').setAttribute('aria-pressed', String(side === 'short'));
    root.querySelectorAll<HTMLElement>('[data-own]').forEach((e) => { e.hidden = trendMode; });
    root.querySelector('.coins')!.classList.toggle('three', !trendMode);
    $('coin-sol').hidden = trendMode;
    $('trend-entry').hidden = !trendMode;
    $('plan-own').setAttribute('aria-pressed', String(!trendMode));
    $('plan-trend').setAttribute('aria-pressed', String(trendMode));
    const wrongCurrency = perp && cur === 'eur'; // K-Perps rechnet Kraken nur in Dollar
    const { time, price, fresh } = current(now);
    const take = $<HTMLButtonElement>('take');
    take.disabled = !fresh || wrongCurrency;
    take.textContent = fresh && !wrongCurrency ? `${perp ? 'K-Perp-Kurs' : 'Kraken-Kurs'} übernehmen: ${money(price!, perp ? tick : undefined)} (${age(time!, now)})` : `Kein aktueller ${perp ? 'K-Perp-Kurs' : 'Kraken-Kurs'} verfügbar`;

    const pairs = get('limits', now);
    const limits = pairs.status === 'fresh' ? pairs.data![coin][cur] : null;
    const maker = read('feeMaker'), taker = read('feeTaker'), open = read('feeOpen');
    $('limit').setAttribute('aria-pressed', String(entryOrder === 'limit'));
    $('market').setAttribute('aria-pressed', String(entryOrder === 'market'));
    $<HTMLElement>('market').textContent = side === 'long' ? 'Sofort kaufen' : 'Sofort verkaufen';
    const isDefault = Object.entries(defaultsOf(mode)).every(([id, v]) => parseNumber($(id).value) === parseNumber(v)) && (mode !== 'margin' || open === info.openFee);
    $<HTMLElement>('fee-line').textContent = maker === null || taker === null || (mode === 'margin' && open === null)
      ? 'Unvollständig, bitte prüfen' : `${isDefault ? 'Pauschal laut Kraken: ' : 'Eigene Sätze: '}Limit ${dec(maker, 4, 0)} % · Sofort ${dec(taker, 4, 0)} %${mode !== 'margin' ? '' : ` · Margin ${dec(open!, 4, 0)} %`}`;
    if (trendMode) { updateTrend(now, taker, maker); return; }
    const input: TradeInput = {
      account: read('account'), riskPct: read('riskPct'), side, mode, leverage: leverage || null, entry: read('entry'), stop: read('stop'), target: read('target'),
      fees: { entry: entryOrder === 'limit' ? maker : taker, stop: taker, target: maker, open },
      minVolume: perp ? 10 ** -info.perpLot : limits?.minVolume ?? null, tick, ...(perp ? { lot: info.perpLot } : {}),
    };
    const trade = wrongCurrency ? { errors: ['K-Perps gibt es nur in $. Stell oben auf $ um.'], warnings: [], result: null } : computeTrade(input);
    const need = wrongCurrency ? null : targetForRule(input);
    $('need').hidden = need === null;
    if (need !== null) {
      $<HTMLElement>('need').innerHTML = `Für 1 : 2 nach Gebühren muss dein Ziel ${side === 'long' ? 'mindestens bei' : 'höchstens bei'} <b>${money(need, tick)}</b> liegen (${dec(Math.abs(need / input.entry! - 1) * 100, 1)} % entfernt). Nimm es nur, wenn im Chart kein ${side === 'long' ? 'Hoch' : 'Tief'} im Weg ist.`;
    }
    const problems = [...trade.errors];
    if (mode === 'margin' && limits && limits.marginStop !== 40) problems.push(`Kraken meldet eine geänderte Liquidationsgrenze (${limits.marginStop} statt 40 %). Der Rechner muss erst angepasst werden.`);
    const missing = CHECKS.filter((_, i) => !$(`check${i}`).checked).length;
    $<HTMLElement>('check-count').textContent = missing ? `${CHECKS.length - missing} von ${CHECKS.length} erledigt` : '✓ Alles erledigt';
    if (missing) problems.push(`In der Checkliste ${missing === 1 ? 'fehlt noch 1 Haken' : `fehlen noch ${missing} Haken`}.`);
    const reasonText = $('reason').value;
    const reason = checkReason(reasonText);
    if (!reason.ok) problems.push(reasonText.trim() ? reason.message : 'Der Grund für den Trade fehlt.');
    const re = $<HTMLElement>('reason-echo');
    re.textContent = reasonText.trim() ? reason.message : '';
    re.className = reasonText.trim() && !reason.ok ? 'bad' : '';

    problems.push(...journalLocks([...journal.trades], kind, berlinDay(now)));
    const notes = [...trade.warnings];
    if (!limits && !perp) notes.push('Krakens aktuelle Vorgaben (z. B. Mindestmenge) konnten gerade nicht geprüft werden.');
    const news = newsWarning(now);
    if (news) notes.unshift(news);
    const ok = problems.length === 0;
    $<HTMLElement>('verdict').innerHTML = `<section class="card verdict ${ok ? 'ok' : 'locked'}"><h2>${ok ? '✓ Trade erlaubt' : '✕ Noch gesperrt'}</h2>
      ${ok ? `<p>${trade.result && trade.result.leverage > trade.result.recommended ? 'Die festen Regeln sind erfüllt, nur dein Hebel ist höher als empfohlen.' : 'Alle Regeln sind erfüllt.'} Das ist keine Empfehlung, die Entscheidung liegt bei dir.</p>` : `<ul>${problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`}</section>
      ${notes.map((n) => `<section class="card warn"><b>⚠ ${esc(n)}</b></section>`).join('')}`;
    $('uebung').setAttribute('aria-pressed', String(kind === 'uebung'));
    $('echt').setAttribute('aria-pressed', String(kind === 'echt'));
    const r = trade.result, f = effectiveFees(input);
    pending = !r ? null : {
      coin, currency: cur, kind, mode, side, date: berlinDay(now), entry: input.entry!, stop: input.stop!, target: input.target!, volume: r.volume, leverage: r.leverage,
      fees: { entry: f.entry!, stop: f.stop!, target: f.target!, open: f.open! }, reason: reasonText.trim(), ruleBreak: !ok, exit: null,
    };
    $<HTMLButtonElement>('to-journal').disabled = !pending;
    $<HTMLElement>('to-journal').textContent = !pending ? 'Erst den Trade ausfüllen' : ok ? 'Ins Journal übernehmen' : 'Trotz Sperre eintragen';
    $<HTMLElement>('to-journal').classList.toggle('danger', !!pending && !ok);
    $<HTMLElement>('journal-note').textContent = pending && !ok ? 'Der Trade zählt dann dauerhaft als Regelbruch.' : kind === 'uebung' ? 'Ohne Geld. Die App prüft danach mit Kraken-Kursen, ob Stop oder Ziel zuerst kommt.' : 'Die App handelt nicht. Sie schreibt den Trade nur auf.';
    $<HTMLElement>('result').innerHTML = resultCard(trade.result, side, mode, info, cur, trade.result && perp ? fundingRow(coin, side, trade.result.position, now) : '');
  }

  /** Modus Trendfolge: Richtung, Einstieg und Stop kommen von der Strategie, eingetragen werden nur Konto, Risiko und Hebel. */
  function updateTrend(now: number, taker: number | null, maker: number | null): void {
    const c = coin as TrendCoin, info = COINS[c], view = get('trend', now), p = view.data ? standing(view.data, c, now).fresh : null;
    const money = (n: number) => usd(n, info.perpDigits), lock = p && trendLock([...journal.trades], c, p.t);
    $('need').hidden = true;
    $<HTMLElement>('trend-entry').innerHTML = p ? `${row('Richtung', p.side === 'long' ? 'Long ↗' : 'Short ↘', `Bedingungen ${p.side === 'long' ? 'Long' : 'Short'} 2/2`)}
      ${row('Einstieg', money(p.entry), `Tagesschluss ${clock((p.t + DAY) * 1000, now)}`)}${row('Stop', money(p.stop), '2 × ATR(20) vom Schlusskurs')}
      <p class="fine">Kraken Perps (${info.future}), abgerufen ${clock(view.time!, now)}. Übung. Backtest kein Beweis.</p>`
      : `<p>${view.data ? `${DASH} Kein Einstieg der Strategie zum letzten Tagesschluss.` : view.loading ? 'Wird geladen …' : `${DASH} Die Tageskerzen sind gerade nicht erreichbar.`}</p>`;
    const input: TradeInput = {
      account: read('account'), riskPct: read('riskPct'), side: p?.side ?? 'long', mode: 'futures', leverage: leverage || null, entry: p?.entry ?? null, stop: p?.stop ?? null, target: null, noTarget: true,
      fees: { entry: taker, stop: taker, target: maker, open: 0 }, minVolume: 10 ** -info.perpLot, lot: info.perpLot,
    };
    const trade = p ? computeTrade(input) : null;
    const problems = [...(trade?.errors ?? []), ...(lock ? [lock] : [])], ok = !!trade && !problems.length, r = trade?.result ?? null;
    $<HTMLElement>('verdict').innerHTML = !trade ? '' : `<section class="card verdict ${ok ? 'ok' : 'locked'}"><h2>${ok ? '✓ Als Übung möglich' : '✕ Noch gesperrt'}</h2>
      ${ok ? '<p>Das ist keine Empfehlung.</p>' : `<ul>${problems.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`}</section>${trade.warnings.map((n) => `<section class="card warn"><b>⚠ ${esc(n)}</b></section>`).join('')}`;
    pending = !ok || !r || !p ? null : {
      coin: c, currency: 'usd', kind: 'uebung', mode: 'futures', side: p.side, date: berlinDay((p.t + DAY) * 1000), entry: p.entry, stop: p.stop, target: null, volume: r.volume, leverage: r.leverage,
      fees: { entry: taker!, stop: taker!, target: maker!, open: 0 }, reason: '', ruleBreak: false, exit: null, trend: { t: p.t },
    };
    $<HTMLButtonElement>('to-journal').disabled = !pending;
    $<HTMLElement>('to-journal').textContent = pending ? 'Als Übung ins Journal' : p ? 'Noch nicht möglich' : 'Heute kein Einstieg';
    $<HTMLElement>('to-journal').classList.remove('danger');
    $<HTMLElement>('journal-note').textContent = 'Ohne Geld. Die App prüft jeden Tagesschluss auf Stop und 10-Tage-Ausstieg und trägt das Ergebnis ein.';
    $<HTMLElement>('result').innerHTML = p ? resultCard(r, p.side, 'futures', info, 'usd', r ? fundingRow(c, p.side, r.position, now) : '', true) : '';
  }

  const save = () => {
    for (const id of FEES) ownFees[feeKey(mode, id)] = $(id).value;
    openFees[coin] = $('feeOpen').value;
    accounts[cur] = $('account').value;
    writeLocal(KEY, { [ACCOUNT_KEY.eur]: accounts.eur, [ACCOUNT_KEY.usd]: accounts.usd, riskPct: $('riskPct').value, ...ownFees, ...Object.fromEntries(Object.entries(OPEN_KEY).map(([c, k]) => [k, openFees[c as Coin]])), entryOrder, mode: own, kind, coin: ownCoin ?? coin });
    update();
  };
  root.addEventListener('input', save);
  $('checklist').addEventListener('change', () => { // fertig: Liste zuklappen, damit die Seite kurz bleibt
    if (CHECKS.every((_, i) => $(`check${i}`).checked)) $<HTMLDetailsElement>('checklist').open = false;
  });
  const useMode = (m: Mode) => {
    for (const id of FEES) ownFees[feeKey(mode, id)] = $(id).value;
    mode = m;
    showFees();
  };
  const setMode = (m: Mode) => {
    own = m;
    useMode(m);
    if (m === 'spot' && side === 'short') { side = 'long'; clearChecks(); }
    save();
    calculatorCoin(coin, m === 'futures');
    if (m === 'futures' && currency.value !== 'usd') currency.set('usd');
  };
  /** Anderer Coin: Kurse, Grund und Haken gehören zum alten Trade und werden geleert. */
  const setCoin = (c: Coin) => {
    if (c === coin) return;
    openFees[coin] = $('feeOpen').value;
    coin = c;
    $('feeOpen').value = openFees[c] || openDefault(c);
    empty();
    calculatorCoin(c, mode === 'futures');
    save();
  };
  for (const c of Object.keys(COINS) as Coin[]) $(`coin-${c}`).onclick = () => { ownCoin = null; setCoin(c); };
  const setPlan = (on: boolean) => {
    if (on === trendMode) return;
    trendMode = on;
    leverage = 0;
    useMode(on ? 'futures' : own);
    if (on && !isTrendCoin(coin)) { ownCoin = coin; setCoin('btc'); }
    if (!on && ownCoin) { const c = ownCoin; ownCoin = null; setCoin(c); }
    calculatorCoin(coin, mode === 'futures');
    update();
    void refresh();
  };
  $('plan-own').onclick = () => setPlan(false);
  $('plan-trend').onclick = () => setPlan(true);
  needTrend(() => trendMode && !root.hidden);
  $('spot').onclick = () => setMode('spot');
  $('margin').onclick = () => setMode('margin');
  $('futures').onclick = () => setMode('futures');
  for (const l of LEVERAGES) $(`lev${l}`).onclick = () => { leverage = l; update(); };
  $('limit').onclick = () => { entryOrder = 'limit'; save(); };
  $('market').onclick = () => { entryOrder = 'market'; save(); };
  $('app-fees').onclick = () => { for (const id of FEES) $(id).value = PERP_APP_FEE; $<HTMLDetailsElement>('fees').open = false; save(); };
  $('kraken-fees').onclick = () => {
    for (const [id, value] of Object.entries(defaultsOf(mode))) $(id).value = value;
    if (mode === 'margin') $('feeOpen').value = openDefault(coin);
    $<HTMLDetailsElement>('fees').open = false;
    save();
  };
  const setSide = (s: Side) => { if (s !== side) { side = s; clearChecks(); } update(); };
  $('long').onclick = () => setSide('long');
  $('short').onclick = () => setSide('short');
  $('take').onclick = () => {
    const { price, fresh } = current(Date.now());
    if (fresh) $('entry').value = dec(price!, mode === 'futures' ? COINS[coin].perpDigits : COINS[coin].tick);
    else void refresh();
    update();
  };
  $('uebung').onclick = () => { kind = 'uebung'; save(); };
  $('echt').onclick = () => { kind = 'echt'; save(); };
  $('to-journal').onclick = () => {
    update(); // Stand genau jetzt, nicht der von vor ein paar Sekunden
    if (!pending) return;
    const now = Date.now();
    if (!journal.put({ ...pending, id: crypto.randomUUID(), createdAt: now, updatedAt: now })) {
      $<HTMLElement>('journal-note').textContent = journal.problem;
      return;
    }
    const saved = pending.kind;
    clear();
    onSaved(saved);
  };
  function empty(): void {
    clearChecks();
    leverage = 0;
    for (const id of ['entry', 'stop', 'target', 'reason']) $(id).value = '';
  }
  const clear = () => {
    empty();
    update();
    scrollTo({ top: 0 });
  };
  $('reset').onclick = clear;
  setPlan(true);
  /** Übernimmt Kurse aus dem Chart. Short gibt es nur mit Margin. */
  const take = (t: Idea) => {
    setPlan(false);
    update(); // erst die Währung angleichen, sonst würde sie die neuen Kurse gleich wieder leeren
    setCoin(t.coin);
    empty();
    if (t.side === 'short' && mode === 'spot') setMode('margin');
    setSide(t.side);
    for (const id of ['entry', 'stop', 'target'] as const) $(id).value = dec(t[id], COINS[t.coin].tick);
    save();
  };
  const trend = (c: TrendCoin) => { setPlan(true); ownCoin = null; setCoin(c); };
  /** Kontostand aus dem Chart, damit er überall derselbe ist */
  const setAccount = (c: Currency, text: string) => { accounts[c] = text; if (cur === c) $('account').value = text; save(); };
  return { update, setCoin, take, trend, setAccount };
}

const row = (name: string, value: string, help: string) => `<div class="row"><div><b>${name}</b><small>${help}</small></div><strong>${value}</strong></div>`;
/** Was das Funding gerade am Tag kostet oder bringt. Positiv: Long zahlt an Short. */
function fundingRow(coin: Coin, side: Side, position: number, now: number): string {
  const { view } = perpQuote(coin, now);
  if (view.status !== 'fresh') return row('Funding am Tag', DASH, 'Gerade nicht abrufbar. Es ist hier nicht enthalten');
  const pay = (position * view.data!.funding * 24 * (side === 'long' ? 1 : -1)) / 100;
  const text = Math.abs(pay) < 0.005 ? 'unter 0,01 $' : `${pay > 0 ? '−' : '+'}${moneyIn('usd')(Math.abs(pay))}`;
  return row('Funding am Tag', text, `${pay > 0 ? 'Zahlst du' : 'Bekommst du'}, wenn der Satz so bleibt. Er ändert sich stündlich und ist hier nicht eingerechnet. Kraken Futures, ${age(view.time!, now)}`);
}
function resultCard(r: TradeResult | null, side: Side, mode: Mode, coin: CoinInfo, cur: Currency, funding: string, noTarget = false): string {
  const money = moneyIn(cur);
  if (!r) return `<section class="card"><h2>${noTarget ? '' : '3. '}Ergebnis</h2><div class="big">${DASH}</div><p>Sobald alle Zahlen stimmen, siehst du hier die Berechnung.</p></section>`;
  const spot = mode === 'spot', perp = mode === 'futures';
  const liq = r.leverage === 1 && !perp ? 'keine' : r.liquidation === null ? 'praktisch keine' : `ca. ${money(r.liquidation, coin.digits)}`;
  const leverageHelp = r.leverage !== r.recommended ? `Von dir gewählt. Empfohlen: ${r.recommended === 1 && !perp ? 'kein Hebel' : `${r.recommended}x`}`
    : r.leverage === 1 ? (perp ? 'Mehr brauchst du für diesen Trade nicht' : 'Kein Hebel nötig, ein normaler Kauf reicht')
    : side === 'short' && r.leverage === 2 ? 'Kleinster Hebel, den Kraken für Short anbietet' : 'Kleinster Hebel, bei dem höchstens das halbe Konto gebunden ist';
  return `<section class="card"><h2>${noTarget ? '' : '3. '}Ergebnis</h2>
  ${row(spot ? 'Du kaufst für' : 'Positionsgröße', money(r.position), `${dec(r.volume, perp ? coin.perpLot : 8)} ${coin.symbol}${r.capped ? '. Begrenzt auf dein halbes Konto' : ''}`)}
  ${row('Verlust am Stop', money(r.riskEur), `Davon ${money(r.feesAtStop)} Gebühren`)}
  ${noTarget ? '' : `${row(r.profitAtTarget >= 0 ? 'Gewinn am Ziel' : 'Ergebnis am Ziel', money(r.profitAtTarget), 'Gebühren sind schon abgezogen')}
  ${row('CRV nach Gebühren', r.netCrv > 0 ? `1 : ${dec(Math.floor(r.netCrv * 100 + 1e-4) / 100)}` : 'kein Gewinn', `Muss mindestens 1 : 2 sein. Laut Chart, ohne Gebühren: 1 : ${dec(r.crv)}`)}
  ${row('Nötige Trefferquote', r.hitRate === null ? 'nicht erreichbar' : `${dec(r.hitRate * 100, 0)} %`, 'So oft musst du gewinnen, um auf null zu kommen')}`}
  ${spot ? '' : `${row('Hebel', `${r.leverage}x`, leverageHelp)}
  ${row('Margin', money(r.margin), 'So viel von deinem Konto ist gebunden')}
  ${row('Liquidation (grob)', liq, perp ? 'Zwangsschließung bei isolierter Margin' : 'Bei diesem Kurs schließt Kraken die Position zwangsweise')}`}
  ${funding}
  <p class="fine">Bei schnellen Kursbewegungen kann der Stop schlechter ausgeführt werden, dann ist der Verlust höher.${spot ? '' : perp ? ' Die Liquidation gilt für Privatkunden in Europa (5 % Mindest-Margin, Kraken, Stand 26.12.2026) und nur mit isolierter Margin.' : ` Nicht enthalten ist die Margin-Gebühr, die alle 4 Stunden anfällt. Die Liquidation gilt nur, wenn dein Konto aus ${cur === 'usd' ? 'US-Dollar' : 'Euro'} besteht und kein anderer Trade offen ist. Formel: Kraken-Hilfe, Stand 26.12.2026. Kraken rechnet dabei mit dem ganzen Konto, nicht nur mit der Margin dieses Trades.`}</p></section>`;
}
