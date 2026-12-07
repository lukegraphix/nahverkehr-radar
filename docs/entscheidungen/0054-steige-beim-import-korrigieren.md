# 0054 – Unzuverlässige Bus- und Tramsteige beim Import auf die Haltestelle legen

Datum: 2026-12-07 · Kennung: 0054

## Anlass

0052 korrigiert falsche Steiglagen erst in der API, also nachdem der Router Linienverläufe und Fußwege schon zu den falschen Punkten gelegt hat. Das Nachkorrigieren bleibt unvollständig.

Beispiel: Am Busbahnhof des gemeldeten Orts endet die Linie laut Router an Steig 11, 181 m entfernt. Die App kann nur eine gerade Ergänzung zur Haltestelle zeichnen. Richtig wird es nur, wenn der Router selbst die richtigen Koordinaten bekommt.

## Lösung

Neuer Schritt im Router-Import (`infra/router/import.sh`) nach der Fahrplanprüfung: `apps/worker/scripts/steige_korrigieren.py`.

- Ein Steig (`location_type` 0 mit `parent_station`), den **nur** Bus, Tram, Obus oder Fernbus bedienen und der mehr als 30 m von seiner Haltestelle liegt, bekommt deren Koordinaten. Die Regel ist dieselbe wie in der API.
- Bahn, U-Bahn, Fähre und gemischt bediente Steige bleiben unverändert.
- Nur `stops.txt` wird neu geschrieben, alle anderen Dateien werden unverändert übernommen.
- Router und Haltestellenindex lesen dieselbe korrigierte `gtfs.zip` im Stand-Verzeichnis. Die Änderungszeit des Originals bleibt erhalten, weil `auto-update.sh` sie mit gtfs.de vergleicht.
- Bericht `steige.json` und eine Zeile in `messung.txt`.
- **Folgen für den Router:** Er legt Linien und Fußwege über die Straßen zur Haltestelle. Ein Umstieg zwischen Steigen derselben Haltestelle braucht keinen Fußweg mehr.
- `auto-update.sh` kann mit `ERZWINGEN=1` auch ohne neuen Fahrplan neu bauen, um die Korrektur sofort anzuwenden. Ist der Stand-Name schon vergeben, hängt das Skript b, c, … an.

## Messung (bundesweiter Feed vom 2026-12-05, Entwicklungsrechner)

| Messwert | Wert |
|---|---|
| Steige mit Haltestelle | 440.833 |
| davon nur Straßenverkehr | 428.518 |
| auf die Mitte gelegt (über 30 m) | 88.838 (21 %) |
| Laufzeit | 2:35 min |
| Spitzen-RAM | 0,9 GB |
| Ausgabe | 375 MB (Original 370 MB), ZIP-Prüfung ohne Fehler |

Zum Vergleich der Router-Import mit Basis-Stand: rund 15 min und 10,8 GB RAM.

## Tests

- **Neu, `tests/worker/test_steige_korrigieren.py`**, über den normalen Kommandozeilen-Aufruf:
  - Bus 129 m und Tram 60 m werden auf die Mitte gelegt
  - Bus 15 m, Bahnsteig 150 m, gemischt Bus und Zug 80 m sowie ein Halt ohne Haltestelle bleiben
  - übrige Dateien bytegleich, Bericht stimmt
- Worker-Tests 10/10, Integrationstests 322/322.

## Stand und offen

- **Entwicklungsrechner:** Der erste erzwungene Neubau brach ab, weil nur 28 GB statt 35 GB frei waren. Die Prüfung griff vor jeder Änderung. Nach dem Leeren des Docker-Build-Caches (73,6 GB, 0056) lief er durch:
  - Stand `20261205c-gtfsde`, gesamt 59 min
  - Router-Import 53 min, alle Linienverläufe neu berechnet
  - Haltestellenindex 5 min
  - geprüft umgeschaltet; der älteste Stand wurde wie vorgesehen entfernt, Rückfall ist `20261205b-gtfsde`
  - am gemeldeten Ort liegen alle korrigierten Steige auf der Mitte (Abstand 0 m)
  - Linie 800 folgt der Straße ohne Hofschleife und ohne Stichstraße, die Kurve vor dem Zwischenhalt wird nachgezogen, die Linie endet in der Busbahnhof-Schleife
- **Live-Server:** Die Korrektur greift beim nächsten automatischen Fahrplan-Update. Sofort geht es mit `ERZWINGEN=1 infra/router/auto-update.sh` auf dem Host (bei genug Platz).
- **Bis dahin:** Die API-Regel aus 0052 fängt die Haltestellenlage ab. Linienenden zu weit entfernten Steigen bleiben eine gerade Ergänzung.

## Nachtrag: Nachtlauf absichern (2026-12-07)

- **Platz:** Reicht er für einen Neubau nicht, löscht `auto-update.sh` zuerst alle Stände außer dem aktiven und ersetzt sie durch den neuen. Erst wenn es danach immer noch nicht reicht, bricht das Update ab, ohne etwas zu ändern. Geprüft in einer Testumgebung: genug Platz → nichts gelöscht; zu wenig → beide alten Stände gelöscht, der aktive bleibt.
- **Entwicklungsrechner:** Der Timer (03:20) läuft im Arbeitsverzeichnis mit diesem Code. Neue Fahrpläne werden dort automatisch mit Steig-Korrektur gebaut.
- **Live-Server:** Die Update-Skripte liegen dort als Kopie (`/opt/<projekt>`, aus `git archive`). Die Kopie muss nach jedem Release erneuert werden, sonst baut der Server nachts mit den alten Skripten, also ohne Steig-Korrektur. Der Ablauf steht in `docs/betrieb/live.md` Abschnitt 7.
