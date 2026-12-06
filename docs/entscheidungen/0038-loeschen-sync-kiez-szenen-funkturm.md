# 0038 – Löschen bleibt gelöscht, eindeutige Karte, Funkturm neu gestuft, Kiez-Szenen zu zweit

Datum: 2026-12-06 · Kennung: 0038

## Fehler und Ursachen

| Fehler | Ursache | Maßnahme |
|---|---|---|
| Gelöschte ICE-Fahrt taucht nach Reiterwechsel wieder in „Meine Fahrten“ auf (Live, Konto-Sicherung an) | Ein zweites Gerät mit derselben Fahrt (z. B. offene Begleitung) rief alle 30 s `aendern()` auf. Das setzte jedes Mal einen neuen Zeitstempel, auch ohne inhaltliche Änderung, und lud hoch. Die neuere Zeit überschrieb den Grabstein auf dem Server, beim nächsten Abgleich kam die Fahrt zurück. | `aendern()` schreibt und lädt nur bei echter Änderung und nie für gelöschte Fahrten. Server: Ein Grabstein wird nur von einer Fahrt überschrieben, die **nach** dem Löschen neu angelegt wurde (`daten.angelegt`). Client-Abgleich: Löschen gewinnt nach derselben Regel. API-Test ergänzt. |
| Tipp aufs Haus zeigt den Kartenhinweis | MapLibre meldet den Tipp auf einen DOM-Marker zusätzlich als Kartenklick. | Kartenklicks auf eigene Kartenzeichen (`.maplibregl-marker`) werden ignoriert. Das Haus ist jetzt ein Fähnchen „🏠 Mein Kiez“ über der Station und damit klar vom Stationssymbol getrennt. |
| „Mein Radar“ im Menü markiert, aber die Begleitung bleibt offen | Das Haus hat den Reiter gewechselt, die Begleitansicht aber nicht geschlossen. `aria-current` hing nur am Reiter. | Das Haus schließt die Begleitansicht. Markiert ist nur, was wirklich sichtbar ist. |
| „Mein Standort“ in der Routensuche hängt während einer Begleitung („Standort wird bestimmt …“, im Test über 8 s) | Eine zweite Hochgenau-Ortung parallel zur laufenden Standortverfolgung der Begleitung | `standort.ts` merkt sich die letzte Position nur im Speicher. Eine frische Position (≤ 60 s, ≤ 150 m) wird sofort genommen. Sonst läuft nach 4 s parallel eine grobe Ortung. |
| Hinweis ruckelt von rechts herein | `transform: translateX(-50%)` kollidierte mit der Einblend-Animation. | Zentrierung über `margin: auto`. Eigene Animation `hinweis-ein` von unten, 0,42 s, sanft auslaufend; bei „Bewegung reduzieren“ ohne Animation. |
| Funkturm gebaut, aber „ohne Turm“ markiert | Der Turm selbst hatte keine Wirkung. Die Stufe zählte nur die Ausbauten. | Neue Fund-Stufe (siehe unten). |
| Zwei Knöpfe zum Abholen (Kasse „Einsammeln“, Besuche „Abholen“) | Zwei Einnahmequellen: Kiez-Kasse (lokal) und Verkäufe an Besucher (Server) | Ein Knopf „Einsammeln“ holt beides. Die Kasse zeigt die Verkäufe an Besucher als eigene Zeile. |

## Neu

- **Menüpunkt „Begleitung“:** Er erscheint, solange eine Begleitung läuft, mit grün pulsierendem Punkt.
- **Karte während der Begleitung:**
  - Fahrzeuge bleiben antippbar.
  - Halte der eigenen Route zeigen ein Schild mit Name und Rolle (Einstieg, Umstieg, Ausstieg mit Linie und Steig).
- **Hinweise an „Mein Radar“:** Eine Marke mit Zahl am Menüsymbol und eine Liste oben in „Mein Radar“. Sie zeigen:
  - volle Kasse
  - größeren Betrag in der Kasse
  - ruhenden Kiez
  - ausgeschöpfte Funkenfunde des Tages
- **Lichterkette:** Sie hängt rechts am Haltestellenmast unter dem Schild, mit Befestigung.

## Funkturm (Fund-Stufe)

