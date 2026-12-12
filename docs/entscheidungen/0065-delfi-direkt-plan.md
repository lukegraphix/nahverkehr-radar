# 0065 – Fahrplan- und Haltestellendaten direkt von DELFI (Plan)

Datum: 2026-12-12 · Kennung: 0065 · Status: geplant, Probe mit dem Stand vom 07.12.2026

## Bisher

GTFS von gtfs.de (abgeleitet aus DELFI, ohne `shapes.txt`). Der Router berechnet alle Linienverläufe aus OSM (`route_shapes: mode: missing`). Das ist der teuerste Importschritt: Der letzte Neubau brauchte etwa 53 min für den Router.

## Probe mit den bereitgestellten DELFI-Dateien

| Messwert | Wert |
|---|---|
| Herausgeber, Version | DELFI e.V., 2026-12-05 |
| Gültigkeit | 21.11.2026 bis 31.03.2027 |
| Fahrten | 3.406.147 |
| Fahrten mit `shape_id` | 3.406.055 (≈ 100 %) |
| Zusätzlich enthalten | `pathways.txt` und `levels.txt` (Wege in Stationen), `transfers.txt` (Umstiege) |
| Haltestellen-IDs | DHID (z. B. `de:15084:7572::01`), identisch mit dem zHV |
| zHV-Koordinaten | identisch mit dem GTFS. Die in 0052 gemeldeten falschen Steige liegen auch im zHV falsch. |

## Was sich ändert

1. **Linienverläufe aus der Quelle:** Der Router übernimmt `shapes.txt`. OSM-Berechnung nur noch für fehlende Verläufe (weniger als 0,01 %). Erwartet: deutlich kürzerer Import mit weniger CPU und RAM. Messung beim ersten Neubau.
2. **OSM bleibt nötig** für Fußwege, Straßen-Routing, Kartenkacheln, Ortssuche und OSM-Gleise und -Überwege. Selbst gebaut werden also nur noch die Fußwege, nicht mehr die Linienverläufe.
3. **Stationen:** `pathways` und `levels` ermöglichen genauere Umstiegswege in großen Bahnhöfen.
4. **zHV** ergänzt die Haltestellen um:
   - Gemeinde: amtlich, ersetzt die Rückwärtssuche für die Kiez-Stadt
   - SEV-Kennzeichen
   - letzte Bedienung
   - offizielle Hierarchie Haltestelle → Steig
5. **Steig-Korrektur (0054) bleibt.** Falsche Lagen werden an die zHV-Pflege gemeldet. Das ist die eigentliche Behebung an der Quelle.
6. **Quellenangabe** wird von „DELFI e.V. über gtfs.de“ auf DELFI direkt umgestellt (siehe unten).

## Aktualisierung

DELFI stellt GTFS und zHV in der Regel montags bereit, bei einem Feiertag in Hessen am nächsten Werktag. Der Download erfordert ein registriertes Konto bei opendata-oepnv.de. Eine Download-Adresse mit Token ist öffentlich nicht beschrieben.

**Plan:**
- Der bestehende Timer (0019) prüft dienstags und mittwochs.
- **Quelle A:** automatischer Download mit den Zugangsdaten des Betreibers. Die Zugangsdaten liegen nur in `.privat/` bzw. als Coolify-Secret, nie im Repo und nie bei Nutzern (Nutzungsvereinbarung § 3.2).
- **Quelle B, bis A geklärt ist:** Eine abgelegte ZIP im Importordner wird automatisch erkannt.
- Der Ablauf danach bleibt wie bisher: alter Stand weg, neuer Stand gebaut, geprüft, umgeschaltet.

## Rechtliches (Stand der Seiten am 12.12.2026)

- **Lizenz der Datensätze:** CC BY. Namensnennung DELFI e.V., Hinweis auf die Lizenz, Änderungen kennzeichnen (Steig-Korrektur).
- **Anzeige:**
  - in der Kartenecke kurz „Fahrplan: DELFI e.V. (CC BY), bearbeitet“
  - vollständige Angaben auf der Quellenseite: Lizenzlink, Liste der Änderungen, „Alle Angaben ohne Gewähr“
  - Muster: Kartenattribution bekannter Open-Source-Apps (MapLibre/OSM)
- **Nutzungsvereinbarung API:** gilt für die Live-Schnittstellen (EFA/TRIAS). Bei späterer Echtzeit-Nutzung zusätzlich Logo/Link des Lizenzgebers und der Hinweis „Fahrplanauskünfte werden durch den Lizenzgeber zur Verfügung gestellt. Alle Angaben ohne Gewähr.“ Keine Weitergabe von Rohdaten oder Zugangsdaten, keine Serienabrufe.

## Offen

- Zugangsart für den automatischen Download klären, nach Registrierung des Betreibers.
- Erster Neubau auf dev mit Messung von Importzeit, RAM und Plattenbedarf gegenüber gtfs.de.

## Erster Import auf dev (12.12.2026, Stand 20261207)

| Messwert | gtfs.de (07.12.) | DELFI |
|---|---|---|
| Router-Import | 3200 s | **713 s** |
| Haltestellenindex | 3509 s gesamt | 420 s |
| Stand auf der Platte | 28 GB | 29 GB |
| höchster RAM-Bedarf beim Import | – | 8,7 GB |

