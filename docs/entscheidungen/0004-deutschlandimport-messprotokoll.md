# 0004 – Deutschlandimport: Messprotokoll (Paket 1)

- **Datum:** 04.12.2026, 14:17–16:10 MEZ
- **Branch:** `feature/daten-import`
- **Host:** dem Entwicklungsrechner (8 vCPU, 15 GiB RAM, 4 GiB Swap, LVM-Root 97 GB; parallel laufen andere Container)
- **Datenstand:** `20261204-gtfsde` = OSM Deutschland vom 04.12.2026 + gtfs.de `de_full` vom 28.11.2026 ([0003](0003-sollfahrplan-gtfs-de.md))
- **Router:** MOTIS v2.11.4 (`motis-linux-amd64.tar.bz2`, sha256 `b521bb29c961a3b994ff4dac663778ba64fee7b4cfaf3f2b20ff1d5e1d15e0dc`), Profil `infra/router/config.de.yml`
- **Legende:** ✅ gemessen · 📄 laut Quelle · ❓ offen

## 1. Ergebnis
✅ Der vollständige Deutschlandimport ist durchgelaufen. Der Router beantwortet alle Abnahmefälle aus ABNAHME.md, die sich ohne App prüfen lassen (Abschnitt 5). Umschalten und Rücksprung zwischen zwei Datenständen funktionieren. Offen für das Release bleiben der Plattenplatz (A6) und die Echtzeit (Abschnitt 7).

## 2. Eingangsdaten ✅
| Datei | Größe | Download | Prüfung |
|---|---|---|---|
| `germany-latest.osm.pbf` (Geofabrik, Stand 04.12.2026 02:19 UTC) | 4.896.300.076 B | 1.668 s (~2,9 MB/s) | MD5 `996884ea17d82334f1a1f8740915342b` = Geofabrik-`.md5` |
| gtfs.de `de_full` `latest.zip` (Last-Modified 28.11.2026) | 350.755.309 B | 64,5 s | sha256 beginnt mit `dbf6d4d7ce20db64` |

## 3. Fahrplanprofil ✅
Erzeugt mit `apps/worker/scripts/gtfs_profil.py` (117 s, 0,65 GB RSS) und geprüft mit `stand_pruefen.py`: **bestanden**.

| Kennzahl | Wert |
|---|---|
| Betreiber (`agency.txt`) | 548 |
| Stationen / Steige | 250.835 / 443.063 |
| Linien | 24.947, davon Bus 23.192, Bahn 1.159, Tram 424, U-Bahn 104, Fähre 59, Seilbahnen 9 |
| Fahrten | 2.383.157, davon Bus 1.901.027, Tram 225.993, Bahn 147.050, U-Bahn 96.763, Fähre 7.709 |
| Halteereignisse (`stop_times`) | 49.419.875 |
| Gültig | 28.11.2026 – 28.12.2026 (31 Tage). Am stärksten Werktag 857.036 Fahrten, an Sonntagen ca. 256.000–375.000 |
| Fernverkehr | ICE 51 Linien, IC 25, EC 22, EN 8, ECE 6, RJ/RJX 8, NJ 2. Betreiber u. a. DB Fernverkehr (67), ÖBB, SBB, ČD, PKP |
| Späteste Zeit | 67:40 (Fahrten über mehrere Betriebstage) |
| Halte außerhalb des DE-Rechtecks | 3.806 (grenzüberschreitende Linien) |
| Datenfehler | 0 Fahrten ohne Halte, 0 ohne Betriebstag, 0 Halte ohne Zeit |

