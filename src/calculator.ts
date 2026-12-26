import { checkReason, computeTrade, parseNumber, type Side, type TradeResult } from './calc';
import { age, DASH, dec, esc, eur } from './format';
import { get, readLocal, refresh, writeLocal } from './store';

const KEY = 'rechner-v2';
const KRAKEN_FEES: Record<string, string> = { feeMaker: '0,40', feeTaker: '0,80', feeOpen: '0,02' }; // laut Kraken, unterste Stufe, Stand 26.12.2026
const SAVED = ['account', 'riskPct', 'feeMaker', 'feeTaker', 'feeOpen'] as const; // nur auf dem Gerät
const CHECKS = [
  'Die Marktphase im 4-Stunden-Chart ist klar (Trend oder Seitwärts).',
  'Die Bestätigungskerze im 1-Stunden-Chart ist geschlossen.',
  'Der Stop liegt hinter dem letzten Tief (Short: Hoch).',
  'Das letzte Hoch (Short: Tief) ist dem Ziel nicht im Weg.',
  'Ich habe die News geprüft. In den nächsten 2 Stunden kommt kein großer Termin, und der letzte ist über 1 Stunde her.',
  'Ich habe keinen anderen Trade offen.',
  'Ich habe heute weniger als 2 Verluste.',
  'Ich denke nicht „zu spät“.',
];
const field = (id: string, label: string, unit: string, help = '') =>
  `<label class="field"><span>${label}</span><div class="input"><input id="${id}" inputmode="decimal" autocomplete="off" enterkeyhint="done" aria-describedby="${id}-echo"><i>${unit}</i></div><em id="${id}-echo"></em>${help ? `<small>${help}</small>` : ''}</label>`;

