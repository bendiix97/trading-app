# Entwurf Phase 2: Journal

Freigegeben am 26.12.2026.

- **1R** = geplanter Verlust am Stop samt Gebühren. Stop erreicht ist damit −1R, Ziel erreicht ist das CRV nach Gebühren.
- Trades kommen aus dem Rechner. Gesperrte Trades lassen sich eintragen, zählen aber fest als Regelbruch.
- Übung und Echt sind getrennt: Liste, Statistik, Monatsziel und Sperren. Übung ist voreingestellt.
- Der Rechner sperrt zusätzlich, wenn im Journal (gleiche Art) ein Trade offen ist oder am selben Tag (deutsche Zeit) schon 2 Verluste stehen.
- Abschließen: Stop, Ziel oder eigener Kurs. Ziel zählt als Limit-Order, alles andere als Sofort-Order. „Regeln eingehalten“ muss beantwortet werden, ein Satz zum Gefühl ist freiwillig.
- Statistik nur aus abgeschlossenen Trades: Trefferquote, Summe R, Erwartung, längste Verlustserie, Ergebnis nur mit eingehaltenen Regeln. Unter 30 Trades steht dabei, dass das wenig aussagt.
- Monatsziel in R (Standard 6). Erreicht nur ohne Regelbruch im Monat.
- Gespeichert wird nur auf dem Gerät. Beschädigte Daten werden nie überschrieben, sondern beiseitegelegt. Schlägt Speichern fehl, sagt die App es.
- Sicherung als Datei. Laden ergänzt und aktualisiert, löscht nie. Eine fehlerhafte Datei wird ganz abgelehnt.
- Ergebnisse werden immer neu berechnet, nie gespeichert oder aus Dateien übernommen.
- Wege: lokaler Speicher (gewählt); Datenbank im Browser (für diese Menge unnötig); Server (verworfen, Daten bleiben auf dem Gerät).
