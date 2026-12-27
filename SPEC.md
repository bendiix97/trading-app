# SPEC – Trading-App für Bitcoin und Krypto

> Auftrag, neutral formuliert und ohne Angaben zu Personen. Spätere Entscheidungen stehen ganz unten unter „Änderungen und Entscheidungen“.

Gebaut wird eine Trading-App für Bitcoin und Krypto. Erkläre mir alles in einfachem Deutsch und frag nach, bevor du größere Entscheidungen triffst.

Speichere diesen kompletten Auftrag zuerst als SPEC.md im Projekt und lege eine CLAUDE.md an, die auf SPEC.md verweist und den Stand der Phasen festhält. Halte beide aktuell.

## Wichtigste Regel
Nichts, was die App anzeigt, darf unwahr sein. Jede Zahl kommt aus einer echten Datenquelle und zeigt, woher sie kommt und wie alt sie ist. Fehlt ein Wert oder ist eine Quelle nicht erreichbar, zeigt die App einen Strich und einen Hinweis. Sie schätzt nichts, erfindet nichts und füllt keine Lücken mit Beispieldaten.

## Rahmen
- Web-App (PWA), die sich auf dem iPhone-Home-Bildschirm installieren lässt. Kleiner Kreis, kein Login, keine Werbung.
- Möglichst ohne eigenen Server: Beim Öffnen lädt die App alle Daten und bringt sich auf den aktuellen Stand. Falls eine Datenquelle aus dem Browser nicht direkt erreichbar ist (CORS), erklär mir die Möglichkeiten (z. B. eine kleine kostenlose Serverless-Funktion) und lass mich entscheiden.
- Kostenlos hosten, z. B. über GitHub Pages. Führ mich Schritt für Schritt durch die Einrichtung.
- Die App handelt niemals selbst. Keine Orders, keine Börsen-API-Schlüssel mit Handelsrechten.
- Börse: Kraken. Nutze bevorzugt die öffentlichen Kraken-Daten (Kurse, Kerzen) ohne Schlüssel.
- Nur kostenlose, offizielle Datenquellen mit API. Kein Scraping gegen die Nutzungsbedingungen. Wo es keine kostenlose Quelle gibt (z. B. Liquidations-Heatmap, ETF-Zuflüsse), zeig einen Link zur Quelle statt erfundener Werte und sag mir, was ein Bezahl-Dienst kosten würde.
- Keine Push-Nachrichten oder Telegram, alles nur in der App.

## Aufbau
Untere Leiste mit 5 Tabs: Markt, Signale, Rechner, Journal, Mehr. Unter „Mehr“ liegen News, Chart-Schule und Regelwerk.

### 1. Markt (Vorbild: CoinMarketCap-App)
BTC- und ETH-Kurs mit 24-h-Veränderung, gesamte Marktkapitalisierung, Angst- und Gier-Index als Tacho, Bitcoin-Dominanz, Altcoin-Saison-Index, Liquidationen (Long/Short), ETF-Zuflüsse als Balken, Liquidations-Zonen über und unter dem Kurs. Unter jeder Karte ein einfacher Satz, was der Wert bedeutet. Bei jedem Wert Quelle und Uhrzeit.

### 2. Signale
Für BTC, später ETH und SOL, mit zwei getrennten Teilen.

a) Meine Strategie: Prüft im 4-Stunden- und 1-Stunden-Chart jede Bedingung meines Regelwerks (Marktphase, Pullback an EMA 20, Bestätigungskerze, Platz bis zum letzten Hoch/Tief für mindestens 1:2, keine großen News). Ergebnis: „Setup erfüllt“, „Warten“ oder „Kein Trade“, mit Anzahl erfüllter Bedingungen, z. B. 5/6, und jede Bedingung antippbar mit echtem Wert. Nur dieser Teil zählt für meine Trades.

b) Indikator-Übersicht: Richtung mit der Zahl der Indikatoren, die in diese Richtung zeigen, z. B. ↗️ (9/14). Beim Antippen alle Indikatoren mit Häkchen, echtem Wert und einem einfachen Satz zur Bedeutung. Vorschläge, prüfe was kostenlos möglich ist: Lage zu EMA 20/50/200 im 15-Min-, 1-Std-, 4-Std- und Tageschart; Marktstruktur (höhere/tiefere Hochs und Tiefs); RSI; MACD; Volumen im Vergleich zum Durchschnitt; Funding Rate und Open Interest; Angst-und-Gier-Index; Chart-Muster (Dreieck, Kanal, Ausbruch, Retest, Fehlausbruch, Doppelboden/-top). Indikatoren, die fast dasselbe messen, nicht mehrfach zählen und mir erklären, warum.

Warnungen oben im Tab: großer Wirtschaftstermin in den nächsten 2 Stunden oder vor weniger als 1 Stunde; Angst-und-Gier-Index über 75 oder unter 20; Kurs weit von der EMA 20 weggelaufen („zu spät“); starke Bewegung durch News oder Hype.

Die App sagt nie „Kaufen“ oder „Verkaufen“. Bei jedem Signal Zeitstempel und Quelle.

### 3. Rechner (Trade-Check)
Eingaben: Kontostand, Risiko (maximal 1 %), Long/Short, Einstieg, Stop, Ziel. Ausgaben: Positionsgröße, Risiko in €, Margin, CRV, nötige Trefferquote, grober Liquidationspreis. Hebel-Empfehlung: kleinster Hebel, bei dem die Margin höchstens das halbe Konto ist; Liquidation mindestens 3 × so weit weg wie der Stop; nie über 5x. Davor eine Checkliste, „Trade erlaubt“ wird erst grün, wenn alles erfüllt ist. Sperrt den Trade, wenn mein Grund nach FOMO klingt (z. B. Kumpel, Hype, lucky). Button „Ins Journal übernehmen“.

### 4. Journal
Jeder Trade: Datum, Long/Short, Einstieg, Stop, Ziel, Ergebnis in R, Regel eingehalten ja/nein, ein Satz zum Gefühl. Statistik: Trefferquote, Summe in R, Erwartung pro Trade, längste Verlustserie, Ergebnis nur der Trades mit eingehaltenen Regeln. Ziel in R statt in Euro, z. B. „+6R im Monat ohne Regelbruch“. Speichert lokal auf dem Handy, mit Export und Import als Datei.

### 5. Mehr
- News & Kalender: Wirtschaftstermine des Tages in deutscher Zeit mit Erwartung und Ergebnis, Ampel für das Handelsfenster, die wichtigsten Bitcoin-News des Tages kurz zusammengefasst mit Einschätzung „eher positiv / negativ / neutral“ und Quelle.
- Chart-Schule: Lektionen mit Bildern (Trend, Trendwechsel, Seitwärts, Unterstützung/Widerstand, Pullback mit Bestätigungskerze, „zu spät“, Stop und Ziel, Ausbruch und Retest, Fehlausbruch, Dreieck, Kanal) und Übungen: Trend erkennen, Einstieg/Stop/Ziel per Kerzenauswahl setzen (kein genaues Tippen, Finger sind zu ungenau), Range-Setups. Bei Fehlern Erklärung mit Link zur Lektion. Am besten mit echten historischen Kraken-Kerzen, bei denen die Zukunft erst nach der Antwort aufgedeckt wird.
- Regelwerk zum Nachlesen (siehe unten).

## Regelwerk (Version 2)
- Marktphase im 4-Stunden-Chart: Trend = höhere Hochs/Tiefs und Kurs über EMA 50 (Short umgekehrt). Seitwärts = flache EMAs und mindestens 2 Berührungen oben und unten. Unklar (z. B. Dreieck) = kein Trade.
- Einstieg im 1-Stunden-Chart. Trend: Pullback an die EMA 20, dann geschlossene Bestätigungskerze über dem Hoch (Short: unter dem Tief) der Kerze davor. Range: nur an den Rändern, mit Bestätigungskerze; Stop knapp außerhalb, Ziel am anderen Rand.
- Stop hinter das letzte Tief/Hoch. Ziel mindestens CRV 1:2 **nach Gebühren**, und das letzte Hoch/Tief darf nicht im Weg sein. Bei +1R Stop auf Einstieg. Stop nie weiter wegschieben.
- Maximal 1 % Risiko pro Trade, ein Trade gleichzeitig, isolierte Margin, Hebel nach der Regel oben.
- News-Check vor jedem Trade, eine Stunde Pause nach großen Terminen.
- Nach 2 Verlusten am Tag ist Schluss. Kein Trade wegen anderer oder aus FOMO. Wenn ich „zu spät“ denke, ist es zu spät.
- Am 1. jedes Monats die Hälfte des Gewinns abziehen.