**Automatischer Abruf:** Die Anmeldung mit dem Betreiberkonto funktioniert. Die Dateien liegen unter `/fileadmin/datasets/delfi/<Datum>_fahrplaene_gesamtdeutschland_gtfs.zip`. Umgesetzt in `infra/delfi/abruf.py` und `auto-update.sh` (`GTFS_ORDNER`, `OEPNVDE_EMAIL`, `OEPNVDE_PASS`).

**Umschalten abgelehnt (richtig so).** Dabei sind drei Befunde aufgefallen:

1. **Haltestellen-Hierarchie fehlt:**
   - Nur 3.870 Stationen.
   - 493.769 Steige haben keine `parent_station` (gtfs.de bildet die Hierarchie selbst).
   - Ohne sie zeigt „In der Nähe“ jeden Steig als eigene Haltestelle, und die Steig-Korrektur (0054) greift nur bei 787 statt rund 89.000 Steigen.
   - **Lösung:** Hierarchie beim Import aus dem zHV (DHID: Haltestelle → Bereich → Steig) ergänzen.
2. **Fernverkehrslinien heißen nur „21“** (Typ 101/102, DB Fernverkehr), ohne Gattung. **Lösung:** beim Import „ICE 21“ bzw. „IC …“ bilden.
3. **Bahnverläufe in DELFI sind grob** (Median 22 Punkte je Verlauf).
   - **Lösung:** `route_shapes: mode: all` mit `clasz: { BUS: false, COACH: false }`.
   - Bahn folgt damit weiter den OSM-Gleisen.
   - Busse nutzen die DELFI-Verläufe, das spart den teuersten Teil.

**Nebenbefund behoben:** Die Prüfung nach dem Umschalten (`smoke.py`) fragte ein festes Datum (07.12.2026) ab. Nach diesem Tag wäre jedes Update gescheitert. Jetzt wird der nächste Montag um 08:00 abgefragt, und jeder Fehlfall wird einzeln protokolliert.

**Stand:** dev und live bleiben bis zur Umsetzung von 1 bis 3 auf gtfs.de.

## Umsetzung und zweiter Import auf dev (12.12.2026)

- **`steige_korrigieren.py --zhv`:**
  - Haltestellen-Hierarchie über die DHID, fehlende Haltestellen aus dem zHV (amtlicher Name, Mitte) bzw. aus der Mitte ihrer Steige.
  - Steignummern aus dem zHV.
  - Gattungen in den Liniennamen: DB Fernverkehr „ICE“/„IC“, FlixBus und FlixTrain „FLX“.
  - Danach die Steig-Korrektur auf der vollständigen Hierarchie.
- **`import.sh` mit `ZHV_ZIP`:** `route_shapes: mode: all` und `clasz: { BUS: false, COACH: false }`, also Bahn aus OSM, Busse aus DELFI.
- **`auto-update.sh`:** holt GTFS und zHV, bricht ohne zHV ab.

| Messwert | gtfs.de | DELFI |
|---|---|---|
| Router-Import | 3200 s | 997 s (mit OSM-Bahnverläufen) |
| Gesamt bis Umschalten | ~3500 s | 1458 s |
| Spitzen-RAM | – | 10,7 GB (Grenze 11 GB) |
| Haltestellen zugeordnet | – | 449.397 Steige; 222.892 Haltestellen aus dem zHV, 956 aus Steigen |
| Steige auf die Mitte gelegt (> 30 m) | ~89.000 | 96.513 |
| Liniennamen ergänzt | – | 358 |

**Prüfung nach dem Umschalten:** 0 Fehler. „ICE 6“ und „ICE 40“ werden als Fernzüge erkannt. Die S6 folgt den Gleisen: 692 Punkte statt 12.

Fall aus 0052 (Weißenfels): Bus 800 startet jetzt an der Haltestellenmitte und zeigt „Steig 2“.

Fernbusse anderer Anbieter (Tschechien, Polen) sind im DELFI-Feed nicht enthalten, siehe 0068.

## Korrektur: alle Linienverläufe aus OSM (12.12.2026, abends)

**Rückmeldung nach dem Umstieg:**
- Buslinien gingen über Häuser, statt der Straße zu folgen.
- Am Starthalt knickte die Linie ab.

**Ursache:**
- Die Busverläufe in DELFI sind grob, nur wenige Punkte zwischen den Halten.
- Sie beginnen am unkorrigierten Steig, während die Steig-Korrektur den Halt auf die Mitte legt.
- Mit gtfs.de berechnete der Router alle Verläufe aus OSM, weil der Feed keine hatte.

**Lösung in der Datengrundlage:** `route_shapes: mode: all` ohne Ausnahmen. Bus, Tram, Bahn, Schiff und Seilbahn werden wie vorher aus OSM berechnet. Von DELFI kommen Fahrplan, Hierarchie, Steige und Namen.

| Messwert (dev) | DELFI-Verläufe für Bus | alle aus OSM |
|---|---|---|
| Router-Import | 997 s | 3439 s |
| Bus 800 Weißenfels | grob, Knick am Start | 88 Punkte/km, Start 4 m vom Einstieg |
| Bus 65 Leipzig Allee-Center | über Häuser | 44 Punkte/km, Start 1 m vom Einstieg |

Der Router speichert berechnete Verläufe zwischen. Folge-Updates mit gleichem OSM-Stand sind deshalb schneller.
