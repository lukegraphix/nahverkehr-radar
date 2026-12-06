# Live-Betrieb mit Docker Compose oder Coolify

Diese Anleitung gilt für jeden eigenen Linux-Server mit Docker. Coolify ist optional: Es baut aus diesem Repository, verwaltet Umgebungsvariablen und stellt TLS über seinen Reverse-Proxy bereit. Ohne Coolify funktionieren dieselben Schritte mit `docker compose` und einem eigenen Reverse-Proxy.

Platzhalter: `<domain>` (öffentliche Adresse der App), `<id>` (UUID der Coolify-Anwendung), `<daten>` (Datenverzeichnis auf dem Server, z. B. `/srv/radar-data`).

## 1. Voraussetzungen

| Bedarf | Richtwert (gemessen, Deutschland) | Quelle |
|---|---|---|
| RAM im Betrieb | Router ~3–4 GB, API/Worker/DB je < 200 MB | [0005](../entscheidungen/0005-radar-api-und-web.md) |
| RAM beim Fahrplan-Import | Spitze ~10,5 GB (MOTIS) | [0004](../entscheidungen/0004-deutschlandimport-messprotokoll.md), `infra/router/import.sh` |
| Platte | je Datenstand ~25 GB, dazu OSM-Extrakt ~4,6 GB und GTFS ~1 GB; zwei Stände (aktiv + Rücksprung) | `infra/router/auto-update.sh` |
| Datenbank | ~0,8 GB, Sicherung (komprimiert) ~50 MB/Tag | Abschnitt 6 |

Unter ~16 GB RAM den Import auf einem anderen Rechner bauen und den fertigen Stand übertragen (Abschnitt 3, Weg B).

Auf dem Server prüfen: `free -h`, `df -h <daten>`, `nproc`, `docker compose version`.

## 2. Anwendung anlegen

**Coolify:** Neue Anwendung aus dem Git-Repository, Build Pack „Docker Compose“, Compose-Datei `/compose.yaml`.
- Domain nur beim Dienst `api` eintragen, mit internem Port: `https://<domain>:3000`. Alle anderen Dienste bekommen keine Domain.
- Der Dienst `migrate` läuft einmal und beendet sich (Exit 0). Das ist beabsichtigt.
- Persistente Daten: Volumes `db-data` (Datenbank) und `db-backups` (Sicherungen) legt Compose an; der Router liest den Fahrplanstand per Bind-Mount aus `ROUTER_DATA_DIR`.

**Ohne Coolify:** Repository klonen, `.env` aus `.env.example` anlegen, `docker compose up -d --build`, Reverse-Proxy (TLS) auf den Container `api`, Port 3000.

## 3. Fahrplandaten bereitstellen (vor dem ersten Start)

Der Router braucht einen fertigen Datenstand. Layout unter `<daten>`: `snapshots/<stand>/`, Link `aktiv` → aktueller Stand, Link `vorher` → Rücksprung (siehe `infra/router/aktivieren.sh`).

**Weg A – auf dem Server importieren** (genug RAM):
1. MOTIS aus dem gebauten Router-Image nach `<daten>/motis/v2.11.4` kopieren:
   `docker create --name m nahverkehr-radar/router:motis-v2.11.4 && docker cp m:/opt/motis <daten>/motis/v2.11.4 && docker rm m`
2. OSM-Extrakt Deutschland und GTFS herunterladen (Quellen und Lizenzen: [DATEN.md](../DATEN.md)).
3. `RADAR_DATA=<daten> infra/router/import.sh <stand> <osm.pbf> <gtfs.zip>`, dann `infra/router/aktivieren.sh <stand>`.

**Weg B – woanders bauen und übertragen:** Den Stand auf einem Rechner mit genug RAM bauen (Weg A dort) und mit `rsync -aL` nach `<daten>/snapshots/<stand>/` kopieren (`-L`, weil `gtfs.zip` und `germany.osm.pbf` Links sind). Danach `infra/router/aktivieren.sh <stand>`.

`ROUTER_DATA_DIR=<daten>/aktiv/data` in den Umgebungsvariablen setzen. Der Router-Container läuft als `RADAR_UID:RADAR_GID`; diese Kennung muss `<daten>` lesen und in `data/` schreiben dürfen (Lock-Dateien).

**Haltestellenindex** (nach dem ersten Start der Anwendung, Befehle im Worker-Container):
```bash
cli() { ${RADAR_COMPOSE:-docker compose} run --rm -T -v <daten>:<daten>:ro worker node_modules/.bin/tsx apps/worker/src/cli.ts "$@"; }
cli halte-import <stand> <daten>/snapshots/<stand>/gtfs.zip --profil <daten>/snapshots/<stand>/gtfs-profil.json
cli bahnsteige-import <stand> <bahnsteige.geojsonseq>   # OSM-Auszug per osmium, siehe 0006
cli aktivieren <stand>
```
Überwege und Umgebung (Kino, Hochschule …) für den Kiez kommen ebenso aus OSM-Auszügen: `ueberwege-import`, `umgebung-import` ([0017](../entscheidungen/0017-steige-und-ueberwege.md), [0027](../entscheidungen/0027-wirtschaftsplan-umgebung-moderation.md), Befehle in [0004](../entscheidungen/0004-deutschlandimport-messprotokoll.md)).

