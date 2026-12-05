# 0021 – Karte auf Deutschland begrenzt, verständliche Fehlermeldungen, eigene Positionsfigur

- **Datum:** 05.12.2026, ~15:35–16:20 MEZ
- **Auslöser (Testrückmeldung, iPad quer):**
  - Ein Tipp neben das i-Symbol unten rechts (östlich der Grenze) zeigte „Too big: expected number to be <=15.5 → at lon“.
  - Man konnte überall hinscrollen und Radarkreise ins Leere setzen („0 Halte“).
  - Wunsch: In der Mitte eine Figur, die die eigene Position zeigt, animiert (winken, umschauen, zufällige Dinge), und keine Tipps außerhalb der Karte.

## Ursache und Fix
- **Ursache:** Die API prüft Koordinaten auf das Fahrplangebiet (lat 47–55,5, lon 5,5–15,5) und gab den englischen zod-Text zurück. Die App setzte jeden Kartentipp ungeprüft als Suchpunkt.
- **Karte:** `maxBounds` [[3,2; 45,6], [17,8; 56,6]] (Deutschland plus Rand zum Umsehen), `minZoom` 4,6. Gemessen: `jumpTo` Madrid → die Mitte bleibt bei 9,76/48,71.
- **App:** Kartentipps und GPS-Standorte außerhalb des Gebiets setzen keinen Punkt, sondern zeigen: „Das Radar funktioniert nur innerhalb Deutschlands – tippe auf einen Ort in Deutschland.“ (bzw. „Du bist gerade außerhalb Deutschlands …“). Gemessen: Tipp in Polen → nur dieser Hinweis, kein englischer Fehler.
- **API:** `pruefText()` ersetzt `z.prettifyError` an allen 10 Stellen. Bei lat/lon heißt es „Dieser Ort liegt außerhalb Deutschlands – das Radar kennt nur den deutschen Fahrplan.“, sonst „Ungültige Angabe: Umkreis.“ usw. (2 Tests).

## Positionsfigur (`apps/web/src/figur.ts`)
- **Aussehen:** eigene Figur in App-Farben (orange Mütze mit Bommel, oranger Schal, blaue Jacke) als MapLibre-Marker, Füße auf dem Punkt, darunter ein pulsierender Ring.
- **Ruhig:** atmet leicht und blinzelt.
- **Alle 4–9 s eine Zufallsaktion:** nach links/rechts schauen, winken, auf die Uhr schauen (Arm hoch, Uhr leuchtet), hüpfen (Schatten wird kleiner), strecken. Beim Erscheinen winkt sie, antippen lässt sie zurückwinken (setzt keinen neuen Suchpunkt). Im Hintergrund pausiert sie.
- **Wo:** am Suchpunkt, wenn er per GPS bestimmt wurde, und an der eigenen Position in der Begleitung (der alte blaue Punkt ist nur noch ein kleiner Mittelpunkt). Ein frei auf der Karte gewählter Punkt bekommt eine Stecknadel.
- **Barrierefreiheit:** `role="img"` mit Beschriftung. Bei „Bewegung reduzieren“ keine Animation.
- **Fehler beim Bauen (behoben):**
  - Arme lagen in der Zeichnung unter der Jacke, deshalb war der Uhr-Blick unsichtbar. Sie liegen jetzt darüber.
  - Die Aktionsklasse `f-uhr` kollidierte mit dem Uhr-Element. Aktionen heißen jetzt `fa-…`.
- **Test:** Posen-Bogen (Ruhe, Winken, Uhr, Links, Hüpfen, Strecken) in Hell und Dunkel. Figur bei GPS, Stecknadel bei Kartentipp.

## Tests ✅
- 236/236, Geräte-QA 12/12. Danach Einladungsmodus aktiv.

## Nachtrag 05.12.2026 ~16:10 – Standort zentriert immer, Fahrzeuge bleiben, Standort-Knopf auf dem Tablet ✅
- **„Standort“ sprang nicht zur Position:** Die Karte passte sich nur an, wenn sich der Punkt änderte, und nie, solange eine Fahrt oder Reise gezeigt wurde. Jetzt zählt jedes Tippen (`zentrieren`) und zoomt immer auf Position und Umkreis.
- **Fahrzeuge verschwanden** nach dem Antippen von Linie oder Station: Die Karte zoomte auf die ganze Fahrt (< Zoom 12, dort keine Fahrzeuge). Auf großen Bildschirmen lehnte der Server zudem den Ausschnitt ab (> 0,4° × 0,6°).
  - Jetzt ab Zoom 11, und der Ausschnitt wird auf das Server-Limit um die Mitte gekürzt, statt gar nichts zu laden.
  - **Gemessen (iPad Pro quer, Hbf Leipzig):** Fahrzeug angetippt (Zoom 11,1) → 202 Fahrzeuge (vorher 0). „Standort“ danach an gleicher Stelle → zentriert (Zoom 13,5, 64 Fahrzeuge). Station angetippt → „Standort“ → zentriert.
- **Standort-Knopf auf Tablet/Desktop:** runder Kartenknopf unten rechts (wie in Karten-Apps), der Chip oben ist dort ausgeblendet. Auf dem Handy bleibt der Chip.
- **Tests:** 236/236, Geräte-QA 12/12.
