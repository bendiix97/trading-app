# Trading-App – Hinweise für Claude

**Zuerst [SPEC.md](SPEC.md) lesen.** Dort steht der vollständige Auftrag. Bei Widersprüchen gilt SPEC.md samt dem Abschnitt „Änderungen und Entscheidungen“ am Ende.

## Immer beachten
- Einfaches Deutsch, vor größeren Entscheidungen fragen. **Alles hier ist öffentlich: niemals Angaben zu Personen (Name, Beruf, Kenntnisse, Handelsverhalten, Kontodaten) in Dateien, Commits oder Beschreibungen schreiben.**
- Keine unwahren Zahlen. Jeder Wert zeigt Quelle und Alter. Fehlt er: Strich und Hinweis.
- Die App handelt nie und sagt nie „Kaufen“ oder „Verkaufen“.
- Nach jeder Phase auf das Okay des Nutzers warten.
- SPEC.md und diese Datei aktuell halten.

## Stand der Phasen
| Phase | Inhalt | Stand |
|---|---|---|
| 0 | Fragen und Plan | fertig, Entwurf freigegeben |
| 1 | Grundgerüst mit Leiste, Markt, Rechner, Regelwerk, Hosting | gebaut und getestet; Adresse: https://bendiix97.github.io/trading-app/; auf dem iPhone in Benutzung, Funktion abgenommen |
| 2 | Journal | fertig, Nutzer hat danach Phase 3 freigegeben |
| 3 | News & Kalender | fertig, Nutzer hat danach Phase 4 freigegeben |
| 4 | Signale | am 26.12.2026 durch den Tab „Lage“ ersetzt, abgenommen |
| Extra | Tab „Chart“ mit Live-Kurs, Indikatoren, Zeichenwerkzeugen und Long/Short-Werkzeug | fertig, Nutzer hat danach Phase 5 freigegeben |
| Extra | Mitteilungen | entfallen, der Nutzer will keine; nicht wieder vorschlagen |
| 5 | Chart-Schule | fertig, abgenommen; am 26.12.2026 alles zu Strategie 1 und Daytrading entfernt, Regelwerk und Rechner-Start auf Trendfolge umgestellt, abgenommen |
| Übung | Trendfolge im Tageschart („Strategie 4“), Entscheidungen am Ende von SPEC.md | Schritt 1 (Lage) abgenommen; 2 Rechner und Journal abgenommen; 3 Chart-Schule abgenommen; 4 Mitteilungen entfallen (Entscheidung des Nutzers); am 26.12.2026 auf dem iPhone geprüft und abgenommen |
| PbD | Volumenprofil-Strategie P, b, D | Daten, Regeln, Tests und Backtest fertig (26.12.2026). In der App nur „Linien von gestern“ im Tab „Chart“ (27.12.2026, auf dem iPhone geprüft und abgenommen). Dazu Footprint, Zeit bis Kerzenschluss und Retest-Tests im Journal (27.12.2026, auf dem iPhone geprüft und abgenommen). Keine Signale, keine weiteren PbD-Funktionen |

## To-do für später
- [ ] Jeden Herbst die BLS-Termine in `scripts/termine.mjs` ergänzen.
- [ ] Jeden Herbst die Feiertage der Börsen in `src/markets.ts` ergänzen (Seiten stehen dort in `source`), zuerst Tokio für 2028. Danach `CHECKED` anpassen. Ohne sie zeigt die Zeile im Chart einen Strich.
- [ ] Nach 6 Stunden ohne neuen Lauf sagt die App auf „Markt“ und bei den Linien, dass die Aktualisierung steht mit Weg zur Abhilfe. GitHub schaltet den Zeitplan nach 60 Tagen ohne Änderung ab; unter „Actions“ wieder einschalten.

## Rückblick: Wie gut waren die Regeln? (26.12.2026)
Methode: `checkSetup` (inzwischen entfernt) auf dem Archiv `public/kerzen/`, Einstieg zum Schlusskurs, danach Stunde für Stunde, was zuerst kommt (Stop vor Ziel, wenn beides in derselben Kerze liegt). Ein Trade gleichzeitig je Coin, Gewinn +2 R, Verlust −1 R nach Gebühren. Termine nicht berücksichtigt. ± ist der Standardfehler.

| Regeln | Gebühren | Trades | Treffer | R pro Trade |
|---|---|---|---|---|
| 4 Std. / 1 Std. (in der App), seit März 2022 | keine | 1.102 | 32,9 % | −0,01 ± 0,04 |
| | Futures 0,05/0,02 % | 983 | 32,1 % | −0,04 ± 0,04 |
| | Spot, Limit-Einstieg | 422 | 23,2 % | −0,30 ± 0,06 |
| | Spot, Market-Einstieg | 351 | 21,7 % | −0,35 ± 0,07 |
| Tag / 4 Std., seit 2020 | keine | 345 | 35,9 % | 0,08 ± 0,08 |
| | Futures | 325 | 36,6 % | 0,10 ± 0,08 (2. Hälfte −0,04) |
| | Spot, Limit-Einstieg | 210 | 31,0 % | −0,13 ± 0,10 |
| | Spot, Market-Einstieg | 187 | 27,8 % | −0,23 ± 0,10 |
| Woche / Tag, seit 2020 | alle | 34–55 | 32–35 % | −0,02 bis −0,15, zu wenige Trades |

Zweiter Rückblick mit K-Perp-Gebühren und allen Regeln (4 Std. / 1 Std., April 2020 bis Dezember 2026, ein Trade gleichzeitig über alle Coins, Schluss nach 2 Verlusten am Tag, bei +1R Stop auf Einstieg). Funding: letztes Jahr echt, davor der Durchschnitt dieses Jahres. Limit-Einstiege gelten als immer ausgeführt (zu günstig gerechnet).

| Gebühren | Trades | Ziel erreicht | R pro Trade |
|---|---|---|---|
| keine | 956 | 25,8 % | −0,01 ± 0,04 |
| K-Perps Pro, sofort | 874 | 24,6 % | −0,05 ± 0,04 |
| K-Perps Pro, Limit | 899 | 24,8 % | −0,04 ± 0,04 |
| K-Perps normale App 0,25 % | 604 | 20,7 % | −0,17 ± 0,05 |

Ohne Nachziehen des Stops (Pro, sofort): 749 Trades, 32,7 %, −0,02 ± 0,05. Long +0,04 ± 0,06, Short −0,11 ± 0,05. Kein belegter Vorteil.

