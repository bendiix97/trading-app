const RULES: [string, string[]][] = [
  ['Marktphase (4-Stunden-Chart)', [
    'Trend: höhere Hochs und Tiefs, und der Kurs liegt über der EMA 50. Bei Short umgekehrt.',
    'Seitwärts: flache EMAs und mindestens 2 Berührungen oben und unten.',
    'Unklar, z. B. Dreieck: kein Trade.']],
  ['Einstieg (1-Stunden-Chart)', [
    'Im Trend: Pullback an die EMA 20, dann eine geschlossene Bestätigungskerze über dem Hoch der Kerze davor. Bei Short unter dem Tief.',
    'In der Range: nur an den Rändern und mit Bestätigungskerze. Stop knapp außerhalb, Ziel am anderen Rand.']],
  ['Stop und Ziel', [
    'Der Stop liegt hinter dem letzten Tief. Bei Short hinter dem letzten Hoch.',
    'Das Ziel hat mindestens CRV 1:2 nach Gebühren, und das letzte Hoch oder Tief ist nicht im Weg.',
    'Bei +1R kommt der Stop auf den Einstieg.', 'Den Stop nie weiter wegschieben.']],
  ['Risiko und Hebel', [
    'Höchstens 1 % Risiko pro Trade.', 'Nur ein Trade gleichzeitig.', 'Ohne Hebel: Der Trade ist höchstens so groß wie das halbe Konto.', 'Mit Margin: isolierte Margin.',
    'Mit Margin: der kleinste Hebel, bei dem die Margin höchstens das halbe Konto ist. Nie über 5x.',
    'Mit Margin: Die Liquidation ist mindestens 3 × so weit weg wie der Stop.']],
  ['News', ['Vor jedem Trade die News prüfen.', 'Nach großen Terminen eine Stunde Pause.']],
  ['Kopf', [
    'Nach 2 Verlusten am Tag ist Schluss.', 'Kein Trade wegen anderer oder aus FOMO.', 'Wenn ich „zu spät“ denke, ist es zu spät.']],
  ['Gewinn', ['Am 1. jedes Monats die Hälfte des Gewinns abziehen.']],
];
export const soon = (title: string, text: string) =>
  `<section class="card soon"><h2>${title}</h2><p>${text}</p><span class="badge">Kommt bald</span></section>`;

export const moreHtml = `
  <section class="card"><h2>Darstellung</h2><div class="switch three" id="theme" role="group" aria-label="Darstellung"><button type="button" data-theme-choice="auto">Automatisch</button><button type="button" data-theme-choice="light">Hell</button><button type="button" data-theme-choice="dark">Nacht</button></div><small>Automatisch richtet sich nach deinem iPhone.</small></section>
  <a class="card nav" href="#news"><h2>News & Kalender</h2><p>Große Termine und Ampel fürs Handeln</p><span aria-hidden="true">›</span></a>
  <a class="card nav" href="#regelwerk"><h2>Regelwerk</h2><p>Deine Regeln zum Nachlesen</p><span aria-hidden="true">›</span></a>
  ${soon('Chart-Schule', 'Lektionen und Übungen mit echten Kraken-Kerzen.')}
  <section class="card"><h2>Über die App</h2><p>Die App handelt nie selbst und gibt keine Empfehlungen. Kontostand, Gebühren und Eingaben bleiben auf diesem Gerät. Die Marktdaten kommen direkt von Kraken und CoinMarketCap, die Termine von amtlichen Seiten.</p><a class="row" href="./lizenzen.txt" target="_blank" rel="noopener"><b>Lizenzen (KLineChart)</b>›</a></section>`;
export const rulesHtml = `<a class="back" href="#mehr">‹ Zurück</a>${RULES.map(([t, r]) => `<section class="card"><h2>${t}</h2><ul>${r.map((x) => `<li>${x}</li>`).join('')}</ul></section>`).join('')}
  <section class="card warn"><b>Hinweis zu Margin</b><p>Bei Kraken-Margin rechnet Krakens Formel für die Zwangsschließung mit dem Eigenkapital deines ganzen Kontos. Prüf in Kraken, ob du dort überhaupt „isoliert“ einstellen kannst.</p></section>`;
