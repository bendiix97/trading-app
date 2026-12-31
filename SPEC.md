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
- Chart: Indikatoren frei wählbar und mit dem Auge aus- und einblendbar, höchstens 3 unter den Kerzen. Werkzeuge mit Stern als Favoriten, die liegen in der schwebenden Leiste über dem Chart (seit 28.12.2026, siehe ganz unten). Zeichnungen bleiben auf dem Gerät, getrennt nach Coin und Währung.
- Fingerbedienung im Chart wie bei TradingView (Wunsch des Nutzers): Nach dem Wischen gleitet der Chart aus, ein Tipp hält ihn an. Zwei Finger zoomen genau so weit, wie sie auseinandergehen, und schieben zugleich. Fadenkreuz mit den Werten der Kerze: Finger kurz halten, dann von überall aus verschieben, Antippen nimmt es weg (vorher kam es bei jedem Tipp). Preisachse ziehen dehnt die Höhe, danach lässt sich der Chart frei nach oben und unten schieben; „Auto“ in der Ecke oder zweimal Antippen der Preisachse passt wieder ein. Neben den Kerzen bleibt höchstens gut die Hälfte leer.
- Zeichnen mit dem Finger wie bei TradingView (Wunsch des Nutzers): Nach der Wahl des Werkzeugs erscheint ein Kreuz. Man schiebt es von überall aus, der Finger verdeckt es nie, ein Tipp setzt den Punkt am Kreuz. Die Zeichnung ist vorher schon zu sehen, zwei Finger zoomen dabei weiter. Nahe an Eröffnung, Hoch, Tief oder Schluss einer Kerze rastet das Kreuz genau auf diesem Preis ein. Long und Short beginnen am aktuellen Kurs. Ziehpunkte lassen sich auch knapp daneben greifen und zeigen beim Ziehen Preis und Zeit. Der Stift zeichnet weiter direkt, mit der Maus klickt oder zieht man wie bisher.
- Long/Short-Werkzeug: Ein Tipp setzt den Einstieg, Stop und Ziel lassen sich ziehen oder eintippen. Zeigt CRV vor und nach Gebühren (Gebühren aus dem Rechner) und die Regel 1:2. Im Chart stehen nur kleine Schilder außerhalb der schmalen Box, damit die Kerzen frei bleiben: „Stop“ und „Ziel“ in Prozent und „netto 1 : …“ mit ✓ oder ✗, ob 1 : 2 nach Gebühren passt (Wunsch vom 27.12.2026). Die Startwerte sind nur ein Anfang, keine Empfehlung. „Im Rechner prüfen“ übernimmt alles, bei Short mit Margin.
- „Als Übung ins Journal“ (27.12.2026, Entscheidung des Nutzers): Der Knopf steht bei Long und Short in jeder Anzeige, für alle drei Coins, in € und $. Ein Tipp trägt den selbst gesetzten Trade als Übung ein, **ohne Checkliste und ohne Grund**. Im Rechner bleibt beides Pflicht.
  - Alle anderen Regeln gelten: Passt 1 : 2 nach Gebühren nicht, ist noch eine Übung offen oder gab es heute schon 2 Verluste, zählt der Trade als Regelbruch. Das steht vor dem Tipp im Feld. Danach prüft die App wie bei jeder Übung mit Kraken-Kursen.
  - Menge aus Kontostand und Risiko im Rechner. Fehlt der Kontostand, fragt das Feld danach, er bleibt auf dem Gerät. Ist der Stop so eng, dass mehr als 5x nötig wäre, wird die Position kleiner, das Risiko liegt dann unter der Vorgabe.
  - Gerechnet wird mit der Art zu handeln aus dem Rechner, sie steht in Klammern hinter dem Ergebnis. Short ohne Hebel zählt als Margin. K-Perps gibt es nur in $, in € zählt dann der Spotmarkt. Kommen die Kerzen von Kraken Futures, gilt immer K-Perp.
  - Derselbe offene Trade lässt sich nicht doppelt eintragen, der Knopf führt dann ins Journal.