**Korrektur zum zweiten Rückblick:** Er enthielt auch Seitwärts-Trades, und nach einer fehlenden Stunde im Archiv (23.03.2022, 11 Uhr UTC) waren die 4-Stunden-Kerzen von Bitcoin und Ethereum um eine Stunde verschoben. Neu gerechnet, nur Trend-Trades, richtige Kerzen, Stop bei +1R auf Einstieg (Pro, sofort, mit Funding): alle drei Coins 819 Trades, Ziel 23,9 %, −0,07 ± 0,04 R, bei 1 % Risiko −46 %, größter Rückgang −59 %. Ohne Kosten 893 Trades, −0,03 ± 0,04 R. Nur Bitcoin: 460 Trades, 25,0 %, −0,03 ± 0,06 R, ohne Kosten 535 Trades, +0,02 ± 0,05 R. Long +0,01 ± 0,06, Short −0,11 ± 0,06. Normale App 0,25 %: −0,17 ± 0,05. Eine Stunde Verschiebung änderte das Ergebnis von −0,02 auf −0,07 R, der Unterschied liegt also im Zufallsbereich. Kein belegter Vorteil; belegter Verlust nur bei den hohen Gebühren. Der erste (4 Std./1 Std.) und der dritte Rückblick (Einstieg 1 Std.) sind darauf nicht neu geprüft. Beim Zusammenfassen über Lücken immer nach Uhrzeit gruppieren, nicht `fourHours`.

Dritter Rückblick: nur Long mit Trend im Tageschart, K-Perps Pro (sofort) mit Funding. 16 vorher festgelegte Varianten (Filter: keiner, Kurs über EMA 50, über EMA 200, EMA 20 über 50; Einstieg 4 Std./1 Std. oder Tag/4 Std.; Stop fest oder bei +1R auf Einstieg). Entwickelt mit September 2020 bis 25.12.2024, geprüft mit den zwei Jahren danach. Die Prüfjahre waren für die Grundregeln schon aus den früheren Rückblicken bekannt.
- Einstieg 1 Std.: alle 8 Varianten etwa null, in beiden Zeiträumen.
- Einstieg 4 Std.: alle 8 beim Entwickeln im Plus (+0,33 bis +0,51 R), beim Prüfen −0,18 bis +0,07 R.
- Beste Variante beim Entwickeln (4 Std., Kurs über EMA 200, fester Stop): 79 Trades, 50,6 %, +0,51 ± 0,17 R. Beim Prüfen: 18 Trades, 33,3 %, −0,01 ± 0,34 R. Nicht bestätigt, aber auch zu wenige Trades für ein klares Nein. Das meiste Plus stammt aus 2020 und 2021.

## Rückblick Trendfolge Tageschart 20/10 (Vorgabe des Nutzers, 26.12.2026)
Long: Tagesschluss über dem Hoch der 20 Tage davor und über EMA 200, Short gespiegelt. Stop 2 ATR(20, Wilder), Ausstieg bei Tagesschluss hinter dem 10-Tage-Tief/-Hoch. K-Perps Pro 0,05 % je Seite, Funding echt erst ab 17.12.2025, davor Durchschnitt. Nichts optimiert, 2024 bis heute einmal geprüft. Zuordnung nach Einstiegstag, zweite unabhängige Rechnung ergab für 2020–2023 bei BTC und ETH dieselben 46 Trades. R pro Trade nach Kosten, in Klammern 95 %:
- 2020–2023: BTC 24 Trades, +2,18 (−0,39 bis 6,91), davon ein Trade +53,9 R; ETH 24, +1,35 (−0,38 bis 4,16); SOL 9 (erst ab Oktober 2022), +2,63 (−0,73 bis 8,66).
- 2024–heute: BTC 21, +0,41 (−0,39 bis 1,40); ETH 21, +0,55 (−0,08 bis 1,17); SOL 23, +0,01 (−0,42 bis 0,51). Alle drei 65 Trades, +0,31 (−0,07 bis 0,73).
Kein Bruch in den Prüfjahren, aber nicht belegt: Alle Spannen enthalten null, das Plus hängt an wenigen großen Trades. Die Prüfjahre waren durch frühere Rückblicke zu ähnlichen Ausbruchsregeln nicht völlig unbekannt.
Nachgerechnet am 27.12.2026 (gleiche Regeln, Signale ab 14.09.2020, SOL ab 10.10.2022, bis 25.12.2026, dieselben 122 Trades): BTC 45 Trades, 37,8 % Gewinner, +61,9 R, ohne den besten Trade +7,1 R, Konto bei 1 % Risiko +73 %, größter Rückgang 16,5 %; Kaufen und Halten +367 %, Rückgang 77 %. ETH 45, 44,4 %, +44,2 R (ohne besten +14,4), Konto +49 %, Rückgang 10,1 %; Halten +321 %, 79 %. SOL 32, 37,5 %, +23,9 R (ohne besten −2,2), Konto +28 %, Rückgang 11,3 %; Halten +92 %, 79 %.

## Neue Strategie „Trendfolge“ (ausgearbeitet 26.12.2026, noch nicht in der App, Freigabe durch den Nutzer offen)
Nur Long, Tageschart, Entscheidung einmal am Tag nach Tagesschluss (0 Uhr UTC):
1. Ampel: Bitcoin schließt über dem Durchschnitt seiner letzten 200 Tagesschlüsse (gilt für alle Coins).
2. Einstieg: Tagesschluss des Coins über dem höchsten Schluss der 55 Tage davor.
3. Stop: tiefster Schluss der letzten 20 Tage, fest als Order bei Kraken, täglich nachziehen, nie nach unten.
4. Kein Ziel, der Stop beendet den Trade. Größe: 1 % Risiko bis zum Stop, je Coin ein Trade (höchstens 3 gleichzeitig). Position im Mittel 6 %, höchstens 16 % des Kontos, also ohne Hebel und auch mit Spot möglich.

Weicht bewusst vom alten Regelwerk ab (kein festes 1:2, bis zu 3 Trades gleichzeitig).

Prüfung: Entwickelt mit BTC, ETH, LTC, XRP bis 2019 (Tagesschlüsse Coin Metrics, nur zur Auswertung benutzt, nicht im Projekt), 6 Varianten, dann festgelegt. Kosten 0,05 % je Seite, 0,1 % schlechtere Ausführung je Seite, Funding 0,03 % am Tag. Bereich in Klammern: 95 %, ganze Quartale gezogen.
- 14 neue Coins ab 2020 (bis Mai 2026): 236 Trades, 40 % Gewinner, +1,07 R (0,25 bis 2,10). Ab 2022: 128 Trades, +0,84 R (0,08 bis 1,72).
- BTC/ETH/SOL mit Kraken-Stundenkerzen und Stop-Order, 2020 bis 2026: 57 Trades, 51 %, +1,07 R (0,08 bis 2,60), Konto x1,74 bei 1 % Risiko, größter Rückgang 9 %, höchstens 4 Verluste in Folge. Ab 2024: 32 Trades, +0,42 R, rund 4 % im Jahr. 2025 war im Minus. Mit Spot-Gebühren (0,8 %): +0,96 R.
- Andere Einstellungen (20 bis 100 Tage, Filter 100 bis 250 Tage) bleiben im Plus.

