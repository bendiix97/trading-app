import { checkReason, computeTrade, effectiveFees, parseNumber, targetForRule, type Fees, type TradeInput, type Mode, type Side, type TradeResult } from './calc';
import { age, DASH, dec, esc, moneyIn } from './format';
import { COINS, pairOf, type Coin, type CoinInfo, type Currency } from './coins';
import { berlinDay, journalLocks, type Kind, type Trade } from './journal';
import { journal } from './journalStore';
import { newsWarning } from './news';
import { calculatorCoin, currency, get, quote, readLocal, refresh, writeLocal } from './store';

const KEY = 'rechner-v2';
const KRAKEN_FEES: Record<string, string> = { feeMaker: '0,40', feeTaker: '0,80' }; // laut Kraken, unterste Stufe, Stand 26.12.2026
// Der Margin-Zuschlag ist je Coin verschieden, deshalb hat jeder Coin seinen eigenen gespeicherten Satz.
const OPEN_KEY: Record<Coin, string> = { btc: 'feeOpen', eth: 'feeOpenEth', sol: 'feeOpenSol' };
const ACCOUNT_KEY: Record<Currency, string> = { eur: 'account', usd: 'accountUsd' }; // 1.000 € sind nicht 1.000 $
const openDefault = (c: Coin) => dec(COINS[c].openFee, 2);
/** Die im Rechner gespeicherten Gebühren und die Art zu handeln, damit die Signale genauso rechnen. */
export function savedSettings(coin: Coin): { fees: Fees; spot: boolean } {
  const s = readLocal<Record<string, string>>(KEY, {});
  const n = (id: string) => parseNumber(s[id] || KRAKEN_FEES[id]!);
  return { fees: { entry: n(s.entryOrder === 'limit' ? 'feeMaker' : 'feeTaker'), stop: n('feeTaker'), target: n('feeMaker'), open: parseNumber(s[OPEN_KEY[coin]] || openDefault(coin)) }, spot: s.mode !== 'margin' };
}
const SAVED = ['riskPct', 'feeMaker', 'feeTaker'] as const; // nur auf dem Gerät
const checksFor = (side: Side) => [
  'Die Marktphase im 4-Stunden-Chart ist klar (Trend oder Seitwärts).',
  'Die Bestätigungskerze im 1-Stunden-Chart ist geschlossen.',
  `Der Stop liegt hinter dem letzten ${side === 'long' ? 'Tief' : 'Hoch'}.`,
  `Das letzte ${side === 'long' ? 'Hoch' : 'Tief'} ist dem Ziel nicht im Weg.`,
  'News geprüft: kein großer Termin in den nächsten 2 Stunden oder in der letzten Stunde.',
  'Ich habe keinen anderen Trade offen.',
  'Ich habe heute weniger als 2 Verluste.',
  'Ich denke nicht „zu spät“.',
];
const CHECKS = checksFor('long');
const LEVERAGES = [0, 2, 3, 4, 5]; // 0 = automatisch
const field = (id: string, label: string, unit: string, help = '') =>
  `<label class="field"><span>${label}</span><div class="input"><input id="${id}" inputmode="decimal" autocomplete="off" enterkeyhint="done" aria-describedby="${id}-echo"><i>${unit}</i></div><em id="${id}-echo"></em>${help ? `<small>${help}</small>` : ''}</label>`;

