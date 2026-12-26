# Entwurf Phase 1: Grundgerüst, Markt, Rechner, Regelwerk, Hosting

Stand: 26.12.2026. **Vom Nutzer freigegeben am 26.12.2026.** Grundlage: SPEC.md.

## Zweck
Die App soll vor schlechten Trades schützen. Sie wäre gescheitert, wenn sie eine falsche oder veraltete Zahl als aktuell zeigt oder einen Trade besser aussehen lässt, als er nach Gebühren ist.

## Nicht in Phase 1
Journal, News, Kalender, Signale, Chart-Schule, Hilfsfunktion im Internet. Die Tabs dafür zeigen „Kommt in Phase X“, ohne Beispielwerte.

## Wege
1. **Ohne Hilfsfunktion, Daten direkt im Browser (gewählt für Phase 1 und 2).** Einfach, alle nötigen Quellen sind erreichbar.
2. Hilfsfunktion von Anfang an. Mehr Einrichtung ohne Nutzen in Phase 1. Kommt ab Phase 3, vom Nutzer erlaubt.
3. Echte iPhone-App. Kostet eine Apple-Entwicklergebühr und braucht einen Mac. Verworfen.

## Markt
| Karte | Quelle |
|---|---|
| BTC/EUR, ETH/EUR | Kraken Ticker, letzter Preis |
| 24-h-Veränderung | Letzter Preis gegen Kraken-5-Minuten-Kerze von vor 24 Stunden. Nicht das Ticker-Feld `o`, das ist die Tageseröffnung. |
| Marktkapitalisierung (Dollar), Bitcoin-Dominanz | CoinMarketCap global-metrics |
| Angst & Gier (Tacho) | CoinMarketCap fear-and-greed; vor dem Einbau im Browser testen |
| Altcoin-Saison | CoinMarketCap altcoin-season-index |
| Liquidationen, ETF-Zuflüsse, Liquidations-Zonen | Strich, Hinweis „keine kostenlose Quelle“, Link zu CoinGlass |

- Jede Karte: Wert, einfacher Satz, Quelle, Uhrzeit der Daten in deutscher Zeit, Alter.
- Uhrzeit der Quelle verwenden. Liefert sie keine (Kraken Ticker), steht dort „abgerufen um“.
- Laden beim Öffnen, bei Rückkehr in die App und per Knopf. Kurse alle 30 Sekunden, solange die App sichtbar ist.
- Schlägt ein Abruf fehl, bleibt der letzte Wert nur mit deutlicher Markierung „veraltet“ und Alter stehen. Ohne letzten Wert: Strich und Hinweis.
- Als veraltet gilt: Kurse über 2 Minuten, übrige Werte über 60 Minuten.
- Jede Karte lädt einzeln. Eine kaputte Quelle stört die anderen nicht. Unerwartete Antworten gelten als Fehler.
- Keine Ausweichquelle, weil die Quellen verschieden messen.

## Rechner (BTC/EUR)
Standard ist „Ohne Hebel“: nur Long, kein Margin-Zuschlag, Position höchstens halbes Konto. Alles zu Short, Hebel und Liquidation gilt nur für „Mit Margin“.

Eingaben: Kontostand in €, Risiko in % (über 1 % gesperrt), Long/Short, Einstieg, Stop, Ziel. Kurs auf Knopfdruck übernehmbar, aber nur wenn er nicht veraltet ist.

Gebühren für Limit-Order (Maker), Sofort-Order (Taker) und Margin-Zuschlag. Vorausgefüllt sind pauschal Krakens Angaben für die unterste Stufe (mit Stand), sie sind änderbar und als pauschal gekennzeichnet. Beim Trade wählt man Limit- oder Sofort-Einstieg, ohne Wahl gilt Sofort. Der Stop zählt als Sofort-Order, das Ziel als Limit-Order. Ohne Gebühren kein „Trade erlaubt“.

