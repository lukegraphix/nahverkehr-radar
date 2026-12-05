# 0020 – Kurzanleitung mit Bildschirmaufnahmen, Anmeldeseite auf Tablet/Desktop

- **Datum:** 05.12.2026, ~14:25–15:10 MEZ
- **Auslöser (Rückmeldung aus dem Test):**
  - Beim ersten Login auf dem iPad war das Formular verschoben bzw. zu breit.
  - Für neue Nutzer soll es dezente Hinweise geben, in einem Fenster mit bewegten Aufnahmen, wie man plant, meldet, bewertet und sich anmeldet.

## Anmeldeseite responsive ✅
- **Ursache:** `.anmelde-box` ist ein Grid. Grid-Elemente sind standardmäßig mindestens min-content breit, eine lange E-Mail-Adresse in „Code an … geschickt“ machte das Formular breiter als die Karte. Auf dem iPhone fiel das nicht auf, weil die Karte dort die volle Breite nutzt.
- **Fix:**
  - `grid-template-columns: minmax(0, 1fr)`, `min-width: 0` für die Inhalte
  - Umbruch langer Adressen (`overflow-wrap: anywhere`)
  - Code-Feld mit `box-sizing: border-box`
  - Karte ab 700 px Breite 460 px breit
- **Test:** iPhone SE, iPhone 15, iPad mini, iPad Pro quer, Desktop, jeweils Formular und Code-Schritt mit sehr langer Adresse: kein Element ragt aus der Karte, kein seitliches Scrollen.

## Kurzanleitung (`apps/web/src/Einfuehrung.tsx`)
- **Fenster:**
  - ruhig gestaltet: abgedunkelter Hintergrund, eine Karte und eine Aufnahme pro Schritt
  - 8 Schritte, Punkte zum Springen, „Weiter“/„Zurück“, „Überspringen“, Esc und Pfeiltasten
  - Erscheint **einmal** beim ersten Start (nach Anmeldung bzw. im offenen Modus), Merker `radar.einfuehrung = 1`. Danach unter Einstellungen → Hilfe → „Kurzanleitung ansehen“.
  - Das Fenster blockiert das automatische App-Update nicht unerwartet (`data-nicht-neuladen`).
- **Schritte:**
  1. In der Nähe
  2. Route planen (Merken/Begleiten)
  3. Diese Fahrt nehmen
  4. Begleitung & Kartenknöpfe / Haltestelle antippen
  5. Verspätung melden
  6. Meldungen bewerten (gelb = Fahrgäste, blau = Bahn)
  7. Anmelden ohne Passwort, Fahrten sichern
  8. Als App installieren & Erinnerungen (schematische Grafik, weil die Safari-Oberfläche nicht aufnehmbar ist)
- **Aufnahmen:**
  - echte App, Playwright „iPhone 15“, hell, Leipzig Augustusplatz
  - Tipp-Kreis zeigt jede Berührung, Eingaben in Tippgeschwindigkeit
  - für Melden/Bewerten zwei Demo-Konten über das lokale Testpostfach, danach gelöscht
- **Format:** Zuschnitt auf den sichtbaren Bereich 392×658, 24 fps. Je Szene MP4 (H.264, faststart, für Safari/iOS) und WebM (VP9, Rückfall), dazu ein Vorschaubild. 7 Szenen, zusammen 3,7 MB. Geladen wird nur die gerade sichtbare Szene. Der Server liefert Range-Anfragen (206), die Safari für Videos braucht.
- **Datenschutz:** nur Demo-Adressen (`@beispiel.de`), kein echtes Konto, keine echte Position außer dem öffentlichen Ort Augustusplatz.
- **Neu aufnehmen:** `tests/anleitung/` (Skript + Anleitung).

## Tests ✅
- **Kurzanleitung** auf iPhone SE, iPhone 15, iPad mini, iPad Pro quer und Desktop: erscheint beim ersten Start, das Video spielt, das Fenster passt ohne Überlauf, Navigation und Schließen funktionieren, nach dem Neuladen erscheint es nicht wieder, über die Einstellungen lässt es sich öffnen.
- **Gesamt:** 234/234, Geräte-QA 12/12.
- Danach Einladungsmodus und echtes SMTP aktiv, Demo-Daten gelöscht.

## Nachtrag 05.12.2026 ~16:00 – Schritt 8 und Kartenansicht in den Videos ✅
- **Schritt 8 (Testrückmeldung, iPad-Screenshot):** Die SVG-Grafik nutzte feste Textbreiten. Mit der Systemschrift des iPads ragten die Beschriftungen über die Kästen.
  - **Neu:** animiertes Mini-Telefon aus HTML, angelehnt an einen mobilen Browser (eigene Gestaltung): Adresszeile, Seite, Leiste unten.
  - **Ablauf in 8 s:** Teilen antippen → Menü fährt hoch → „Zum Home-Bildschirm“ antippen → das Radar-Symbol erscheint auf dem Home-Bildschirm.
  - Die Schrift skaliert mit der Breite des Telefons (Container-Einheiten am Gehäuse). Die Tipp-Kreise sitzen im jeweiligen Knopf bzw. in der Zeile.
  - Bei „Bewegung reduzieren“ steht die Grafik still im Menü-Zustand.
  - **Test:** Alle Phasen auf iPhone SE und iPad Pro: Text einzeilig, nichts über dem Rand, Tipp-Kreise treffen.
- **Karte in den Videos:** Die Aufnahme im Playwright-„iPhone 15“ (393×659 sichtbar) ließ kaum Karte sichtbar, weil das Panel 56 % belegt.
  - **Neu aufgenommen** als großes iPhone im App-Modus (430×932, ohne Browserleisten). An den wichtigen Stellen klappt die Aufnahme das Panel per Knopf „Karte anzeigen“ ein: In der Nähe, gewählte Verbindung, Fahrt nehmen, Begleitung mit Gesamtstrecke/Position, Haltestelle antippen.
  - 20 fps, H.264 CRF 30 (`-tune animation`), VP9 CRF 42: 7 MP4 zusammen 2,2 MB (Ordner mit WebM und Vorschau 4,8 MB).
- **Danach:** Demo-Konten und -Meldungen gelöscht, Einladungsmodus und echtes SMTP aktiv. 234/234, Geräte-QA 12/12.