export interface Idea { coin: Coin; side: Side; entry: number; stop: number; target: number }
export function mountCalculator(root: HTMLElement, onSaved: (kind: Kind) => void): { update: () => void; setCoin: (c: Coin) => void; take: (t: Idea) => void } {
  root.innerHTML = `
  <div class="switch three coins" role="group" aria-label="Coin wählen">${Object.entries(COINS).map(([id, c]) => `<button type="button" id="coin-${id}">${c.name}</button>`).join('')}</div>
  <section class="card"><details id="checklist" open><summary><span>1. Checkliste<small id="check-count"></small></span></summary><div class="checks">${CHECKS.map((c, i) => `<label class="check"><input type="checkbox" id="check${i}"><span id="check${i}-text">${c}</span></label>`).join('')}</div></details>
    <label class="field"><span>Warum dieser Trade?</span><textarea id="reason" rows="2" maxlength="300" placeholder="Was siehst du im Chart?"></textarea><em id="reason-echo"></em></label></section>
  <section class="card"><h2 id="pair"></h2>
    <div class="switch" role="group" aria-label="Hebel"><button type="button" id="spot">Ohne Hebel</button><button type="button" id="margin">Mit Margin</button></div>
    <div class="switch" id="sides" role="group" aria-label="Richtung"><button type="button" id="long">Long ↗</button><button type="button" id="short">Short ↘</button></div>
    <div class="field" id="lev"><span>Hebel</span><div class="switch five" role="group" aria-label="Hebel wählen">${LEVERAGES.map((l) => `<button type="button" id="lev${l}">${l ? `${l}x` : 'Auto'}</button>`).join('')}</div>
    <small>Auto nimmt den kleinsten passenden Hebel. Ein höherer Hebel ändert nicht deine Positionsgröße, er bindet nur weniger von deinem Konto.</small></div>
    <div class="grid">${field('account', 'Kontostand', '€')}${field('riskPct', 'Risiko (höchstens 1)', '%')}</div>
    ${field('entry', 'Einstieg', '€')}<button type="button" class="button ghost" id="take"></button>
    <div class="grid">${field('stop', 'Stop', '€')}${field('target', 'Ziel', '€')}</div>
    <p id="need" class="need" hidden></p>
    <div class="field"><span>Wie steigst du ein?</span><div class="switch" role="group" aria-label="Art der Order"><button type="button" id="limit">Limit-Order</button><button type="button" id="market">Sofort kaufen</button></div>
    <small>Limit: Du legst den Kurs fest und wartest. Das kostet weniger Gebühr, wenn die Order nicht sofort ausgeführt wird.</small></div></section>
  <section class="card">
    <details id="fees"><summary><span>Kraken-Gebühren<small id="fee-line"></small></span></summary>
      <p>Voreingestellt sind Krakens Sätze für die unterste Stufe (Stand: 26.12.2026). Zahlst du andere, trag sie hier ein.</p>
      <button type="button" class="button ghost" id="kraken-fees">Auf Krakens Angaben zurücksetzen</button>
      ${field('feeMaker', 'Limit-Order (bei Kraken „Maker“)', '%')}${field('feeTaker', 'Sofort-Order (bei Kraken „Taker“)', '%')}${field('feeOpen', 'Zuschlag für Margin', '%', 'Fällt einmal beim Eröffnen an. Ohne Hebel: 0.')}
      <small>Der Stop ist eine Sofort-Order, das Ziel eine Limit-Order.</small></details></section>
  <div id="verdict" aria-live="polite"></div><div id="result"></div>
  <section class="card"><h2>4. Ins Journal</h2><div class="switch" role="group" aria-label="Art des Trades"><button type="button" id="uebung">Übung</button><button type="button" id="echt">Echt</button></div>
    <button type="button" class="button main" id="to-journal"></button><p id="journal-note"></p></section>
  <button type="button" class="button ghost" id="reset">Neuer Trade (Eingaben leeren)</button>`;

  const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const saved = readLocal<Record<string, string>>(KEY, {});
  let side: Side = 'long';
  let mode: Mode = saved.mode === 'margin' ? 'margin' : 'spot';
  let kind: Kind = saved.kind === 'echt' ? 'echt' : 'uebung';
  let pending: Omit<Trade, 'id' | 'createdAt' | 'updatedAt'> | null = null;
  let coin: Coin = Object.hasOwn(COINS, saved.coin ?? '') ? (saved.coin as Coin) : 'btc';
  const openFees = Object.fromEntries(Object.entries(OPEN_KEY).map(([c, k]) => [c, saved[k] || openDefault(c as Coin)])) as Record<Coin, string>;
  $('feeOpen').value = openFees[coin];
  let cur = currency.value;
  const accounts: Record<Currency, string> = { eur: saved.account ?? '', usd: saved.accountUsd ?? '' };
  $('account').value = accounts[cur];
  let leverage = 0; // wird bewusst nicht gespeichert: jeder Trade startet mit „Auto“
  for (const id of SAVED) $(id).value = saved[id] || (id === 'riskPct' ? '1' : KRAKEN_FEES[id] ?? '');
  let entryOrder = saved.entryOrder === 'limit' ? 'limit' : 'market'; // ohne Wahl gilt die teurere Order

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
    if (cur !== currency.value) { // Kurse in der anderen Währung wären falsch
      accounts[cur] = $('account').value;
      cur = currency.value;
      $('account').value = accounts[cur];
      empty();
    }
    const now = Date.now(), money = moneyIn(cur);
    for (const id of PRICES) $(id).nextElementSibling!.textContent = cur === 'usd' ? '$' : '€';
    const spot = mode === 'spot', info = COINS[coin];
    for (const c of Object.keys(COINS)) $(`coin-${c}`).setAttribute('aria-pressed', String(c === coin));
    $<HTMLElement>('pair').textContent = `2. Dein Trade (${pairOf(coin, cur).label})`;
    $('spot').setAttribute('aria-pressed', String(spot));
    $('margin').setAttribute('aria-pressed', String(!spot));
    $('sides').hidden = spot;
    $('lev').hidden = spot;
    for (const l of LEVERAGES) $(`lev${l}`).setAttribute('aria-pressed', String(l === leverage));
    $('feeOpen').closest<HTMLElement>('.field')!.hidden = spot;
    checksFor(side).forEach((c, i) => { $<HTMLElement>(`check${i}-text`).textContent = c; });
    $('long').setAttribute('aria-pressed', String(side === 'long'));
    $('short').setAttribute('aria-pressed', String(side === 'short'));
    const { view: t, price } = quote(coin, now);
    const take = $<HTMLButtonElement>('take');
    take.disabled = t.status !== 'fresh' || price === null;
    take.textContent = t.status === 'fresh' && price !== null ? `Kraken-Kurs übernehmen: ${money(price)} (${age(t.time!, now)})` : 'Kein aktueller Kraken-Kurs verfügbar';

    const pairs = get('limits', now);
    const limits = pairs.status === 'fresh' ? pairs.data![coin][cur] : null;
    const maker = read('feeMaker'), taker = read('feeTaker'), open = read('feeOpen');
    $('limit').setAttribute('aria-pressed', String(entryOrder === 'limit'));
    $('market').setAttribute('aria-pressed', String(entryOrder === 'market'));
    $<HTMLElement>('market').textContent = side === 'long' ? 'Sofort kaufen' : 'Sofort verkaufen';
    const isDefault = Object.entries(KRAKEN_FEES).every(([id, v]) => parseNumber($(id).value) === parseNumber(v)) && (spot || open === info.openFee);
    $<HTMLElement>('fee-line').textContent = maker === null || taker === null || (!spot && open === null)
      ? 'Unvollständig, bitte prüfen' : `${isDefault ? 'Pauschal laut Kraken: ' : 'Eigene Sätze: '}Limit ${dec(maker, 4, 0)} % · Sofort ${dec(taker, 4, 0)} %${spot ? '' : ` · Margin ${dec(open!, 4, 0)} %`}`;
    const input: TradeInput = {
      account: read('account'), riskPct: read('riskPct'), side, mode, leverage: leverage || null, entry: read('entry'), stop: read('stop'), target: read('target'),
      fees: { entry: entryOrder === 'limit' ? maker : taker, stop: taker, target: maker, open },
      minVolume: limits?.minVolume ?? null, tick: info.tick,
    };
    const trade = computeTrade(input);
    const need = targetForRule(input);
    $('need').hidden = need === null;
    if (need !== null) {
      $<HTMLElement>('need').innerHTML = `Für 1 : 2 nach Gebühren muss dein Ziel ${side === 'long' ? 'mindestens bei' : 'höchstens bei'} <b>${money(need, info.tick)}</b> liegen (${dec(Math.abs(need / input.entry! - 1) * 100, 1)} % entfernt). Nimm es nur, wenn im Chart kein ${side === 'long' ? 'Hoch' : 'Tief'} im Weg ist.`;
    }
    const problems = [...trade.errors];
    if (!spot && limits && limits.marginStop !== 40) problems.push(`Kraken meldet eine geänderte Liquidationsgrenze (${limits.marginStop} statt 40 %). Der Rechner muss erst angepasst werden.`);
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
    if (!limits) notes.push('Krakens aktuelle Vorgaben (z. B. Mindestmenge) konnten gerade nicht geprüft werden.');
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
    $<HTMLElement>('result').innerHTML = resultCard(trade.result, side, mode, info, cur);
  }

  const save = () => {
    openFees[coin] = $('feeOpen').value;
    accounts[cur] = $('account').value;
    writeLocal(KEY, { [ACCOUNT_KEY.eur]: accounts.eur, [ACCOUNT_KEY.usd]: accounts.usd, ...Object.fromEntries(SAVED.map((id) => [id, $(id).value])), ...Object.fromEntries(Object.entries(OPEN_KEY).map(([c, k]) => [k, openFees[c as Coin]])), entryOrder, mode, kind, coin });
    update();
  };
  root.addEventListener('input', save);
  $('checklist').addEventListener('change', () => { // fertig: Liste zuklappen, damit die Seite kurz bleibt
    if (CHECKS.every((_, i) => $(`check${i}`).checked)) $<HTMLDetailsElement>('checklist').open = false;
  });
  const setMode = (m: Mode) => {
    mode = m;
    if (m === 'spot' && side === 'short') { side = 'long'; clearChecks(); }
    save();
  };
  /** Anderer Coin: Kurse, Grund und Haken gehören zum alten Trade und werden geleert. */
  const setCoin = (c: Coin) => {
    if (c === coin) return;
    openFees[coin] = $('feeOpen').value;
    coin = c;
    $('feeOpen').value = openFees[c] || openDefault(c);
    empty();
    calculatorCoin(c);
    save();
  };
  for (const c of Object.keys(COINS) as Coin[]) $(`coin-${c}`).onclick = () => setCoin(c);
  $('spot').onclick = () => setMode('spot');
  $('margin').onclick = () => setMode('margin');
  for (const l of LEVERAGES) $(`lev${l}`).onclick = () => { leverage = l; update(); };
  $('limit').onclick = () => { entryOrder = 'limit'; save(); };
  $('market').onclick = () => { entryOrder = 'market'; save(); };
  $('kraken-fees').onclick = () => {
    for (const [id, value] of Object.entries(KRAKEN_FEES)) $(id).value = value;
    $('feeOpen').value = openDefault(coin);
    $<HTMLDetailsElement>('fees').open = false;
    save();
  };
  const setSide = (s: Side) => { if (s !== side) { side = s; clearChecks(); } update(); };
  $('long').onclick = () => setSide('long');
  $('short').onclick = () => setSide('short');
  $('take').onclick = () => {
    const { view, price } = quote(coin);
    if (view.status === 'fresh' && price !== null) $('entry').value = dec(price, COINS[coin].tick);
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
    clear();
    onSaved(kind);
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
  calculatorCoin(coin);
  update();
  /** Übernimmt Kurse aus dem Chart. Short gibt es nur mit Margin. */
  const take = (t: Idea) => {
    update(); // erst die Währung angleichen, sonst würde sie die neuen Kurse gleich wieder leeren
    setCoin(t.coin);
    empty();
    if (t.side === 'short') setMode('margin');
    setSide(t.side);
    for (const id of ['entry', 'stop', 'target'] as const) $(id).value = dec(t[id], COINS[t.coin].tick);
    save();
  };
  return { update, setCoin, take };
}