Schwächen: Ohne die 5 besten der 57 Trades nur +0,18 R, der typische Trade bringt etwa null. Zufällige Einstiege mit gleicher Ampel und gleichem Ausstieg waren nicht schlechter (+1,35 R), der Nutzen kommt also aus Ampel, Ausstieg und Größe. Mit nur einem Trade gleichzeitig: 28 Trades, +0,57 R (−0,07 bis 1,45). Die getesteten Coins haben alle überlebt, das verschönert. Monatelang kein Signal möglich (2022 keines).

## Rückblick Daytrading (26.12.2026)
Wunsch: 3 bis 6 Trades am Tag, 1:2. Getestet mit 5-Minuten-Kerzen von Kraken Futures (BTC, ETH, SOL, 24.03.2022 bis 26.12.2026, lückenlos), 8 bekannte Strategien (Ausbruch aus der Asien- und US-Start-Spanne, Pullback im Trend, Ausbruch im Trend, Ausbruch mit Volumen, RSI-Umkehr, Vortageshoch-Falle, VWAP im Trend) im 5-, 15- und 60-Minuten-Chart mit Stop 1,5 und 3 ATR = 48 Varianten. Ziel 2 R nach Gebühren, Schluss nach 24 Stunden, Kosten 0,05 % Einstieg, 0,07 % Stop (mit 0,02 % Abweichung), 0,02 % Ziel, ohne Funding. Entwickelt bis Ende 2024, geprüft 2025 und 2026.
- Nach Gebühren: beim Entwickeln 1 von 48 im Plus (+0,005 R), beim Prüfen 2 von 48 (höchstens +0,006 R). Kein Vorteil.
- 5 Minuten mit engem Stop: −0,17 bis −0,27 R pro Trade, kaum anders als Zufall (−0,24 R). 60 Minuten: etwa −0,14 bis +0,01 R.
- Ohne Gebühren 36 von 48 leicht im Plus (höchstens +0,065 R), aber zu wenig für die Gebühren.
- Am nächsten am Wunsch: US-Start-Spanne, 15 Minuten, Stop 3 ATR (Spanne 13:30 bis 14:30 UTC, erster Schluss außerhalb): 3,1 Trades am Tag über alle Coins, −0,02 ± 0,03 beim Entwickeln, −0,01 ± 0,04 beim Prüfen. Nur zum Üben geeignet.

## Suche nach einer besseren Strategie für 1:2 (26.12.2026)
1. 6 Ideen auf 48 K-Perps (Stundenkerzen Kraken Futures seit März 2022, Notierung vor Oktober 2022), 1- und 4-Stunden-Chart, Stop 2 oder 3 ATR, Bitcoin-Ampel, Ziel 2 R nach Gebühren, höchstens 10 Tage. Ausgesucht mit der Hälfte der Coins bis 2024, geprüft mit der anderen Hälfte und mit 2025/2026. Keine Variante hielt. Beste beim Entwickeln: Ausbruch 55, 4 Std., 3 ATR, Long und Short: +0,05 R, andere Coins −0,01 ± 0,09, ab 2025 +0,05 ± 0,10 (3,1 Trades am Tag).
2. Trendfolge (Ampel, 55-Tage-Ausbruch, Stop am 20-Tage-Tief) mit festem Ziel statt Nachziehen, Bereich 95 %:

| Daten | Ziel 1:2 | Stop nachziehen |
|---|---|---|
| 14 Coins ab 2020, Tagesschlüsse | 211 Trades, 53 %, +0,43 R (0,04 bis 0,80) | +1,09 R (0,25 bis 2,12) |
| 48 K-Perps ab 2022, mit Hoch und Tief | 475 Trades, 41 %, +0,16 R (−0,25 bis 0,58) | +0,39 R (−0,12 bis 0,93) |
| davon ab 2025 | 159 Trades, 31 %, −0,14 R | +0,07 R |
| davon BTC, ETH, SOL ab 2022 | 27 Trades, 56 %, +0,53 R (−0,29 bis 1,28) | |

Das ist die beste gefundene 1:2-Strategie, aber nicht belegt. Auch die Trendfolge mit nachgezogenem Stop ist auf den 48 K-Perps schwächer als bei der ersten Prüfung. Die Prüfdaten sind jetzt mehrfach benutzt. Weitere Varianten würden nur Zufallstreffer finden; neue Belege kommen nur aus der Zukunft (Übungsmodus).

## Weitere Rückblicke
Trendregeln im Tageschart (nur Long, Spot-Market-Gebühren; Kurs über EMA 50/100/200, EMA 20 über 50, EMA 50 über 200, Ausbruch 20/10 und 55/20): Bei Bitcoin und Ethereum teils besser als Halten und meist kleinere Rückgänge, aber immer noch 40–80 %. In der zweiten Hälfte bei Solana alle im Minus. Kein belegter Vorteil. Ändern sich die Regeln, Rückblick neu rechnen und die Karte in `src/signalsView.ts` anpassen.

## Datenquellen
Eine Quelle erst einbauen, wenn „kostenlos“, „offiziell“ und „aus dem Browser erreichbar (CORS)“ geprüft sind.

Geprüft am 26.12.2026 mit echtem Chromium von einer github.io-Adresse aus (Safari auf dem iPhone noch nicht getestet):