## Design
Dunkles, aufgeräumtes Kartenlayout wie die CoinMarketCap-App, große Zahlen, einfache Erklärungen, große Tippflächen fürs Handy. Funktioniert auch hell.

## Arbeitsweise
1. Stell mir zuerst deine Fragen und zeig mir den Plan. Baue dann in Phasen und warte nach jeder Phase auf mein Okay:
   - Phase 1: Grundgerüst mit Leiste, Markt, Rechner, Regelwerk, Hosting
   - Phase 2: Journal
   - Phase 3: News & Kalender
   - Phase 4: Signale (erst Teil a, dann Teil b)
   - Phase 5: Chart-Schule
2. Prüfe für jede Datenquelle, ob sie kostenlos, offiziell und aus dem Browser erreichbar ist, bevor du sie einbaust. Sag mir ehrlich, was nicht geht.
3. Schreib Tests, vor allem für Rechner und Signal-Regeln. Vergleiche angezeigte Werte stichprobenartig mit der Originalquelle.
4. Prüf nach jeder Phase selbst oder mit einem zweiten Agenten, was übersehen wurde: falsche Zahlen, fehlende Fehlermeldungen, alte Daten ohne Hinweis, Darstellung auf dem iPhone.
5. Erklär mir am Ende jeder Phase in wenigen Sätzen, was neu ist und wie ich es teste.

---

# Änderungen und Entscheidungen

