# 0006 – Paket 3: Zielsuche, Fahrzeuge auf Fahrplanposition, Gleise aus OSM, neues App-Layout

- **Datum:** 04.12.2026, 17:45–19:30 MEZ
- **Branch:** `feature/daten-import`
- **Auslöser:** Beim Planen einer Fahrt im Zug (Naumburg (Saale) Hbf → Weißenfels → Bus zum Ziel) wurden gewünscht: Gleisnummern auf der Karte, auf einen Blick erkennbare Fahrzeuge (Zug, Bus, Tram) im verspielten Stil eines Verkehrs-Simulationsspiels, und eine Navigation für Smartphone, Tablet und PC.
- **Legende:** ✅ gemessen · 📄 laut Quelle · ❓ offen

## Befund: fehlende Umstiegswege im Router ✅
Für Naumburg → Weißenfels (Ziel mit Bus) schlug MOTIS zunächst 2 h 14 min Busfahrt vor, obwohl laut DBF fünf Züge in 40 min nach Weißenfels fuhren. Ursache: Ohne `useRoutedTransfers=true` nutzt MOTIS nur die Fußwege aus dem Fahrplan, und der Weg Weißenfels Bf → Busbahnhof (7 min) fehlte. Seit der Korrektur setzt die API den Parameter bei jeder Suche. Die Verbindung lautet jetzt S6 bzw. RB25 plus Fußweg, insgesamt 27–32 min.

## Entscheidungen
1. **`POST /api/reisen/suche`:**
   - Start und Ziel stehen nur im Body (MODELL.md) und werden nicht geloggt.
   - Die Suche läuft immer mit `useRoutedTransfers`, Vor- und Nachlauf zu Fuß bis 20 min.
   - Die Umstiegsreserve des Nutzers geht als `additionalTransferTime` an MOTIS und zusätzlich in die Bewertung ein.
   - **Umstiegsbewertung** (Startwerte, im Feldtest justieren): Puffer = Umstiegszeit − Fußweg. *sicher* ab Reserve + 3 min, *knapp* ab Reserve, *gefährdet* ab 0, sonst *nicht erreichbar*. Bei Prognosen zählt die erwartete Zeit.
   - Der Verkehrsmittelfilter läuft über MOTIS-`transitModes`. Fern- und Regionalzug unterscheidet der Feed nicht, deshalb filtert die API danach zusätzlich selbst.
2. **Alternativen bei gefährdetem Anschluss** (PLAN.md): Die Detailansicht bietet „Alternativen ab ‹Umstiegshalt›“ an und sucht ab der (erwarteten) Ankunft. Die ursprüngliche Verbindung bleibt gemerkt, bis der Nutzer entscheidet.
3. **Fahrzeuge auf Fahrplanposition** (`GET /api/fahrzeuge`):
   - Quelle sind die Fahrtabschnitte aus MOTIS `map/trips`. Die App interpoliert die Position sekündlich entlang des Verlaufs.
   - In der App ausdrücklich als „nach Fahrplan, keine Live-Position“ gekennzeichnet (Info-Ansicht), abschaltbar und ab Zoom 12 sichtbar.
   - Die Fläche ist auf 0,4° × 0,6° begrenzt. Ein Cache für alle Nutzer im 0,02°-Raster und Minutentakt entlastet den Router. Es wird nichts geloggt.
4. **Gleisnummern aus OpenStreetMap:**
   - ✅ gtfs.de liefert für Bahnhöfe fast keine `platform_code`: 1.027 von 7.636 Zughalten haben einen, Leipzig Hbf, Weißenfels und Naumburg keinen. Die MOTIS-Kacheln enthalten keine Bahnsteignummern.
   - Deshalb gibt es die Tabelle `bahnsteig` (Migration 002). Sie wird mit `osmium tags-filter` (`railway=platform`, `public_transport=platform`) aus dem Deutschlandextrakt erzeugt und von `radar-worker bahnsteige-import` geladen.
   - Bahnhöfe bekommen die Bahnsteige im Umkreis von 350 m, ab Zoom 16 als „Gl. 2/3“ auf der Karte. Lizenz ist die ODbL, wie bei der Karte.
