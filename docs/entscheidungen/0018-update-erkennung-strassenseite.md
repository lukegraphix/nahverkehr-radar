# 0018 – Neue Version in der iPhone-App erkennen, Straßenseite des Steigs

- **Datum:** 05.12.2026, ~12:20–13:00 MEZ
- **Auslöser (Rückmeldung aus dem Test):**
  - „Ich sehe in der App keinen Unterschied, keine Haltestellen.“
  - Die offenen Punkte aus 0017 sollen umgesetzt werden.

## Warum die neue Version nicht ankam
- **Befund:** Der Server lieferte das neue Bundle aus (`index-CYM6AfzS.js` enthält `reisehalte`/`ueberwege`). Die installierte Home-Bildschirm-App hat aber keinen Neu-laden-Knopf und bleibt beim Wechsel zurück im Speicher. Neu geladen wurde bisher nur bei einem geänderten Service Worker (`controllerchange`), und der war seit dem Icon-Update (v4) unverändert.
- **Sofort:** Service-Worker-Cache `radar-shell-v5`. Die App lädt einmal von selbst neu.
- **Dauerhaft (`apps/web/src/version.ts`):**
  - Beim Zurückholen der App und alle 10 min wird `index.html` mit `no-store` geholt und das Haupt-Bundle verglichen.
  - Ist es neuer, erscheint oben der Knopf „Neue Version verfügbar – jetzt laden“. Bewusst kein automatisches Neuladen, damit eine laufende Begleitung oder ein Formular nicht ungefragt springt (Bedienkonzept).
- **Test:** Bundle-Namen im Browser künstlich „alt“ gesetzt, App sichtbar gemacht → der Knopf erscheint (hell und dunkel).

## Straßenseite des Steigs (Tram und Bus)
- **Berechnung (`apps/api/src/steigseite.ts`, ohne I/O):**
  - Der Fußweg endet am Steig. Ohne das letzte Stück direkt zum Steig (< 4 m) wird der Wegabschnitt der letzten 120 m gesucht, der dem Steig am nächsten liegt.
  - Liegt der Steig 5–40 m daneben, entscheidet das Kreuzprodukt: links oder rechts in Gehrichtung.
  - Dazu kommt der nächste gesicherte Überweg (Ampel, Zebrastreifen, markiert) bis 60 m vom Steig, gesucht entlang des Wegs (12 m) und im Umkreis um den Steig (60 m, `HalteIndex.ueberwegeUm`).
- **Text, z. B.:** „Steig 1 liegt in Gehrichtung links. Falls du auf der anderen Seite gehst: an der Ampel (mit Ton) ca. 15 m vom Steig die Straßenseite wechseln.“ Ohne gesicherten Überweg: „bitte aufmerksam queren“.
- **Nur Tram und Bus:** Bahnsteige von S-Bahn, U-Bahn und Zügen liegen in Stationen (Leipzig Markt, Friedrichstraße, Berlin Hbf), dort wäre „Straßenseite“ irreführend. Gemessen: Vor der Einschränkung kamen bei diesen drei falsche Hinweise, danach keiner.
- **Anzeige:**
  - **Verbindungsdetail:** Kasten mit Pfeil ⬅/➡ über dem Fußweg (nicht eingeklappt) und „Auf der Karte“ zum Überweg.
  - **Begleitung:** Kasten in der Phase „Fußweg“.
  - **Karte:** Der empfohlene Überweg ist größer und trägt die Beschriftung „hier queren“ über dem Symbol.
- **Messung (05.12.2026 ~12:45):**

| Einstieg | Ergebnis |
|---|---|
| Tram 3 Felsenkeller Steig 1 | links, Ampel (mit Ton) ~15 m |
| Tram 4 Waldplatz Steig G | links, Ampel ~50 m |
| Tram 16 Deutsche Nationalbibliothek Steig 1 | rechts, Ampel (mit Ton) ~20 m |
| Tram 14 Neues Rathaus Steig 3 | kein Hinweis (Steig direkt am Weg) |
| S3 Leipzig Markt, S5 Friedrichstraße, ICE Berlin Hbf | kein Hinweis (Bahn) |

- **Grenze:** Ob man schon auf der richtigen Seite geht, weiß die App nicht (Router auf der Straßenachse, GPS-Genauigkeit 5–15 m). Deshalb steht dort „Falls du auf der anderen Seite gehst …“.

## Tests ✅
- `steigHinweis` 3 Fälle (rechts mit Ampel, links ohne Überweg, Steig am Weg).
- Gesamt 231/231, Geräte-QA 12/12.
- Browser (iPhone 15, hell/dunkel): Hinweis im Detail und in der Begleitung, empfohlene Ampel markiert, Update-Knopf, keine Fehler.
- Danach Einladungsmodus aktiv.
