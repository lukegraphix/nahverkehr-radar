# 0007 – Linienverläufe ohne Stichwege, S/U-Schilder, Router-Client über node:http

- **Datum:** 04.12.2026, 19:05–19:45 MEZ
- **Auslöser:** Im Test zeigten sich auf dem iPhone bei Bus 800 (Weißenfels) und Bus 65 (Leipzig) Abzweigungen, die die Busse nicht fahren. Außerdem wünschte er die typischen Schilder für S-Bahn (S) und U-Bahn (U).
- **Legende:** ✅ gemessen

## 1. Ursache der Knicke ✅
- Die Linienverläufe stehen **nicht in den Daten**. Der freie gtfs.de-Feed hat keine `shapes.txt`, MOTIS berechnet sie beim Import aus OSM (`route_shapes: missing`, 0004).
- Liegt ein Halt im Fahrplan neben der Straße, routet MOTIS bis an den Halt heran. Dabei entsteht ein Stichweg: in eine Seitenstraße hinein, wenden und auf demselben Weg zurück.
  - Bus 800, Halt „Karl-Marx-Siedlung“: 50 m neben der Strecke, Stichweg 111 m einfach, Kehre 180° bei 51.1990/11.9890.
  - Bus 65, Halt „Schönauer/Ratzelstr.“: 95–125 m neben der Strecke, Kehre 155° bei 51.3140/12.3008, in allen drei untersuchten Richtungen.
- Stichprobe aus 245 Bus- und Tramfahrten (Weißenfels Busbahnhof und vier Leipziger Halte, 90 min): 6 Fahrten mit Stichwegen (800, 201, 204, 206), 195–490 m zusätzlicher Weg.
- Eine Suche nach großen Umwegen (Weg zwischen zwei Halten mehr als 1,8-fach länger als die Luftlinie) ergab bei der 65 keinen Treffer.
- Paket 4 hätte das nicht behoben.

## 2. Entscheidung: Stichwege entfernen (`apps/api/src/geometrie.ts`)
- **Erkennung:** Richtungswechsel über 150°, an denen der Rückweg auf dem Hinweg liegt (Abstand höchstens 20 m). Der Stichweg wird bis zur Abzweigung zurückverfolgt und nur bis 300 m einfacher Länge entfernt.
- **Geltungsbereich:** nur für **Bus und Tram**, die solche Kehren praktisch nie fahren. Züge (Kopfbahnhöfe) bleiben unverändert, ebenso lange Stichwege und Wendeschleifen mit getrenntem Rückweg.
- **Anwendung** an drei Stellen: Fahrtverlauf (`/api/trips`), Reiseabschnitte (`/api/reisen/suche`) und Fahrzeugabschnitte (`/api/fahrzeuge`). Die Fahrzeuge springen deshalb nicht mehr in die Seitenstraße.
- **Grenze:** Andere Fehler der Verlaufsberechnung, etwa eine falsche Straße wegen fehlender Busspur in OSM, behebt das nicht. Echte Verlaufsdaten gibt es nur mit `shapes.txt` (DELFI oder gtfs.de „Vollständig Plus“).
- **Tests:** Polyline-Referenz und Rundreise, Stichweg entfernt, langer Stichweg und Wendeschleife bleiben, Züge unverändert.

### 2a. Nachtrag: geschlossene Bögen ohne Halt (Screenshot Bus 65 Grünau-Nord)
- Der Bogen bei 51.3180/12.2681 läuft 104 m nach Norden und auf einer Parallelstraße zurück (207 m). Da der Rückweg nicht auf dem Hinweg liegt, erkannte der Stichweg-Filter ihn nicht.
- Neu ist `boegenEntfernen`: Kehrt der Weg nach 150–500 m bis auf höchstens 40 m an einen früheren Punkt zurück und liegt **kein Halt** im Bogen (30 m), wird der Bogen entfernt. Bögen mit Halt bleiben, das können echte Wendeschleifen sein.
- Ergebnis Linie 65 ✅: Grünau-Nord ist in allen drei Richtungen entfernt. Schönauer/Ratzelstr. hat in Richtung Markranstädt einen Halt im Bogen (214 m) und bleibt deshalb stehen.
- Rückmeldung aus dem Test (04.12.2026): Die 65 fährt dort geradeaus, der Bogen um den Block ist falsch. Die 800 fährt die Hauptstraße entlang bis zum Busbahnhof (über Schloss nur Richtung Hohenmölsen). Der berechnete Verlauf endet vor dem Busbahnhof mit einem Haken und hat einen Zacken auf der Hauptstraße. Diese Fehler sind mit berechneten Verläufen nicht vermeidbar. Entscheidung: auf DELFI mit `shapes.txt` warten, keine weiteren Heuristiken.

## 3. S- und U-Bahn-Schilder
- Auf der Karte zeigen Halte und Fahrzeuge von S- und U-Bahn jetzt direkt das bekannte Schild: grüner Kreis mit weißem S, blaues Quadrat mit weißem U, jeweils mit weißem Rand.
- In Liste und Filter waren die Schilder schon so gestaltet.
- Die Zeichnung ist eigen (SVG-Pfade in `symbole.tsx`).

## 4. Absturz der API durch Nodes fetch ✅
- Der Dev-API-Prozess beendete sich mit `AssertionError … Parser.finish (undici)`. Auslöser war eine Keep-Alive-Verbindung, die der Router schloss. Der Fehler ließ sich nicht abfangen und beendete den Prozess.
- Im Compose-Container trat er bisher nicht auf (`RestartCount=0`). Dort würde Docker neu starten.
- Der Router-Client nutzt jetzt `node:http` mit eigenem Keep-Alive-Pool (16 Sockets), Timeout und geordneten `RouterFehler`.
- **Nachweis:**
  - 300 parallele Anfragen (nearby, fahrzeuge, status): Prozess läuft, 0 Assertions.
  - Router-Neustart während 40 laufender Anfragen: alle mit HTTP 200 beantwortet, beide APIs ohne Neustart.

## Tests
- `vitest`: 93 bestanden (+5 Integration).
- Abnahme Paket 2 und 3 über Compose: bestanden.