- Mitteilungen: Es gibt keine. Der frühere Dienst (6/6, Cloudflare) ist entfernt.
- Bestätigungskerze: Die App nennt die Uhrzeit der Kerze, und „Im Chart zeigen“ hebt sie im 1-Stunden-Chart hervor.
- Chart-Schule: 11 Lektionen mit gezeichneten Beispielen (so beschriftet) und 3 Übungen: Marktphase erkennen, Trade planen, Range handeln. Jede Aufgabe ist ein neuer echter Ausschnitt aus Krakens Futures-Archiv (Bitcoin und Ethereum seit 2020, Solana seit 2022). Eine Stelle kommt erst wieder, wenn alle dran waren. Richtig ist, was die Regeln der Signale zum damaligen Zeitpunkt sagen. Datum und weiterer Verlauf erscheinen erst nach der Antwort. Ausbruch, Retest und Fehlausbruch werden erklärt, sind aber kein Einstieg im Regelwerk.
- Range: Ist der Kurs gerade über den Rand hinausgelaufen, liegt der Stop auch hinter dieser Spitze.
- Rückblicke und Testergebnisse (Trefferquoten, „kein Vorteil“) stehen nicht in der App, nur in CLAUDE.md.
- Übungsmodus: Offene Übungs-Trades prüft die App selbst mit Kraken-Kerzen des gehandelten Paars (1 Minute, bei längerer Pause gröber). Erst muss der Einstieg erreicht sein, dann zählt, ob Stop oder Ziel zuerst kam. Lagen beide in derselben Kerze, zählt der Stop, mit Hinweis. Ist die Reihenfolge nicht sicher, sagt die App das und der Nutzer schließt selbst ab. Die Regelfrage beantwortet der Nutzer danach. Echte Trades beendet die App nie selbst.
- Bilanz im Journal (Wunsch vom 27.12.2026): Ein laufender Übungs-Trade zeigt in R und Geld, wie er gerade steht, als ob er jetzt endet, nach Gebühren. Dazu ein Balken vom Stop über den Einstieg zum Ziel. Der Kurs kommt live von Kraken, sonst aus der letzten Prüfung mit Alter. Was nicht enthalten ist (Funding, laufende Margin-Gebühr), steht dabei. Solange der Trade wartet, gibt es keine Bilanz, nur den Kurs und den Weg bis zum Einstieg. Hat der Live-Kurs Einstieg, Stop oder Ziel berührt, prüft die App erst mit Kerzen und zeigt bis dahin keine Bilanz.
- Bilanz der Trendfolge (Wunsch vom 27.12.2026): Offene Trendfolge-Übungen zeigen R und Geld beim Live-Kurs des K-Perps, nach Gebühren und Funding. Das Funding zählt bis zur letzten fertigen Tageskerze, die Uhrzeit steht dabei. Ein festes Ziel gibt es nicht, deshalb kein Balken, sondern der Ausstieg nach der Regel. Hat die laufende Tageskerze den Stop berührt, steht das statt einer Bilanz da, das Ergebnis kommt mit der fertigen Tageskerze. Fehlt der Live-Kurs oder eine Tageskerze, bleibt der Stand vom letzten Tagesschluss.
- Bilanz unter „Echt“ (Wunsch vom 27.12.2026): dieselbe Rechnung ab dem Einstieg im Journal. Echte K-Perps bekommen den Live-Kurs des K-Perps, Übungen den vom Handelspaar, weil die App sie damit prüft. Ob der Trade bei Kraken läuft, sieht die App nicht, das steht dabei. Erreicht der Kurs Stop oder Ziel, kommt nur ein Hinweis. Echte Trades startet und beendet die App nie.
- „Jetzt selbst starten“ (Wunsch vom 27.12.2026): Startet eine wartende Übung. Als Einstieg zählt der Live-Kurs, nicht der geplante, denn der wurde nie erreicht. Stop und Ziel bleiben, die Gebühr am Einstieg ist die einer Market-Order, das Risiko wird nie größer als geplant. 1 : 2 nach Gebühren, die Liquidation und „2 Verluste am Tag“ werden neu geprüft. Ein Regelbruch steht vor dem Tipp dabei. Im Trade bleibt vermerkt, wann er selbst gestartet wurde und welcher Einstieg geplant war.
- Werkzeug und Übung bleiben gleich (Wunsch vom 27.12.2026): Solange eine Übung offen ist, lässt sich ihr Long oder Short im Chart nicht verschieben, auch nicht über die Felder oder „Rückgängig“. Zum Ändern löscht man die Übung im Journal. Nach „Jetzt selbst starten“ übernimmt das Werkzeug den echten Einstieg aus dem Journal, nicht umgekehrt: Der geplante Kurs wurde nie erreicht. Zusammen gehören sie über Coin, Währung, Richtung und Preise.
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
- Auswahl im Tab „Chart“ (27.12.2026, ersetzt den Schalter „Linien von gestern“): Knopf mit Pfeil, immer zu sehen. Aus, Trendfolge (alle Zeiteinheiten seit 27.12.2026 auf Wunsch, alle drei Coins), Linien von gestern (nur Bitcoin, 15m). Immer nur eine, sie bleibt gespeichert.
  - „Linien von gestern“ stellt beim Antippen auf 15m. Passt der Coin nicht, ist der Eintrag grau mit Grund. Wer danach eine andere Zeiteinheit wählt, sieht den normalen Chart; zurück auf 15m ist sie wieder da. „Trendfolge“ lässt die Zeiteinheit, wie sie ist.
  - Jede Anzeige gibt es in Euro und in Dollar, der Schalter €/$ bleibt immer da (Wunsch vom 27.12.2026). Nichts wird umgerechnet. In Dollar kommen die Anzeigen von Kraken Futures wie bisher. Futures in Euro gibt es bei Kraken nicht, deshalb kommt in Euro alles vom Spotmarkt (BTC/EUR, ETH/EUR, SOL/EUR). Die Werte können sich deshalb unterscheiden.