**Befunde zum Feedformat** (wichtig für Paket 2):
- `trips.txt` enthält nur `route_id, service_id, trip_id`. Es gibt **keine Zugnummer** (`trip_short_name`) und kein `trip_headsign`. Das Fahrtziel steht in `stop_headsign`. Für den Abgleich mit DBF (Zugnummer + Gattung + Planzeit + Halt) muss Paket 2 deshalb über Linie, Planzeit, Halt und Ziel zuordnen.
- `stops.txt` hat kurze gtfs.de-IDs (`3dkk`) und **keine DHID**. MOTIS stellt den Datensatz-Tag voran (`de_…`). Diese IDs sind nicht über Feedstände hinweg garantiert. Favoriten und Reisen dürfen sie nicht dauerhaft speichern. Stattdessen Name + Koordinate speichern und beim Laden neu zuordnen (Paket 2).
- Alle Bahnlinien haben `route_type 2`. MOTIS meldet daher ICE/IC als `REGIONAL_RAIL`. Die API muss Fernverkehr über die Gattung im Liniennamen (`ICE`, `IC`, `EC` …) erkennen.
- `attributions.txt` nennt DELFI e.V., gtfs.de und „OpenStreetMap contributors“. Die Quellenseite (Paket 7) muss alle drei aufführen.

## 4. MOTIS-Import ✅
`infra/router/import.sh` (systemd-User-Unit, RAM-Grenze `MemoryMax=11G`, `MemorySwapMax=2G`):

| Messgröße | Wert |
|---|---|
| Dauer gesamt | **56:57 min** (14:45:27 – 15:44:22). Straßennetz, Fußwege, Fahrplan und Adressen waren nach ca. 15 min fertig, den Rest brauchten Linienverläufe und Kacheln |
| Spitzen-RAM (max RSS MOTIS) | **10,47 GiB** (10.975.768 kB), knapp unter der 11G-Grenze |
| Systemdruck | min. 7,5 GiB verfügbar (15:41), Swap bis 3,2 GiB. andere Container auf dem Host blieben `healthy`, die App antwortete während des Imports mit HTTP 200 in 0,26 s |
| Datenstand `data/` | **23 GB** (24.508.694.072 B): Kacheln 7,7 G, Linienverläufe 4,5 G, Straßengraph `osr` 4,5 G, Adressen 2,6 G, Way-Matches 1,2 G, Fahrplan `tt` + `tt_ext` 2,2 G |
| Erneuter Import mit unveränderten Eingaben | 0,8 s. MOTIS erkennt die Eingaben per Hash und baut nichts neu |
| Kopie eines Stands | 84 s |

## 5. Router-Server und Abnahmefälle ✅
`motis server` auf `127.0.0.1:8091` (nur lokal). Der Start dauert **4–6 s**. RAM im Betrieb **5,0 GB** direkt nach dem Start, 7,4 GB nach den Tests (cgroup-Wert inkl. Seitencache der eingeblendeten Dateien).

Ergebnis von `python3 -I infra/router/smoke.py` (Abfragezeit Mo 07.12.2026 08:00 MEZ, warme Zeiten): **bestanden**.

| Fall (ABNAHME.md) | Ergebnis | Antwortzeit |
|---|---|---|
| Weißenfels Bahnhof | S6, RE15, RE16, RB25, RB76 | 2 ms |
| Weißenfels, Markt (PVG-Bus) | Linien 201–209 | 3 ms |
| Leipzig Augustusplatz (Tram) | Linien 4, 7, 8, 10–12, 14–16 | 3 ms |
| Leipzig Hbf (Fernverkehr) | ICE 11/28/50, IC 55, EC 97, FLX10, RE/RB | 2 ms |
| Berlin Alexanderplatz | S3/5/7/9, U2/U5/U8 | 3 ms |
| München Marienplatz (U-Bahn) | S1–S8, U3, U6 | 2 ms |
| Ländlicher Bus außerhalb Mitteldeutschlands: Schönecken (Eifel) | 440, 441, 442, 497 RufBus | 2 ms |
| Regionalfahrt Weißenfels → Leipzig Hbf | 39 min, direkt mit der S6, 5 Verbindungen | 100 ms |
| Fernfahrt mit Zubringer Berlin Alexanderplatz → München Marienplatz | 4 h 59 min: S5 → ICE 29 → S5, 2 Umstiege | 731 ms |
| Linienverläufe | alle Abschnitte geroutet: S6 698 Punkte/12 Halte, ICE 29 7.618 Punkte/7 Halte | – |
| Ortssuche | 6–23 ms | – |

