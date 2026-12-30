const RULES: [string, string[], string?][] = [
  ['Trendfolge (Übung)', [
    'Es zählt nur der Tagesschluss der Kraken Perps: 1 Uhr nachts, im Sommer 2 Uhr.',
    'Long: Schluss über dem höchsten Hoch der 20 Tage davor und über der EMA200.',
    'Short: Schluss unter dem tiefsten Tief der 20 Tage davor und unter der EMA200.',
    'Stop: 2 × ATR(20) vom Schlusskurs. Er zählt, sobald der Kurs ihn berührt.',
    'Ausstieg Long: Schluss unter dem 10-Tage-Tief. Short: Schluss über dem 10-Tage-Hoch.',
    'Kein festes Ziel. Je Coin nur ein Trade gleichzeitig.'], 'Übung. Backtest kein Beweis.'],
  ['Grundregeln', [
    'Höchstens 1 % Risiko pro Trade.', 'Isolierte Margin, Hebel höchstens 5x.', 'Die Liquidation ist mindestens 3 × so weit weg wie der Stop.',
    'Stop nie weiter wegschieben.', 'Kein Trade aus FOMO.', 'Jedes Signal der Strategie nehmen.', 'In der Übungsphase keine Trades außerhalb der Strategie.', 'Die Regeln nicht ändern.']],
];
export const moreHtml = `
  <section class="card"><h2>Darstellung</h2><div class="switch three" id="theme" role="group" aria-label="Darstellung"><button type="button" data-theme-choice="auto">Automatisch</button><button type="button" data-theme-choice="light">Hell</button><button type="button" data-theme-choice="dark">Nacht</button></div><small>Automatisch richtet sich nach deinem iPhone.</small></section>
  <a class="card nav" href="#news"><h2>News & Kalender</h2><p>Große Termine und Ampel fürs Handeln</p><span aria-hidden="true">›</span></a>
  <a class="card nav" href="#regelwerk"><h2>Regelwerk</h2><p>Deine Regeln zum Nachlesen</p><span aria-hidden="true">›</span></a>
  <a class="card nav" href="#schule"><h2>Chart-Schule</h2><p>Lektionen und Übungen mit echten Kerzen</p><span aria-hidden="true">›</span></a>
  <section class="card"><h2>Über die App</h2><p>Die App handelt nie selbst und gibt keine Empfehlungen. Kontostand, Gebühren und Eingaben bleiben auf diesem Gerät. Die Marktdaten kommen direkt von Kraken und CoinMarketCap, die Termine von amtlichen Seiten.</p><a class="row" href="./lizenzen.txt" target="_blank" rel="noopener"><b>Lizenzen (KLineChart)</b>›</a></section>
  <section class="card"><h2>Neue Version</h2><p id="stand" role="status"></p><button type="button" class="button ghost" id="search">Nach neuer Version suchen</button></section>`;
export const rulesHtml = `<a class="back" href="#mehr">‹ Zurück</a>${RULES.map(([t, r, note]) => `<section class="card"><h2>${t}</h2><ul>${r.map((x) => `<li>${x}</li>`).join('')}</ul>${note ? `<p class="fine">${note}</p>` : ''}</section>`).join('')}
  <section class="card warn"><b>Hinweis zu Margin</b><p>Bei Kraken-Margin rechnet Krakens Formel für die Zwangsschließung mit dem Eigenkapital deines ganzen Kontos. Prüf in Kraken, ob du dort überhaupt „isoliert“ einstellen kannst.</p></section>`;