- „Trendfolge“ im Chart (neu am 27.12.2026, Entscheidung des Nutzers): neutrale Anzeige. Nur 20-Tage-Hoch, 20-Tage-Tief und EMA200 aus den Tageskerzen. **Keine Einstiege, kein Long oder Short, keine Signale, keine Übungs-Trades.** Indikatoren sind dabei aus. Das gilt für die Anzeige selbst. Einen eigenen Long oder Short kann man auch hier zeichnen und als Übung eintragen.
  - Auf jeder Zeiteinheit dieselben Marken. Jeder Tag zeigt den Wert, der beim Tagesbeginn feststand, auch beim Zurückschieben. In Dollar sind auf 1T auch die Kerzen von Kraken Futures, sonst kommen sie vom Spotmarkt. Das steht auf der Karte. In Euro kommen Kerzen und Marken vom Spotmarkt, gerechnet aus den letzten 720 Tageskerzen (EMA200 dadurch höchstens 0,03 % anders als mit dem langen Verlauf, gemessen am 27.12.2026).
  - Nahe Marken kommen mit ins Bild, ferne stehen am Rand mit Preis und Pfeil. So bleiben die Kerzen groß.
  - Eigene waagerechte Linien heißen dort „Deine Linie“ mit Preis, damit man sie nicht mit den Marken verwechselt.
  - Karte: letzter Tagesschluss, über oder unter der EMA200, die drei Marken mit Abstand. Dazu „Nur Werte aus vergangenen Kursen, keine Empfehlung.“
  - Fehlt die neueste Tageskerze: „keine aktuellen Daten“, dann gar keine Marken.