Die ersten Abfragen nach dem Start sind langsamer (erste Route 3,8 s). Das bleibt ein eigener Kaltstart-Messpunkt für den Performance-Test.

## 6. Umschalten und Rücksprung ✅
`infra/router/aktivieren.sh` setzt `aktiv` und `vorher` als symbolische Links (atomar per `mv -T`). Die Prüfung verweigert Stände, deren Import nicht mit `exit=0` endete.

1. Kopie `20261204-kopie` aktiviert, Router neu gestartet: bereit nach 6,2 s, Smoke-Test bestanden.
2. `aktivieren.sh --zurueck` auf `20261204-gtfsde`: bereit nach 5,7 s, Smoke-Test bestanden.
3. Die Kopie ist danach wieder gelöscht.

Die Unterbrechung beim Wechsel liegt also bei rund 6 s. Für unterbrechungsfreies Umschalten wäre ein zweiter Router auf eigenem Port nötig, allerdings mit doppeltem RAM. Das bewertet Paket 6.

## 6a. Router als Compose-Dienst ✅
- Image `nahverkehr-radar/router:motis-v2.11.4` aus `infra/router/container/` (MOTIS-Release per sha256 geprüft). Build 54 s, 343 MB.
- `compose.yaml`: Dienst `router` mit `restart: unless-stopped`, schreibgeschütztem Container-Dateisystem, `mem_limit` 9g, Healthcheck `/api/v1/health`. Der Datenstand kommt über `ROUTER_DATA_DIR` (Link `aktiv`). Er muss beschreibbar eingehängt sein, weil LMDB (Kacheln, Linienverläufe) Lock-Dateien anlegt. Schreibgeschützt bricht der Start mit „loading tiles failed: Read-only file system“ ab.
- `compose.dev.yaml` bindet den Port nur an `127.0.0.1:8091`.
- Gemessen: Start bis bereit 4 s, `healthy`, 4,3 GiB RAM nach dem Start. Smoke-Test bestanden.
- Umschalten mit `aktivieren.sh` + `docker compose restart router`, getestet mit einer Hardlink-Kopie in beide Richtungen: jeweils 3,9 s, der richtige Stand war eingehängt, Smoke-Test bestanden.
- Der Router startet jetzt nach einem Neustart der VM von selbst (Docker-Dienst `enabled`). Die vorübergehende User-Unit `radar-motis` ist abgelöst.

## 7. Echtzeit (Prognosen) – technisch kompatibel, rechtlich noch offen
Ein einzelner Abruf von `https://realtime.gtfs.de/realtime-free.pb` (04.12.2026 14:23, 23,5 MB, 22 s):

| Messgröße ✅ | Wert |
|---|---|
| TripUpdates / Alerts | 126.096 / 408 (407 `UNKNOWN_EFFECT`, 1 `NO_SERVICE`) |
| `trip_id` passend zum Sollstand | **100 %**, `stop_id` ebenfalls 100 % |
| Betreiber mit Echtzeit | 459 von 548 |
| Abdeckung Bahn | ICE 173 und IC 32 Fahrten, aber **DB-Regio-RE/RB kaum** (nur einzelne S-Bahnen) |
| Verteilung je Halt | 0 min 297k, 1–5 min 297k, 6–15 min 86k, >15 min 12k, verfrüht 56k, ausgelassene Halte 37k |