| Quelle | Daten | Direkt im Browser |
|---|---|---|
| api.kraken.com (Ticker, OHLC, max. 720 Kerzen) | Spot-Kurse, Kerzen | ja |
| wss://ws.kraken.com/v2, Kanal `ticker` | Live-Kurse für „Markt“ und für offene Trades im Journal (`src/livePrices.ts`), Anzeige höchstens einmal je Sekunde, nur solange der Bereich sichtbar ist | ja |
| wss://ws.kraken.com/v2, Kanal `ohlc` | Live-Kerzen für den Chart, Lebenszeichen jede Sekunde | ja |
| wss://futures.kraken.com/ws/v1, Feed `ticker` | Futures-Kurs, Funding, Open Interest, Live-Kurs für echte K-Perps im Journal | ja |
| futures.kraken.com (REST: Kerzen, Instrumente, Liquidationsvolumen) | Futures-Daten; Liquidationen nur als Summe ohne Long/Short | nein (CORS) |
| pro-api.coinmarketcap.com/public-api/v1/global-metrics/quotes/latest | Marktkapitalisierung gesamt | ja, ohne Schlüssel |
| pro-api.coinmarketcap.com/public-api/v1/altcoin-season-index/latest | Altcoin-Saison-Index | ja, ohne Schlüssel |
| pro-api.coinmarketcap.com/public-api/v3/fear-and-greed/latest | Angst & Gier | ja, ohne Schlüssel |
| api.alternative.me/fng | Angst & Gier | ja |
| api.coingecko.com/api/v3/global | Marktkapitalisierung, Dominanz | ja, ohne Schlüssel |
| api.coinpaprika.com/v1/global | Marktkapitalisierung, Dominanz | ja |

- CoinMarketCap bezeichnet den Zugang ohne Schlüssel als für Tests gedacht und unterstützt Browser-Abrufe laut FAQ nicht offiziell. Er kann also wegfallen.
- CoinMarketCap ohne Schlüssel bremst schnell (Status 429). Deshalb Abrufe nacheinander, mit Warten und frühestens alle 5 Minuten.
- Quellen messen verschieden (Dominanz: CoinGecko 55,2 %, CoinPaprika 52,6 %; Angst & Gier: CMC 12, Alternative.me 15). Nie mischen, immer die Quelle nennen.
- Keine kostenlose Quelle gefunden: Liquidationen Long/Short, Liquidations-Zonen, ETF-Zuflüsse. Dort Link statt Wert.
- Geprüft für Phase 3 (26.12.2026), alle ohne CORS-Test:
  - Fed: Sitzungstermine 2027 auf federalreserve.gov (HTML), dazu RSS der Pressemitteilungen. BEA: Kalender als .ics bis Ende 2027 (BIP, PCE). EZB: Termine auf der Webseite.
  - BLS (Inflation, Arbeitsmarkt) verbietet automatische Abrufe der Webseite und antwortet mit 403. Nicht umgehen.
  - Eulerpool hat Erwartung und Ergebnis, braucht einen Schlüssel; eigene Angaben zum Gratis-Umfang widersprechen sich (1.000 Testabrufe bis 100.000 im Monat).
  - News: Cointelegraph verbietet die Weiterverwendung. Crypto Briefing ist gratis nur für private Projekte, öffentliche Anzeige kostet 59 $/Monat (39 $ bei Jahreszahlung). BTC-ECHO hat einen deutschen RSS-Feed, Regeln zur Nutzung noch nicht gefunden.

## Kraken BTC/EUR
- Kraken-API (AssetPairs): Hebel 2–10x möglich, Margin Call 80 %, Zwangsschließung 40 % Margin-Level. Gebührenfelder sind leer, also nicht automatisch abrufbar.
- Spot-Margin, Liquidation Long laut Kraken-Hilfe: Einstieg − (Eigenkapital − 0,4 × Margin) ÷ Menge. Short hat eine andere Formel. Vor dem Einbau auf support.kraken.com prüfen.
- Gebühren laut Kraken, Tier 1 seit 09.07.2026: Spot 0,40 % Maker / 0,80 % Taker, Futures 0,02 % / 0,05 %. Margin: Eröffnung 0,01–0,02 %, Rollover 0,01–0,02 % je 4 Stunden. Jeder trägt seinen eigenen Satz in der App ein.
- Im Futures-Angebot gibt es keinen Bitcoin-Kontrakt in Euro (nur PF_EURUSD enthält EUR).