**26.12.2026**
- Die App ist auf BTC/EUR bei Kraken ausgelegt. Kurse und Kerzen kommen deshalb aus dem Paar BTC/EUR. Der Rechner nutzt Krakens Regeln für Spot-Margin.
- Keine Dienste, für die man ein weiteres Konto braucht oder die etwas kosten.
- GitHub Pages mit öffentlichem Programmcode ist in Ordnung.
- Bestätigt: Gebühren in den Rechner aufnehmen; Trades sperren, deren Stop für die Hebel-Regel zu eng ist (unter 0,4 % bei 1 % Risiko).
- Der Rechner nutzt pauschal Krakens Gebühren der untersten Stufe (0,40 % Limit, 0,80 % Sofort, 0,02 % Margin-Eröffnung, Stand 26.12.2026). Sie sind änderbar.
- Rechner: Standard ist „Ohne Hebel“ (normaler Kauf, nur Long, Position höchstens halbes Konto). „Mit Margin“ schaltet Short, Hebel, Margin-Zuschlag und Liquidation dazu.
- „Mit Margin“: Hebel wählbar (Auto, 2x bis 5x). Zu niedrig für die Halbes-Konto-Regel sperrt, höher als empfohlen warnt nur. Jeder neue Trade startet mit „Auto“.
- Feste Regel: mindestens 1:2 **nach Gebühren**, sonst gesperrt. Der Rechner nennt das nötige Ziel. Gilt später auch für die Prüfung „Platz bis zum letzten Hoch/Tief“ in den Signalen.
- Journal: Übung und Echt getrennt, Übung ist voreingestellt. Ergebnis in R nach Gebühren (Stop = −1R). Gesperrte Trades lassen sich eintragen, zählen aber dauerhaft als Regelbruch. Laufende Margin-Gebühren (Rollover) sind nicht enthalten. Daten nur auf dem Gerät, mit Sicherung als Datei.
- Design: Glas-Look („Liquid Glass“) mit Nachtmodus. Unter „Mehr“ wählbar: Automatisch, Hell, Nacht. Dazu eine 24-Stunden-Kurslinie aus Kraken-Kerzen; bei Lücken in den Daten fehlt sie.
- Markt-Übersicht: kompakt, ohne Erklärtext auf den Karten. Quelle und Alter bleiben an jedem Wert. Erklärungen stehen gesammelt unter „Was bedeuten die Werte?“.
- Markt: Kurse in € oder $ wählbar. Dollar-Kurse kommen aus Krakens eigenen Dollar-Paaren, nichts wird umgerechnet.
- News & Kalender: Termine aus amtlichen Quellen (Fed, EZB, BEA automatisch; BLS von Hand, weil die BLS automatische Abrufe verbietet). Nur Zinsentscheide samt Pressekonferenz, Inflation, Arbeitsmarkt, Wirtschaftswachstum. Kein kostenloser, erlaubter Anbieter für Erwartung, Ergebnis und News mit Einschätzung: dort Strich und Link. Eine Einschätzung gibt die App nicht ab.
- Ampel: rot von 2 Stunden vor bis 1 Stunde nach einem Termin, bei alten oder fehlenden Daten „Unbekannt“, nie grün. Der Rechner warnt, sperrt aber nicht.
- Statt Cloudflare holt GitHub Actions alle zwei Stunden die Termine. Kein weiteres Konto nötig.
- Signale Teil a: 6 Bedingungen (Struktur, EMA 50, Pullback, Bestätigungskerze, Platz für 1:2 nach Gebühren, kein großer Termin). „Kein Trade“ bei unklarer Marktphase, „Setup erfüllt“ nur bei 6/6, sonst „Warten“. Gebühren und Order-Art kommen aus dem Rechner.
- Feste Maße dafür: Hoch/Tief = 3 Kerzen links und rechts (1-Stunden-Stop: 2), Pullback und Bestätigung innerhalb von 5 Stunden, Seitwärts = 10 Tage mit je 2 Berührungen und flachen EMAs, „zu spät“ = mehr als 2,5 übliche Kerzenlängen (ATR) von der EMA 20, starke Bewegung = mehr als 4 ATR in rund 3 Stunden.
- Signale Teil b: 12 Stimmen statt 14. EMA 20/50/200 zählen je Chart zusammen einmal, RSI und MACD ebenso, ein Kanal steckt schon in der Marktstruktur. Funding (oberste/unterste 5 % des letzten Jahres) und Angst & Gier zählen umgekehrt. Eine Richtung erst ab 3 Stimmen Vorsprung, sonst „Gemischt“. Open Interest nur als Information.
- Signale zeigen ganz oben, um welchen Coin es geht, mit aktuellem Kurs.
- Signale für Bitcoin, Ethereum und Solana, umschaltbar. Funding-Grenzen je Coin aus dem eigenen letzten Jahr. Margin-Zuschlag bei ETH und SOL mit 0,04 % gerechnet (oberer Wert bei Kraken).
- Texte in der App: keine Erklärungen über die Entwicklung, fehlende Datenquellen oder Entscheidungen beim Bau. Nur, was man beim Benutzen braucht.
- Rechner und Journal für Bitcoin, Ethereum und Solana. Beim Coin-Wechsel werden Kurse, Grund und Haken geleert. Mindestmenge, Kursschritt und Margin-Zuschlag je Coin. „Nur ein Trade gleichzeitig“ und „2 Verluste am Tag“ gelten über alle Coins zusammen.
- €/$ gilt für die ganze App (Markt, Signale, Rechner, neue Journal-Einträge) und wählt das echte Handelspaar bei Kraken, z. B. BTC/EUR oder BTC/USD. Nichts wird umgerechnet. Beim Wechsel leert der Rechner die Kurse, der Kontostand ist je Währung gespeichert.
- Neuer Tab „Chart“ (sechster Tab): Live-Kerzen von Kraken für BTC, ETH, SOL in € oder $, 1 Minute bis 1 Woche, je Ansicht die letzten 720 Kerzen. Fällt die Live-Verbindung aus, wird alle 10 Sekunden abgerufen und das Alter gezeigt.
- Chart: Indikatoren frei wählbar und mit dem Auge aus- und einblendbar, höchstens 3 unter den Kerzen. Werkzeuge mit Stern als Favoriten, die liegen direkt unter dem Chart. Zeichnungen bleiben auf dem Gerät, getrennt nach Coin und Währung.
- Long/Short-Werkzeug: Ein Tipp setzt den Einstieg, Stop und Ziel lassen sich ziehen oder eintippen. Zeigt CRV vor und nach Gebühren (Gebühren aus dem Rechner) und die Regel 1:2. Die Startwerte sind nur ein Anfang, keine Empfehlung. „Im Rechner prüfen“ übernimmt alles, bei Short mit Margin.
- Mitteilungen: Es gibt keine. Der frühere Dienst (6/6, Cloudflare) ist entfernt.
- Bestätigungskerze: Die App nennt die Uhrzeit der Kerze, und „Im Chart zeigen“ hebt sie im 1-Stunden-Chart hervor.
- Chart-Schule: 11 Lektionen mit gezeichneten Beispielen (so beschriftet) und 3 Übungen: Marktphase erkennen, Trade planen, Range handeln. Jede Aufgabe ist ein neuer echter Ausschnitt aus Krakens Futures-Archiv (Bitcoin und Ethereum seit 2020, Solana seit 2022). Eine Stelle kommt erst wieder, wenn alle dran waren. Richtig ist, was die Regeln der Signale zum damaligen Zeitpunkt sagen. Datum und weiterer Verlauf erscheinen erst nach der Antwort. Ausbruch, Retest und Fehlausbruch werden erklärt, sind aber kein Einstieg im Regelwerk.
- Range: Ist der Kurs gerade über den Rand hinausgelaufen, liegt der Stop auch hinter dieser Spitze.
- Rückblicke und Testergebnisse (Trefferquoten, „kein Vorteil“) stehen nicht in der App, nur in CLAUDE.md.
- Übungsmodus: Offene Übungs-Trades prüft die App selbst mit Kraken-Kerzen des gehandelten Paars (1 Minute, bei längerer Pause gröber). Erst muss der Einstieg erreicht sein, dann zählt, ob Stop oder Ziel zuerst kam. Lagen beide in derselben Kerze, zählt der Stop, mit Hinweis. Ist die Reihenfolge nicht sicher, sagt die App das und der Nutzer schließt selbst ab. Die Regelfrage beantwortet der Nutzer danach. Echte Trades beendet die App nie selbst.
- K-Perps (Krakens Futures ohne Ablaufdatum) sind die dritte Art zu handeln im Rechner, nur in $. Eigener Kurs, Funding pro Tag zur Information, Liquidation bei isolierter Margin mit 5 % Mindest-Margin (Privatkunden in Europa). Hebel weiter höchstens 5x. Voreingestellt sind 0,02 % / 0,05 % (Kraken Pro), wählbar 0,25 % (normale App). Jeder kann eigene Sätze eintragen, getrennt von Spot und Margin. Signale und Chart-Werkzeug richten sich danach.
- Training in der Chart-Schule, zwei Kurse (der zweite ist seit Strategie 4 entfernt): „Daytrading“ (15 Minuten; Bitcoin, Ethereum, Solana; Ausbruch aus der US-Start-Spanne) und „Trendfolge 1:2“ (Tageschart, 48 Coins; Bitcoin-Ampel, 55-Tage-Ausbruch, Stop am tiefsten Schluss aus 20 Tagen). Echte alte Kurse laufen Kerze für Kerze. Der Nutzer entscheidet über Long, Short oder Abwarten und den Stop, die App rechnet das Ziel 1:2 nach Kosten. Trades nach den Regeln und eigene Entscheidungen werden getrennt gezählt, ein Urteil gibt es erst ab 100 Trades. Ein offener Trade kann nicht übersprungen werden und bleibt auch nach dem Neuladen offen.
- Signale-Tab neu: Die 6/6-Strategie (Pullback) ist raus, weil sie im Test keinen Vorteil hatte. Dafür zwei Strategien zur Wahl, dieselben wie im Training: „Daytrading“ (Ausbruch aus der US-Start-Spanne, 15 Minuten) und „Trendfolge 1:2“ (immer mit den Dollar-Paaren gerechnet). Der Stand aller drei Coins steht in der Coin-Auswahl. Fehlt etwas, steht dabei, was genau. Ist alles erfüllt, zeigt die Karte Einstieg, Stop und Ziel nach den eigenen Gebühren und übergibt sie an den Rechner. Ersetzt die älteren Punkte „Signale Teil a“ und „Geladen wird nur der gewählte Coin“.
- Tab „Signale“ ist durch „Lage“ ersetzt. Keine der Strategien war im Test verlässlich genug, deshalb gibt es keine Signale, keine Punktzahl und keine Einstiege, Stops oder Ziele mehr. „Lage“ zeigt für alle drei Coins nur Fakten: Termine, Bewegung und Volumen in 24 Stunden im Vergleich zum Üblichen, Veränderung in 7 und 30 Tagen, Hoch und Tief der letzten 30 Tage, Abstand zum 200-Tage-Durchschnitt. Ersetzt alle früheren Punkte zu Signalen und zur Indikator-Übersicht.
- Checkliste im Rechner: drei Punkte (kein großer Termin, kein anderer Trade offen, weniger als 2 Verluste heute). 1 % Risiko und 1:2 nach Gebühren sperrt der Rechner selbst.
- Regelwerk: Abschnitte „Marktphase“ und „Einstieg“ entfernt, der Rest bleibt. Long und Short werden überall gleich beachtet, in „Lage“ steht beim 30-Tage-Hoch und -Tief, für welche Richtung es wichtig ist.
- Trendfolge (Übung), „Strategie 4“: kommt unverändert als Übung ohne echtes Geld in die App, in vier Schritten (Lage, Rechner und Journal, Chart-Schule, Mitteilungen).
  - Regeln: nur abgeschlossene Tageskerzen der Kraken Perps, Tagesschluss 0 Uhr UTC. Long: Schluss über dem höchsten Hoch der 20 Tage davor und über der EMA200. Short: Schluss unter dem tiefsten Tief der 20 Tage davor und unter der EMA200. Stop 2 × ATR(20) vom Schlusskurs. Ausstieg Long: Schluss unter dem 10-Tage-Tief, Short: Schluss über dem 10-Tage-Hoch. Kein festes Ziel, ein Trade gleichzeitig pro Coin.
  - Ausnahme von „keine Punktzahl“ und „keine Testhinweise in der App“, nur für diesen Bereich: „Bedingungen Long 2/2“ und der Hinweis „Übung. Backtest kein Beweis.“ sind erlaubt. Eine Empfehlung gibt es weiterhin nicht.
  - Schritt 1 (gebaut): Bereich in „Lage“ für Bitcoin, Ethereum und Solana, zum Aufklappen. Kerzen holt GitHub alle zwei Stunden, weil der Browser sie nicht laden darf. Fehlt ein neuer Tagesschluss länger als drei Stunden, steht „veraltet“ dabei.
  - Schritt 2 (gebaut), Entscheidungen: Einstieg zum Tagesschluss. Übungs-Trades nur für Bitcoin und Ethereum, je Coin einer, also höchstens 2 % gleichzeitig. „Schluss nach 2 Verlusten am Tag“ gilt für diese Übung nicht. Der Stop wird wie im Backtest geprüft: Er zählt, sobald Tief (Long) oder Hoch (Short) ihn berührt, nicht erst beim Tagesschluss, und vor dem 10-Tage-Ausstieg.
  - Schritt 3 (gebaut): „Trendfolge 1:2“ (Strategie 3) ist samt Lektionen und Trainingsstand entfernt. Dafür gibt es in der Chart-Schule vier Übungen mit echten Tageskursen und vier Lektionen, Long und Short:
    - „Einstieg, Stop, Ausstieg“: Liegen die Bedingungen vor, wo liegt der Stop, wann endet der Trade? Auch Tage ohne Einstieg. Bitcoin, Ethereum, Solana und 45 weitere Coins.
    - „Nach einer Verlustserie“: 5 bis 7 echte Verluste in Folge, dann der nächste Einstieg. Richtig ist Ja. Gezeigt werden alle solchen Stellen, auch wenn wieder ein Verlust folgte (6 Gewinne, 5 Verluste). Sonst käme nach einer Serie scheinbar immer ein Gewinn.
    - „Gewinner halten“: Zwischenstand ab +3, +5 oder +10 R. Richtig ist Nein, solange die Ausstiegsregel nicht erreicht ist. Dazwischen kommen Ausstiegstage, dort ist Ja richtig. Ausgewählt nach dem Zwischenstand, also auch Trades, die danach wieder abgaben.
    - „Wiedereinstieg nach dem Stop“: beginnt mit Bitcoin am 20.06.2023, auch Tage ohne neuen Einstieg.
    - Ergebnisse in R nach Gebühren (0,05 % je Seite), ohne Funding, weil es für die alten Jahre fehlt.
  - Schritt 4 (Mitteilungen) entfällt: Es gibt keine Mitteilungen, auch nicht über GitHub.
  - Einstieg wie im Backtest: an jedem Tag mit 2/2, solange keine Position offen ist. Endet ein Trade, darf derselbe Tagesschluss schon der nächste Einstieg sein. „Lage“ zeigt, ob die Strategie gerade eine Position offen hätte (Richtung, seit wann, Einstieg, Stop, Ausstiegsmarke für den nächsten Tagesschluss). Der Knopf zum Rechner erscheint nur für Bitcoin und Ethereum, nur für den Einstieg zum letzten Tagesschluss und nur bis zum nächsten.
  - Rechner, Modus „Trendfolge (Übung)“: Richtung, Einstieg und Stop kommen von der Strategie und sind nicht änderbar. Keine Checkliste, kein Ziel, keine 1:2-Sperre. Risiko höchstens 1 %, Hebel höchstens 5x. Liquidation näher als 3 × Stop-Abstand: Warnung, vor dem Stop: gesperrt.
  - Journal: Die App beendet diese Übungen selbst (Stop oder 10-Tage-Ausstieg), selbst beenden geht nicht, nur löschen. Ergebnis in R nach Gebühren und echtem Funding, fehlende Stunden werden genannt. Eigene Statistik, zählt nicht zum Monatsziel.
