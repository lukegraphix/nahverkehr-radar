# 0001 – Bestandsaufnahme (Paket 0)

- **Datum:** 02.12.2026 (Prüfungen ca. 21:00–21:30 MEZ)
- **Branch:** `feature/bestandsaufnahme`, Basis `cd137a2`
- **Status:** VM, DBF und Datenquellen inventarisiert. Der Zugang zu den nationalen Daten (DELFI-GTFS, GTFS-RT) ist **noch nicht eingerichtet**. Der Live-Server wurde nicht geprüft.
- **Legende:** ✅ selbst gemessen/abgerufen · 📄 laut Primärquelle (gelesen am 02.12.2026) · ❓ offen/unverifiziert

## 1. Repository

| Punkt | Befund |
|---|---|
| Remote | ✅ `lukegraphix/nahverkehr-radar` (SSH-Alias `github-nahverkehr-radar`) |
| Branches | ✅ `main` = `origin/main` = `cd137a2`; Arbeitsbranch `feature/bestandsaufnahme` |
| Lizenz | ✅ `LICENSE` = GNU AGPL v3 (README: AGPL-3.0-only für Eigenentwicklungen) |
| Inhalt | ✅ Nur Plan-/Doku-Dateien und Platzhalter-READMEs in `apps/`, `db/`, `infra/`, `packages/`, `tests/`; noch kein Code, kein Compose |
| Secrets | ✅ `.gitignore` schließt `.env*`, `data/`, `backups/`, `*.pbf`, `*.pem` aus |

## 2. Entwicklungs-VM

| Ressource | Messwert ✅ |
|---|---|
| OS / Kernel | Ubuntu 26.04.1 LTS, Kernel 7.0.0-44-generic |
| Docker Engine | 29.9.3, Storage-Driver overlayfs, Root `/var/lib/docker` |
| Docker Compose | v5.7.1 (Plugin `docker compose`) |
| CPU | 8 vCPU |
| RAM | 15 GiB gesamt, ~12 GiB verfügbar; Swap 4 GiB |
| Speicher | `/` (LVM, enthält auch `/var/lib/docker`): 97 GB, 26 GB belegt, **67 GB frei** |
| Werkzeuge | git 2.53.0, curl 8.18.0, jq 1.8.1; **Node/npm/pnpm und psql nicht installiert** |

**Einschätzung (Prognose, nicht gemessen):** Der OSM-Deutschlandextrakt allein hat 4,6 GB 📄. Dazu kommen DELFI-GTFS (❓ Größe), MOTIS-Importdaten (❓) und zwei aktive Datenstände. Bei 67 GB frei wird der Platz knapp. Spitzen-RAM und Plattenbedarf misst Paket 1 mit dem echten Deutschlandimport. Bei Engpass bleiben zwei Optionen: das LVM-Volume vergrößern oder ein separates Datenvolume einhängen. Node läuft vorerst in Containern. Ein Host-Node für Entwicklung ist optional.

**Live-Server:** ❓ nicht geprüft (kein Zugang aus dieser Sitzung). Den Vergleich mit den Messwerten aus Paket 1 führt Paket 6 durch.

## 3. Eigene DBF-Instanz `https://dbf.example.org`

Alle Abrufe waren rein lesend, einzeln und ohne Schleifen.

| Punkt | Befund ✅ |
|---|---|
| Erreichbarkeit | Startseite HTTP 200 in 0,22 s; Server `Mojolicious (Perl)`, HTTP/2, HTTP/3 angeboten |
| Version | **DBF v4.37.28**; Travel::Status::DE::IRIS v2.04, ::DBRIS v0.27, ::EFA v3.20, ::HAFAS v6.25, Travel::Status::MOTIS v0.03 (laut `/_about`) |
| Standard-Backend | **DB IRIS-TTS** (Schiene im DB-Netz). Die Instanz bietet zusätzlich EFA- und HAFAS-Verbünde an (Liste unter `/_backend`). Laut DBF gibt es kein Backend, das Nah- und Fernverkehr in ganz Deutschland abdeckt. |
| Stationspfad | Formular `/_redirect?input=<Name>` → `302 Location: /<Stationsname URL-kodiert>`. Geprüfter Bahnhof **Leipzig Hbf → `/Leipzig%20Hbf`**. Laut Hilfetext funktionieren auch EVA-IDs und (nur IRIS) DS100-Codes. |
| Backend-Parameter | `?hafas=<Verbund>` bzw. `?efa=<Verbund>`; ohne Parameter IRIS |
| JSON | `Accept: application/json` oder `.json`; **`version=3` = stabile API nur für IRIS und HAFAS**. `version=raw` und alle anderen Endpunkte liefern unstabile serialisierte Objekte. Parameter `rt=0` → Plandaten. |

