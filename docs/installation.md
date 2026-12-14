# Installation und Selbsthosting

Diese Anleitung gilt für jeden eigenen Linux-Server mit Docker. Coolify ist optional: Es baut aus dem Repository, verwaltet Umgebungsvariablen und stellt TLS über seinen Reverse-Proxy bereit. Ohne Coolify funktionieren dieselben Schritte mit `docker compose` und einem eigenen Reverse-Proxy.

Platzhalter: `<domain>` (öffentliche Adresse der App), `<daten>` (Datenverzeichnis auf dem Server, z. B. `/srv/radar-data`), `<id>` (UUID der Coolify-Anwendung).

Weiter: [Konfiguration](konfiguration.md) · [Betrieb, Sicherung, Aktualisierung](betrieb.md) · [Architektur](architektur.md)

## 1. Systemvoraussetzungen

Der Stack besteht aus fünf Diensten: `db` (PostgreSQL/PostGIS), `api` (Node.js, liefert auch die Web-App), `worker` (Erinnerungen, Importe), `router` ([MOTIS](https://github.com/motis-project/motis), Routing, Ortssuche, Kartenkacheln) und `backup` (tägliche Datenbanksicherung). Dazu kommt einmalig der Dienst `migrate`.

**Gemessen** (Deutschland: OSM-Extrakt + GTFS `de_full`, Linienverläufe aus OSM; Dezember 2026, VM mit 8 vCPU und 15 GiB RAM bzw. Server mit 8 vCPU und 16 GB RAM):

| Bedarf | Messwert |
|---|---|
| RAM im Betrieb | Router 4,1–7,4 GB (inkl. Seitencache der eingeblendeten Dateien), API ~120 MB, Datenbank ~170 MB |
| RAM beim Fahrplan-Import (MOTIS) | Spitze 10,5 GB; der Router ist währenddessen aus, Grenze `IMPORT_MEM_MAX=11G` |
| Dauer | vollständiger Import ~1 h; Folge-Import ebenfalls bis ~1 h, weil die Linienverläufe neu berechnet werden |
| Ein Datenstand (`data/`) | 35–37 GB |
| Eingangsdaten (OSM-Extrakt, GTFS, MOTIS, OSM-Auszüge) | ~6 GB |
| Docker-Images | ~10 GB; Build-Cache wächst ohne Bereinigung auf über 40 GB |
| Datenbank | ~0,8 GB; Sicherung ~50 MB je Tag, bei 14 Tagen Aufbewahrung ~0,7 GB |

**Speicherbedarf daraus:** Im Betrieb liegen der aktive Stand und ein Rücksprung-Stand (~75 GB) plus Eingangsdaten. Während eines Updates entsteht ein dritter Stand; das Update verlangt vorher die Größe des aktiven Stands plus 15 GB Reserve und löscht notfalls zuerst den Rücksprung-Stand. Ein Server mit ~110 GB freiem Platz kam damit nur nach Aufräumen aus.

| Ausstattung | Mindestens (erprobt, ohne Reserve) | Empfohlen |
|---|---|---|
| CPU | 4 vCPU | 8 vCPU (Import nutzt alle Kerne) |
| RAM, Import auf dem Server | 16 GB | 24–32 GB |
| RAM, Import auf einem anderen Rechner (Abschnitt 3, Weg B) | 12 GB (Schätzung, nicht erprobt) | 16 GB |
| Freier Speicher für Daten, Images und Sicherungen | 120 GB | 200 GB oder mehr, SSD |
| Netzwerk | eingehend nur HTTPS (443); ausgehend zu den Datenquellen (OSM ~4,6 GB, GTFS ~1 GB je Update), SMTP und den Push-Diensten der Browser | |

Den Docker-Build-Cache regelmäßig bereinigen (`docker builder prune`, in Coolify die automatische Bereinigung eingeschaltet lassen).

**Externe Dienste:** SMTP-Postfach für die Anmeldecodes, eine Domain mit DNS-Eintrag und TLS. Optional: eine eigene [db-infoscreen](https://github.com/derf/db-fakedisplay)-Instanz für Bahnhofstafeln und Verspätungen (siehe [Konfiguration](konfiguration.md#eigene-dbf-instanz)).

Auf dem Server prüfen: `free -h`, `df -h <daten>`, `nproc`, `docker compose version`. Pakete für die Betriebsskripte: `python3`, `curl`, `unzip`, `rsync`, `time` (`/usr/bin/time`).

## 2. Quellcode holen

Entweder ein Release herunterladen (GitHub → *Releases* → *Source code (zip/tar.gz)*) und entpacken, oder klonen:

```bash
git clone https://github.com/lukegraphix/nahverkehr-radar.git
cd nahverkehr-radar
git checkout v0.1.0   # gewünschte Version
```

Alle Schritte funktionieren auch aus einem entpackten Release-Archiv ohne `.git`. Damit die App den Quellcode-Link auf genau diesen Stand setzt, beim Build `RADAR_REVISION` setzen (Commit oder leer lassen; leer verlinkt den Release-Tag, siehe [Konfiguration](konfiguration.md#angaben-der-instanz)).

## 3. Fahrplandaten bereitstellen (vor dem ersten Start)

Der Router braucht einen fertigen Datenstand. Layout unter `<daten>`: `snapshots/<stand>/`, Link `aktiv` → aktueller Stand, Link `vorher` → Rücksprung (siehe `infra/router/aktivieren.sh`).

**Weg A – auf dem Server importieren** (genug RAM, Abschnitt 1):

1. Router-Image bauen und MOTIS daraus nach `<daten>/motis/v2.11.4` kopieren:
   ```bash
   docker compose build router
   docker create --name m nahverkehr-radar/router:motis-v2.11.4 && docker cp m:/opt/motis <daten>/motis/v2.11.4 && docker rm m
   ```
2. OSM-Extrakt Deutschland ([Geofabrik](https://download.geofabrik.de/europe/germany.html)) und GTFS ([gtfs.de `de_full`](https://gtfs.de/de/feeds/de_full/)) herunterladen. Lizenzen und Pflichtangaben: [Quellen und Lizenzen](quellen-und-lizenzen.md).
3. Import und Aktivierung:
   ```bash
   RADAR_DATA=<daten> infra/router/import.sh <stand> <osm.pbf> <gtfs.zip>
   RADAR_DATA=<daten> infra/router/aktivieren.sh <stand>
   ```

**Weg B – woanders bauen und übertragen:** Den Stand auf einem Rechner mit genug RAM bauen (Weg A dort) und übertragen:

```bash
ZIEL_DATA=<daten> infra/betrieb/stand-uebertragen.sh <benutzer>@<server> [stand]
```

Das Skript kopiert OSM-Extrakt, GTFS, MOTIS und den Stand (~40–45 GB, setzt abgebrochene Übertragungen fort), legt die Links auf dem Ziel neu an und setzt `aktiv`, wenn dort noch kein Stand aktiv ist. `<daten>` muss auf dem Ziel dem ssh-Benutzer gehören.

Danach `ROUTER_DATA_DIR=<daten>/aktiv/data` setzen. Der Router-Container läuft als `RADAR_UID:RADAR_GID`; diese Kennung muss `<daten>` lesen und in `data/` schreiben dürfen (Lock-Dateien).

> [!TIP]
> Für Entwicklung und Tests reicht auch ein kleinerer OSM-Extrakt (z. B. ein Bundesland). Routen gibt es dann nur in dieser Region; RAM- und Platzbedarf sind deutlich geringer (nicht gemessen).

## 4. Anwendung starten

**Mit Docker Compose:**

```bash
cp .env.example .env        # Werte eintragen, siehe docs/konfiguration.md
docker compose up -d --build
```

Davor einen Reverse-Proxy mit TLS auf den Container `api`, Port 3000, setzen. GPS, Push und die installierbare App funktionieren nur über HTTPS.

**Mit Coolify (v4):**

1. Zugriff auf das Repository: öffentliches Repository als „Public Repository“; ein privater Fork über einen Deploy Key (nur lesen).
2. Anwendung: Repository-URL, Branch (z. B. `main` oder ein Release-Tag), Build Pack „Docker Compose“, Base Directory `/`, Docker Compose Location `/compose.yaml`.
3. Domain nur beim Dienst `api` eintragen, mit internem Port: `https://<domain>:3000`. Alle anderen Dienste bekommen keine Domain.
4. Umgebungsvariablen eintragen ([Konfiguration](konfiguration.md)), erst dann „Deploy“, wenn der Fahrplanstand liegt (Abschnitt 3). Sonst legt Docker für `ROUTER_DATA_DIR` ein leeres Verzeichnis an.
5. Automatisches Deployment bei jedem Push nur einschalten, wenn der Branch ausschließlich freigegebene Stände bekommt; sonst per Knopf „Deploy“.

Hinweise zu Coolify:
- Der Dienst `migrate` läuft einmal und beendet sich (Exit 0); der Status der Anwendung kann deshalb „degraded“ zeigen. Das ist beabsichtigt.
- Hat Coolify für `ROUTER_DATA_DIR` ein Volume `<id>_router-data-dir` angelegt (Router meldet „kein Datenstand unter /data“), den Eintrag unter „Persistent Storage“ löschen, das leere Volume entfernen und neu deployen. Danach zeigt `docker inspect` beim Router `bind <daten>/aktiv/data -> /data`.
- „Healthcheck not configured“ betrifft nur den zusätzlichen Check der Anwendung; die Dienste haben eigene Healthchecks.
- Persistente Daten: Volumes `db-data` (Datenbank) und `db-backups` (Sicherungen); der Router liest den Fahrplanstand per Bind-Mount aus `ROUTER_DATA_DIR`.
- Für den versionsgenauen Quellcode-Link in den erweiterten Einstellungen „Include Source Commit in Build“ einschalten (setzt `SOURCE_COMMIT`).

## 5. Haltestellenindex anlegen

Nach dem ersten Start, Befehle im Worker-Container:

```bash
cli() { docker compose run --rm -T -v <daten>:<daten>:ro worker node_modules/.bin/tsx apps/worker/src/cli.ts "$@"; }
cli halte-import <stand> <daten>/snapshots/<stand>/gtfs.zip --profil <daten>/snapshots/<stand>/gtfs-profil.json
cli bahnsteige-import <stand> <bahnsteige.geojsonseq>   # OSM-Auszug per osmium
cli aktivieren <stand>
```

Überwege und Umgebung (Kino, Hochschule …) für das Spiel kommen ebenso aus OSM-Auszügen: `cli ueberwege-import`, `cli umgebung-import`. Die Auszüge entstehen mit [osmium](https://osmcode.org/osmium-tool/); die genauen Filter stehen jeweils im Kopf von `apps/worker/src/bahnsteige.ts`, `ueberwege.ts` und `umgebung.ts`. Ohne diese Auszüge fehlen die genauen Bahnsteiglagen, Überwege bzw. Umgebungsmerkmale im Spiel.

Alternativ die Datentabellen aus einer bestehenden Instanz übernehmen (gleicher Stand-Name wie die übertragenen Dateien):

```bash
infra/betrieb/umzug.sh export-stand > stand.sql.gz      # Quelle (aktiver Stand, ~30 MB)
infra/betrieb/umzug.sh import < stand.sql.gz            # Ziel
cli aktivieren <stand>                                   # Ziel: Haltestellenindex aktivieren
```

## 6. Erster Start und Prüfung

1. `curl -fsS https://<domain>/api/status` liefert den Status mit aktivem Datenstand; `/api/auth/ich` meldet `"mailBereit":true`.
2. Erstes Verwaltungskonto: mit `ADMIN_EMAIL` beim Start angelegt, sonst
   `docker compose run --rm worker node_modules/.bin/tsx apps/worker/src/cli.ts einladung --email <adresse> --rolle admin`.
   In der App unter Einstellungen → Konto Adresse und Code eingeben.
3. Prüfen: Anmeldung, Abfahrten in der Nähe, eine Route, eine Testmeldung, eine Push-Erinnerung.
4. Rechtstexte und Quellenangaben der Instanz prüfen ([Konfiguration](konfiguration.md#angaben-der-instanz)).
5. Die Installationsseite der Instanz liegt unter `https://<domain>/installieren/`.

Ein Konto aus einer anderen Instanz mitnehmen (Fahrten, Fortschritt, Heimathalte, Kiez): `infra/betrieb/umzug.sh export-konto <adresse> > konto.sql.gz` auf der Quelle, `infra/betrieb/umzug.sh import < konto.sql.gz` auf dem Ziel. Die Datei enthält personenbezogene Daten: nur verschlüsselt übertragen, danach löschen.