const row = (name: string, value: string, help: string) => `<div class="row"><div><b>${name}</b><small>${help}</small></div><strong>${value}</strong></div>`;
function resultCard(r: TradeResult | null, side: Side, mode: Mode, coin: CoinInfo, cur: Currency): string {
  const money = moneyIn(cur);
  if (!r) return `<section class="card"><h2>3. Ergebnis</h2><div class="big">${DASH}</div><p>Sobald alle Zahlen stimmen, siehst du hier die Berechnung.</p></section>`;
  const spot = mode === 'spot';
  const liq = r.leverage === 1 ? 'keine' : r.liquidation === null ? 'praktisch keine' : `ca. ${money(r.liquidation, coin.digits)}`;
  const leverageHelp = r.leverage !== r.recommended ? `Von dir gewählt. Empfohlen: ${r.recommended === 1 ? 'kein Hebel' : `${r.recommended}x`}`
    : r.leverage === 1 ? 'Kein Hebel nötig, ein normaler Kauf reicht'
    : side === 'short' && r.leverage === 2 ? 'Kleinster Hebel, den Kraken für Short anbietet' : 'Kleinster Hebel, bei dem höchstens das halbe Konto gebunden ist';
  return `<section class="card"><h2>3. Ergebnis</h2>
  ${row(spot ? 'Du kaufst für' : 'Positionsgröße', money(r.position), `${dec(r.volume, 8)} ${coin.symbol}${r.capped ? '. Begrenzt auf dein halbes Konto' : ''}`)}
  ${row('Verlust am Stop', money(r.riskEur), `Davon ${money(r.feesAtStop)} Gebühren`)}
  ${row(r.profitAtTarget >= 0 ? 'Gewinn am Ziel' : 'Ergebnis am Ziel', money(r.profitAtTarget), 'Gebühren sind schon abgezogen')}
  ${row('CRV nach Gebühren', r.netCrv > 0 ? `1 : ${dec(Math.floor(r.netCrv * 100 + 1e-4) / 100)}` : 'kein Gewinn', `Muss mindestens 1 : 2 sein. Laut Chart, ohne Gebühren: 1 : ${dec(r.crv)}`)}
  ${row('Nötige Trefferquote', r.hitRate === null ? 'nicht erreichbar' : `${dec(r.hitRate * 100, 0)} %`, 'So oft musst du gewinnen, um auf null zu kommen')}
  ${spot ? '' : `${row('Hebel', `${r.leverage}x`, leverageHelp)}
  ${row('Margin', money(r.margin), 'So viel von deinem Konto ist gebunden')}
  ${row('Liquidation (grob)', liq, 'Bei diesem Kurs schließt Kraken die Position zwangsweise')}`}
  <p class="fine">Bei schnellen Kursbewegungen kann der Stop schlechter ausgeführt werden, dann ist der Verlust höher.${spot ? '' : ` Nicht enthalten ist die Margin-Gebühr, die alle 4 Stunden anfällt. Die Liquidation gilt nur, wenn dein Konto aus ${cur === 'usd' ? 'US-Dollar' : 'Euro'} besteht und kein anderer Trade offen ist. Formel: Kraken-Hilfe, Stand 26.12.2026. Kraken rechnet dabei mit dem ganzen Konto, nicht nur mit der Margin dieses Trades.`}</p></section>`;
}