5. **Eigener Look mit Fahrzeugsymbolen:**
   - Eigene SVG-Symbole und Farben je Verkehrsmittel für Fernzug, Regionalzug, S-Bahn, U-Bahn, Tram, Bus, Fähre, Seilbahn und Fußweg (`apps/web/src/symbole.tsx`).
   - Sie erscheinen in Linienmarken, Filterchips, Haltestellen-Markern und Fahrzeugen.
   - Der Wunsch nach dem Stil von „City Bus Manager“ ist nur als Richtung umgesetzt (verspielt, farbig, Fahrzeuge sichtbar). Grafiken, Look und Elemente des Spiels sind **nicht** übernommen.
6. **Layout für alle Geräte:**
   - Smartphone (< 768 px): Tab-Leiste unten (Radar, Route, Info, Fahrzeuge an/aus) und ein ziehbares Blatt mit den Stufen klein/halb/groß, auch per Tippen oder Tastatur.
   - Tablet und PC: Navigationsleiste links, einklappbar auf 76 px Symbole oder ausgeklappt 228 px mit Text (Zustand bleibt gespeichert). Das Inhaltspanel lässt sich ganz einklappen.
   - Die Karte richtet ihren Ausschnitt nach Panel und Navigation aus.

## Messwerte ✅ (04.12.2026 ca. 19:00 MEZ, Abfragezeit Mo 07.12. 08:00)
| Fall | Ergebnis | Antwortzeit |
|---|---|---|
| Stadtfahrt Leipzig Augustusplatz → Connewitzer Kreuz | Tram 11, 12 min, 0 Umstiege | 1,3 s (kalt) |
| Fernfahrt Weißenfels, Busbahnhof → München Marienplatz | 🚶18 → RE16 → ICE 18 → S6, 4 h 36 min, 2 Umstiege, Warnung *gefährdet* (knapper Umstieg in Halle) | 1,1 s |
| Regionalfahrt Naumburg (Saale) Hbf → Weißenfels, Busbahnhof | S6 + 🚶18, 27 min | 0,1 s |
| Adresse Karl-Liebknecht-Str. 50 Leipzig → Leipzig Hbf | 🚶2 → Tram 10 → 🚶4, 16 min | 0,4 s |
| Fahrzeuge Ausschnitt Weißenfels, Zoom 14 | 31 Fahrzeuge | < 0,1 s |
| Bahnsteig-Import | 492.955 OSM-Objekte gelesen, 12.607 Bahnsteige mit Nummer, 4 s; osmium-Filter 45 s und Export 46 s | – |

- Tests: **88 bestanden** (plus 5 Integrationstests). Neu sind Umstiegsbewertung, Fernfahrt mit Zubringer, unerreichbarer Anschluss bei Verspätung (synthetisch), Ausfall, Sortierung und Duplikate, Filter, Orte, Fahrplanposition und Polyline-Referenz.
- Abnahme `tests/abnahme/paket3_routen.py` und `paket2_regionen.py`: beide **bestanden**, auch über den Compose-Port 4300.
- Playwright im Container mit SwiftShader auf iPhone 15, iPad Pro 11 quer und PC 1440 × 900: Radar, Routensuche (5 Verbindungen), Navigation und Panel eingeklappt. Keine Konsolenfehler.

## Offene Punkte
- **„Zu Fuß erreichbar“ im Radar** rechnet noch mit Luftlinie. Ein gerouteter Fußweg braucht die genaue Position kurzzeitig im Router (PLAN.md). Das kommt mit der Reisebegleitung (Paket 4).
- **Gleis bei Reisen:** Der Fahrplan hat meist keins. DBF liefert das Gleis für die Bahnhofstafel, für Reiseabschnitte ist es noch nicht verknüpft.
- Der Fall „nicht erreichbarer Anschluss“ ist nur synthetisch geprüft, solange keine Echtzeit freigegeben ist.
- Bahnsteige ohne `ref` in OSM (rund 12.700) bleiben ohne Nummer. Tram- und Busbahnsteige mit `railway=platform` erscheinen ebenfalls mit Buchstaben (z. B. Leipzig Hbf A–H).
- Der Haltestellen-Index und die Bahnsteige werden pro Stand importiert. `infra/router/aktivieren.sh` schaltet sie noch nicht mit um (aus 0005).