Formeln (E Einstieg, S Stop, Z Ziel, K Konto, V Menge):
- Verlust je BTC = |E−S| + Gebühren(E, S). Gewinn je BTC = |Z−E| − Gebühren(E, Z).
- V = Risiko in € ÷ Verlust je BTC. So bleibt der Verlust **mit** Gebühren höchstens 1 %.
- CRV laut Chart = |Z−E| ÷ |E−S|. CRV nach Gebühren = Gewinn ÷ Verlust.
- Nötige Trefferquote = Verlust ÷ (Gewinn + Verlust), nach Gebühren. Ist der Gewinn ≤ 0: „nicht erreichbar“.
- Rollover (alle 4 Stunden) ist nicht enthalten, die App sagt das dazu.

Hebel: Long 1–5x, Short 2–5x, weil Kraken Short erst ab 2x anbietet. Gewählt wird der kleinste Hebel mit Margin ≤ halbes Konto. Danach muss die Liquidation mindestens 3 × Stop-Abstand entfernt sein, sonst gesperrt. 1x Long ist ein normaler Kauf ohne Liquidation.

Liquidation (Kraken, 40 % Margin-Level):
- Long: E − (K − 0,4 × Margin) ÷ V. Ergebnis ≤ 0: „praktisch keine“.
- Short: Hebel × (K + E × V) ÷ (V × (0,4 + Hebel)).
- Gilt nur, wenn das Konto aus Euro besteht und keine andere Position offen ist. Beides steht am Ergebnis, dazu „grob“.
- Beide Formeln vor dem Einbau an einem Rechenbeispiel von Kraken prüfen.

Sperren mit Begründung: Stop oder Ziel auf der falschen Seite, CRV laut Chart unter 1:2, kein passender Hebel, Menge unter Krakens Mindestmenge, fehlende Werte. CRV nach Gebühren unter 1:1 gibt eine rote Warnung, sperrt aber nicht (vom Nutzer entschieden).

Checkliste zum Abhaken: Marktphase klar, Bestätigungskerze geschlossen, letztes Hoch/Tief nicht im Weg, keine großen News, kein anderer Trade offen, heute weniger als 2 Verluste, nicht „zu spät“. Sie wird bei jedem neuen Trade zurückgesetzt.

Grund des Trades: Pflichtfeld. Wörter wie Kumpel, Hype, lucky, FOMO, Tipp, TikTok, „verpasse“ sperren den Trade. Die App sagt dazu, dass sie nur eindeutige Wörter erkennt.

„Trade erlaubt“ wird erst grün, wenn alles erfüllt ist. „Ins Journal übernehmen“ kommt mit Phase 2.

## Regelwerk
Text aus SPEC.md unter „Mehr“. Hinweis bei „isolierte Margin“: Krakens Formel für Spot-Margin rechnet mit dem Eigenkapital des Kontos. Eine isolierte Einstellung für Spot ist nicht belegt.

## Aussehen
Dunkle Karten, hell nach iPhone-Einstellung, große Zahlen, Tippflächen mindestens 44 px, Abstand für die iPhone-Leiste unten. Farbe nie als einziges Zeichen.

## Technik (Entscheidung Claude)
Vite, TypeScript, wenige Zusatzpakete. Rechenregeln getrennt von der Anzeige. Der Offline-Speicher enthält nur die App, nie Marktdaten als aktuelle Werte. Eingaben bleiben auf dem Gerät. Veröffentlichung über GitHub Pages, nur wenn alle Tests bestehen.

## Prüfung
- Tests für Formeln, Grenzwerte, Sperren, FOMO-Wörter, kaputte und veraltete Daten.
- Angezeigte Werte stichprobenartig mit der Quelle vergleichen.
- Darstellung in iPhone-Größe, hell und dunkel, mit ausgefallenen Quellen.
- Der Nutzer testet auf dem echten iPhone.
