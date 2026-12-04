# 0010 – Logo D1, Legende aus Kartensymbolen, „Diese Fahrt nehmen“, Einstiegserkennung, Fußweg-Anweisungen

- **Datum:** 04.12.2026, 23:00–23:30 MEZ
- **Auslöser:** Gewählt wurde Logo D1 („Radar-Netz“). Gewünscht waren außerdem: Legende = Symbole in der App; eine Abfahrt, Linie oder ein Fahrzeug antippen und genau diese Fahrt nehmen, mit Ausstieg oder beliebigem Ziel samt Fußwegen und Umstiegen; Einstieg per GPS erkennen; sichtbare Fußwege.

## Umsetzung
- **Logo:** D1 als `icon.svg` und `Logo.tsx` (Suchzeile, Navigation). Quelle: `docs/design/logos/runde3/d1.svg`.
- **Legende:** Die Tabelle ist aus `kartenbildSvg()` erzeugt, also aus denselben Bildern wie Halte und Fahrzeuge auf der Karte. Dazu kommen Linienmarke, Fußweg, Fahrt, Gleis und eigener Standort. Legende und Karte können so nicht auseinanderlaufen.
- **Fußwege:**
  - auf der Karte als kräftige blaue Punktlinie mit weißem Rand (vorher dünn und grau)
  - im Plan aufklappbare Abbiegehinweise aus den MOTIS-Schritten: „Losgehen auf …“, „Links in …“, „Ebene wechseln (Treppe/Aufzug)“
  - Geradeaus-Abschnitte zusammengefasst, Mini-Schritte unter 15 m eingeschmolzen
  - MOTIS-Platzhalter „START“/„END“ durch die Namen des Nutzers ersetzt
- **„Diese Fahrt nehmen“** (`POST /api/reisen/mit-fahrt`, `apps/api/src/mitfahrt.ts`):
  - **Einstieg:** der Halt aus der Abfahrtsliste. Kommt man vom Fahrzeug auf der Karte, gilt der nächste noch nicht abgefahrene Halt.
  - **Ziel als Ausstiegshalt** („Hier aussteigen“ im Fahrtverlauf): Die Fahrt wird zugeschnitten (Verlauf, Zeiten, Zwischenhalte).
  - **Beliebiges Ziel** (Haltestelle, Adresse, Ort): Für die nächsten bis zu 15 Halte wird weitergeplant (je 4 parallel), die früheste Ankunft gewinnt, bei Gleichstand weniger Umstiege bzw. weniger Fußweg. Messung ✅: S6 ab Leipzig Hbf mit Ziel Haupt Str. ergibt Ausstieg Weißenfels und 17 min Fußweg, in 1,0–1,7 s.
  - Der Plan erscheint im Fahrtverlauf mit „Diese Verbindung begleiten“.
- **Einstiegserkennung** (`einstiegPruefen`, Contracts, auf dem Gerät):
  - **Prüffenster:** ab 2 min vor bis 10 min nach der Abfahrt.
  - **Eingestiegen:** wenn sich das Gerät mit mindestens 4 m/s entlang der Strecke (Korridor ≥ 60 m bzw. 2 × Ungenauigkeit) mehr als 150 m vom Halt entfernt. Aus dem gemessenen Losfahren folgt „pünktlich“ (≤ 1 min) oder „X min später losgefahren“.
  - **Nachfrage:** Ist das Gerät 3 min nach Abfahrt noch am Halt (≤ 100 m), fragt die App „Hast du die … erwischt?“ (Ja / Nein, Alternative suchen / Fahrt hat Verspätung).
  - **Unsicher:** Ohne brauchbares GPS steht dort „unsicher“, mit manuellem „Ich bin drin“.
  - Das Ergebnis ist eine eigene Messung des Nutzers. Es ändert keine Zeiten für andere und keine Alarme.
- **Ausstieg und Umstieg:** Live-Leiste und optionale Sperrbildschirm-Updates (0009) melden „Gleich aussteigen“ bzw. „Gleich umsteigen“ 2 min vor Ankunft und beim Umstieg die Folgelinie mit Gleis bzw. Steig, soweit der Fahrplan oder OSM sie kennt. ❓ Eine Straßenseite oder Ausstiegsseite liegt in den Daten nicht vor.

## Tests ✅
- 151 Tests, davon neu: 6 zur Einstiegserkennung (pünktlich, +4 min, zu Fuß kein Einstieg, noch am Halt, unsicher, vor dem Fenster), 3 zu „Diese Fahrt nehmen“ (Einstieg, Zuschnitt, bester Ausstieg), 2 zu Anweisungen und Platzhaltern.
- Playwright (iPhone 15):
  - Info-Legende zeigt die Kartensymbole.
  - Abfahrt → „Diese Fahrt nehmen“ → „Hier aussteigen“ ergibt einen Plan.
  - Mit Adresse als Ziel ergibt sich Tram 1 → Umstieg Hbf → Tram 11 mit Puffer.
  - Begleiten startet, die Live-Leiste zeigt „Gleich umsteigen“. Keine Seitenfehler.
- Abnahme Paket 2 und 3 bestanden. Die Paket-2-Abnahme fragt den Umkreis jetzt zu einer festen Werktagszeit ab, weil der ländliche Halt in der Eifel nachts zu Recht keine Abfahrten hat.

## Nachtrag 04.12.2026, 23:50: Gleise aus DBF in Routen und Begleitung
- **Beobachtung im Test:** Bei der S1 10:40 ab Leipzig Allee-Center schien das Gleis falsch, weil dort auf der Karte gerade ein Fahrzeug in die andere Richtung fuhr.
- **Befund ✅:** Für Allee-Center haben weder gtfs.de (`platform_code` leer) noch OSM (kein `railway=platform` mit `ref` im Umkreis von 350 m) eine Gleisnummer. Laut DBF fährt die Richtung Stötteritz auf Gl. 2, die Richtung Miltitzer Allee auf Gl. 1.
- **Das Fahrzeug auf der Karte** ist eine Fahrplanposition auf dem berechneten Verlauf. Beide Richtungen liegen auf derselben Linie, und welches der zwei Streckengleise gezeichnet wird, ist nicht aussagekräftig. Das ist kein Gleishinweis.
- **Neu:**
  - Verbindungssuche und „Diese Fahrt nehmen“ ergänzen bei Zugabschnitten mit Abfahrt in höchstens 3 h Gleis und Prognose aus DBF (`gleiseErgaenzen`, nur eindeutige Zuordnung).
  - Die Begleitung fragt ab 60 min vor Abfahrt alle 2 min die Tafel des Einstiegs ab und zeigt „Gleis X“, Gleiswechsel und Verspätung mit Quelle und Stand.
  - Messung ✅: Allee-Center → Leipzig Hbf ergibt „S1 → Stötteritz, Gleis 2, Prognose dbf“.
- **Grenze:** Für Fahrten in mehr als 3 h (z. B. morgen) zeigt die Planung noch kein DBF-Gleis. Es erscheint, sobald die Fahrt im DBF-Fenster liegt, spätestens in der Begleitung.