| Stufe | Umkreis | ✦ je Fund (Mittel) | ≈ ✦ je 20 Halte | Preis |
|---|---|---|---|---|
| ohne Turm (nur Handy) | 80 m | 2 | 4 | – |
| Funkturm gebaut (+ Rucksack mit Antenne) | 180 m | 2 | 7 | 80 |
| Ausbau 1 | 230 m | 2,2 | 9 | 60 |
| Ausbau 2 | 290 m | 2,5 | 12 | 150 |
| Ausbau 3 | 360 m | 2,8 | 15 | 300 |
| Ausbau 4 | 450 m | 3,2 | 19 | 600 |
| Ausbau 5 | 560 m | 3,6 | 23 | 1000 |

- Der Turm verdoppelt fast den Ertrag. Danach steigt jeder Ausbau stetig, erst um etwa 25 %, später um etwa 20–25 % je Stufe.
- Krumme Werte sind eine feste Chance auf +1 je Fundort. Der Wert ist reproduzierbar, weil er aus dem Hash des Fundorts berechnet wird.
- Die Quote je Halt ist angenähert: 0,35 · (1 − e^(−r/250)), passend zur Simulation aus 0037.
- Rucksack und Antenne der Figur erscheinen ab dem Turm. Ab dem ersten Ausbau sprühen Funken an der Antennenspitze.
- Die Kiez-Ansicht zeigt alle Stufen als Balken: die eigene Stufe hervorgehoben, erreichte Stufen farbig, offene Stufen grau mit Preis.

## Kiez-Szenen

- **Belegung:** Bankplätze, Brunnen, Schneemann, Geräte, Stand, Rad, Kiosk usw. werden belegt. Wer zuerst kommt, ist dran.
- **Besucher:** Sie haben eigene Abläufe: Bank (gern mit Zeitung), Brunnen, Schneeball, Kiosk, Sport mit Gerät, umschauen. Danach gehen sie zurück auf ihren Platz.
- **Gemeinsam auf der Bank:** Wenn du dich setzt, kommen freie Besucher links und rechts dazu.
  - Das Sitzen dauert 11–20 s.
  - Zwischendurch gibt es kleine Szenen: Zeitung umblättern, Kaffee, plaudern, auf die Uhr schauen.
- **Schneeballschlacht zu zweit:** Vier Würfe abwechselnd, Treffer oder daneben mit Spritzer. Der Partner sucht sich einen freien Platz.
- **Brunnen:** Ein Funke wird in hohem Bogen hineingeworfen („✦ Wunsch …“). Wasserkreis und Glitzern folgen.
- **Besucherplätze:** Sie liegen nicht mehr direkt hinter dem Schneemann.
- **Testmodus:** `window.radarKiezSzene("bank" | "zeitung" | "brunnen" | "schneeballschlacht")` löst einzelne Szenen aus, für Geräte-QA. Die Zufallsabläufe ruhen dann.

## Tests

- `scripts/node.sh npx tsc -p apps/web --noEmit`: ok
- `scripts/test-integration.sh`: 297/297
  - neu: Fund-Stufe, Verlauf der Werte, Mittel des Fundwerts
  - erweitert: API-Test für Grabsteine
- Geräte-QA: 12 Durchläufe ohne Probleme
- Ende-zu-Ende mit zwei Geräten (iPad und iPhone 15, gleiches Konto, Sicherung an): Löschen auf dem iPad bleibt gelöscht, auch nach Neuladen der Begleitung auf dem iPhone, Reiterwechsel, Sichtbarkeitswechsel und Neuladen. Zweimal wiederholt mit bereits gefülltem Konto.
- Weitere Ende-zu-Ende-Prüfungen, alle grün:
  - Halt-Schild, Kartenhinweis mit Animation `hinweis-ein`
  - Haus öffnet den Kiez ohne Hinweis
  - Menüpunkt „Begleitung“ führt zurück
  - Fahrzeug-Tipp während der Begleitung öffnet die Fahrt
  - Hinweis-Marke verschwindet nach dem Einsammeln
  - Funkturm „Ausbau 2 · du“, genau 1 Einsammeln-Knopf
  - Testmodus aus: Test-Fahrten leer
- Szenen-Bilder geprüft: Bank mit drei Figuren, Zeitung, Brunnenwurf, Schneeballschlacht, Lichterkette.
- Ortung während der Begleitung: 50–750 ms, vorher im Konto-Szenario über 8 s.
- Lebenszyklus aus 0037 erneut grün.
- Danach Testkonten gelöscht, `ACCESS_MODE=invite` mit echtem SMTP wiederhergestellt.

## Offen

- Gerätetest auf echtem iPhone und iPad mit zwei Geräten und Konto-Sicherung
- Lange Begleitung mit gesperrtem Bildschirm