### 3.1 v3-Vertrag (IRIS), Leipzig Hbf, `limit=10`

Antwort: HTTP 200, `application/json; charset=utf-8`, 0,77 s, 8,4 kB. Top-Level enthält nur `{"departures": [...]}` (kein Stationsobjekt, kein Zeitstempel, kein `api_version`).

| Feld | Typ (beobachtet) | Anmerkung |
|---|---|---|
| `train` | string | z. B. `"S S1"`, `"RE RE10"`, `"Bus RE10"` (SEV) |
| `trainClasses` | string[] | z. B. `["S"]` |
| `trainNumber` | string | z. B. `"37192"` |
| `destination` | string | |
| `via` | string[] | Auswahl wichtiger Halte |
| `route` | `{name, isCancelled?}`[] | gesamter Laufweg; `isCancelled` je Halt möglich → übersprungener Halt |
| `scheduledArrival` / `scheduledDeparture` | string `"HH:MM"` **oder null** | **ohne Datum und Zeitzone** → Betriebstag muss der Adapter selbst ableiten (Mitternacht!) |
| `delayArrival` / `delayDeparture` | number (Minuten) **oder null** | null bei Start/Ende oder fehlender Prognose |
| `platform` / `scheduledPlatform` | string **oder null** | Gleiswechsel = Unterschied |
| `isCancelled` | **number** (0/1), kein Boolean | Beobachtet: RE10 mit `isCancelled=1`, parallel `Bus RE10` als SEV |
| `missingRealtime` | boolean | |
| `messages` | `{delay: [...], qos: [...]}` mit `{text, timestamp}` | `timestamp` ISO ohne Zeitzone, z. B. `2026-12-02T20:59:00` |

**Folgen für den Adaptervertrag:** Es gibt keine stabile Fahrt-ID, also auch keinen GTFS-`trip_id`-Crosswalk. Eine Zuordnung zu DELFI geht nur über Zugnummer + Gattung + Planzeit + Halt + Betriebstag. Wenn die nicht eindeutig ist, zeigt der Radar den Eintrag getrennt an (DATEN.md). Synthetische Vertragsbeispiele nach diesem Schema entstehen in Paket 2 unter `tests/fixtures/`. Echte Antworten bleiben aus dem Repo.

### 3.2 HAFAS-Gegenprobe (VBB, Berlin Alexanderplatz)

Ergebnis ✅: **HTTP 500** nach 2,1 s. Der Body ist JSON: `{"api_version":"2.04","error":"malformed JSON string … Travel/Status/DE/HAFAS.pm line 337"}`. Der HAFAS-Upstream hat HTML statt JSON geliefert. Folgerungen:
- Der Adapter muss Fehlerantworten mit JSON-Body (`error`) erkennen und als Providerausfall werten. Danach greift der datierte Fahrplan-Fallback.
- Die Fehlerantwort trägt `api_version`, die Erfolgsantwort (IRIS) nicht.
- ❓ Ein HAFAS-v3-Erfolgsfall ist noch nicht verifiziert. Er wird in Paket 2 einmalig nachgeholt, ohne Wiederholungsschleife.

### 3.3 Software und Lizenz DBF 📄
- Upstream: https://github.com/derf/db-fakedisplay (heute „db-infoscreen“, Hauptquelle laut README https://codeberg.org/derf/db-infoscreen)
- Lizenz: Programmcode AGPL-3.0, Templates/CSS BSD-2-Clause. Das README enthält eine widersprüchliche Passage, ❓ `COPYING` wird vor dem Pinnen geprüft. DBF bleibt ein separater Dienst. Der Radar bindet ihn nur per HTTP an.
- Image `derfnull/db-fakedisplay` (amd64/arm64), Port 8092, Impressum- und Datenschutz-Templates sind Pflicht. Richtwert ~100 MB RAM pro Worker.
- Das README untersagt LLM-generierte Beiträge zum Upstream. **Deshalb keine Upstream-PRs aus diesem Projekt.**
- ❓ Image-Digest der laufenden Instanz und das genutzte Datenquellen-Profil (DB-Bedingungen für IRIS) sind noch nicht dokumentiert. Das prüft der Betreiber auf dem Host.

## 4. Nationale Datenquellen