## Entwickeln
- `npm test` (Rechenregeln, Parser), `npm run build`, `npm run dev`. Veröffentlicht wird über `.github/workflows/pages.yml` bei jedem Push auf `main`, nur nach bestandenen Tests.
- `src/calc.ts` Rechenregeln · `src/sources.ts` Quellen und Prüfung der Antworten · `src/store.ts` Laden und Alter · `src/market.ts`, `src/calculator.ts`, `src/more.ts` Anzeige · `src/journal.ts` Rechenregeln des Journals · `src/journalStore.ts` Speicher auf dem Gerät · `src/journalView.ts` Anzeige des Journals · `public/theme.js` Hell/Nacht vor dem ersten Bild · `public/sw.js` Offline-Start (nur App-Dateien).
- Design: Glas-Look, alle Farben oben in `src/style.css`. Unschärfe nur bei Kopfzeile und Leiste. `-webkit-backdrop-filter` immer vor `backdrop-filter` schreiben, sonst wirft der Build eine der beiden weg.
- Umzug in eine private Ablage: am 27.12.2026 vorbereitet, dann vom Nutzer abgesagt. Das Projekt bleibt öffentlich, die Vorbereitung ist entfernt. Nicht wieder vorschlagen.
- Commits und Pull Requests: keine Links oder Hinweise auf Chats (Wunsch des Nutzers).
- Updates: GitHub Pages erlaubt 10 Minuten Zwischenspeicher. `sw.js` fragt deshalb immer nach, und `checkVersion` in `src/main.ts` zeigt bei neuer Version einen Knopf.
- Kalender: `scripts/termine.mjs` schreibt `public/data/termine.json` (nicht im Repo) vor jedem Bau, auch per Zeitplan (Minute 7 und 37 jeder Stunde, nicht zur vollen oder halben Stunde, da ist GitHub oft überlastet). Fällt eine Quelle aus, bleibt ihr letzter veröffentlichter Stand mit altem Datum. Ampel und Prüfung in `src/calendar.ts`, Anzeige in `src/news.ts`. In der Cloud-Umgebung mit `NODE_USE_ENV_PROXY=1` starten.
- **Jeden Herbst:** BLS-Termine des nächsten Jahres im Skript ergänzen (amtlicher Jahresplan auf whitehouse.gov). Den letzten Dezember stehen lassen: Der Chart zeigt Termine 35 Tage zurück (`chartMarks` in `src/calendar.ts`, Zeichnung `news`). Was eine Quelle von ihrer Seite nimmt, kommt aus dem letzten veröffentlichten Stand. Ohne sie zeigt die Ampel ab Januar 2028 „Unbekannt“.
- GitHub schaltet Zeitpläne in öffentlichen Repos nach 60 Tagen ohne Änderung am Code ab. Dann im Reiter „Actions“ wieder einschalten. Nach drei Tagen ohne neue Daten zeigt die Ampel „Unbekannt“.
- Lage-Tab (ersetzt „Signale“, 26.12.2026): `src/lage.ts` Rechenregeln, `src/lageView.ts` Anzeige für alle drei Coins. Nur nachprüfbare Fakten (Termine, Bewegung, Volumen, Veränderung, Hoch/Tief, 200-Tage-Durchschnitt), keine Einstiege, keine Punktzahl, keine Trade-Empfehlung (ausdrücklicher Wunsch). Eine Strategie kommt erst wieder als Signal hinein, wenn sie auch mit neuen Kursen klar im Plus liegt. Kerzen (1 Stunde, 1 Tag) werden nur bei offenem Tab geladen und nie gespeichert. Die laufende Kerze wird weggelassen, außer beim aktuellen Kurs und beim 30-Tage-Hoch/-Tief. Alte Adressen `#signale…` führen zu `#lage`.
- Trendfolge (Übung): Regeln nur in `src/trend.ts` (gleiche Formeln wie im Backtest, nicht ändern). `scripts/tageskerzen.mjs` schreibt vor jedem Bau `public/data/trend.json` (nicht im Repo): Vergangenheit aus `public/kerzen/`, neue Tage von Krakens Tageskerzen, die zum Archiv passen müssen. Fällt Kraken aus, bleibt der letzte veröffentlichte Stand. Funding je Tag für BTC und ETH (letztes Jahr) steht in derselben Datei. `strategy` spielt die Regeln durch, `standing` liefert Position und Einstieg für Lage und Rechner, `settle` in `journal.ts` beendet Übungen, `trendJournal.ts` verbindet das mit Speicher und Kerzen. Vereinfacht: Am Stop-Tag zählt das Funding des ganzen Tages. Alle 122 Trades (BTC 45, ETH 45, SOL 32) und offenen Positionen bis 25.12.2026 gleich wie im Backtest. Geprüft: alle Werte an 6.126 Coin-Tagen bis 25.12.2026 gleich wie im Backtest. Stop im Backtest: Stundenkerzen, Berührung durch Hoch oder Tief, Ausführung zum Stop oder bei einem Sprung zur schlechteren Eröffnung.
- `src/signals.ts`: nur Bausteine (geschlossene Kerzen, EMA, ATR). Marktphase, „Seitwärts“ und die 6/6-Regeln sind entfernt. Die Seitwärts-Erkennung war fehlerhaft (EMA nur mit dem Stand 10 Kerzen davor verglichen), nicht wieder einbauen.
- Rechner: startet mit „Trendfolge (Übung)“. Dieser Modus rechnet immer in Dollar und mit K-Perps, ohne die gespeicherte Art zu handeln (`own`), den Coin (`ownCoin`) oder die App-Währung zu ändern. Eigener Trade: Checkliste mit drei Punkten, 1:2-Sperre.
- Regelwerk (`src/more.ts`): nur Trendfolge und Grundregeln. Die Trendfolge-Regeln müssen zu `src/trend.ts` passen.
- Long und Short immer beide beachten: Texte, Regeln und Tests gelten für beide Richtungen. Short geht nur mit Margin oder K-Perps.
- K-Perps: Modus `futures`. Gebühren, Margin-Stufen (`europa`, `retail`), Kursschritt und Menge stammen aus Krakens offener Schnittstelle `futures.kraken.com/derivatives/api/v3/` (`feeschedules`, `instruments`, `tickers`), ohne CORS, daher feste Werte mit Stand im Code (`calc.ts`, `coins.ts`, `calculator.ts`). Kurs und Funding live per WebSocket (`perpQuote` in `store.ts`). Übungs-Trades mit K-Perps werden mit den Kerzen von BTC/USD usw. geprüft, weil Futures-Kerzen im Browser nicht abrufbar sind. Das steht dabei.
- Übungsmodus: `src/follow.ts` (Regeln, ohne Netz), `src/watch.ts` (lädt Kerzen, höchstens einmal je Minute und Trade, nur bei sichtbarer App), Anzeige in `src/journalView.ts`. Im Trade: `watch` (Einstieg erreicht, geprüft bis, `seen`: tiefster und höchster Kurs unterwegs, `null` noch keine ganze Kerze, fehlt: nicht bekannt; Auswertung `journey` und `turned` in `src/review.ts`, Nachholen `catchUp` in `src/watch.ts`), `exit.auto` (Herkunft), `exit.rulesKept: null` heißt noch nicht beantwortet.
- Übung aus dem Chart: `src/practice.ts` (Regeln, ohne Netz und Speicher) macht aus Long oder Short einen Trade für das Journal. `chartTrade` und `savedAccount` in `src/calculator.ts` liefern Art zu handeln, Gebühren, Kontostand und Risiko aus dem Rechner. Checkliste und Grund entfallen nur hier (Entscheidung des Nutzers). `startNow` startet eine wartende Übung zum Live-Kurs, im Trade steht dann `manual` (Zeitpunkt, geplanter Einstieg); `follow.ts` zählt nur Kerzen danach.
- Nachträglich eingetragene Übung: `since` am Trade (Beginn, höchstens `createdAt`, nur `uebung`). Alles, was ab dem Eintragen zählt, nimmt `bornOf` aus `src/journal.ts`, nie `createdAt` direkt. `pastStart` in `src/practice.ts` entscheidet, ob der Chart fragt, `pastLocks` prüft die Regeln für damals. In `follow` darf der Einstieg in einer groben Kerze liegen, die vor `since` anfing, Stop und Ziel nicht (unklar). `lookFor` in `src/journalView.ts` springt einmal zum fertigen Ergebnis.
- Bilanz im Journal: `src/balance.ts` (Rechnung und Text, ohne Netz). `journalView.ts` zeichnet nur `[data-live]` jede Sekunde neu. Knöpfe gehören nicht dort hinein, sonst geht ein Tipp verloren. `checkSoon` in `src/watch.ts` zieht die Prüfung vor, wenn der Live-Kurs Einstieg, Stop oder Ziel berührt. Bei der Trendfolge rechnet `trendNow` mit der laufenden Tageskerze (`openFutures(…, '1d')`, `connectDays` in `journalView.ts`) und den fertigen Kerzen aus `trend.json`. Fehlt dazwischen ein Tag, gibt es `null` und damit keine Bilanz.
- Neue Versionen: `public/sw.js` und `src/version.ts` holen die Startseite immer mit `?v=Zeit` und `no-store`. `no-cache` allein reicht nicht: Nach einem Neustart kam trotzdem die alte Startseite aus dem Browser (28.12.2026 nachgestellt). Kurz nach dem Start lädt sich die App selbst neu, später erscheint der Knopf. Dateien unter `assets/` kommen zuerst aus dem Speicher. `public/assets/` enthält zwei Weiterleitungen für die alten Versionen vom 28.12.2026, sie dürfen später weg. Beim Prüfen von Updates den Service Worker anlassen.
- Auswertung im Journal: `src/review.ts` (Verlauf, Aufteilung, Monate, fehlende Sicherung, Ausschnitt für den Chart; ohne Netz und Anzeige), Anzeige in `src/statsView.ts`. Aufgeklapptes merkt sich `fold` in `src/journalView.ts` über `data-k`. `saved` im Speicher: bis wann alles in einer Datei steht, auch nach dem Laden auf einem neuen Gerät.
- „Im Chart zeigen“: `showTrade` in `src/chartView.ts` (vor `setOpen` aufrufen), Zeichnung `review` in `src/chartOverlays.ts`. Echte offene Trades: `end: 'linien'`. `showCoin` öffnet den Chart mit einem Coin, ausgelöst durch jeden Link mit `data-coin` (`src/main.ts`). Solange die Übung zu sehen ist, ruht das passende Werkzeug (`hideTwin`, nur unsichtbar, nie gelöscht) und eine Anzeige mit Futures-Kerzen (`viewBefore`), danach kommt beides zurück.
- Werkzeug und Übung: `src/drawings.ts` hält die Zeichnungen (`zeichnungen-v1`) für Chart und Journal. `toolTrade` und `matchTools` in `src/practice.ts` finden die offene Übung zu einem Werkzeug an ihren Preisen und übernehmen den Einstieg nach einem eigenen Start. `held` in `src/chartView.ts` sperrt das Werkzeug. Wer Zeichnungen außerhalb des Charts ändert, ruft danach `followJournal` oder `keepDrawings` auf.
- Coins: `src/coins.ts` (Paar, Futures, Nachkommastellen, Margin-Zuschlag). Funding kommt über eine kurze WebSocket-Verbindung (`fetchFutures`), als Anteil je Stunde. Der Rechner hat eine eigene Coin-Wahl. Währung: `currency` in `src/store.ts`, Paare über `pairOf`. Im Journal fehlen `coin` und `currency` bei alten Trades, das heißt Bitcoin in Euro.
- Chart: `src/chartTools.ts` reine Regeln und Prüfung des Gespeicherten, `src/chartFeed.ts` Abruf und Live-Verbindung, `src/chartOverlays.ts` eigene Werkzeuge und Indikatoren, `src/chartView.ts` Anzeige. Der Baukasten KLineChart (Apache-2.0, Lizenztexte in `public/lizenzen.txt`) hat eine feste Version, weil `mark` in `chartView.ts` seinen inneren Speicher nutzt. Bei einem Update alle Zeichenwerkzeuge im Browser prüfen. Alles zum Chart wird erst beim Öffnen des Tabs geladen. `chart.resize` ist überschrieben: Ohne Breite (anderer Tab) darf der Baukasten nicht nachmessen, sonst rutscht die Ansicht nach rechts.
- Kopf und Werkzeugleiste im Chart: Aufklappfelder über `dropdown` in `src/chartView.ts`. Die Leiste (`src/chartBar.ts`) merkt sich ihren Platz als Anteil am freien Platz (`bar` in `chart-v1`), damit er auch quer und in der Großansicht passt. Liegt sie unten, sagt `context.floor` den Zeichnungen und der Preisachse, wo Schluss ist. Tipps auf den Griff laufen über `pointerup`, weil der Browser nach dem Ziehen nicht immer einen Klick liefert. Die Höhe des Charts steht in `src/style.css` an drei Stellen als `100dvh` minus alles darüber und darunter: Wer eine Zeile höher oder flacher macht, passt sie mit an.
- Finger im Chart: `src/touch.ts` fängt alle Berührungen auf `#chart-canvas` ab, der Baukasten sieht nur Maus und Trackpad. Tipps und Züge an Zeichnungen reicht `send` an seine inneren Teile weiter (`_chartEvent`, noch ein Grund für die feste Version). Haltezeit, Mindestweg und Ausrollen haben dieselben Werte wie lightweight-charts, die offene Bibliothek von TradingView. Ist die Preisachse von Hand gedehnt (`manual`), darf `updateTrend` sie nicht mit `overrideYAxis` zurücksetzen, sonst springt der Chart bei jedem Kurs. Beim Messen mit CDP: `touchEnd` nennt den Finger, der weggeht, und zwischen letzter Bewegung und Loslassen darf keine Messung liegen, sonst gleitet nichts.
- Beim Zeichnen liegt eine eigene Fläche (`#chart-mask`) über den Kerzen, sonst schlucken vorhandene Zeichnungen den Tipp. Finger steuern dort das Kreuz (`aim` in `src/touch.ts` und `src/chartView.ts`), Maus und Stift laufen über die Zeiger-Ereignisse der Fläche. Gesetzte Punkte werden als Zeit und Preis gemerkt, nicht als Bildpunkte, sonst wandern sie beim Zoomen. `snap` rechnet ohne Runden, damit ein eingerasteter Preis genau stimmt. Zeichnungen sind gesperrt, bis man sie antippt, damit Wischen nur den Chart bewegt.
- Fibonacci: Stufen, Farben, Schilder und „Ganz zeigen“ in `src/fib.ts` (ohne Netz und Anzeige), gezeichnet von `bands` in `src/chartOverlays.ts`. Die Farbflächen haben `ignoreEvent: ['onPressedMoveStart']`: Antippen wählt aus, Wischen darin bewegt den Chart. Flächen (`below` in `src/chartView.ts`) liegen mit `zLevel: -1` unter den Linien, damit diese antippbar bleiben. `wide` an der Zeichnung: bis zum rechten Rand.
- Magnet: `pull` in `src/chartTools.ts` (Kerze unter dem Kreuz 8 Bildpunkte, Hochs und Tiefs daneben 24, mit der Maus 12, bei Long und Short nur die Kerze). `settle` in `src/chartView.ts` setzt nach dem Ziehen den genauen Preis, weil der Baukasten über ganze Bildpunkte rechnet. Neue Werkzeuge brauchen einen Eintrag in `TOOLS`, `GROUPS` und `ICONS`. Beim Pfad ist `points` unendlich, Obergrenze `MAX_PATH`.
- „1 Tag“ und „2 Tage“: `daysFrame` und `daysView` in `src/chartTools.ts` (Zeiteinheit, Kerzenbreite), `applyDays` und `endDays` in `src/chartView.ts`, gespeichert als `days` in `chart-v1`. `space` ist die Kerzenbreite ohne Zeitraum. Der Baukasten meldet `onZoom` nur beim Zoomen von Hand, nicht bei `setBarSpace`. Die Preisachse ändert ihre Breite erst nach dem Laden, deshalb stellt ein `ResizeObserver` auf der Kerzenfläche nach. Der Baukasten lässt dafür Kerzen bis 0,5 Bildpunkte zu (`DENSE`), Finger nur bis 1. „Vortag“: `dayBefore` und `midnight` rechnen in deutscher Zeit, auch an den Tagen der Zeitumstellung. `placed` heißt, dass er im Bild steht: Nur dann schaltet Wegwischen (`onScroll`, meldet auch eigenes Verschieben) den Knopf aus.
- Querformat auf dem Handy: alles in einer Medienregel am Ende von `src/style.css` (`min-width:560px` und `max-height:500px`, nicht `orientation`: Mit offener Tastatur gilt sonst auch das Hochformat als quer). `--side`, `--right`, `--low` halten Leiste, Kamera und Balken frei, `--room` ist die Höhe des Charts. `.cols` mit zwei Kindern wird quer zu zwei Spalten und tut im Hochformat nichts. Der Build fasst Auswahlregeln zusammen, deshalb quer auch das fertige Paket ansehen. Wer am Aufbau etwas ändert, prüft beide Richtungen und das Drehen.
- Handelszeiten der Börsen: Regeln und Feiertage in `src/markets.ts` (ohne Netz und Anzeige), Zeile `#chart-markets` und Übersicht in `src/chartView.ts` (`paintMarkets`, `marketSheet`). Zeiten stehen in der Ortszeit der Börse. `MARKET_LINE` in `src/chartOverlays.ts` ist die Höhe der Zeile: Wer oben im Chart etwas zeichnet, bleibt darunter. Die Seiten der Börsen verlangen keinen Schlüssel, die App ruft sie aber nie ab.
- Volumen-Profil: Regeln in `src/profile.ts` (ohne Netz und Anzeige), Abruf der feineren Kerzen in `src/profileFeed.ts`, Zeichnung als Indikator `VP` in `src/chartOverlays.ts`, `feedProfile` in `src/chartView.ts`. Die Stufen liegen auf festen runden Preisen. Lägen sie an Hoch und Tief des Bildes, spränge der längste Balken beim Schieben um rund 10 %. `getVisibleRange` zählt links Kerzen außerhalb des Bildes mit, deshalb immer `inView`. `vwap` an der Kerze ist Krakens Durchschnittspreis: `profile` verteilt die Menge so, dass er genau herauskommt, ohne ihn gleichmäßig. `tests/profil.json` enthält Kerzen und alle Trades aus 11 Stunden, je 50-Euro-Stufe gezählt. In der richtigen Stufe liegen 94 % (1 Minute), 89 % (5 und 15 Minuten), ohne Durchschnittspreis bei 15 Minuten 83 %. Der stärkste Preis stimmte dort sicher nur mit 1-Minuten-Kerzen, deshalb kein POC daraus ableiten.
- Übungen zur Trendfolge: `src/trendTasks.ts` (Aufgaben, richtig ist immer, was `src/trend.ts` sagt), Anzeige in `src/schoolView.ts`, gezeigte Stellen in `schule-trend-v1`. Bitcoin, Ethereum und Solana kommen aus `data/trend.json`, die anderen aus `public/training/`. Bei Serien und Gewinnern nie nach dem Ausgang auswählen, sonst lehrt die Übung etwas Falsches.
- Ohne Kopfzeile im Chart: `body.on-chart` (gesetzt in `route()`), der Titel bleibt nur fürs Vorlesen. Die Währung im Chart sind `[data-chart-money]` in `#pick-menu`, sonst `[data-currency]` oben. Meldungen oben kosten Höhe über `--note`. Das Feld `#selected` hat bei Long/Short die Klasse `compact`, solange `details` in `chart-v1` nicht gesetzt ist.
- Stichwort: `tag` am Trade (`cleanTag`, `tagsOf` in `src/journal.ts`). Es kommt vom Nutzer, also immer mit `esc` ausgeben.
- Auswahl im Chart: `VIEWS` in `src/chartTools.ts`, gespeichert als `view` (das alte `lines: true` wird übernommen). Trendfolge im Chart: **neutral, nie Einstieg, Long, Short oder Signal** (Entscheidung des Nutzers, ein Test prüft die Wörter). `src/trendChart.ts` liefert 20-Tage-Hoch, 20-Tage-Tief und EMA200 als Treppen mit dem Wert, der an jedem Tag feststand; `src/trendCard.ts` ist die Karte; `marksAt`/`seen` in `src/chartOverlays.ts` wählen den Wert am rechten Bildrand, `widen` den Preisbereich. `tests/trendTrades.json` enthält alle 122 Übungs-Trades aus dem getrennten Programm `scripts/trend-gegenprobe.py` und prüft `src/trend.ts`. Auf 1T kommen die Kerzen aus den Futures-Tageskerzen, sonst über `chartFeed.ts` vom Spotmarkt. klinecharts kopiert `extendData`, deshalb dort nur einfache Objekte, keine Map.
- Anzeigen in Euro (`euro()`, `futuresOn()`, `linesFile()` in `src/chartView.ts`): `cur()` ist immer die gewählte Währung. In Euro kommen die Kerzen aus `src/chartFeed.ts`, die Trendfolge-Marken aus der Quelle `btc1d`/`eth1d`/`sol1d` (`needCandles`), die Linien aus `public/data/linien-eur.json` (`scripts/linien-eur.mjs`, Quelle `linienEur`, gleicher Aufbau wie `pbd.json` ohne Kerzen). Krakens Tagesliste enthält die laufende Kerze: `trendView` zählt nur, was beim Abruf schon geschlossen war. Das Skript holt einen Tag nur einmal (danach aus der veröffentlichten Datei) und prüft die fortlaufenden Trade-Nummern.
- Schilder an Long und Short (`positionTool` in `src/chartOverlays.ts`): außerhalb der Box, sonst innen; oben bleiben die Werte der Durchschnitte frei (`legendHeight`), am Rand die Marken der Trendfolge (`context.edge`).
- Linien von gestern: `scripts/pbd-linien.mjs` schreibt vor jedem Bau `public/data/pbd.json` (nicht im Repo) mit den Rechenregeln aus `src/pbd.ts`. Jeder Lauf rechnet „gestern“ (UTC) neu, ein ausgefallener holt sich so nach. `run` ist der letzte Lauf bei GitHub, `checked` der Stand von Kraken. Prüfung, Lücken, Gültigkeit: `src/linien.ts`. Laufende Kerze: `src/futuresFeed.ts` über `wss://futures.kraken.com/ws/v1`, Kanal `candles_trade_15m`; fällt er weg, bleibt die Datei mit Alter. Fehlende Kerzen nie ergänzen, halb gesehene fallen weg. Indikatoren sind in dieser Ansicht aus (zu wenige Kerzen, Lücken).
- Footprint: Regeln in `src/footprint.ts`, Abruf und Anzeige in `src/footprintView.ts`. Kraken „Trades“ liefert höchstens 1.000 je Abruf und den letzten Trade beim nächsten Abruf noch einmal, deshalb zählt jede Nummer nur einmal. Lädt beim Öffnen, danach alle 5 Sekunden, solange die Karte zu sehen ist. Die Höhen in `style.css` (`.with-foot`) halten den Chart größer als den Footprint; bei mehr Zeilen (`MAX_ROWS`) neu prüfen.
- Retest-Tests: Regeln und Messung in `src/retest.ts` (ohne Netz und Anzeige), Bereich im Journal und Abruf in `src/retestView.ts`, Knopf in `src/chartView.ts`. Kerzen aus `public/data/pbd-14.json` (`history` in `scripts/pbd-linien.mjs`, nicht im Repo). Im Speicher `journal-v1` und in der Sicherung als `tests`, das Feld fehlt in älteren Sicherungen.
- Texte in der App: keine Testergebnisse der Strategien, Ausnahmen nur nach Rückfrage. Auch keine Hinweise wie „war bisher kein Vorteil“ (Wunsch des Nutzers). Sie stehen nur hier.
- Chart-Schule: `src/lessons.ts` Lektionen (gezeichnete Schemas), `src/schoolChart.ts` Kerzenbilder als SVG, `src/schoolView.ts` Anzeige. Die Lektionen „Charts lesen“ (ohne `course`) enthalten keine Handelsregeln, ein Test prüft das. `forgetOld` löscht den Stand entfernter Übungen.
- Archive aus Krakens offiziellem Futures-Archiv (`futures.kraken.com/api/charts/v1`, ohne Schlüssel, kein CORS), Preise in Dollar: `public/training/` (Tageskerzen der 45 weiteren Coins, `scripts/training.mjs`, gelesen von `src/archive.ts`) und `public/kerzen/` (Stundenkerzen, `scripts/kerzen.mjs`). `public/kerzen/` lädt die App nicht mehr, `scripts/tageskerzen.mjs` und Tests brauchen es aber für die Vergangenheit.
- App-Texte: nur, was man beim Benutzen braucht. Keine Begründungen zur Entwicklung.
- Neue Datenquelle: Adresse auch in der Content-Security-Policy in `index.html` eintragen.