- „Markt“ zeigt ganz oben klein die Termin-Ampel mit dem nächsten Termin. Ein Tipp öffnet den Kalender.
- „Markt“: Die Kurse von Bitcoin und Ethereum sind live und werden jede Sekunde aufgefrischt, dabei steht „live“. Fällt die Verbindung aus, gilt wieder der normale Abruf (rund alle 30 Sekunden) mit Altersangabe. Die anderen Werte bleiben bei 5 Minuten, öfter liefert die kostenlose Quelle sie nicht zuverlässig.
- Chart-Schule: Alles, was auf Strategie 1 (4-Stunden-/1-Stunden-Chart, Bestätigungskerze, 1:2, Seitwärts-Short) oder dem Daytrading beruhte, ist entfernt, samt Punktestand: die Übungen „Marktphase erkennen“, „Trade planen“, „Range handeln“, das Daytrading-Training und die Lektionen „Pullback und Bestätigungskerze“, „Zu spät“, „Stop und Ziel“, „Ausbruch zum US-Start“, „Enger Stop, hohe Gebühren“. Es bleiben die Trendfolge (vier Übungen, vier Lektionen) und acht Lektionen „Charts lesen“ mit reinen Merksätzen, ohne Handelsregeln und ohne Übung. Ersetzt alle früheren Punkte zu diesen Übungen und Lektionen.
- Grund für den Schritt: „Seitwärts“ war oft falsch, z. B. bei Bitcoin am 26.07.2024 um 18 Uhr. Die Einstufung verglich die EMAs nur mit dem Stand 10 Kerzen davor. Sie ist ganz aus der App entfernt. „Lage“, Rechner und Regelwerk haben sie nicht benutzt.
- Regelwerk neu: Regeln der Trendfolge (Strategie 4) und die Grundregeln: höchstens 1 % Risiko, isolierte Margin, Hebel höchstens 5x, Liquidation mindestens 3 × Stop-Abstand, Stop nie weiter wegschieben, kein Trade aus FOMO, jedes Signal der Strategie nehmen, in der Übungsphase keine Trades außerhalb der Strategie, Regeln nicht ändern. Alle anderen Abschnitte sind entfernt. Die Sperren beim eigenen Trade im Rechner bleiben (1:2 nach Gebühren, ein Trade gleichzeitig, Schluss nach 2 Verlusten am Tag, halbes Konto).
- Rechner: startet immer mit „Trendfolge (Übung)“. „Eigener Trade“ mit Ohne Hebel, Mit Margin und K-Perps bleibt samt 1:2-Sperre. Die Trendfolge rechnet immer in Dollar, dort fehlt der Schalter €/$. Coin, Art zu handeln und Währung des eigenen Trades bleiben dabei unverändert.
- PbD-Strategie (Volumenprofil-Formen P, b, D): zuerst nur Daten, Regeln, Tests und Backtest. In der App gibt es dazu nur „Linien von gestern“ (siehe unten).
  - Daten: Kraken Futures PF_XBTUSD ab 01.01.2023, Tag 0 bis 24 Uhr UTC. Profil aus Minutenkerzen, Volumen gleichmäßig über Hoch bis Tief verteilt (Näherung). 50 Preisstufen je Tag, fest; 30 und 100 nur zum Vergleich.
  - Linien nur vom Vortag. POC ist die Mitte der Stufe mit dem meisten Volumen, Value Area 70 %: vom POC aus immer den größeren Nachbarn dazu. VAH und VAL sind deren Ränder.
  - Form: P = Eröffnung im unteren und POC im oberen Drittel, b = umgekehrt, D = POC im mittleren Drittel, sonst unklar und kein Trade.
  - A (P, Long): Schluss unter dem POC, dann Schluss wieder darüber, an dem Tag noch kein Schluss unter dem VAL. Stop 0,05 % unter dem Tief des Rücksetzers, Ziel Vortageshoch. B (b, Short) gespiegelt.
  - C (P gescheitert, Short): zwei Schlüsse in Folge unter dem VAL, eine der beiden Kerzen mit mindestens 1,5 × dem Durchschnittsvolumen der 20 Kerzen davor. Signal ist genau der zweite Schluss. Stop 0,05 % über dem VAL, Ziel Vortagestief. D (b gescheitert, Long) gespiegelt.
  - E (D, Short): Docht über dem VAH, Schluss darunter. Stop 0,05 % über der Dochtspitze, Ziel POC. F (D, Long) gespiegelt am VAL. Höchstens 2 Trades je Rand und Tag. Nach zwei Schlüssen in Folge außerhalb der Value Area ist das D vorbei, gezählt ab 0 Uhr UTC.
  - Für alle: nur Schlusskurse, Einstieg zum Schluss der Signalkerze, diese muss ab 17 Uhr und vor 23 Uhr deutscher Zeit schließen, kein nachträglicher Einstieg. Weg zum Ziel mindestens 1,5 × Weg zum Stop (vor Gebühren). Eine Position gleichzeitig. Stop vor Ziel. Bei einem Sprung über den Stop zählt die schlechtere Eröffnung. Offene Position um 23 Uhr schließen. Vergleich: ganzer UTC-Tag.
  - 1 R ist der Weg zum Stop, Gebühren (0,05 % je Seite) kommen dazu, ein Stop kostet also mehr als 1 R. Funding fehlt.
  - Falls die Übung kommt: Form vor dem Chart wählen, bis 17 Uhr alles sichtbar, danach Kerze für Kerze. Knopf „Heute kein Trade mehr“, danach zeigen, ob die festen Regeln noch einen Trade hatten.
  - Regeln nicht ändern, nicht optimieren und nicht die beste Variante aussuchen.
