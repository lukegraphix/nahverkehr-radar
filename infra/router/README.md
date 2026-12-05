# infra/router
MOTIS v2.11.4 mit Deutschlandprofil. Messwerte und Befehle: docs/entscheidungen/0004-deutschlandimport-messprotokoll.md

| Datei | Zweck |
|---|---|
| `config.de.yml` | MOTIS-Profil: OSM + nationaler GTFS-Feed, Linienverläufe aus OSM, Fußwege, Ortssuche, Kacheln; Server nur auf 127.0.0.1:8091 |
| `import.sh` | baut einen Datenstand unter `$RADAR_DATA/snapshots/<name>` mit Prüfung vor dem Import, RAM-Grenze und Messprotokoll |
| `stand-umschalten.sh` | **Standardweg:** Router-Stand und Haltindex gemeinsam umschalten, prüfen, bei Fehler automatisch zurück (`--zurueck` von Hand) |
| `aktivieren.sh` | schaltet `aktiv`/`vorher` atomar um; `--zurueck` springt auf den vorigen Stand |
| `container/` | Router-Image (MOTIS-Release per sha256 gepinnt); Dienst `router` in `compose.yaml`, Port nur über `compose.dev.yaml` an 127.0.0.1:8091 |
| `smoke.py` | prüft einen laufenden Router gegen die Abnahmefälle (Halte per Namen, Abfahrten, Routen, Linienverläufe) |

Daten liegen außerhalb des Repos (Standard `~/radar-data`). Fremde Feeds nie ins Repo.