- „Linien von gestern“ (Tab „Chart“, nur Bitcoin und 15 Minuten, über die Auswahl):
  - POC orange, VAH und VAL lila, jeweils mit Preis. Dieselbe Rechnung wie im Backtest: 50 Stufen, 70 %, Tag ab 0 Uhr UTC. Dazu die Form (P, b, D oder unklar) mit kurzer Begründung.
  - In Dollar kommen Kerzen und Linien beide von Kraken Futures (PF_XBTUSD). In Euro kommen beide vom Spotmarkt BTC/EUR, dieselbe Rechnung aus allen einzelnen Trades des Tages. Fehlt ein Trade, gibt es keine Linien. Der Euro-Markt ist kleiner, POC, VAH, VAL und Form können deshalb anders sein, das steht auf der Karte. „Als Test ins Journal“ gibt es nur in Dollar, weil die Tests mit Futures-Kerzen gemessen werden. Startansicht: gestern und heute. Zoomen und Schieben ändern die Linien nie.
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
- Umzug in eine private Ablage (27.12.2026): vom Nutzer abgesagt, das Projekt bleibt öffentlich.
- Freie Hand für Verbesserungen (28.12.2026, Auftrag des Nutzers). Gebaut wurde:
  - Journal: Fertige Trades stehen als Zeile nach dem Monat ihres Endes, neuester Monat offen, antippen zeigt den Rest. Offene Trades und Trades mit offener Regelfrage bleiben ganze Karten oben. Reihenfolge: offen, Ziel, Statistik, Abgeschlossen, Trendfolge, Retest-Tests, Sicherung. Fertige Trendfolge-Übungen stehen nur in ihrem eigenen Bereich, damit die Monatssumme zum Monatsziel passt.
  - Statistik: Verlauf der Summe in R (antippen zeigt den einzelnen Trade), „Größter Rückgang“ vom besten Stand, der Start bei 0R zählt mit. „Aufgeteilt“ nach Coin, Richtung und Regeln, nur wenn es etwas zu vergleichen gibt, mit dem Hinweis auf unter 30 Trades. Eine offene Regelfrage zählt weder als eingehalten noch als gebrochen.
  - Sicherung: Ab 5 neuen oder geänderten Einträgen, oder wenn einer 2 Wochen wartet, steht im Journal eine Zeile mit „Jetzt sichern“. Keine Mitteilung.
  - „Im Chart zeigen“ bei jeder Übung außer der Trendfolge: fester Kasten mit Einstieg, Stop, Ziel und Ende auf Spotmarkt-Kerzen, in der Währung des Trades. Bei „Echt“ kennt die App die Uhrzeit nicht (siehe unten). Hat die App das Ende nicht selbst gefunden, fehlt der Punkt am Ausstieg.
  - Markt: Solana mit eigenem Kurs, wie Bitcoin und Ethereum.
  - Verworfen: Kursalarme (wären Mitteilungen), automatische Hinweise auf Einstiege (Finanzberatung), Fotos im Journal (Speicher auf dem Gerät reicht nicht), Rückgängig nach dem Löschen (die Rückfrage gibt es schon).
- Neue Version der App (28.12.2026): Beim Öffnen lädt sich die App selbst neu, wenn es eine neue Version gibt. Ist sie schon in Benutzung, erscheint nur „Neue Version da. Jetzt laden“, der Knopf bleibt beim Scrollen sichtbar. Unter „Mehr“ steht, von wann die Version ist, mit einem Knopf zum Suchen.
- Weitere Verbesserungen (28.12.2026, freie Hand):
  - „Unterwegs“: Fertige Übungen zeigen, von wo bis wo es in R ging, offene zeigen „Bisher“. Es zählen nur ganze Kerzen zwischen Einstieg und Ausstieg, dazu die beiden Kurse selbst, nach Gebühren. Frühere Übungen holt die App nach, soweit die Kerzen von Kraken zurückreichen. Beendet der Nutzer eine Übung selbst, bleibt der Weg nur stehen, wenn sie gerade eben endete (heute, höchstens 0,2 % neben dem Kurs von jetzt). Nicht bei „Echt“ und nicht bei der Trendfolge.
  - Statistik „Erst im Plus, dann Verlust“: Verluste, die vorher bei mindestens +1R standen, von allen Verlusten mit bekanntem Weg.
  - Kurskarte im Markt und Kopf in der Lage öffnen den Chart dieses Coins.
  - „Im Chart zeigen“ auch bei offenen echten Trades: Einstieg, Stop und Ziel als Linien über die ganze Breite, ohne Zeitpunkt, weil die App ihn nicht kennt. Beendete echte Trades haben den Knopf nicht.
  - Große Termine im Chart: dünne senkrechte Linie mit Namen, bis 1 Stunde je Kerze, 35 Tage zurück und 2 Tage voraus, nur ohne Linien und Trendfolge, aus mit dem Augen-Knopf. Keine eigene Linie für die Pressekonferenz. Ein erster Entwurf mit Uhrzeit und mehreren Zeilen verdeckte zu viele Kerzen.
  - Verworfen: Knöpfe zum Kopieren der Werte für Kraken (das Dezimalkomma könnte dort falsch gelesen werden), Aufteilung nach Wochentag oder Uhrzeit (zu wenige Trades).