- Auswahl im Tab „Chart“ (27.12.2026, ersetzt den Schalter „Linien von gestern“): Knopf mit Pfeil, immer zu sehen. Aus, Trendfolge (1T, alle drei Coins), Linien von gestern (nur Bitcoin, 15m). Immer nur eine, sie bleibt gespeichert.
  - Antippen stellt die passende Zeiteinheit ein. Passt der Coin nicht, ist der Eintrag grau mit Grund. Wer danach selbst eine andere Zeiteinheit wählt, sieht den normalen Chart; zurück auf der passenden ist die Auswahl wieder da.
- „Trendfolge“ im Chart: zeigt nur, was gerade zählt. Regeln, Rechnung und Tageskerzen sind dieselben wie im Test. Kurse von Kraken Futures in Dollar, Indikatoren sind dabei aus.
  - Kein Trade offen: 20-Tage-Hoch, 20-Tage-Tief, EMA200 mit Preis. Die nicht erlaubte Seite ist blass.
  - Trade offen: Einstieg, fester Not-Stop, 10-Tage-Marke als Treppe seit dem Einstieg, Stand in R zum letzten Tagesschluss vor Kosten. Kein Kursziel.
  - Getrennt: „Trade nach den Regeln“ und „Dein Übungs-Trade“ (Stand nach Kosten). Für Solana gibt es keine Übungs-Trades.
  - Marken nur aus abgeschlossenen Tagen, mit Tag und Uhrzeit (deutsch) des Tagesschlusses, für den sie gelten. Die laufende Kerze heißt „noch nicht geschlossen“. Vor dem Tagesschluss nie „Signal“. Nur der Not-Stop zählt sofort bei Berührung.
  - Ein neues Signal gilt bis zum nächsten Tagesschluss, mit Knopf zum Übernehmen in „Lage“. Danach steht ohne eigene Übung „Einstieg verpasst, auf das nächste Signal warten“. Endet ein Trade und beginnt am selben Tag ein neuer, steht beides da.
  - Fehlt nach dem Tagesschluss die neue Tageskerze: „keine aktuellen Daten“, ohne 10- und 20-Tage-Marken, EMA200 und Stand. Einstieg und Not-Stop bleiben. Fehlen zwei Tage oder mehr oder die ganze Datei, gibt es gar keine Marken.
  - Gewünschter Satz klein unten auf der Karte: „Im Test im Plus, aber kein sicherer Beleg. Zur Übung.“
- „Linien von gestern“ (Tab „Chart“, nur Bitcoin und 15 Minuten, über die Auswahl):
  - POC orange, VAH und VAL lila, jeweils mit Preis. Dieselbe Rechnung wie im Backtest: 50 Stufen, 70 %, Tag ab 0 Uhr UTC. Dazu die Form (P, b, D oder unklar) mit kurzer Begründung.
  - Kerzen und Linien kommen beide von Kraken Futures (PF_XBTUSD), in Dollar. Startansicht: gestern und heute. Zoomen und Schieben ändern die Linien nie.
  - GitHub holt die Daten alle 30 Minuten (Minute 7 und 37), kostenlos. Fällt ein Lauf nach Mitternacht aus, holt der nächste ihn nach. Die laufende Kerze kommt live.
  - Linien nur, wenn sie wirklich von gestern sind und keine Minute fehlt. Sonst „keine aktuellen Daten“, auch bei offener App nach dem Tageswechsel.
  - Lücken in den Kerzen werden markiert und nie mit geschätzten Werten gefüllt.
  - Kein Hinweis auf Testergebnisse in der App. Die früheren Sätze zu Backtest und Zufallspreisen sind auf Wunsch entfernt (27.12.2026). Die Ergebnisse stehen nur in den Projektnotizen.
  - Keine Signale, keine Handelsempfehlung, keine weiteren PbD-Funktionen.
  - GitHub schaltet Zeitpläne öffentlicher Projekte nach 60 Tagen ohne Aktivität ab. Läuft 6 Stunden nichts, sagt die App das auf „Markt“ und bei den Linien und zeigt den Weg zum Einschalten.
- PbD, eine Zusatzregel nur im Backtest (27.12.2026), nicht in der App: Retest nach gescheitertem b (Long). Signal wie Setup D, aber ohne Einstieg. Danach ist am selben UTC-Tag die erste Kerze der Einstieg, deren Tief den VAH berührt oder unterschreitet und die darüber schließt. Schließt vorher eine Kerze unter dem VAH, verfällt die Idee. Stop 0,05 % unter dem Tief der Einstiegskerze, Ziel Vortageshoch, Weg zum Ziel mindestens 1,5 × Weg zum Stop. Retest nach gescheitertem P (Short) gespiegelt am VAL.
  - Festlegungen: Nur der erste Retest zählt. Liegt er in Variante 1 vor 17 Uhr oder scheitert er an der 1,5-Regel, ist die Idee verbraucht. Ein neuer Ausbruch am selben Tag ist eine neue Idee. Die Regel ist allein gerechnet, ohne die Setups A bis F.
- Tab „Chart“: Unter dem Kurs an der rechten Seite läuft die Zeit bis zum Schluss der laufenden Kerze, in allen Zeiteinheiten. Fehlt die laufende Kerze, steht dort nichts.
- Footprint (Tab „Chart“, nur Bitcoin und 15 Minuten, mit und ohne „Linien von gestern“): die letzten drei Kerzen als Tabelle, je Preisstufe links aktiv verkauft und rechts aktiv gekauft, in BTC.
  - Der Chart hat immer mehr Fläche. Der Footprint liegt darunter zum Runterscrollen, der Knopf „Footprint ↓“ springt hin. In der Großansicht ist nur der Chart da.
  - Quelle sind die einzelnen Trades von Krakens Spotmarkt, in der gewählten Währung, direkt vom Gerät geladen. Futures-Trades gibt Kraken nicht an Browser frei. Unter „Linien von gestern“ (Futures-Kerzen) steht derselbe Spot-Footprint in Dollar, mit dem Hinweis „Spotmarkt, nicht Futures“ (Wunsch vom 27.12.2026). Gemessen über 7 Tage: Schlusskurse Spot und Futures im Median 4 $ auseinander, bei 95 % der Kerzen höchstens 13 $. In einer Tabelle werden Spot und Futures nie gemischt.
  - Höchstens sechs Zeilen. Die Preisstufe ist die kleinste, mit der das passt. Farbig ist die größere Seite, der Rahmen zeigt die Stufe mit dem meisten Volumen, Delta ist gekauft minus verkauft.
  - Gezeigt wird erst, wenn alle Trades der drei Kerzen da sind. Nichts wird geschätzt. Das „?“ erklärt das Lesen. Keine Signale.
- Retest-Tests (Journal unter „Übung“, eigener Bereich): Einen Long oder Short aus „Linien von gestern“ als Test ins Journal nehmen und sehen, wie tief der Retest ging. Gewünschte Ausnahme von „keine weiteren PbD-Funktionen“ (27.12.2026). Keine Signale, keine Empfehlung.
  - Knopf „Als Test ins Journal“ im Feld des Werkzeugs. Gespeichert werden Einstieg, Stop, Ziel, Uhrzeit, VAH, POC, VAL, Form und eine Notiz. Nur Kerzen von heute (ab 0 Uhr UTC). War die markierte Kerze schon geschlossen, steht „nachträglich“ dabei.
  - Zählt nicht zu Statistik, Monatsziel oder Sperren. Die 1:2-Regel muss nicht erfüllt sein.
  - Die App misst aus geschlossenen 15-Minuten-Kerzen von Kraken Futures: Einstieg erreicht, tiefster Kurs danach gegen den VAH (Short: höchster Kurs gegen den VAL), Stop oder Ziel zuerst, Ziel nach dem Stop doch noch erreicht.
  - Gemessen wird bis zum Ziel, längstens bis 24 Uhr UTC. Die Einstiegskerze zählt nicht zur Tiefe, die Zielkerze schon. Ist die Reihenfolge in einer Kerze unbekannt, steht das da. Fehlt eine Kerze, steht „unvollständig“ da. Nichts wird geschätzt.
  - Übersicht je Richtung: Mitte (Median), Höchstwert, nicht berührt, Anzahl und davon nachträgliche. Nur fertige, vollständige Tests zählen.
  - GitHub hält die Kerzen der letzten 14 Tage bereit. Die Tests liegen nur auf dem Gerät und sind in der Sicherung enthalten.
