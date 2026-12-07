# 0052 – Haltestelle und Linie in Radar und Begleitung gleich

Datum: 2026-12-07 · Kennung: 0052

## Fehler

Testrückmeldung von live und dev, Bushaltestellen in einer Kleinstadt, hier A und B genannt:

- Während der Begleitung standen die Haltestellen an anderen Orten als ohne Begleitung, in Höfen und Wohnblöcken.
- Die Linie lief in eine Stichstraße und machte eine Schleife durch einen Hof.

Ortskundige Prüfung: Ohne Begleitung (Radar) stimmen Haltestellen und Straße.

## Ursache

| Ansicht | Koordinate |
|---|---|
| Radar (In der Nähe) | Haltestellenmitte (übergeordneter Halt aus dem Fahrplan) |
| Route, Begleitung, Fahrtverlauf | Steig, wie ihn der Router liefert |

Die Steige liegen im DELFI-Feed hier falsch:

| Steig | Abstand zur Mitte | Lage |
|---|---|---|
| A, Steig 1 | 129 m | im Wohnblock |
| B, Steig 1 | 41 m | im Hof |
| B, Steig 2 | 36 m | an der Straße, aber deutlich versetzt |

Der Router legt den Linienverlauf zu diesen Punkten und erzeugt so die Stichstraße und die Hofschleife. Das Radar zeigte Steig 1 von A außerdem als Nummernschild im Wohnblock.

## Erster Versuch (verworfen)

Haltestellenzeichen an die Mitte, den Steig als eigenen Punkt mit gepunkteter Verbindung.

Rückmeldung: Linie weiter falsch, der Steig-Punkt „komisch weit weg“, „alles sieht kaputt aus“. Ein falscher Steig wird nicht besser, wenn man ihn deutlicher zeigt.

## Regel

Gilt für Bus und Tram: Ein Steig, der mehr als **30 m** von seiner Haltestellenmitte entfernt liegt, gilt als unzuverlässig.

Für unzuverlässige Steige:

- Haltepunkt, Ziel des Fußwegs, Losgehzeit und Einstiegserkennung nutzen die Haltestellenmitte, also dieselbe Stelle wie im Radar.
- Der Linienverlauf wird am Umweg abgeschnitten. Der Anschluss liegt dort, wo der Umweg über den falschen Steig am meisten Strecke spart. Das entfernt die Stichstraße am Anfang und am Ende und die Schleife unterwegs.
- Fußwege zu oder von diesem Steig enden bzw. beginnen an der Mitte.
- Das Radar zeigt für solche Steige kein Nummernschild mehr. Die Steignummer bleibt im Text („Steig 1“).

Zuverlässige Steige (bis 30 m) behalten ihre Lage, damit der Hinweis zur Straßenseite (0018, 0040) bleibt. Weicht die Mitte mehr als 8 m ab, liefert die API `mitte` mit. Die Karte setzt dann das Haltestellenzeichen wie im Radar an die Mitte und zeigt den nahen Steig als kleinen Punkt.

Ausgenommen sind **Bahnsteige** (Züge, U-Bahn): Bahnhöfe sind weitläufig, und die Gleise kommen aus OSM.

**Nachtrag (zweite Rückmeldung am selben Tag):**

- Eine Ausnahme für große Haltestellen ab 4 Steigen war zunächst vorgesehen und ist wieder entfernt. Am Busbahnhof des gemeldeten Orts liegen alle 7 Steige laut Feed 25–181 m verstreut (Steig 11 mit 181 m). Ortskundig geprüft liegen sie alle am Busbahnhof, und der Bus fährt auch dorthin.
- Fußwege und Linien werden an Anfang und Ende jetzt am Punkt angeschlossen, der der Mitte am nächsten kommt (bis 60 m, sonst bis 250 m). Die erste Fassung schnitt an der Stelle mit der größten Wegersparnis. Bei verwinkelten Fußwegen blieb dann nur eine Luftlinie übrig.
- Die eigentliche Lösung ist die Korrektur beim Import (0054). Die API-Regel bleibt als Absicherung für Stände, die vor 0054 gebaut wurden.

## Messwerte (alle aktiven Fahrplandaten, Bus und Tram, Steig zur Mitte)

| Messwert | Wert |
|---|---|
| Anzahl Steige | 428.688 |
| Median | 9 m (an kleinen Haltestellen 7,8 m) |
| p90 | 52 m |
| p99 | 151 m |
| über 30 m | 89.291 |
| an Haltestellen unter 4 Steigen | 65.465 (15 %) |
| an großen Haltestellen ab 4 Steigen (nach dem Nachtrag ebenfalls korrigiert) | 40.262 |

Ein Teil dieser Steige dürfte richtig sein, etwa versetzte Steige vor und hinter einer Kreuzung. Für diese gilt künftig die Mitte statt des Steigs. Der Fußweg endet dann bis zu einige Dutzend Meter neben dem echten Steig, die Steignummer steht weiter im Text.

Das ist der kleinere Fehler gegenüber Haltestellen in Wohnblöcken und Linien durch Höfe. Eine genauere Prüfung braucht OSM-Bushalte, siehe Offen.

## Umsetzung

- `apps/api/src/steiglage.ts`: `halteAufbereiten` (Regel, Verlauf kürzen, Fußwege, `mitte`, Umstieg an derselben Haltestelle ohne Weg), `unzuverlaessig`, `verlaufAnpassen`
- Aufgerufen für Verbindungssuche, „Diese Fahrt nehmen“ und Fahrtverlauf
- `HalteIndex.steigeLaden` lädt die Lage, die Mitte und die Zahl der Steige je Haltestelle
- `steigeVon` blendet unzuverlässige Steige aus, außerdem Steige direkt an der Mitte (unter 8 m), deren Nummernschilder sich sonst auf dem Haltestellenzeichen stapeln
- Vertrag: optionales Feld `mitte` an Einstieg, Ausstieg, Zwischenhalten und Fahrtverlauf (rückwärtskompatibel)
- Karte: Haltestellenzeichen und Zwischenhalte an `mitte ?? Steig`, naher Steig als kleiner Punkt
- Ältere Begleitungen im Gerätespeicher zeigen den alten Stand, bis neu gesucht wird

## Tests

- **Neu, `steiglage.test.ts`** (Abstände des gemeldeten Falls, Koordinaten neutral verschoben):
  - Regel inklusive Ausnahme für große Haltestellen
  - Bus mit falschem Start-Steig in der Stichstraße und Zwischenhalt mit Hofschleife: Halte an der Mitte, kein Punkt mehr als 15 m neben der Straße, Fußweg endet an der Mitte
  - Züge unberührt, gerade Strecke unverändert
  - Reise liefert `mitte` für nahe Steige
- **Integrationstests:** 322/322
- **Ende-zu-Ende** auf dem iPad quer, dunkel, mit echten Daten am gemeldeten Ort, mit Bus 800 ab A und ab B:
  - Haltestellenzeichen in der Begleitung auf derselben Koordinate wie im Radar
  - Linie beginnt an der Haltestelle auf der Straße, ohne Stichstraße
  - keine Hofschleife bei B
  - im Radar kein Nummernschild mehr im Wohnblock
  - keine Seitenfehler

## Offen

- **Abgleich mit OSM-Haltepositionen** (`highway=bus_stop`, `public_transport=platform`) beim Import. Damit ließen sich richtige versetzte Steige von falschen unterscheiden und die 30-m-Regel lockern.
- **Falsche Steiglagen an DELFI melden** (Liste in den privaten Notizen).