- Größerer Chart nach dem Vorbild TradingView (28.12.2026, Wunsch des Nutzers):
  - Coin und Zeiteinheit stecken in einem Knopf („BTC 1h“), der beides aufklappt und sich nach der Wahl schließt. Daneben Kurs, Handelspaar, Stand und Quelle, rechts die Großansicht. In der zweiten Zeile „Anzeige“, Footprint, Indikatoren und Auge. Bei Linien und Trendfolge fehlen Indikatoren und Auge, sie waren dort schon vorher gesperrt. Ist ein Trade aus dem Journal zu sehen, steht er statt der Anzeige in dieser Zeile.
  - Die Werkzeuge schweben als Leiste über dem Chart. Am Griff verschieben, den Griff antippen macht sie zu einem kleinen Knopf. Platz und Größe bleiben gemerkt. Beim Zeichnen steht der Hinweis mit „Abbrechen“ an derselben Stelle.
  - Liegt die Leiste unten, rücken Kerzen und Schilder über sie, solange kein Indikator darunter liegt. Die Zeitachse bleibt immer frei.
  - Footprint und die Karten zu Linien und Trendfolge liegen ganz unter dem sichtbaren Bild (29.12.2026, Wunsch des Nutzers). Der Chart ist damit bei jeder Zeiteinheit und Anzeige gleich hoch. Nach unten führen „Footprint ↓“ oder ein Pfeil. Die zweite Zeile ist 32 statt 44 Punkte hoch, die Tippfläche bleibt 44.
- Noch mehr Platz im Chart und eigenes Stichwort (29.12.2026, freie Hand):
  - Der Chart-Tab hat keine Kopfzeile mehr. Die Währung steht im Aufklappfeld neben den Coins, auch in der Großansicht. Das spart 60 Punkte Höhe. Kommt oben eine Meldung dazu (offline, neue Version), wird der Chart kleiner, statt hinter die Leiste zu rutschen.
  - Das Feld bei Long und Short ist schmal: Name, Knopf ins Journal, Löschen, Schließen und das Ergebnis nach Gebühren in einer Zeile. Ein Tipp auf den Namen klappt den Rest auf (Preise, CRV, Ziel bei 1 : 2, Rechner). Der Zustand bleibt gemerkt.
  - Stichwort im Journal: Jeder Trade außer der Trendfolge kann ein eigenes Wort bekommen, höchstens 30 Zeichen. Schon benutzte gibt es zum Antippen, Groß- und Kleinschreibung wird angeglichen. Unter „Aufgeteilt“ zeigt die Statistik, wie die Trades je Stichwort laufen. Die App schlägt selbst keine Wörter vor, das wäre nah an einer Empfehlung.
- Fibonacci, Zielen und neue Werkzeuge (30.12.2026, Wunsch des Nutzers, Vorbild TradingView):
  - Fibonacci zeigt Farbflächen zwischen den Stufen 0, 0,236, 0,382, 0,5, 0,618, 0,667, 0,786, 1, 1,618 und 2,618. Die Schilder stehen links neben der Fläche, etwa „0,618 (61.610,08)“, bei wenig Platz rechts daneben oder innen. Sie überdecken sich nie, dann fehlt das unwichtigere. Die Fläche ist so breit wie die Bewegung.
  - Nach dem Antippen: „Umdrehen“ tauscht Anfang und Ende, „Bis zum Rand“ verlängert nach rechts, „Ganz zeigen“ dehnt die Preisachse, bis alle Stufen zu sehen sind („Auto“ stellt sie zurück). Eine Farbwahl gibt es hier nicht mehr, jede Stufe hat ihre eigene Farbe.
  - Der Magnet zieht jetzt auch zu Hochs und Tiefs neben dem Kreuz. Bei Long und Short bleibt er schwach und kennt nur die Kerze unter dem Kreuz, damit ein Stop knapp neben ein Tief passt. Er lässt sich beim Zeichnen in der Leiste und im Blatt „Werkzeuge“ ausschalten.
  - Beim Setzen lässt sich der letzte Punkt zurücknehmen. Ein eingerasteter Ziehpunkt übernimmt genau den Preis der Kerze.
  - Neue Werkzeuge: Fib-Erweiterung (Anfang, Ende, Ansatz), Pfeil, Pfad mit beliebig vielen Punkten bis 30 (fertig mit „Fertig“ oder einem zweiten Tipp auf dieselbe Stelle) und Kreis. Eine eigene Preisspanne gibt es nicht, das kann „Messen“ schon. Das Blatt „Werkzeuge“ ist in Gruppen geteilt.