Damit passen gtfs.de-Sollplan und gtfs.de-Echtzeit zusammen. Der Strom ist aber 📄 BETA, steht unter CC BY-SA 4.0, und für einige Betreiber gilt eine „gesonderte Vereinbarung“ (u. a. VRS, VRR, DEFAS Bayern). Für Hamburg und Münster ist die Lizenz ungeklärt. Bei einem Abruf pro Minute kämen ca. 34 GB Download am Tag zusammen.

**Folge:** Echtzeit bleibt deaktiviert (`DELFI_RT_URL` leer, App zeigt „Fahrplan“). Vor dem Zuschalten sind nötig: Lizenzprüfung je Betreiber mit einer Positivliste, ein Abrufintervall, das gtfs.de akzeptiert, und die SA-Folgen für abgeleitete Daten. Für RE/RB bleibt DBF die Ergänzung ([0002](0002-dbf-nur-ergaenzung.md)).

## 8. Plattenbedarf und offene Punkte
| Posten | Größe |
|---|---|
| Eingangsdaten (OSM + GTFS) | 5,2 GB |
| ein Datenstand | 23 GB |
| **zwei Datenstände + Eingangsdaten** | **≈ 51 GB**, gemessen: 16 GB frei (84 % belegt) |
| ein Stand + Eingangsdaten (Normalbetrieb) | 39 GB frei (59 % belegt) |

- **A6 aus 0001 war ausgelöst** (zwei Stände > 50 GB) und ist erledigt: Die virtuelle Platte war bereits 200 GB groß, das LV nutzte nur 98,5 GB. Der Betreiber hat es am 04.12.2026 mit `sudo lvextend -r -l +100%FREE /dev/ubuntu-vg/ubuntu-lv` auf 194 GB erweitert, jetzt 132 GB frei (29 %).
- **Live-Server (Angabe des Betreibers, ungeprüft):** ca. 150 GB, davon 57,7 GB frei, 16 GB RAM, Nextcloud ~3 GB. Ein Stand (23 GB) passt, ein Import dort nicht (10,5 GB RAM). Plan: auf dem Entwicklungsrechner importieren, den geprüften Stand per `rsync` übertragen, den Rücksprung-Stand nur auf dem Entwicklungsrechner halten.
- RAM: Import und Server laufen **nicht gleichzeitig** auf dem Entwicklungsrechner, sonst wären es ca. 10,5 + 5–7 GB. Updates laufen deshalb als Import → Umschalten → Neustart, oder der Import findet auf einem anderen Rechner statt (DATEN.md, Betreiberbedarf).
- Wöchentliches Update: Der nächste gtfs.de-Stand misst den echten Update-Pfad (Wiederverwendung von OSM-Teilen bei neuem GTFS).
- ❓ Kapazität des Live-Servers (A4) für 23 GB + ~7 GB RAM im Betrieb.