- Test der Linien ab 2023 (27.12.2026, nur Auswertung, nicht in der App): Drehen POC, VAH und VAL den Kurs öfter als Zufallspreise? Ergebnis: kein Nachweis, weder bei Tag, Woche, Monat, Quartal noch bei Zonen aus zwei Zeiträumen.
  - Regeln: Linien des letzten abgeschlossenen Zeitraums (Tag 50 Stufen, sonst 100, Value Area 70 %, Woche ab Montag, alles UTC). Es zählt die erste Berührung im Folgezeitraum auf Minutenkerzen von PF_XBTUSD. Gedreht: 1 % zurück vor 1 % durch die Linie, auch nach Ende des Folgezeitraums. In der Minute der Berührung zählt nur das Durchlaufen.
  - Zone: zwei Linien aus verschiedenen Zeiträumen, höchstens 0,3 % auseinander, gemessen an ihrer Mitte im Folgezeitraum des kleineren.
  - Vergleich: 500 Zufallspreise je Linie, 0,5- bis 1,5-facher Abstand zum Startkurs, zufällig darüber oder darunter, mindestens 0,25 % von jeder echten Linie weg. Zur Kontrolle dasselbe nur auf derselben Seite. Linien, neben die kaum Zufallspreise passen, zählen nicht zum Vergleich. 95 %-Bereich aus ganzen Zeiträumen. Zu wenig: unter 30 Fälle oder unter 30 Zeiträume.
  - Quote gegen Zufall in %, Unterschied mit 95 %-Bereich: Tag 49,2 zu 51,0 (−4,9 bis +1,4; 1.879 Fälle). Woche 48,0 zu 50,6 (−8,2 bis +2,8; 352). Monat 50,0 zu 44,8 (−6,6 bis +16,9; 88 aus 42 Monaten). Quartal 45,9 zu 43,4 (37 Fälle aus 16 Quartalen, zu wenig).
  - Korrigiert nach dem ersten Lauf: Zufallspreise zählten zuerst nur, wenn auch die echte Linie berührt wurde. Das verzerrt. Gegenprobe mit 24 künstlichen Kursen (jede Minute zufällig gespiegelt): vorher beim Tag −2,1 Punkte Scheinunterschied, danach −0,1.
  - Entscheidung (27.12.2026): Höhere Linien, Zonen und weitere PbD- oder Footprint-Funktionen werden nicht gebaut. Test und Daten bleiben erhalten, um andere Ideen genauso zu prüfen.
- Letzter PbD-Test (Regeln festgelegt am 27.12.2026 vor dem ersten Ergebnis, nur Auswertung, nichts in der App). BTC, Kraken Futures PF_XBTUSD, 01.01.2023 bis 26.12.2026, alles UTC, keine weiteren Varianten.
  - Wochenform: Woche Montag 0 Uhr bis Sonntag 24 Uhr, 100 Stufen, Value Area 70 %, gleiche Drittel-Regel wie beim Tag.
  - Test A: Setups A bis F unverändert (Vortag, 50 Stufen, 15 Minuten, ganzer UTC-Tag, Ausstieg auf 15-Minuten-Kerzen). Filter Trend: Schluss des Vortags über der EMA200 (Tageskerzen ab Februar 2020) nur Long, darunter nur Short. Filter Woche: letzte abgeschlossene Woche P nur Long, b nur Short, D beide, unklar keiner. Entschieden wird nur nach beiden zusammen.
  - Ein Signal, das am Filter scheitert, fällt ganz weg: Es belegt keine Position und zählt nicht zu den 2 je Rand.
  - Zufallsvergleich: Aus allen Signalen, die die eigenen Regeln samt 1,5-Regel erfüllen, bleiben zufällig so viele übrig, wie beide Filter durchlassen. Danach gelten eine Position und 2 je Rand. 10.000 Läufe. Klar besser heißt: Schnitt nach Kosten höher als in mindestens 98,75 % der Läufe.
  - Test B: Linien und Form der letzten abgeschlossenen Woche, Signale auf 4-Stunden-Kerzen, Hoch und Tief der Vorwoche, Volumen gegen die 20 Kerzen davor, 2 Trades je Rand und Woche, eine Position. „An dem Tag“ heißt hier „in der Woche“. Ausstieg auf Minutenkerzen, Stop vor Ziel, bei einem Sprung die schlechtere Eröffnung. Die letzte Kerze der Woche gibt keinen Einstieg, Schluss Sonntag 24 Uhr. Handelswochen ab 02.01.2023 bis 20.12.2026, die Woche ab 21.12. ist nicht abgeschlossen und fehlt.
  - Kosten: 0,05 % je Seite und Funding je Stunde, anteilig vom Einstieg bis zum Ende der Ausstiegskerze. Funding ab 17.12.2025 9 Uhr echt, davor der Durchschnitt der echten Werte bis 26.12.2026 (im Verhältnis zum Einstiegskurs). „Vor Gebühren“ heißt ohne beides. Treffer heißt über null.
  - Zeiträume nach Einstiegstag. 97,5 %-Bereich: 10.000 Ziehungen ganzer Kalenderwochen, auch solcher ohne Trade, Grenzen bei 1,25 % und 98,75 %. Rückgang der Summe in R vom letzten Höchststand.
  - Bestanden nur, wenn alles zutrifft: mindestens 100 Trades, nach Kosten in 2023–2024 und 2025–2026 im Plus, Bereich ganz über null, auch ohne die drei besten Trades im Plus, bei Test A klar besser als Zufall. Zu wenige Trades heißt nicht bestanden.
  - Nur zur Information: Zahl der Wochenformen, Trades ohne Filter je Wochenform und Richtung, Test A mit Einstieg ab 17 Uhr und Schluss um 23 Uhr deutscher Zeit.
  - Ergebnis: A und B nicht bestanden. Zahlen in CLAUDE.md.
