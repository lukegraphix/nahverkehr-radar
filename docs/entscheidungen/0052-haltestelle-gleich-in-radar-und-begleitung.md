# 0052 – Haltestelle steht in Radar und Begleitung an derselben Stelle

Datum: 2026-12-07 · Kennung: 0052

## Fehler

Testrückmeldung von live und dev (Bushaltestellen in einer Kleinstadt, hier A und B genannt): Während der Begleitung standen die Haltestellen an anderen Orten als ohne Begleitung. Die Symbole lagen abseits der Straße in Höfen und Wohnblöcken.

## Ursache

| Ansicht | Koordinate |
|---|---|
| Radar (In der Nähe) | Haltestellenmitte (übergeordneter Halt aus dem Fahrplan) |
| Route, Begleitung, Fahrtverlauf | Steig, wie ihn der Router liefert |

Im DELFI-Feed liegen diese Steige weit neben der Straße:

| Steig | Abstand zur Mitte | nächster anderer Steig derselben Haltestelle |
|---|---|---|
| A, Steig 1 | 129 m (im Wohnblock) | 152 m |
| B, Steig 1 | 41 m (im Hof) | 59 m |
| B, Steig 2 | 36 m (an der Straße) | 59 m |

Der Router verbiegt außerdem den Linienverlauf zu diesen Punkten: Er startet in einer Stichstraße und fährt eine Schleife durch einen Hof. Das Radar zeigte denselben Steig 1 schon vorher als kleines Nummernschild im Wohnblock.

## Geprüft und verworfen: Steige korrigieren

Messung über alle aktiven Fahrplandaten, nur Bus und Tram, Steig zur Haltestellenmitte:

| Messwert | Wert |
|---|---|
| Anzahl Steige | 428.688 |
| Median | 9 m |
| p90 | 52 m |
| p99 | 151 m |
| über 40 m | 63.148 (15 %) |
| über 40 m und über 50 m von jedem anderen Steig | 39.787 |
| über 80 m und über 80 m von jedem anderen Steig | 9.775 |

Viele weit entfernte Steige sind echt: große Busbahnhöfe, versetzte Steige vor und hinter einer Kreuzung, Haltestellen über zwei Straßen. Aus dem Feed lässt sich nicht sicher entscheiden, welcher Steig falsch ist. Sogar bei A könnte der Bus tatsächlich aus der Stichstraße kommen.

Ein Ersatz durch die Mitte hätte die Straßenseite (0018, 0040) für tausende richtige Steige zerstört. Ein erster Versuch, unplausible Steige zu ersetzen und Umwege herauszuschneiden, ist deshalb nicht übernommen.

## Lösung

- **API:** Zu jedem Halt einer Reise kommt zusätzlich `mitte`, die Haltestellenmitte. Das gilt für Einstieg, Ausstieg, Zwischenhalte und die Halte im Fahrtverlauf. `mitte` wird nur gesetzt, wenn sie mehr als 8 m vom Steig abweicht. Quelle ist die Kindhalt-Tabelle des Fahrplans (`HalteIndex.steigeLaden` lädt die Lage mit), umgesetzt in `apps/api/src/steiglage.ts`. Der Vertrag erweitert sich nur rückwärtskompatibel (optionales Feld `mitte`).
- **Karte:**
  - Das Haltestellenzeichen mit Name, Rolle und Linie steht an der Mitte, genau wie im Radar.
  - Weicht der Steig ab, erscheint er als eigener kleiner Punkt mit „Steig 1“ und einer gepunkteten Verbindung zur Mitte.
  - Zwischenhalte und Fahrtverlauf stehen ebenfalls an der Mitte.
- **Unverändert:** Fußweg, Losgehzeit, Einstiegserkennung und Straßenseiten-Hinweis führen weiter zum Steig. Der Linienverlauf bleibt so, wie der Router ihn liefert.
- **Ältere Begleitungen** im Gerätespeicher haben noch kein `mitte` und zeigen den Steig wie bisher, bis neu gesucht wird.

## Tests

- **Neu, `steiglage.test.ts`:**
  - Mitte nur ab 8 m Abweichung, nicht bei unbekannten Halten
  - Reise mit Steig als Ziel des Fußwegs, Mitte an Einstieg und Zwischenhalt, keine Mitte am Ausstieg an der Mitte
- **Integrationstests:** 320/320
- **Ende-zu-Ende** (iPhone, dunkel), Standort am gemeldeten Ort, Route mit Bus ab B, Begleitung gestartet:
  - Haltestellenzeichen B im Radar und in der Begleitung bei identischer Koordinate, auf demselben Pixel
  - Steig 1 als eigener Punkt im Hof, wie die Steig-Nummer im Radar
  - keine Seitenfehler

## Offen

- **Falsche Steiglagen im DELFI-Feed melden:** A, Steig 1 ist ein Kandidat (genaue Angabe in den privaten Notizen). Wenn genug Rückmeldungen kommen, könnte eine Korrekturliste mit Abgleich gegen OSM-Haltepositionen (`highway=bus_stop`, `public_transport=platform`) beim Import folgen. Dafür bräuchte der Import OSM-Bushalte; heute holt er nur Bahnsteige und Überwege.