- Volumen-Profil im Chart (31.12.2026, Wunsch des Nutzers, Vorbild „VRVP“ von TradingView):
  - Graue Balken am linken Rand hinter den Kerzen zeigen, zu welchem Preis im sichtbaren Bereich wie viel gehandelt wurde. Nur die Gesamtmenge, der längste Balken ist 40 % der Breite. Beim Schieben, Zoomen und bei neuen Kursen rechnet es sofort neu.
  - An und aus im Blatt „Indikatoren“, die Wahl bleibt gemerkt. Das Auge blendet es mit den anderen Indikatoren aus. Bei „Linien“ und „Trendfolge“ ist es wie alle Indikatoren nicht zu sehen. Es lässt sich nicht antippen und stört weder Wischen noch Zeichnen.
  - Kraken nennt je Kerze nur Menge und Durchschnittspreis, nicht die Menge je Preis. Die App nimmt deshalb feinere Kerzen, als der Chart zeigt (15 Minuten: 1 oder 5 Minuten), und verteilt die Menge jeder Kerze so, dass ihr Durchschnittspreis genau herauskommt. Verglichen mit allen einzelnen Trades aus 11 Stunden (Bitcoin in Euro, 30.12.2026, Stufen von 50 €) lagen 94 % der Menge in der richtigen Stufe, mit 5 oder 15 Minuten 89 %. Kraken gibt von jeder Art nur die letzten 720 Kerzen heraus, weiter zurück wird es gröber. Fällt der Abruf aus, zählen die Kerzen im Chart. Das Blatt nennt es „geschätzt“.
  - Keine Markierungen für POC, VAH oder VAL und keine Deutung.
- Querformat auf dem Handy (31.12.2026, Wunsch des Nutzers):
  - Die Menüleiste steht links senkrecht statt unten. Der Chart hat eine Zeile oben und füllt den Rest. Nichts liegt unter der Leiste, der Kamera oder dem Balken unten.
  - Das Feld zu einer gewählten Zeichnung ist eine Zeile über dem Chartkopf. Bei Long und Short stehen Ergebnis und Warnung zwischen Name und Knöpfen. Felder unter den Kerzen sind höchstens ein Fünftel der Höhe hoch.
  - Alle anderen Bereiche haben zwei Spalten. Markt zeigt die drei Kurse und die vier Werte nebeneinander, Lage die drei Coins (auf schmalen Handys zwei). Im Rechner bleibt das Ergebnis rechts stehen, während links getippt wird. „Zurück“ steht oben rechts.
  - Hochformat, Tablet und Computer sind unverändert.
- **31.12.2026, „1 Tag“ und „2 Tage“ im Chart:** Zwei Knöpfe in der zweiten Zeile zeigen genau die letzten 24 oder 48 Stunden bis zum neuesten Kurs.
  - Die Kerzengröße bleibt, wie sie ist: 5m, 15m und 1h gehen mit beiden, 4h mit „2 Tage“. Sonst wechselt der Chart auf die nächste passende: 1m auf 5m (Kraken liefert nur 720 Kerzen, das sind bei 1m 12 Stunden), 4h bei „1 Tag“ sowie 1T und 1W auf 1h.
  - Nochmal tippen schaltet ab, die Kerzen sind dann wieder so breit wie vorher. Selbst zoomen schaltet auch ab. Wischen nicht: Dann sieht man einen Tag weiter hinten, ein Tipp auf den Knopf führt zurück nach vorn.
  - Die Wahl gilt auch nach dem Wechsel von Coin oder Kerzengröße, nach dem Drehen und nach einem Neustart.
  - Bei „Linien von gestern“, „Trendfolge“ und einem gezeigten Trade fehlen die Knöpfe, dort passt sich der Chart selbst ein.
  - Neben den Knöpfen steht „Footprint ↓“ als Symbol, sonst reicht die Zeile nicht. Auf sehr schmalen Handys heißen die Knöpfe „24h“ und „48h“.
