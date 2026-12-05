# 0013 – Störungen und Hinweise, Antwort des Verkehrsunternehmens, Missbrauchsschutz, Kartenknopf

- **Datum:** 05.12.2026, 09:00–10:00 MEZ
- **Auslöser (Rückmeldung aus dem Test):**
  - „Gesamte Strecke“ tat nach „Meine Position“ nichts.
  - Störungen und Meldungen fehlten in den Listen.
  - Paket 5 sollte vollständig werden (Betreiberantwort, Missbrauchstest).

## Kartenknopf „Gesamte Strecke“ ✅
- **Ursache (gemessen per Playwright):** `easeTo(…, padding)` beim Folgen der Position speichert den Rand dauerhaft in der Karte (oben 186, unten 313 px auf dem iPhone 15). `fitBounds` addiert seinen eigenen Rand dazu. Dann bleibt keine Fläche, und MapLibre verwirft den Aufruf mit „Map cannot fit within canvas“.
- **Fix:**
  - Vor jedem Einpassen wird der dauerhafte Rand auf 0 gesetzt (`einpassen()`).
  - Der Rand lässt mindestens 160 px Kartenfläche frei.
- **Nachweis:** Nach „Meine Position“ (Zoom 16) springt „Gesamte Strecke“ auf Zoom 11,2 mit der ganzen Route, auch bei wiederholtem Tippen.

## Störungen und Hinweise – zwei getrennte Arten
CLAUDE.md: offizielle Störung und Fahrgastmeldung sind getrennte Entscheidungen.
- **Hinweis der Bahn (offiziell, blau):**
  - Quelle: DB IRIS über die eigene DBF-Instanz (Felder `messages.delay` und `messages.qos`), zum Beispiel „Bauarbeiten“, „Verspätete Bereitstellung“, „Ersatzzug mit eingeschränktem Platzangebot“.
  - Übernahme nur bei sicherer Zuordnung zum Zug, höchstens 3 Hinweise, ohne Dubletten.
  - **Ersatzverkehr:** DBF-Einträge der Gattung „Bus“ mit Zuglinie werden zum Bahnhofshinweis, zum Beispiel „RE10: Ersatzverkehr mit Bus (Richtung Torgau) – Bauarbeiten“.
  - **Anzeige:** an Abfahrten der Bahnhofstafel, an Zugabschnitten in Verbindungen (≤ 3 h vor Abfahrt, wie bei den Gleisen) und in der Begleitung.
  - Die Abfahrtsliste „In der Nähe“ fragt DBF weiterhin nicht ab (DATEN.md: nur die angefragte Station). Hinweise erscheinen, sobald ein Bahnhof gewählt ist.
- **Fahrgastmeldung (gelb/orange):** Kurzmarke an jeder Abfahrt und Verbindung, zum Beispiel „⚠ kommt nicht (9 min) · 2×“. Dazu `POST /api/meldungen/uebersicht` (bis 100 Fahrten je Anfrage, ohne Autor, `no-store`).
- **Lizenz:** Die Hinweistexte stammen wie Gleis und Prognose aus IRIS über die eigene DBF-Instanz (Entscheidung 0002, ergänzend). Die Quelle steht an jedem Hinweis („Hinweis der Bahn“).

## DBF-Zuordnung verbessert (Messung 05.12.2026 ~09:15, 60 min Fenster)
| Bahnhof | vorher zugeordnet | nachher | Hinweise |
|---|---|---|---|
| Leipzig Hbf (im Fahrplan „Leipzig Central Station (FlixTrain)“) | 0/14 | 13/14 | 2 + 2× Ersatzverkehr |
| Berlin Hbf („S+U Berlin Hauptbahnhof“) | 0/64 | 44/64 | 4 |
| Halle (Saale) Hbf | 19/19 | 19/19 | 3 |
| Dresden Hbf | – | 15/17 | 0 |
| Weißenfels | – | 8/8 | 0 |
- **Stationsname für DBF:** „(FlixTrain)“ entfällt, „Central Station“ wird zu „Hbf“, „S+U“/„S“ vorne und „Bhf“ hinten entfallen, „Hauptbahnhof“ wird zu „Hbf“. Vorher löste DBF „Leipzig Central Station (FlixTrain)“ zu einer fremden RB-Station auf.
- **±1 min:** Ein zweiter Durchgang ordnet Planzeiten zu, die genau 1 min abweichen (Berlin S-Bahn, Fahrplan 09:14 gegenüber DBF 09:13). Das gilt nur bei gleicher Gattung und Linie und genau einem Kandidaten auf beiden Seiten. Exakte Treffer haben Vorrang.
- **Wirkung:** Das verbessert auch Gleis und Prognose an diesen Bahnhöfen.

## Antwort des Verkehrsunternehmens (PLAN.md Paket 5)
- **Rolle „betreiber“:** nur per Einladung (`radar-worker einladung --rolle betreiber --betreiber "LVB" --email …`). Die Verwaltung prüft die Identität vorher selbst.
- **Rechte:** Betreiber antworten unter Einstellungen → „Fahrgastmeldungen beantworten“ (2–280 Zeichen, 30 je Stunde). Die Antwort erscheint öffentlich als „Antwort · LVB“ bei der Meldung. Betreiber können weder moderieren noch einladen. Die Verwaltung kann ebenfalls antworten (Absender „Nahverkehr-Radar (Verwaltung)“).
- **Offen:** Ein Betreiber kann derzeit auf jede Meldung antworten. Die Beschränkung auf eigene Linien folgt, sobald der Betreiber je Fahrt sicher bekannt ist (`agency` im Datenstand).

## Missbrauchsschutz (Abnahme Paket 5)
- **Grund-Feld:** E-Mail-Adressen, Links, Telefonnummern, Kfz-Kennzeichen und @-Namen werden mit verständlicher Meldung abgelehnt.
- **Flut:** höchstens 10 Meldungen je Konto und Stunde (429).
- **Widerspruch:** Gegenstimmen machen eine Meldung „umstritten“.
- **Moderation:** Ausblenden wirkt sofort.

## Tests ✅
- **Unit und Integration:** 184/184 (vorher 162).
  - neu: DBF-Hinweise, Ersatzverkehr, ±1 min, Stationsnamen
  - `grundPruefen` (11 Fälle), Bewertung
  - Missbrauch/Betreiber-Integration (Personendaten 400, Flut 2×429, umstritten, Antwort 403/201 mit Absender, Betreiber darf nicht moderieren oder einladen)
  - Übersicht ohne Autor
- **Playwright:**
  - Hinweis- und Fahrgastmarken in Liste und Verbindung (iPhone SE hell, iPhone 15 dunkel, kein Überlauf)
  - Kartenknopf-Test
  - Geräte-QA 12/12
- **Danach:** Einladungsmodus und echtes SMTP wieder aktiv (`/api/nearby` ohne Anmeldung 401).

## Offen
- Halt- und Fußwegnamen zeigen teils den Fremdnamen „Leipzig Central Station (FlixTrain)“. Für die Anzeige sollte dieselbe Bereinigung gelten.
- Hinweise auf der Karte (Symbol am Fahrzeug bzw. Halt) folgen.
- Busse und Straßenbahnen haben noch keine offizielle Quelle (GTFS-RT Service Alerts: Lizenz offen, 0004).