### 4.1 DELFI Sollfahrplan (GTFS) 📄
- Katalog: https://data.gov.de/suche/daten/delfi-timetable-gtfs. Dort steht nur ein Verweis auf das Portal, keine direkte Datei-URL.
- Bezug: https://www.opendata-oepnv.de/ht/de/organisation/delfi/startseite → „Deutschlandweite Sollfahrplandaten (GTFS)“ (`dataset_name=deutschlandweite-sollfahrplandaten-gtfs`). **Download nur für registrierte Nutzer**, Registrierung unter https://www.opendata-oepnv.de/ht/de/standards/registrierung. Vor dem Download muss die Checkbox „Lizenzbedingungen akzeptieren“ gesetzt werden.
- Inhalt: ÖPNV aller Landessysteme **und Schienen-Fernverkehr**. Ob ICE/IC tatsächlich enthalten sind, muss Paket 1 im Feed nachweisen (❓).
- Aktualisierung: in der Regel montags (bei hessischem Feiertag am nächsten Werktag). Seit dem 16.11.2026 reicht der Gültigkeitszeitraum bis einschließlich 31.03.2027.
- ❓ Dateigröße, konkrete Lizenz und Attributionstext. Die Lizenzübersicht des Portals nennt CC BY 4.0, DL-DE-BY-2.0 und CC BY-NC-ND 4.0, ordnet sie aber keinem Datensatz zu. Laut Nutzungsbedingungen ist der jeweilige Verbund für die Lizenz zuständig. Die GovData-Facette für DELFI-Datensätze zeigt überwiegend CC-BY-SA. **Die Lizenz gilt erst nach Sichtung des Lizenzdialogs nach dem Login als geklärt.**