## 9. Reproduzierbare Befehle
```bash
# Download
mkdir -p ~/radar-data/downloads && cd ~/radar-data/downloads
curl -sS --fail -L -R -o gtfs-de-full-20261128.zip https://download.gtfs.de/germany/free/latest.zip
curl -sS --fail -L -R -o germany-20261204.osm.pbf https://download.geofabrik.de/europe/germany/germany-latest.osm.pbf
curl -sS -L https://download.geofabrik.de/europe/germany/germany-latest.osm.pbf.md5; md5sum germany-20261204.osm.pbf

# MOTIS v2.11.4
mkdir -p ~/radar-data/motis/v2.11.4 && cd ~/radar-data/motis/v2.11.4
curl -sSfLO https://github.com/motis-project/motis/releases/download/v2.11.4/motis-linux-amd64.tar.bz2
sha256sum motis-linux-amd64.tar.bz2 && tar xjf motis-linux-amd64.tar.bz2

# Profil, Prüfung, Import (unabhängig von der Claude-Sitzung)
cd ~/projects/nahverkehr-radar
python3 -I apps/worker/scripts/gtfs_profil.py ~/radar-data/downloads/gtfs-de-full-20261128.zip --json /tmp/profil.json
python3 -I apps/worker/scripts/stand_pruefen.py /tmp/profil.json
systemd-run --user --unit=radar-import-<stand> --working-directory=$PWD --collect \
  bash infra/router/import.sh <stand> ~/radar-data/downloads/germany-<datum>.osm.pbf ~/radar-data/downloads/gtfs-de-full-<datum>.zip

# Aktivieren, Router (Compose), Smoke-Test, Rücksprung
infra/router/aktivieren.sh <stand>
echo "ROUTER_DATA_DIR=$HOME/radar-data/aktiv/data" > .env   # einmalig, .env bleibt außerhalb von Git
docker compose -f compose.yaml -f compose.dev.yaml up -d --build router
docker compose restart router   # nach jedem Umschalten
python3 -I infra/router/smoke.py
infra/router/aktivieren.sh --zurueck

# Echtzeit-Abgleich (einzelner Abruf, keine Schleife)
curl -sS --fail -o rt.pb https://realtime.gtfs.de/realtime-free.pb
~/radar-data/motis/v2.11.4/motis pb2json -p rt.pb > rt.json
python3 -I apps/worker/scripts/rt_abgleich.py ~/radar-data/downloads/gtfs-de-full-20261128.zip rt.json

# Tests
python3 -I -m unittest discover -s tests/worker -v
```

## 10. Nächste Arbeit
1. **Betreiber:** Kapazität des Live-Servers bestätigen, sobald ein Zugang für Paket 6 besteht (A4).
2. ~~Paket 1 Rest: Update messen~~ – erledigt 05.12.2026, siehe Abschnitt 11.
3. **Paket 2:** API über MOTIS (`stoptimes`, `plan`, `geocode`) mit Fernverkehrserkennung über die Gattung, Haltestellen-Zuordnung über Name + Koordinate, DBF-Adapter für RE/RB-Echtzeit.
4. **Echtzeit:** Lizenzliste je Betreiber für den gtfs.de-Strom erstellen, danach als zuschaltbare Quelle mit Positivliste anbinden.

## 11. Update-Pfad (gemessen 05.12.2026) ✅
Termin aus Paket 1: Ist ein neuer gtfs.de-Stand da, wird der echte Update-Pfad gemessen.
- **Prüfung per HEAD** (10:00): `Last-Modified: Sat, 05 Dec 2026 02:43:24 GMT`, 370.431.465 Byte, neuer als 28.11.2026.
- **Download:** 55 s nach `~/radar-data/downloads/gtfs-de-full-20261205.zip` (sha256 `44726700bdc3051e…`), ZIP-Test ohne Fehler.
- **Neuer Stand `20261205-gtfsde`:** OSM gleich (`germany-20261204.osm.pbf`), Basis `20261204-gtfsde`, neue Option `BASIS=` in `infra/router/import.sh`. Die Basis wird echt kopiert (`cp -a --reflink=auto`), keine Hardlinks, weil MOTIS Dateien neu schreibt und sonst den aktiven Stand verändern würde. Der Router war während des Imports gestoppt (RAM).

| Schritt | erster Import (04.12.) | Update (05.12.) |
|---|---|---|
| Kopie der Basis | – | 80 s |
| Prüfung (Profil + Mindestwerte) | bestanden | bestanden (u. a. IC 25, Gültigkeit bis 04.01.2027) |
| OSM, Straßenrouting (osr), Kacheln | ca. 12 min | **übersprungen** (Hash in `data/meta` unverändert) |
| Fahrplan, Ortssuche, Zuordnung, Fußwege | ca. 2,5 min | ca. 2,5 min |
| Linienverläufe (`route_shapes`) | 43:32 min | **11:40 min** (Cache `routed_shapes_cache.mdb` aus der Basis) |
| **MOTIS gesamt** | **56:57 min** | **14:31 min** |
| Spitzen-RAM (RSS) | 10,5 GB | 10,3 GB (Grenze 11 GB) |
| Platte `data/` | 23 GB | 25 GB |
| Haltestellenindex (`halte-import`) | – | 288 s, 692.589 Halte |
| Bahnsteige (OSM, unverändert) | Import | per SQL vom Vorstand übernommen, 12.607 |
| Router bereit nach Neustart | 6,2 s | 11 s (inkl. Image-Neubau) |
| Smoke-Test | bestanden | bestanden |

