# 0024 – Kiez-Wirtschaft, Kiez-Stil, Zoom um die eigene Position, Figur-Feinschliff

- **Datum:** 05.12.2026
- **Auslöser:** Rückmeldung (iPad-Screenshot): „+“ zoomt neben die Figur; Kiez-Teile sollen sich lohnen (Einkommen, Stand mit Saisonprodukten, Saison-Deko, Haustiere), Hüte mit Effekt (Funkenantenne), einheitlicher Grafikstil; Figur: lange Haare kippen nicht mit, Hosenfarbe unsichtbar, Editor soll Figur immer zeigen und ein Farbrad bieten.

## Fehler behoben
- **Zoom:** „+“/„−“ zoomen um die eigene Position (Figur/GPS bzw. gewählter Punkt), wenn sie sichtbar ist, sonst um die Mitte der freien Kartenfläche (nicht hinter dem Panel). Messung iPad: Figur bleibt bei +/− exakt auf Bildschirmposition (910/417), Zoom 13,54 → 14,54 → 13,54.
- **Haare:** Haar hinter dem Körper dreht um denselben Halspunkt wie der Kopf (`transform-box: view-box`, Ursprung 24/29). Lange Haare neu: Strähnen rahmen das Gesicht, weicher Übergang zum Haar hinter dem Kopf, gewellte Spitzen.
- **Hose:** eigenes Hüftteil in Hosenfarbe, längere Beine mit Schuhen.
- **Editor:** Vorschau klebt beim Scrollen oben; jede Farbe hat zusätzlich ein Farbrad (`input type=color`, jede RGB-Farbe), Palette wählen setzt zurück.
- **Sicherheit:** Aussehen wird beim Laden/Übernehmen aus dem Konto streng geprüft (`bereinigen`: nur bekannte Werte, Farben nur `#rrggbb`) – Konto-Daten landen im SVG.

## Kiez-Stil (verbindlich, `kiez.ts`)
1. Kontur 1,2 in #1f2937, runde Ecken – wie die Figur.
2. Zwei Töne je Fläche (Grundfarbe + Schattenseite rechts, 82 %), höchstens ein Glanzstreifen.
3. Feste Palette `P`; Licht nur über einen gemeinsamen weichen Verlauf (`#kz-glow`), nachts stärker. Fenster nachts warm.
4. Bühne 360×200, Boden y = 160, Raster 4; feste Plätze.
5. Stapelbar: Deko ist eigene Ebene und nutzt Andockpunkte (Dachkante Häuschen, Hintergrundplatz x 168–196, Vordergrundplatz x 226–252, Himmel).
6. Bausteine: `kasten`, `fenster`, `licht`, `krone` (wolkige Silhouette mit einer Außenlinie). Neue Teile = wenige Zeilen.

## Wirtschaft (`wirtschaft.ts`, rein und erweiterbar)
- **Saisons:** Weihnachten 24.11.–06.01., Halloween 01.10.–05.11., Ostern (Gauß, −21…+7 Tage), dazu Jahreszeiten. Saison-Waren nur dann im Laden; Saison-Deko nur in ihrer Saison sichtbar, bleibt aber im Besitz. Haustiere (Hase, Huhn) immer sichtbar.
- **Effekte als Daten** an jeder Ware: `einkommen` (Kiosk 3, Café 5, Depot mit Bahn 8 Funken/Tag), `stand` (4/Tag × Produktfaktor × Verkehrsfaktor 0,8–1,2 nach Abfahrten/Stunde am Heimathalt), `fundradius`, `haustier`.
- **Stand-Produkte:** Registry mit Rang – Ortsmerkmal (Kino → Popcorn, Stadion → Brezeln, Hochschule → Kaffee; Daten folgen) vor Fest (Lebkuchen & Kinderpunsch, Kürbissuppe, Schokohasen) vor Jahreszeit (Eis & Limonade, Maronen, Tee, Blumen).
- **Kasse:** gedeckelt auf 30/Tag gesamt, fasst höchstens 2 Tage, füllt sich nur bis 7 Tage nach der letzten begleiteten Fahrt → Mitfahren bleibt der Kern, Kiez ist Bonus. Einsammeln per Knopf, Rest-Bruchteile bleiben erhalten.
- **Funkenantenne (Hut-Effekt-Idee umgesetzt als Ausrüstung):** Je Tag feste, für alle gleiche Fundorte an Halten (Prüfsumme aus Halt + Datum, 35 % der Halte, bis 700 m versetzt) – später serverseitig nachprüfbar. Stufe 0–5 → Radius 80/160/260/380/520/700 m, Preise 60–1000. 2 Funken je Fund, höchstens 10 Funde am Tag, nur in Fahrt + auf Kurs (GPS).
- **Entscheidung Hut vs. Stufe:** Hüte bleiben reine Optik (Skin + Aura, Punkt 7); der Spielvorteil hängt an der Antennen-Stufe. So sind seltene Auszeichnungs-Hüte Prestige ohne Spielvorteil, und neue Hüte brauchen keine Balance.

## Messwerte
- Tests 261/261 (neu: Saisons/Ostern, Produkte, Laden-Saison, Einkommen/Kasse, Fundorte/Radius/Tageslimit, Figur-Bereinigung).
- Browser: Kasse nach 1,5 Tagen mit Kiosk+Café+Depot+Stand im Dezember: 31 ✦ bei 21 ✦/Tag, Stand verkauft Lebkuchen & Kinderpunsch; nach „Einsammeln“ 0. Tag-/Nachtszene, Weihnachtsdeko, Hase, Huhn geprüft. Geräteprüfung 12/12.

## Offen / zu entscheiden
- **Besuche anderer Fahrgäste im Kiez** (Kauf am Stand): braucht Server und verrät, an welcher Haltestelle jemand seinen Kiez hat → nur anonym, gebündelt und Opt-in (eigene Entscheidung).
- **Ortsmerkmale** (Kino, Stadion …) aus OSM-Umgebungsdaten am Heimathalt.
- Hüte (Punkt 7) inkl. Saison-Hüte für die Figur, Aura je Antennen-Stufe.