### 4.2 DELFI Prognosen (GTFS-RT Trip Updates)
- 📄 Katalogeintrag „DELFI-Realtime GTFS-RT Trip Updates“ (https://data.gov.de/suche/daten/delfi-realtime-gtfs-rt-trip-updates): „Deutschlandweite ÖPNV-Prognosedaten im GTFS-RT-Format und passend zum DELFI-Timetable GTFS (Solldaten)“, Format BIN, Datenbereitsteller Mobilithek, letzte Änderung 16.03.2026.
- 📄 Ebenfalls katalogisiert: „DELFI-Realtime SIRI ET Bahndaten“ (Schiene, XML) und ein SIRI-ET-Test-Datensatz. Kommt als Alternative oder Ergänzung für Fernverkehr in Frage.
- ❓ **Endpoint-URL, Zugangsart (Mobilithek-Konto/Abonnement?), Lizenz, zulässiges Abrufintervall und Bindung an einen konkreten GTFS-Stand sind offen.** Die Datensatzseite war am 02.12.2026 gegen 21:30 von der VM aus nicht erreichbar (Timeout), über einen zweiten Abrufweg kam `ECONNREFUSED`.
- 📄 Für API-Zugänge über opendata-oepnv.de gilt die Nutzungsvereinbarung API (v1.0, 2018): Zugangsdaten nur per Vertrag/Key, keine Weitergabe von Keys oder Daten an Dritte, keine Serienabfragen, Limits teilt der Lizenzgeber mit, Kündigung mit 2 Wochen Frist und danach Löschpflicht. Ob das auch für den GTFS-RT-Feed gilt, ist ❓. Eine Weitergabe an Dritte würde Selbsthosting-Artefakte betreffen.

### 4.3 OSM / Routing 📄
- Extrakt: https://download.geofabrik.de/europe/germany/germany-latest.osm.pbf, **4,6 GB**, Prüfsumme `.md5` liegt daneben, tägliche datierte Snapshots, ODbL 1.0.
- Attribution: Credit an OpenStreetMap und klarer Hinweis auf die ODbL. Link auf https://www.openstreetmap.org/copyright, Details unter https://osmfoundation.org/wiki/Licence/Attribution_Guidelines.
- MOTIS: MIT-Lizenz. Import mit `motis config <osm.pbf> <gtfs.zip>` → `motis import` → `motis server` (Port 8080). Eine RAM-Angabe für Deutschland fehlt (❓, wird in Paket 1 gemessen). Konkrete Release-Version ❓, wird beim Pinnen festgelegt.

### 4.4 Regionale Betreiber / Fahrzeugpositionen
- ❓ Für keinen Betreiber liegt ein geprüfter VehiclePositions- oder Alerts-Feed vor. Die Fähigkeiten pro Betreiber sind unbekannt. Für LVB/PVG gibt es nur die Katalogverweise aus DATEN.md, die Rechte sind ungeprüft.
- 📄 Verbund-APIs (EFA/TRIAS) brauchen je nach Verbund Registrierung, Key oder Vertrag (Übersicht: https://www.opendata-oepnv.de/ht/de/api). Sie sind für Live-Abfragen gedacht, nicht für Massenimport.

## 5. Offene Zugänge (Aktion nötig)

| # | Was | Wer | Blockiert |
|---|---|---|---|
| A1 | Konto auf opendata-oepnv.de anlegen, Lizenzdialog des GTFS-Downloads sichern (Lizenzname, Attribution) | Betreiber | ~~Paket 1~~ blockiert nicht mehr: Sollfahrplan vorerst von gtfs.de ([0003](0003-sollfahrplan-gtfs-de.md)); Aktivierungsmail bis 04.12.2026 nicht erhalten |
| A2 | GTFS-RT Trip Updates: Bezugsweg über Mobilithek klären (Konto/Abo, URL, Intervall, Lizenz, passender Sollstand) | Betreiber + Claude | Prognosen in Paket 1/2 |
| A3 | SIRI-ET-Bahndaten als Fernverkehrsquelle bewerten, falls GTFS-RT keine ICE/IC-Prognosen liefert | Claude | Fernverkehr-Abnahme |
| A4 | Live-Server: freier RAM, Platte, I/O und Backupplatz | Betreiber (Zugang) | Paket 6 |
| A5 | DBF: Image-Digest und Konfiguration der laufenden Instanz, `COPYING` prüfen | Betreiber + Claude | Pinnen in Paket 2 |
| A6 | Platz auf dem Entwicklungsrechner: Volume erweitern, falls der Import aus Paket 1 > ~50 GB braucht | Betreiber | ✅ erledigt 04.12.2026: LV per `lvextend -r` auf 194 GB, 132 GB frei (0004) |

Bis A1/A2 erledigt sind, laufen Entwicklung und CI mit synthetischen Fixtures. Die Adapter für DELFI-GTFS und GTFS-RT bleiben deaktiviert und melden „Quelle nicht konfiguriert“ (`DELFI_GTFS_URL`, `DELFI_RT_URL` leer).

## 6. Reproduzierbare Prüfbefehle

```bash
# VM
lsb_release -ds; uname -r; nproc; free -h; df -h / /var/lib/docker
docker --version; docker compose version
docker info --format '{{.ServerVersion}} {{.Driver}} {{.DockerRootDir}}'

# DBF: Version und Backends (einmalig, lesend)
DBF=https://dbf.example.org
curl -sS --max-time 15 "$DBF/_about" | grep -o 'DBF v[0-9.]*'
# Stationspfad ermitteln
curl -sS --max-time 15 -o /dev/null -D - "$DBF/_redirect?input=Leipzig+Hbf&mode=app" | grep -i '^location'
# v3-Vertrag (IRIS)
DBF_STATION_URL="$DBF/Leipzig%20Hbf"
curl --fail --max-time 10 -H 'Accept: application/json' --get \
  --data-urlencode 'version=3' --data-urlencode 'limit=10' "$DBF_STATION_URL" \
  | jq -r '[.departures[]|to_entries[]|"\(.key):\(.value|type)"]|unique|.[]'
# HAFAS-Gegenprobe (Fehlerfall beobachtet)
curl -sS --max-time 15 -H 'Accept: application/json' \
  "$DBF/S%20U%20Alexanderplatz%20Bhf%20(Berlin)?hafas=VBB&version=3&limit=5" -w '\nHTTP %{http_code}\n'

# OSM-Extrakt: Größe/Stand ohne Download
curl -sSI https://download.geofabrik.de/europe/germany/germany-latest.osm.pbf | grep -iE 'content-length|last-modified'
```

Abrufregel: pro Station höchstens alle 60 s, keine Schleifen über Stationslisten (DATEN.md).

## 7. Nächste Arbeit
1. **Paket 1 vorbereiten (ohne Feedzugang möglich):** Compose-Grundgerüst (app, worker, db mit PostGIS, router), Importvertrag in `packages/contracts`, synthetischer Mini-GTFS-Feed in `tests/fixtures`.
2. **Kleinster durchgängiger Pfad laut START.md:** synthetischer Halt → API → mobile Fahrtenliste → automatischer Test.
3. Nach A1: vollständiger DE-Import mit Messprotokoll (Dauer, Spitzen-RAM, Platte für zwei Stände, Fahrten/Betreiber, ICE/IC-Nachweis) in `docs/entscheidungen/0002-…`.
