# 0003 – Sollfahrplan vorerst von gtfs.de, Linienverläufe aus OSM

- **Datum:** 04.12.2026
- **Status:** entschieden (Betreiber, 04.12.2026)
- **Bezug:** [0001-bestand.md](0001-bestand.md) (offener Punkt A1), [0002-dbf-nur-ergaenzung.md](0002-dbf-nur-ergaenzung.md), docs/DATEN.md
- **Legende:** ✅ selbst gemessen/abgerufen · 📄 laut Primärquelle (gelesen am 04.12.2026) · ❓ offen

## Frage
Die Registrierung auf opendata-oepnv.de (A1) bleibt seit dem 03.12.2026 ohne Aktivierungslink. Zwei Versuche mit verschiedenen Adressen, nichts im Spam. Kann der nationale Import trotzdem starten?

## Entscheidung
1. **Sollfahrplan:** Der Feed „Deutschland gesamt“ (`de_full`) von gtfs.de wird die erste nationale Quelle. Er braucht keine Registrierung.
2. **Linienverläufe:** Der freie Feed hat keine `shapes.txt`. MOTIS berechnet die Verläufe beim Import selbst aus OSM (`timetable.route_shapes`). Wo das nicht gelingt, zeigt die App den Verlauf schematisch gestrichelt (PLAN.md).
3. **DELFI bleibt Ziel und Austauschoption.** Die Quell-URL ist konfigurierbar (`DELFI_GTFS_URL`, wird in `GTFS_URL` umbenannt, sobald Compose steht). Ein späterer Wechsel bedeutet: neuen Datenstand bauen, prüfen, umschalten. Das ist derselbe Weg wie bei jedem Update.
4. **Echtzeit** ist nicht Teil dieser Entscheidung. Der freie GTFS-RT-Strom von gtfs.de ist BETA, steht unter CC BY-SA 4.0 und hat je Betreiber unterschiedliche Rechte, teils „gesonderte Vereinbarung“. Er wird erst nach Einzelprüfung zugeschaltet (siehe 0004).

## Gründe
| Punkt | gtfs.de `de_full` | DELFI direkt |
|---|---|---|
| Zugang | 📄 frei, ohne Konto | 📄 Konto nötig, Aktivierung ✅ seit 2 Tagen ausstehend |
| Datengrundlage | 📄 „NeTEx Datensatz, DELFI e.V.“ | DELFI |
| Lizenz | 📄 CC BY 4.0 | ❓ erst nach Login sichtbar |
| Zeitraum | 📄 30 Tage ab Erzeugung | 📄 bis 31.03.2027 |
| Linienverläufe | 📄 nicht enthalten (nur im Bezahlpaket) | ❓ |
| Größe | ✅ 350.755.309 Byte (Stand 28.11.2026) | ❓ |

- Zum Start braucht der Radar laut Betreiber nie mehr als 30 Tage Vorschau. Ein regelmäßiger Neuimport hält das Fenster voll.
- Die Linienverläufe sind nur für die Kartendarstellung nötig. Abfahrten, Routing und Umstiege rechnen ohne sie.
- `test.opendata-oepnv.de/ht/de/produkte/delfi-navi` ist kein eigener Bezugsweg. Es ist ein Testsystem mit Platzhaltertext, und die Download-Buttons führen auf die Startseite.

## Risiken und Gegenmaßnahmen
- **Drittanbieter ohne Gewähr:** 📄 „ohne Gewähr auf Korrektheit und/oder Vollständigkeit“. Der Import prüft deshalb jeden Stand (Mindestzahl Halte, Fahrten, Betreiber, Gültigkeitsende) vor der Aktivierung und behält den vorigen Stand.
- **IDs können sich zwischen Quellen ändern.** Gespeicherte Favoriten und Reisen verweisen nicht auf `stop_id` aus der Datei, sondern auf eine stabile Haltestellen-ID (DHID), sofern der Feed sie liefert. Der Befund steht im Messprotokoll 0004.
- **Echtzeit muss zum Sollstand passen.** Fahrplan und Echtzeitquelle werden immer gemeinsam gewechselt.
- **Attribution:** In der App erscheinen „Fahrplandaten: DELFI e.V. über gtfs.de, CC BY 4.0“ und „© OpenStreetMap-Mitwirkende, ODbL“. Den genauen Wortlaut prüft Paket 7 (Quellen- und Lizenzseite).

## Folgen
- A1 aus 0001 blockiert Paket 1 nicht mehr. Die DELFI-Registrierung bleibt offen. Eine Supportanfrage an opendata-oepnv@vrr.de ist optional.
- Der Deutschlandimport mit Messprotokoll startet sofort (0004).
