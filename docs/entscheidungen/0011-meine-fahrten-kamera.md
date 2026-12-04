# 0011 – Meine Fahrten, Erinnerungen zuverlässig beenden, Kartenknöpfe

- **Datum:** 05.12.2026, 00:00–00:30 MEZ
- **Auslöser (Rückmeldung aus dem Test):**
  - Nach „Alternative suchen“ liefen Erinnerung und Live-Updates weiter.
  - Es gab keinen Ort, um geplante Fahrten zu verwalten.
  - Bei langen Routen fehlte das schnelle Wechseln zwischen Gesamtstrecke und eigener Position.
  - Missverständnis „Routen erst 3 h vorher“: Routen gibt es jederzeit, nur das DBF-Gleis kommt in den letzten 3 h dazu (0010).

## Fehler ✅
- **Ursache:** „Alternative suchen“ (Abweichungsfrage) und „Nein – Alternative suchen“ (Einstieg) beendeten die Begleitung nur in der Oberfläche. Die Erinnerung auf dem Server samt Live-Updates blieb aktiv.
- **Sofortmaßnahme 05.12.2026 00:03:** Bei der betroffenen Erinnerung (Bus 65 ab Weißdornstr., 23:39) wurden die beiden offenen Live-Updates per SQL auf „entfallen“ gesetzt und das Push-Abo gelöscht. Danach waren keine Live-Updates mehr geplant.
- **Fix:** Jedes Ende einer Begleitung stoppt Live-Updates und Erinnerung auf dem Server. Das gilt für Beenden, Alternative suchen, Einstieg verpasst, Fahrt löschen, „Erinnerung stoppen“ und den Start einer anderen Begleitung (`apps/web/src/fahrten.ts`).
- **Nachweis (Playwright und DB):** Eine Erinnerung mit geplantem Live-Update, dann „Begleitung beenden“ in der App. Ergebnis: `status = abgebrochen`, Push-Abo gelöscht, kein Live-Update mehr geplant.

## Meine Fahrten (neuer Reiter „Fahrten“)
- **Gespeichert** werden gemerkte („Merken“ im Verbindungsdetail) und begleitete Fahrten, nur auf dem Gerät (localStorage), zusammen mit der Suche (Start, Ziel, Zeitmodus, Reserve) und den Zugangsdaten der Erinnerung. Ältere Einzelschlüssel `radar.wache.<id>` werden übernommen.
- **Karte je Fahrt:**
  - Zeit, Tag, Dauer, Strecke und Linienkette
  - Status: läuft, wird begleitet, Erinnerung um …/versendet, Live-Updates an
  - Aktionen: Begleiten bzw. Begleitung öffnen, Anpassen (öffnet die Route mit Start, Ziel und Zeit), Erinnerung stoppen, Löschen (mit Rückfrage, stoppt die Erinnerung)
- **Aufbewahrung:** 24 h nach Fahrtende wird die Fahrt automatisch entfernt, wie die Erinnerung auf dem Server.

## Kartenknöpfe
- **„Gesamte Strecke“:** passt die Karte auf die Reise bzw. Fahrt und die eigene Position ein.
- **„Meine Position“:** zentriert die Karte auf die eigene Position (Zoom ≥ 16) und folgt ihr, bis der Nutzer die Karte selbst verschiebt.
- **Sichtbarkeit:** nur bei Route, Begleitung oder Fahrtverlauf; auf dem Smartphone über dem Panel.

## Tests ✅
- 152 Unit- und Integrationstests, Abnahme Paket 2 und 3 bestanden.
- Playwright (iPhone 15):
  - Merken erscheint in Fahrten, Anpassen setzt „Mein Standort → Leipzig Hbf“.
  - Begleiten aus Fahrten zeigt die Live-Leiste und „Gleis 2 · +1 min · Bahnhofstafel“ (S1 Allee-Center).
  - Kartenknöpfe: Folgen aktiv.
  - Beenden stoppt die Erinnerung wie oben. Keine Seitenfehler.