## PbD-Strategie (Backtest vom 26.12.2026)
- `src/pbd.ts` Regeln (die App nutzt nur die Linien und die Form), `scripts/pbd-daten.mjs` holt die Kerzen nach `daten/pbd/`, `scripts/pbd-backtest.mjs` rechnet, `tests/pbd.test.ts` prüft auch, dass keine zukünftigen Kerzen einfließen.
- Test gegen Zufallspreise, Vorlage für andere Ideen: `scripts/pbd-hoeher.mjs` rechnet, `tests/pbdHoeher.test.ts` prüft. Minutenkerzen ab Oktober 2022 liegen gepackt in `daten/minuten`, Lesen und Neuholen in `scripts/pbd-minuten.mjs`. Bei jeder neuen Idee: Regeln vor dem ersten Ergebnis festlegen, Zufallspreise unabhängig vom Ergebnis der echten Linie zählen, `gegenprobe` muss bei null liegen, getrennt nachrechnen, nicht optimieren. Regeln und Ergebnis am Ende von SPEC.md.
- Daten: 1.455 Handelstage, 01.01.2023 bis 25.12.2026, keine Minute fehlt, 15-Minuten-Kerzen gleich wie bei Kraken. Das letzte Jahr wurde mit einem getrennten Python-Programm aus den Minutenkerzen nachgerechnet: alle Trades gleich.
- Nach 0,05 % Gebühr je Seite, in R, 50 Stufen: Variante 1 (17 bis 23 Uhr) 65 Trades, 31 % Treffer, −0,32 im Schnitt (95 %: −0,76 bis +0,12), Summe −20,9, Rückgang 26,1, ohne Gebühr +5,0. Variante 2 (ganzer Tag) 657 Trades, 24 %, −0,61 (−0,75 bis −0,48), Summe −403,6, ohne Gebühr −77,2, jedes Jahr und jedes Setup im Minus.
- 30 und 100 Stufen: Variante 1 −48,4 und −28,6, Variante 2 −369,9 und −408,3.
- Je Setup hat Variante 1 nur 8 bis 13 Trades, das reicht für keine Aussage.
- Zusatzregel Retest (27.12.2026, `scripts/pbd-retest.mjs`, `tests/pbdRetest.test.ts`, nicht in der App), Summe in R, 50 Stufen, mit einem getrennten Python-Programm gleich nachgerechnet. Variante 1: 2023–2024 5 Trades, ohne Gebühr +0,37, mit −2,03; 2025–2026 6 Trades, −0,60 und −3,08, zu wenige für eine Aussage. Variante 2: 2023–2024 23 Trades, −6,11 und −19,77; 2025–2026 39 Trades, −21,86 und −43,13.
- Letzter PbD-Test (27.12.2026, `scripts/pbd-letzter.mjs`, `tests/pbdLetzter.test.ts`, Regeln vorher in SPEC.md festgelegt, Commit 8afb663): **beide nicht bestanden.** Nach Gebühren und Funding: A mit beiden Filtern 216 Trades, 22,7 % Treffer, −0,62 im Schnitt (97,5 %: −0,86 bis −0,39), Summe −134,6, besser als nur 46 % der Zufallsauswahlen. Die Zufallsläufe hatten im Mittel 290 Trades; mit genau 216 Trades 47 %. B 54 Trades, 25,9 %, −0,24 (−0,72 bis +0,27), Summe −13,2 (2023–2024 −18,0, 2025–2026 +4,8, ohne die drei besten −24,6), zu wenige Trades. Getrenntes Python-Programm: alle Trades gleich. Die Daten sind mehrfach benutzt, keine weiteren PbD-Tests.