- **Fehler beim ersten Start und Behebung:** MOTIS hat den `server:`-Block diesmal an den **Anfang** von `data/config.yml` geschrieben. Das Startskript des Containers löschte „ab `server:` bis Dateiende“ und damit die ganze Konfiguration. Der Router lief dann mit 72 MB ohne Daten (alle API-Pfade 404, Healthcheck trotzdem grün). Behebung: Nur der `server:`-Block wird entfernt, egal an welcher Stelle (`awk`), und ohne `timetable:` bricht der Start ab (`infra/router/container/entrypoint.sh`).
- **Ausfallzeit für Nutzer:** Router aus von 10:04 bis 10:28 (Import 14:31 min, Haltindex 4:48 min, Fehlersuche). Ohne den Startfehler etwa 21 min. Auf dem Live-Server (Paket 6) läuft der Import auf dem Entwicklungsrechner, der fertige Stand kommt per rsync. Dort entfällt die Ausfallzeit bis auf den Neustart (≈ 10 s).
- **Platz:** zwei Stände (aktiv + vorher) 48 GB, danach 83 GB frei. Rücksprung bleibt `infra/router/aktivieren.sh --zurueck` + `radar-worker aktivieren 20261204-gtfsde` + `docker compose restart router`.
- ~~Offen: Umschaltung zusammenfassen, Healthcheck mit echter Abfrage~~ – erledigt in 0016 (`infra/router/stand-umschalten.sh`).

### Befehle Update
```bash
curl -sI -L https://download.gtfs.de/germany/free/latest.zip | grep -i last-modified
curl -sS --fail -L -R -o ~/radar-data/downloads/gtfs-de-full-<datum>.zip https://download.gtfs.de/germany/free/latest.zip
docker compose stop router
systemd-run --user --unit=radar-import-<stand> --working-directory=$PWD --collect --setenv=BASIS=<vorstand> \
  bash infra/router/import.sh <stand> ~/radar-data/downloads/germany-<osm-datum>.osm.pbf ~/radar-data/downloads/gtfs-de-full-<datum>.zip
# Haltindex (Node-Container, DATABASE_URL aus .env), Bahnsteige übernehmen
docker run --rm --network host --user 1000:1000 --env-file <(grep ^DATABASE_URL= .env) -e HOME=/tmp -v $PWD:/w -v $S:$S:ro -w /w node:24-bookworm-slim \
  node --max-old-space-size=6144 node_modules/.bin/tsx apps/worker/src/cli.ts halte-import <stand> $S/gtfs.zip --profil $S/gtfs-profil.json
docker compose exec -T db psql -U radar -d radar -c "INSERT INTO bahnsteig (snapshot, osm_id, ref, name, geom) SELECT '<stand>', osm_id, ref, name, geom FROM bahnsteig WHERE snapshot = '<vorstand>'"
infra/router/stand-umschalten.sh <stand>      # Router + Haltindex, Prüfung, automatischer Rücksprung (0016)
# Nur bei neuem OSM-Auszug: Überwege neu (0017)
#   osmium tags-filter -o ueberwege.osm.pbf germany-<datum>.osm.pbf n/highway=crossing n/railway=crossing
#   osmium export -f geojsonseq -a type,id -o ueberwege.geojsonseq ueberwege.osm.pbf
#   radar-worker ueberwege-import ~/radar-data/osm-extrakte/ueberwege.geojsonseq
```