- Daytrading-Suche mit fünf Ideen (Regeln festgelegt am 27.12.2026 vor dem ersten Ergebnis, nur Auswertung, nichts in der App). BTC, ETH, SOL, Minutenkerzen von Kraken Futures. Phase 1: Einstiege 2023 und 2024. Phase 2: Einstiege 01.01.2025 bis 26.12.2026, bleibt gesperrt und wird je Idee höchstens einmal geöffnet, nur nach bestandener Phase 1. Je Idee genau eine Version. Programm `scripts/daytrading.mjs`, Tests `tests/daytrading.test.ts`.
  - Alle Ideen: Signale nur auf geschlossenen Kerzen, Einstieg zur Eröffnung der nächsten Minute (gleich Eröffnung der nächsten Kerze). Stop vom Einstiegskurs aus. Ausstieg auf Minutenkerzen ab der Einstiegsminute, Stop vor Ziel in derselben Minute, bei einem Sprung über den Stop die schlechtere Eröffnung, am Ziel genau der Zielkurs. Liegt der Stop näher als 1 % am Einstieg, kein Trade. Short ist immer gespiegelt, „darunter“ heißt also: um denselben Abstand darunter.
  - Ideen 1 bis 4: 15-Minuten-Kerzen, deutsche Zeit. Signalkerzen, die um 17:00 bis 21:00 Uhr schließen (beide zählen mit). Schluss zum letzten Kurs vor 23 Uhr. Ein Signal pro Coin und Tag: Ist der Stop beim ersten Signal zu nah, ist der Tag vorbei. Tag, Vortag und Tages-ATR nach UTC. ATR nach Wilder über 20 abgeschlossene Tageskerzen, Vorlauf ab 01.10.2022.
  - Ideen 1, 2 und 4 nur bei neuem Ausbruch: Die Kerze davor darf die Bedingung in dieser Richtung noch nicht erfüllt haben.
  - Idee 1: Schluss mehr als 0,5 × Spanne des Vortags (Hoch minus Tief) über der Eröffnung um 0 Uhr UTC. Stop 0,5 ATR.
  - Idee 2: Hoch und Tief von 9:30 bis 10:30 Uhr New York, Montag bis Freitag, auch an US-Feiertagen. Schluss außerhalb. Stop am anderen Ende.
  - Idee 3: nur die Kerze, die um 17 Uhr schließt. Schluss mehr als 0,5 ATR über der Eröffnung um 0 Uhr UTC. Stop 0,5 ATR.
  - Idee 4: Schluss gegen den Schluss 16 Kerzen davor, mehr als 1 ATR, Einstieg dagegen. Stop 0,5 ATR, Ziel in der Mitte zwischen beiden Schlusskursen.
  - Idee 5: Regeln der Trendfolge auf 4-Stunden-Kerzen (UTC): Schluss über dem Hoch der 20 Kerzen davor und über EMA 200, Stop 2 ATR(20, Wilder), Ausstieg nach Schluss unter dem 10-Kerzen-Tief zur nächsten Eröffnung. Wie im Tageschart zählt jede Kerze mit erfüllter Bedingung, solange nichts offen ist, auch die, in der ein Trade endet. Ein Signal mit zu nahem Stop fällt weg, das nächste zählt wieder. Jede Phase beginnt ohne Position, was am Ende offen ist, endet zum letzten Kurs der Phase.
  - Kosten: je Seite 0,05 % Gebühr und 0,02 % schlechtere Ausführung. Funding bis 17.12.2025 9 Uhr UTC: 0,03 % am Tag zulasten jeder Position, Long wie Short, anteilig nach Minuten, weil Kraken nichts Älteres liefert. Danach echt, je Stunde anteilig; fehlende Stunden mit dem festen Satz. „Vor Kosten“ heißt ohne alles davon. Treffer heißt über null. 1 R ist der Weg vom Einstieg zum Stop ohne Kosten.
  - Jahre nach Einstieg. Rückgang der Summe in R vom letzten Höchststand, alle Coins zusammen, sortiert nach Ausstieg.
  - Phase 1 bestanden, wenn nach Kosten alles stimmt: mindestens 100 Trades über alle Coins, 2023 und 2024 jeweils im Plus, mindestens 2 von 3 Coins im Plus, ohne die drei besten Trades im Plus.
  - Phase 2: „Bestanden“, wenn im Plus und der 99 %-Bereich des Schnitts über null liegt (10.000 Ziehungen ganzer Kalenderwochen, auch solcher ohne Trade, alle Coins gemeinsam, Grenzen bei 0,5 % und 99,5 %). „Kandidat“, wenn im Plus, aber der Bereich die Null enthält. Sonst „durchgefallen“.
  - Bekannte Schwäche: Beide Zeiträume waren schon Teil früherer Rückblicke, sind also nicht völlig unbekannt.
  - „Mehr als“ heißt: Genau an der Grenze zählt nicht. Zwei Trades von Idee 1 lagen genau dort und waren in je einem der beiden Programme durch Rundung falsch, vor dem Öffnen von Phase 2 behoben, ohne Einfluss auf das Urteil.
  - Ergebnis: Ideen 1 bis 4 fallen in Phase 1 durch, Phase 2 blieb für sie zu. Idee 5 besteht Phase 1 und ist in Phase 2 „Kandidat“, nicht bestanden. Phase 2 ist für Idee 5 verbraucht. Zahlen in CLAUDE.md. Keine weiteren Ideen daraus.
- Freie Daytrading-Suche mit frischen Daten (Vorgehen festgelegt am 27.12.2026 vor dem ersten Ergebnis, nur Auswertung, nichts in der App). Programme `scripts/dt-holen.py`, `scripts/dt_kern.py`, `scripts/dt-suche.py`, Tests `tests/dt_test.py`.
  - Daten: Stundenkerzen, Umsatz, aggressive Käufe und echtes Funding aller USDT-Perpetuals aus dem offiziellen Binance-Archiv, auch später gelöschter Coins. Gehandelt werden je Tag die 40 Coins mit dem höchsten Umsatz der 30 Tage davor, mindestens 30 Tage gelistet, ohne Stablecoins und Indizes. Damit wählt kein Wissen von heute die Coins aus.
  - Suche: Einstiege 2021 bis 2023. Endprüfung: Einstiege 01.01.2024 bis 30.11.2026, gesperrt, wird erst geladen, wenn höchstens drei Regeln feststehen und die Programme geprüft sind, und dann genau einmal benutzt.
  - Daytrading heißt: jede Position endet nach höchstens 24 Stunden. Signal nach dem Schluss einer Stundenkerze, Einstieg zur Eröffnung der nächsten, ein Trade gleichzeitig je Coin. Stop überall gleich: eine übliche Tagesschwankung (Standardabweichung der Stundenrenditen der letzten 30 Tage × √24), das ist 1 R. Kein Trade, wenn das weniger als 1 % ist. Stop zählt ab der Einstiegskerze, bei einem Sprung die schlechtere Eröffnung. Sonst Schluss nach fester Zeit.
  - Kosten je Seite: 0,05 % Gebühr plus schlechtere Ausführung 0,02 % bei BTC und ETH, 0,05 % bei allen anderen. Dazu echtes Funding.
  - Neun Familien, zusammen rund 200 Varianten, Long und Short getrennt gezählt, alle werden gezeigt: Ausbruch über das Hoch von 1, 3, 10, 20 Tagen (ohne Filter, mit Umsatzsprung, mit Bitcoin-Richtung), Umkehr nach heftiger Bewegung, Mitgehen nach heftiger Bewegung, Tageszeit in 4-Stunden-Blöcken, täglicher Vergleich der Coins untereinander (Gewinner, Verlierer, Funding, aggressive Käufe, Umsatzsprung), Nachlaufen hinter Bitcoin, Ausbruch nach ruhigem Tag, extremes Funding, Tagesrichtung ab 16 Uhr UTC.
  - Weiter kommt nur, wer in der Suche alles schafft: mindestens 300 Trades an mindestens 100 Tagen, 2021, 2022 und 2023 jeweils im Plus, auch ohne die fünf besten Wochen im Plus, auch mit doppelten Kosten im Plus, und besser als 95 % der gleichen Trades zu zufällig verschobenen Zeiten. Höchstens eine je Familie, höchstens drei insgesamt, geordnet nach t-Wert der Wochensummen. Dazu wird ausgewiesen, ob der t-Wert auch nach Korrektur für alle Versuche besteht (ganze Wochen gezogen, größter t-Wert aller Varianten, 5 %).
  - Endprüfung bestanden, wenn nach Kosten alles stimmt: im Plus, 99 %-Bereich des Schnitts über null (ganze Wochen gezogen, geteilt durch die Zahl der geprüften Regeln), 2024, 2025 und 2026 jeweils im Plus, ohne die fünf besten Wochen im Plus, mit doppelten Kosten im Plus, und auf Kraken-Kerzen derselben Coins ebenfalls im Plus. „Kandidat“: im Plus, aber nicht alles erfüllt. Sonst „durchgefallen“.
  - Vor dem Öffnen der Endprüfung sucht ein getrennter, strenger Prüfer nach Fehlern in Regeln und Programm, danach prüft er das Ergebnis.
  - Ergebnis der ersten Runde: 206 Varianten, keine kommt weiter, Endprüfung bleibt zu. Zahlen in CLAUDE.md. (Die Begründung war falsch, siehe Korrektur unten.)
  - Zweite und letzte Runde (festgelegt nach der ersten, vor ihrem Ergebnis; Programm `scripts/dt_runde2.py`). Danach ist Schluss, auch wenn nichts besteht. Alle 206 + 16 Versuche zählen gemeinsam bei der Korrektur, sonst gelten dieselben Bedingungen.
    - Acht Kombinationen, 24 Stunden, Long und Short: Ausbruch 20 Tage mit Umsatzsprung und Bitcoin-Richtung; Ausbruch 20 Tage gegen das Funding (Long bei Funding der letzten 24 Stunden unter null, Short bei über 0,03 % je 8 Stunden, also 0,09 %); Umkehr nach mehr als 3 Schwankungen in 4 Stunden mit gleichem Funding-Filter; Ausbruch 3 Tage nur bei den fünf stärksten bzw. schwächsten Coins der letzten 7 Tage in Bitcoin-Richtung.
    - Acht Lernmodelle: Regression (Ridge) und Entscheidungsbäume (LightGBM), Haltezeit 8 oder 24 Stunden (Einstieg 0, 8, 16 Uhr bzw. 0 Uhr UTC), gehandelt wird nur, wenn der erwartete Gewinn das Ein- oder Zweifache der Kosten übersteigt, höchstens die fünf stärksten je Zeitpunkt. Merkmale: Renditen über 1 Stunde bis 20 Tage für Coin und Bitcoin, Abstand zum 20-Tage-Hoch und -Tief, Umsatzsprung, aggressive Käufe, Funding, Schwankung, Marktbreite, Uhrzeit, Wochentag. Jedes Quartal neu gelernt, nur mit Daten, deren Ergebnis vorher feststand. Handel ab 01.07.2021, für 2021 zählt das zweite Halbjahr. Einstellungen fest, nichts abgestimmt.
  - Korrektur nach der unabhängigen Prüfung (27.12.2026, nach dem Ergebnis, vor jeder Endprüfung). Zwei Fehler im Programm, beide behoben, sonst nichts geändert:
    - Der Vergleich mit „zufällig verschobenen Zeiten“ verschob jeden Tag um 1 bis 14 Tage vor oder zurück. Früher verschobene Ausbrüche kauften vor dem Anstieg, der Zufall sah dadurch zu gut aus. Jetzt wird der ganze Signalkalender um eine gemeinsame Strecke verschoben (mindestens 31 Tage, im Kreis) und jeder Coin durch den mit gleichem Umsatzplatz am neuen Tag ersetzt, Tageszeit-Signale auch um Stunden.
    - Den Monatsdateien fehlten einzelne Tage, vor allem 26. bis 28.02. und 1. bis 2.04.2022 bei knapp 50 Coins. Dadurch war die Auswahl der Coins an 63 Tagen zum Teil falsch. Die Tage kommen jetzt aus den Tagesdateien. Echte Lücken bleiben nur bei BNX, ICP und TLM.
    - Folge: Nach den festen Bedingungen kämen drei Varianten weiter statt keiner: „Stärkste brechen aus“, „Funding >0,05 % dagegen“, „Mitgehen 1h>3s“, alle Long, 24 Stunden.
  - Entscheidung (27.12.2026): Die Krypto-Endprüfung ab 2024 bleibt zu, `scripts/dt-holen.py` lehnt diese Monate ab. Die drei Varianten gelten als **nicht belegt** und werden nicht weiter verfeinert. Grund: Ohne jeden Vorteil bestehen bei 222 Versuchen im Mittel rund sieben Varianten die ersten Bedingungen, nach Korrektur für alle Versuche liegt der beste p-Wert bei 0,81, und die Endprüfung würde einen echten Vorteil dieser Größe nur mit 5 bis 16 % erkennen.