- **31.12.2026, „Vortag“ im Chart:** Dritter Knopf neben „1 Tag“ und „2 Tage“. Er zeigt nur den Vortag von 0 bis 24 Uhr deutscher Zeit, wie die Zeitachse (Vorgabe des Nutzers). „Linien von gestern“ und die Tageskerze laufen dagegen weiter von 0 bis 0 Uhr UTC.
  - Kerzengrößen wie bei „1 Tag“. Nochmal tippen oder der Pfeil zum neuesten Kurs führen zurück, mit der Kerzenbreite von vorher. Wegwischen oder Zoomen schaltet den Knopf aus.
  - Nach Mitternacht rückt der Vortag von selbst weiter. Nach einem Neustart beginnt der Chart beim neuesten Kurs.
  - Für den Platz fehlt auf Handys der kleine Pfeil am Knopf „Anzeige“. Handys bis 380 Punkte Breite zeigen „24h“ und „48h“, die kleinsten lassen das Symbol für den Footprint weg.
- **31.12.2026, Handelszeiten der Börsen im Chart (Wunsch des Nutzers):** Ganz oben im Chart steht eine kleine Zeile mit Tokio, London und New York. Gefüllter grüner Punkt: offen, mit Uhrzeit des Schlusses. Leerer Punkt: geschlossen, mit der nächsten Öffnung. In der letzten Stunde davor zählen die Minuten herunter. Alles in deutscher Zeit.
  - Tippen öffnet die Übersicht: wie lange noch, Zeiten des Tages mit der Mittagspause in Tokio, der nächste Feiertag oder kürzere Tag, Quellen und Stand.
  - Die Zeiten rechnet die App nach der Uhr am Ort der Börse. Die USA stellen die Uhr an anderen Tagen um als Europa, dann öffnet New York einige Tage lang um 14:30 Uhr deutscher Zeit.
  - Feiertage und kürzere Tage stammen von den Seiten der drei Börsen (Tokio bis Ende 2027, London bis 1.1.2029, New York bis Ende 2029). Danach steht ein Strich statt einer geratenen Zeit.
  - Nur eine Uhr, keine Deutung und keine Mitteilung. Die Zeile nimmt dem Chart keine Höhe, die Werte der Durchschnitte rücken etwas nach unten.
- **31.12.2026, Übung nachträglich eintragen (Wunsch des Nutzers):** Ein Trade, der schon war, lässt sich mit Long oder Short im Chart eintragen. Die App findet Einstieg und Ende selbst, das Journal zeigt die Bilanz sofort.
  - Beginn ist die Kerze an der linken Kante des Werkzeugs. Ist sie fertig und war der Kurs seitdem am Einstieg, fragt „Als Übung ins Journal“: „Ja, ab 16:00 Uhr eintragen“ oder „Nein, erst ab jetzt“. Sonst gilt wie bisher: ab jetzt.
  - Gezählt wird ab dieser Kerze mit denselben Regeln wie bei jeder Übung: erst der Einstieg, dann Stop oder Ziel, bei beidem in derselben Kerze der Stop. Läuft der Trade noch, geht es mit der Bilanz von jetzt weiter. Ist die Reihenfolge nicht sicher, sagt die App das. Je länger es her ist, desto gröber sind Krakens Kerzen.
  - Datum und Regeln gelten für damals: Ein Regelbruch ist es, wenn 1 : 2 nicht passt, zu der Zeit ein anderer Trade im Journal offen war oder es an dem Tag davor schon 2 Verluste gab. Was heute offen ist, zählt nicht.
  - Im Journal steht „nachträglich“ dabei, mit Uhrzeit des Eintragens und des Beginns. „Aufgeteilt“ in der Statistik trennt vorher und nachträglich eingetragene, weil man den Ausgang schon kannte.
  - Dasselbe zweimal geht nicht. Das Werkzeug zeigt danach das Ergebnis und führt ins Journal.
  - Nur für Übungen, nicht für echte Trades und nicht für die Trendfolge.