Alternativ die Datentabellen aus einer bestehenden Instanz übernehmen: `pg_dump -Fc --data-only -t snapshot -t stop -t bahnsteig -t umgebung -t ueberweg` und mit `pg_restore --data-only --disable-triggers` in die neue Datenbank (nach `migrate`).

## 4. Umgebungsvariablen

Alle Variablen stehen mit Erklärung in [`.env.example`](../../.env.example). In Coolify unter „Environment Variables“ setzen, sonst in `.env` (nie in Git).

Pflicht: `POSTGRES_PASSWORD`, `APP_ORIGIN=https://<domain>`, `ROUTER_DATA_DIR`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, SMTP-Zugang, `MAIL_FROM`. `ACCESS_MODE=invite` für den Start (nur eingeladene Konten).

VAPID-Schlüssel einmalig erzeugen: `docker compose run --rm worker node_modules/.bin/tsx apps/worker/src/cli.ts vapid-schluessel`. Den privaten Schlüssel sicher aufbewahren; ein Wechsel macht bestehende Push-Abos ungültig.

`DBF_BASE_URL` nur mit einer **eigenen** DBF-Instanz setzen. Leer bedeutet: Funktion aus, keine Anfragen an fremde Installationen.

## 5. Erster Start und Prüfung

1. Deploy auslösen (Coolify) bzw. `docker compose up -d --build`.
2. `curl -fsS https://<domain>/api/status` liefert den Status mit aktivem Datenstand; `/api/auth/ich` meldet `"mailBereit":true`.
3. Erstes Verwaltungskonto: `cli einladung --email <adresse> --rolle admin`, in der App unter Einstellungen → Konto Adresse und Code eingeben.
4. Prüfen: Anmeldung, Abfahrten in der Nähe, eine Route, eine Testmeldung, eine Push-Erinnerung.
5. Rechtstexte und Quellenangaben der Instanz prüfen (Abschnitt 8).

## 6. Sicherung und Wiederherstellung

- Der Dienst `backup` sichert täglich (`BACKUP_UHRZEIT`, Standard 02:30) mit `pg_dump -Fc` ins Volume `db-backups` und löscht Dateien nach `BACKUP_TAGE` (Standard 14). Sofort sichern: `docker compose run --rm backup --jetzt`.
- **Kopie außer Haus:** Das Volume liegt auf demselben Server. Zusätzlich regelmäßig an einen anderen Ort kopieren (z. B. per `rsync`/`restic` auf einen Speicher eines anderen Anbieters oder Standorts).
- **Wiederherstellen zuerst testen**, in eine leere, getrennte Instanz:
  ```bash
  docker run -d --rm --name restore-test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=radar -v <volume>:/backups:ro postgis/postgis:17-3.5
  docker exec restore-test pg_restore -U postgres -d radar --no-owner /backups/<datei>.dump
  ```
  Meldungen „schema tiger/topology already exists“ sind harmlos (PostGIS-Erweiterungen). Danach Anmeldung, Route und Testmeldung gegen die Testinstanz prüfen.
- Vor jeder Schemaänderung (neue Migration) zusätzlich `--jetzt` sichern.

## 7. Automatisches Fahrplan-Update

`infra/router/auto-update.sh` prüft täglich die GTFS-Quelle, baut bei neuem Stand Router und Haltestellenindex, schaltet geprüft um und springt bei Fehlern zurück ([0016](../entscheidungen/0016-blickrichtung-standwechsel.md), [0019](../entscheidungen/0019-automatische-updates.md)). Es läuft auf dem Host, nicht im Container:

1. Repository auf den Server klonen (nur für die Skripte).
2. `infra/betrieb/host.env.example` nach `~/.config/nahverkehr-radar/host.env` kopieren und ausfüllen. Bei Coolify `RADAR_COMPOSE` auf das Anwendungsverzeichnis setzen (`/data/coolify/applications/<id>`, dort liegen `docker-compose.yaml` und `.env`).
3. Probe: `infra/router/auto-update.sh --pruefen`.
4. Timer aus `infra/router/systemd/` installieren (`WorkingDirectory` auf den Klon anpassen) und aktivieren.

Während des Imports ist der Router aus; die App zeigt „Update läuft“ (Wartung, kein Fehler). Bei Weg B (Import woanders) stattdessen den neuen Stand übertragen und `infra/router/stand-umschalten.sh <stand>` auf dem Server ausführen.

## 8. Recht und Daten

- Quellen, Lizenzen und Pflichtangaben: [DATEN.md](../DATEN.md) und die Seite `/quellen.html` der App.
- Wer eine Instanz öffentlich betreibt, ist selbst Anbieter: Impressum (§ 5 DDG) und Datenschutzerklärung (Art. 13 DSGVO) mit den eigenen Angaben, Auftragsverarbeitung mit Hoster und Mail-Anbieter (Art. 28 DSGVO). Diese Texte gehören nicht ins Repository, sondern in die Konfiguration der eigenen Instanz.
- Standortfreigabe, Push, Fahrgastmeldungen und offizielle Störungen sind getrennte Einwilligungen bzw. Funktionen ([PLAN.md](../PLAN.md)).