- Nasdaq-Test (Regeln festgelegt am 27.12.2026, bevor Nasdaq-Kurse geladen waren, nur Auswertung, nichts in der App). Nasdaq 100 in Minutenkerzen, Zeiten New York, Börsenzeit 9:30 bis 16:00 Uhr, halbe Handelstage und Tage mit fehlenden Minuten fallen weg und werden gezählt.
  - Sechs Regeln, je genau eine Version, Long und Short, höchstens eine Position, abends immer geschlossen. Die ersten drei stammen aus veröffentlichten Arbeiten und werden nicht verändert.
    1. Erste 5 Minuten (Zarattini und Aziz, 2023): Einstieg 9:35 Uhr in Richtung der ersten 5-Minuten-Kerze, Stop am anderen Ende dieser Kerze, Ziel 10 R, sonst Schluss 16 Uhr.
    2. Ausbruch aus dem üblichen Bereich (Zarattini, Aziz, Barbon, 2024): Zu jeder vollen und halben Stunde ab 10 Uhr. Bereich: Eröffnung oder Vortagesschluss (der höhere oben, der tiefere unten) plus/minus die mittlere Bewegung seit Eröffnung zur selben Uhrzeit in den 14 Tagen davor. Kurs darüber Long, darunter Short. Ausstieg, wenn der Kurs zur halben Stunde wieder hinter Bereichsgrenze oder VWAP liegt, sonst 16 Uhr.
    3. Letzte halbe Stunde (Gao, Han, Li, Zhou, 2018): Richtung vom Vortagesschluss bis 10 Uhr, Einstieg 15:30, Schluss 16 Uhr.
    4. Erste Stunde: erster 15-Minuten-Schluss außerhalb der Spanne 9:30 bis 10:30, Einstieg bis 15 Uhr, Stop am anderen Ende, Schluss 16 Uhr.
    5. Tagesrichtung: Kurs um 12 Uhr mehr als 0,5 ATR(20 Tage) von der Eröffnung entfernt, Einstieg in diese Richtung, Stop 0,5 ATR, Schluss 16 Uhr.
    6. Lücke schließen: Eröffnung mehr als 0,5 ATR vom Vortagesschluss entfernt, Einstieg 9:35 Uhr dagegen, Stop 0,5 ATR, Ziel Vortagesschluss, Schluss 16 Uhr.
  - Kosten: 0,02 % je Seite, dazu Ausweis mit dem Doppelten und mit Krakens 0,07 % je Seite. Funding entfällt, weil nichts über Nacht offen bleibt. Ergebnis in Prozent des Einstiegs, dazu in R, wo es einen Stop gibt.
  - Suche: Beginn der Daten bis Ende 2019. Weiter kommt, wer nach Kosten im Plus ist, in mindestens zwei Dritteln der Jahre im Plus, auch ohne die fünf besten Wochen und mit doppelten Kosten im Plus.
  - Endprüfung: 2020 bis 30.11.2026, wird erst geladen, wenn feststeht, wer weiterkommt, und genau einmal benutzt. „Bestanden“: im Plus, 99 %-Bereich über null (ganze Wochen gezogen, geteilt durch die Zahl der geprüften Regeln), ohne die fünf besten Wochen im Plus, mindestens fünf der sieben Jahre im Plus, mit doppelten Kosten im Plus. „Kandidat“: im Plus, aber nicht alles erfüllt. Sonst „durchgefallen“. Der Teil nach der Veröffentlichung der Regeln 1 und 2 wird eigens gezeigt.
  - Datenregeln (festgelegt nach der Prüfung der Kurse, vor dem ersten Ergebnis): Quelle histdata.com, NSXUSD, ein außerbörslicher Kurs auf den Nasdaq 100, Tagesschlüsse gegen Yahoo geprüft (Abweichung meist unter 0,1 %). Ein Tag zählt, wenn mindestens 370 der 390 Minuten da sind, sonst fällt er weg; fehlende Minuten übernehmen den letzten Kurs. Passt in einem Monat der Börsenstart an weniger als 60 % der Tage zur Uhrzeit, fällt der ganze Monat weg (in der Suche: März 2019). Die Quelle hat keinen Umsatz, deshalb ist der „VWAP“ in Regel 2 der einfache Durchschnitt aller Minuten seit Börsenstart. Tageswerte und ATR aus der Börsenzeit. Gezählt wird ab 2011.
  - Ergebnis der Suche: Keine Regel kommt weiter, die Endprüfung bleibt zu. Zahlen in CLAUDE.md.
  - Entscheidung (27.12.2026): 2020 bis 2026 bleibt zu. Keine neuen Märkte, keine neuen Varianten.