export function mountCalculator(root: HTMLElement): () => void {
  root.innerHTML = `
  <section class="card"><h2>Checkliste</h2><div class="checks">${CHECKS.map((c, i) => `<label class="check"><input type="checkbox" id="check${i}"><span>${c}</span></label>`).join('')}</div>
    <label class="field"><span>Warum dieser Trade?</span><textarea id="reason" rows="2" maxlength="300" placeholder="Was siehst du im Chart?"></textarea><em id="reason-echo"></em></label></section>
  <section class="card"><h2>Dein Trade (BTC/EUR)</h2>
    <div class="switch" role="group" aria-label="Richtung"><button type="button" id="long">Long ↗</button><button type="button" id="short">Short ↘</button></div>
    <div class="grid">${field('account', 'Kontostand', '€')}${field('riskPct', 'Risiko (höchstens 1)', '%')}</div>
    ${field('entry', 'Einstieg', '€')}<button type="button" class="button ghost" id="take"></button>
    <div class="grid">${field('stop', 'Stop', '€')}${field('target', 'Ziel', '€')}</div>
    <div class="field"><span>Wie steigst du ein?</span><div class="switch" role="group" aria-label="Art der Order"><button type="button" id="limit">Limit-Order</button><button type="button" id="market">Sofort kaufen</button></div>
    <small>Limit: Du legst den Kurs fest und wartest. Das kostet weniger Gebühr, wenn die Order nicht sofort ausgeführt wird.</small></div></section>
  <section class="card">
    <details id="fees"><summary><span>Kraken-Gebühren<small id="fee-line"></small></span></summary>
      <p>Kraken nimmt bei jedem Kauf und jedem Verkauf einen kleinen Anteil. Die App rechnet pauschal mit den Sätzen, die Kraken für die unterste Stufe nennt (Stand: 26.12.2026). Zahlst du andere, trag sie hier ein.</p>
      <button type="button" class="button ghost" id="kraken-fees">Auf Krakens Angaben zurücksetzen</button>
      ${field('feeMaker', 'Limit-Order (bei Kraken „Maker“)', '%')}${field('feeTaker', 'Sofort-Order (bei Kraken „Taker“)', '%')}${field('feeOpen', 'Zuschlag für Margin', '%', 'Fällt einmal beim Eröffnen an. Ohne Hebel: 0.')}
      <small>So rechnet die App: Der Stop ist eine Sofort-Order, das Ziel eine Limit-Order.</small></details></section>
  <div id="verdict" aria-live="polite"></div><div id="result"></div>
  <button type="button" class="button ghost" id="reset">Neuer Trade (Eingaben leeren)</button>`;

  const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  let side: Side = 'long';
  const saved = readLocal<Record<string, string>>(KEY, {});
  for (const id of SAVED) $(id).value = saved[id] || (id === 'riskPct' ? '1' : KRAKEN_FEES[id] ?? '');
  let entryOrder = saved.entryOrder === 'limit' ? 'limit' : 'market'; // ohne Wahl gilt die teurere Order

  const units: Record<string, string> = { account: '€', entry: '€', stop: '€', target: '€' };
  function read(id: string): number | null {
    const text = $(id).value;
    const n = parseNumber(text);
    const echo = $<HTMLElement>(`${id}-echo`);
    echo.className = text.trim() && n === null ? 'bad' : '';
    // Nur bei Punkt oder Komma zeigen, wie die Zahl verstanden wurde.
    echo.textContent = !text.trim() || (n !== null && !/[.,]/.test(text)) ? '' : n === null ? 'Diese Zahl verstehe ich nicht. Beispiel: 45.821,50' : `= ${dec(n, 4, 0)} ${units[id] ?? '%'}`;
    return n;
  }
  const clearChecks = () => CHECKS.forEach((_, i) => { $(`check${i}`).checked = false; });

  function update(): void {
    const now = Date.now();
    $('long').setAttribute('aria-pressed', String(side === 'long'));
    $('short').setAttribute('aria-pressed', String(side === 'short'));
    const t = get('ticker', now);
    const take = $<HTMLButtonElement>('take');
    take.disabled = t.status !== 'fresh';
    take.textContent = t.status === 'fresh' ? `Kraken-Kurs übernehmen: ${eur(t.data!.btc)} (${age(t.time!, now)})` : 'Kein aktueller Kraken-Kurs verfügbar';

    const pair = get('pairInfo', now);
    const info = pair.status === 'fresh' ? pair.data : null;
    const maker = read('feeMaker'), taker = read('feeTaker'), open = read('feeOpen');
    $('limit').setAttribute('aria-pressed', String(entryOrder === 'limit'));
    $('market').setAttribute('aria-pressed', String(entryOrder === 'market'));
    $<HTMLElement>('market').textContent = side === 'long' ? 'Sofort kaufen' : 'Sofort verkaufen';
    const isDefault = Object.entries(KRAKEN_FEES).every(([id, v]) => parseNumber($(id).value) === parseNumber(v));
    $<HTMLElement>('fee-line').textContent = maker === null || taker === null || open === null
      ? 'Unvollständig, bitte prüfen' : `${isDefault ? 'Pauschal laut Kraken: ' : 'Eigene Sätze: '}Limit ${dec(maker, 4, 0)} % · Sofort ${dec(taker, 4, 0)} % · Margin ${dec(open, 4, 0)} %`;
    const trade = computeTrade({
      account: read('account'), riskPct: read('riskPct'), side, entry: read('entry'), stop: read('stop'), target: read('target'),
      fees: { entry: entryOrder === 'limit' ? maker : taker, stop: taker, target: maker, open },
      minVolume: info?.minVolume ?? null,
    });
    const problems = [...trade.errors];
    if (info && info.marginStop !== 40) problems.push(`Kraken meldet eine geänderte Liquidationsgrenze (${info.marginStop} statt 40 %). Der Rechner muss erst angepasst werden.`);
    const missing = CHECKS.filter((_, i) => !$(`check${i}`).checked).length;
    if (missing) problems.push(`In der Checkliste ${missing === 1 ? 'fehlt noch 1 Haken' : `fehlen noch ${missing} Haken`}.`);
    const reasonText = $('reason').value;
    const reason = checkReason(reasonText);
    if (!reason.ok) problems.push(reasonText.trim() ? reason.message : 'Der Grund für den Trade fehlt.');
    const re = $<HTMLElement>('reason-echo');
    re.textContent = reasonText.trim() ? reason.message : '';
    re.className = reasonText.trim() && !reason.ok ? 'bad' : '';

    const notes = [...trade.warnings];
    if (!info) notes.push('Krakens Mindestmenge und Liquidationsgrenze konnten gerade nicht geprüft werden.');
    const ok = problems.length === 0;
    $<HTMLElement>('verdict').innerHTML = `<section class="card verdict ${ok ? 'ok' : 'locked'}"><h2>${ok ? '✓ Trade erlaubt' : '✕ Noch gesperrt'}</h2>
      ${ok ? '<p>Alle Regeln sind erfüllt. Das ist keine Empfehlung, die Entscheidung liegt bei dir.</p>' : `<ul>${problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`}</section>
      ${notes.map((n) => `<section class="card warn"><b>⚠ ${esc(n)}</b></section>`).join('')}`;
    $<HTMLElement>('result').innerHTML = resultCard(trade.result, side);
  }

  const save = () => {
    writeLocal(KEY, { ...Object.fromEntries(SAVED.map((id) => [id, $(id).value])), entryOrder });
    update();
  };
  root.addEventListener('input', save);
  $('limit').onclick = () => { entryOrder = 'limit'; save(); };
  $('market').onclick = () => { entryOrder = 'market'; save(); };
  $('kraken-fees').onclick = () => {
    for (const [id, value] of Object.entries(KRAKEN_FEES)) $(id).value = value;
    $<HTMLDetailsElement>('fees').open = false;
    save();
  };
  const setSide = (s: Side) => { if (s !== side) { side = s; clearChecks(); } update(); };
  $('long').onclick = () => setSide('long');
  $('short').onclick = () => setSide('short');
  $('take').onclick = () => {
    const t = get('ticker');
    if (t.status === 'fresh') $('entry').value = dec(t.data!.btc, 1);
    else void refresh();
    update();
  };
  $('reset').onclick = () => {
    clearChecks();
    for (const id of ['entry', 'stop', 'target', 'reason']) $(id).value = '';
    update();
    scrollTo({ top: 0 });
  };
  update();
  return update;
}

const row = (name: string, value: string, help: string) => `<div class="row"><div><b>${name}</b><small>${help}</small></div><strong>${value}</strong></div>`;
function resultCard(r: TradeResult | null, side: Side): string {
  if (!r) return `<section class="card"><h2>Ergebnis</h2><div class="big">${DASH}</div><p>Sobald alle Eingaben stimmen, siehst du hier die Berechnung.</p></section>`;
  const liq = r.leverage === 1 ? 'keine' : r.liquidation === null ? 'praktisch keine' : `ca. ${eur(r.liquidation, 0)}`;
  return `<section class="card"><h2>Ergebnis</h2>
  ${row('Positionsgröße', eur(r.position), `${dec(r.volume, 8)} BTC`)}
  ${row('Risiko', eur(r.riskEur), `So viel verlierst du am Stop, davon ${eur(r.feesAtStop)} Gebühren`)}
  ${row('Gewinn am Ziel', eur(r.profitAtTarget), 'Gebühren sind schon abgezogen')}
  ${row('CRV laut Chart', `1 : ${dec(r.crv)}`, 'Ohne Gebühren, muss mindestens 1 : 2 sein')}
  ${row('CRV nach Gebühren', r.netCrv > 0 ? `1 : ${dec(r.netCrv)}` : 'kein Gewinn', 'Das bleibt dir wirklich')}
  ${row('Nötige Trefferquote', r.hitRate === null ? 'nicht erreichbar' : `${dec(r.hitRate * 100, 0)} %`, 'So oft musst du gewinnen, um auf null zu kommen')}
  ${row('Hebel', `${r.leverage}x`, r.leverage === 1 ? 'Kein Hebel nötig, ein normaler Kauf reicht' : side === 'short' && r.leverage === 2 ? 'Kleinster Hebel, den Kraken für Short anbietet' : 'Kleinster Hebel, bei dem höchstens das halbe Konto gebunden ist')}
  ${row('Margin', eur(r.margin), 'So viel von deinem Konto ist gebunden')}
  ${row('Liquidation (grob)', liq, 'Bei diesem Kurs schließt Kraken die Position zwangsweise')}
  <p class="fine">Bei schnellen Kursbewegungen kann der Stop schlechter ausgeführt werden, dann ist der Verlust höher. Nicht enthalten ist die Margin-Gebühr, die alle 4 Stunden anfällt. Die Liquidation gilt nur, wenn dein Konto aus Euro besteht und kein anderer Trade offen ist. Formel: Kraken-Hilfe, Stand 26.12.2026. Kraken rechnet dabei mit dem ganzen Konto, nicht nur mit der Margin dieses Trades.</p></section>`;
}
