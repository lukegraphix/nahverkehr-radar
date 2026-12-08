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

Unter ~16 GB RAM den Import auf einem anderen Rechner bauen und den fertigen Stand übertragen (Abschnitt 3, Weg B). Mit 16 GB reicht es, wenn außer dem Stack wenig läuft: Der Router ist während des Imports aus.

Platz im Dauerbetrieb: zwei Stände (aktiv + Rücksprung) ~56 GB; während eines Updates kurz ein dritter (~82 GB). Das Update bricht ab, wenn weniger als `MIN_FREI_GB` (Standard 35) frei sind, und räumt nach dem Umschalten alte Stände und Downloads weg. In Coolify zusätzlich die automatische Docker-Bereinigung des Servers eingeschaltet lassen (alte Images und Build-Cache).

Auf dem Server prüfen: `free -h`, `df -h <daten>`, `nproc`, `docker compose version`. Pakete für die Betriebsskripte: `python3`, `curl`, `unzip`, `rsync`, `time` (`/usr/bin/time`).

## 2. Anwendung anlegen

**Coolify** (v4):
1. Zugriff auf das Repository. Öffentlich: „Public Repository“. Privat: unter „Keys & Tokens“ einen Schlüssel erzeugen und den öffentlichen Teil im Git-Hoster als Deploy Key (nur lesen) eintragen, dann „Private Repository (with Deploy Key)“.
2. Anwendung: Repository-URL, Branch (der Stand, der live gehen soll, z. B. `main`), Build Pack „Docker Compose“, Base Directory `/`, Docker Compose Location `/compose.yaml`.
3. Domain nur beim Dienst `api` eintragen, mit internem Port: `https://<domain>:3000`. Alle anderen Dienste bekommen keine Domain. Der DNS-Eintrag der Domain muss auf den Server zeigen; TLS holt Coolify.
4. Umgebungsvariablen (Abschnitt 4), dann erst „Deploy“, wenn der Fahrplanstand liegt (Abschnitt 3). Sonst legt Docker für `ROUTER_DATA_DIR` ein leeres Verzeichnis an.
5. Automatisches Deployment bei jedem Push nur einschalten, wenn der Branch ausschließlich freigegebene Stände bekommt; sonst per Knopf „Deploy“.
- Der Dienst `migrate` läuft einmal und beendet sich (Exit 0); der Status der Anwendung kann deshalb „degraded“ zeigen. Das ist beabsichtigt.
- **Router-Datenordner prüfen:** Hat Coolify für `ROUTER_DATA_DIR` ein Volume `<id>_router-data-dir` angelegt (Warnung im Deploy-Log, Router meldet „kein Datenstand unter /data“), den Eintrag unter „Persistent Storage“ löschen, das leere Volume entfernen (`docker volume rm <id>_router-data-dir`) und neu deployen. Danach zeigt `docker inspect` beim Router `bind <daten>/aktiv/data -> /data`.
- „Healthcheck not configured“ in Coolify betrifft nur den zusätzlichen Check der Anwendung; die Dienste haben eigene Healthchecks.
- Persistente Daten: Volumes `db-data` (Datenbank) und `db-backups` (Sicherungen) legt Compose an; der Router liest den Fahrplanstand per Bind-Mount aus `ROUTER_DATA_DIR`.

**Ohne Coolify:** Repository klonen, `.env` aus `.env.example` anlegen, `docker compose up -d --build`, Reverse-Proxy (TLS) auf den Container `api`, Port 3000.

## 3. Fahrplandaten bereitstellen (vor dem ersten Start)

Der Router braucht einen fertigen Datenstand. Layout unter `<daten>`: `snapshots/<stand>/`, Link `aktiv` → aktueller Stand, Link `vorher` → Rücksprung (siehe `infra/router/aktivieren.sh`).

**Weg A – auf dem Server importieren** (genug RAM):
1. MOTIS aus dem gebauten Router-Image nach `<daten>/motis/v2.11.4` kopieren:
   `docker create --name m nahverkehr-radar/router:motis-v2.11.4 && docker cp m:/opt/motis <daten>/motis/v2.11.4 && docker rm m`
2. OSM-Extrakt Deutschland und GTFS herunterladen (Quellen und Lizenzen: [DATEN.md](../DATEN.md)).
3. `RADAR_DATA=<daten> infra/router/import.sh <stand> <osm.pbf> <gtfs.zip>`, dann `infra/router/aktivieren.sh <stand>`.

**Weg B – woanders bauen und übertragen:** Den Stand auf einem Rechner mit genug RAM bauen (Weg A dort) und von dort übertragen:
```bash
ZIEL_DATA=<daten> infra/betrieb/stand-uebertragen.sh <benutzer>@<server> [stand]
```
Das Skript kopiert OSM-Extrakt, GTFS, MOTIS und den Stand (~31 GB, setzt abgebrochene Übertragungen fort), legt die Links auf dem Ziel neu an und setzt `aktiv`, wenn dort noch kein Stand aktiv ist. `<daten>` muss auf dem Ziel dem ssh-Benutzer gehören. Spätere Updates kann der Server selbst bauen (Abschnitt 7).

`ROUTER_DATA_DIR=<daten>/aktiv/data` in den Umgebungsvariablen setzen. Der Router-Container läuft als `RADAR_UID:RADAR_GID`; diese Kennung muss `<daten>` lesen und in `data/` schreiben dürfen (Lock-Dateien).

**Haltestellenindex** (nach dem ersten Start der Anwendung, Befehle im Worker-Container):
```bash
cli() { ${RADAR_COMPOSE:-docker compose} run --rm -T -v <daten>:<daten>:ro worker node_modules/.bin/tsx apps/worker/src/cli.ts "$@"; }
cli halte-import <stand> <daten>/snapshots/<stand>/gtfs.zip --profil <daten>/snapshots/<stand>/gtfs-profil.json
cli bahnsteige-import <stand> <bahnsteige.geojsonseq>   # OSM-Auszug per osmium, siehe 0006
cli aktivieren <stand>
```
Überwege und Umgebung (Kino, Hochschule …) für den Kiez kommen ebenso aus OSM-Auszügen: `ueberwege-import`, `umgebung-import` ([0017](../entscheidungen/0017-steige-und-ueberwege.md), [0027](../entscheidungen/0027-wirtschaftsplan-umgebung-moderation.md), Befehle in [0004](../entscheidungen/0004-deutschlandimport-messprotokoll.md)).

Alternativ die Datentabellen aus einer bestehenden Instanz übernehmen (nach dem ersten Start, gleicher Stand-Name wie die übertragenen Dateien):
```bash
infra/betrieb/umzug.sh export-stand > stand.sql.gz      # Quelle (aktiver Stand, ~30 MB)
infra/betrieb/umzug.sh import < stand.sql.gz            # Ziel
```

## 4. Umgebungsvariablen

Alle Variablen stehen mit Erklärung in [`.env.example`](../../.env.example). In Coolify unter „Environment Variables“ setzen, sonst in `.env` (nie in Git).

Pflicht: `POSTGRES_PASSWORD`, `APP_ORIGIN=https://<domain>`, `ROUTER_DATA_DIR`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, SMTP-Zugang, `MAIL_FROM`. `ACCESS_MODE=invite` für den Start (nur eingeladene Konten); danach schaltet die Verwaltung den Einladungsmodus in der App um (Einstellungen → Konto, 0051), die Einstellung überlebt Neustarts. `BERICHT_EMAIL` empfängt den Leistungsbericht bei Auffälligkeiten (leer = alle Admins). `ADMIN_EMAIL` legt beim Start das erste Verwaltungskonto an (Anmeldung mit Adresse und Code, ohne Einladung).

In Coolify lassen sich alle Werte auf einmal in der „Developer view“ der Umgebungsvariablen einfügen. Werte dort **ohne** Anführungszeichen eintragen (Coolify speichert jede Variable einzeln); enthält ein Wert `$`, die Variable als „literal“ markieren. Für jede Instanz eigene Werte erzeugen, nicht die einer Entwicklungsumgebung übernehmen.

VAPID-Schlüssel einmalig erzeugen: `docker compose run --rm worker node_modules/.bin/tsx apps/worker/src/cli.ts vapid-schluessel`. Den privaten Schlüssel sicher aufbewahren; ein Wechsel macht bestehende Push-Abos ungültig.

`DBF_BASE_URL` nur mit einer **eigenen** DBF-Instanz setzen. Leer bedeutet: Funktion aus, keine Anfragen an fremde Installationen.

## 5. Erster Start und Prüfung

1. Deploy auslösen (Coolify) bzw. `docker compose up -d --build`.
2. `curl -fsS https://<domain>/api/status` liefert den Status mit aktivem Datenstand; `/api/auth/ich` meldet `"mailBereit":true`.
3. Erstes Verwaltungskonto: mit `ADMIN_EMAIL` schon vorhanden, sonst `cli einladung --email <adresse> --rolle admin`. In der App unter Einstellungen → Konto Adresse und Code eingeben.
   Ein Konto aus einer anderen Instanz mitnehmen (Fahrten, Fortschritt, Heimathalte, Kiez): `infra/betrieb/umzug.sh export-konto <adresse> > konto.sql.gz` auf der Quelle, `infra/betrieb/umzug.sh import < konto.sql.gz` auf dem Ziel. Die Datei enthält personenbezogene Daten: nur verschlüsselt übertragen, danach löschen. Daten im Browser hängen an der Adresse der App; nach dem Anmelden unter der neuen Domain holt die Abfrage „Daten übernehmen?“ sie aus dem Konto.
4. Prüfen: Anmeldung, Abfahrten in der Nähe, eine Route, eine Testmeldung, eine Push-Erinnerung.
5. Rechtstexte und Quellenangaben der Instanz prüfen (Abschnitt 8).

## 6. Sicherung und Wiederherstellung

- Der Dienst `backup` sichert täglich (`BACKUP_UHRZEIT`, Standard 02:30) mit `pg_dump -Fc` ins Volume `db-backups` und löscht Dateien nach `BACKUP_TAGE` (Standard 14). Sofort sichern: `docker compose run --rm backup --jetzt`.
- **Kopie an einem zweiten Ort:** Das Volume liegt auf demselben Server. `infra/betrieb/sicherung-holen.sh` holt neue Dumps täglich per ssh auf einen anderen Rechner (nur Docker-Rechte auf dem Server nötig), prüft die Prüfsumme, hält sie `SICHERUNG_TAGE` Tage und warnt, wenn die jüngste älter als 48 h ist. Einstellungen und Zeitplan: Kopf des Skripts, Benutzer-Units in `infra/betrieb/systemd/`. Alternativ `restic`/`rsync` auf Speicher eines anderen Anbieters oder Standorts.
- **Wiederherstellen zuerst testen**, in eine leere, getrennte Instanz:
  ```bash
  docker run -d --rm --name restore-test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=radar -v <volume>:/backups:ro postgis/postgis:17-3.5
  docker exec restore-test pg_restore -U postgres -d radar --no-owner /backups/<datei>.dump
  ```
  Meldungen „schema tiger/topology already exists“ sind harmlos (PostGIS-Erweiterungen). Danach Anmeldung, Route und Testmeldung gegen die Testinstanz prüfen.
- Vor jeder Schemaänderung (neue Migration) zusätzlich `--jetzt` sichern.

## 7. Automatisches Fahrplan-Update

`infra/router/auto-update.sh` prüft täglich die GTFS-Quelle, baut bei neuem Stand Router und Haltestellenindex, schaltet geprüft um und springt bei Fehlern zurück ([0016](../entscheidungen/0016-blickrichtung-standwechsel.md), [0019](../entscheidungen/0019-automatische-updates.md)). Es läuft auf dem Host, nicht im Container:

1. Eine Kopie des Repositorys auf den Server legen (nur für die Skripte), z. B. `/opt/nahverkehr-radar`: per `git clone`, oder von einem Rechner mit Zugriff `git archive <branch> | ssh <server> 'tar -x -C /opt/nahverkehr-radar'`.
2. `infra/betrieb/host.env.example` ausfüllen. **Coolify:** `RADAR_COMPOSE="docker compose -f /data/coolify/applications/<id>/docker-compose.yaml -p <id>"`; dieses Verzeichnis darf nur root lesen, deshalb laufen die Skripte dort als root: Datei nach `/etc/nahverkehr-radar/host.env` (Rechte 600) und die Units aus `infra/router/systemd/system/` nach `/etc/systemd/system/`. **Ohne Coolify** unter einem eigenen Benutzer: `~/.config/nahverkehr-radar/host.env` und die Benutzer-Units aus `infra/router/systemd/` (`WorkingDirectory` anpassen, `loginctl enable-linger`).
3. Probe (Coolify legt im Anwendungsverzeichnis nur `docker-compose.yaml` ab, die Werte übergibt es trotzdem; prüfen mit `$RADAR_COMPOSE run --rm -T worker node -v`): `infra/router/auto-update.sh --pruefen` (als root: `RADAR_HOST_ENV=/etc/nahverkehr-radar/host.env` davor) und einmal `$RADAR_COMPOSE ps`.
4. Timer aktivieren: `systemctl enable --now radar-fahrplan-update.timer` (Benutzer-Unit: `systemctl --user …`).
5. **Nach jedem Release die Skript-Kopie erneuern** (sonst baut der Server nachts mit alten Skripten, z. B. ohne Steig-Korrektur, 0054): `git archive main | ssh <server> 'tar -x -C /opt/nahverkehr-radar'`. Soll eine geänderte Aufbereitung sofort gelten: `ERZWINGEN=1 infra/router/auto-update.sh` (Router dabei ~1 h aus, App zeigt „Update läuft“; bei Platzmangel werden zuerst alte Stände gelöscht). Ohne sudo als Benutzer in der docker-Gruppe, dem `RADAR_DATA` gehört: mit `infra/betrieb/compose-ohne-datei.sh` als `RADAR_COMPOSE` (Aufruf im Kopf der Datei); eine von root angelegte `protokoll/auto-update.lock` vorher entfernen.

Während des Imports ist der Router aus; die App zeigt „Update läuft“ (Wartung, kein Fehler). Bei Weg B (Import woanders) stattdessen den neuen Stand übertragen und `infra/router/stand-umschalten.sh <stand>` auf dem Server ausführen.

## 8. Recht und Daten

- Pflichtangaben der Datenquellen: Seite `/quellen.html` der App, Hintergrund in [DATEN.md](../DATEN.md).
- Wer eine Instanz öffentlich betreibt, ist selbst Anbieter: Impressum (§ 5 DDG) und Datenschutzerklärung (Art. 13 DSGVO) mit den eigenen Angaben, Auftragsverarbeitung mit Hoster und Mail-Anbieter (Art. 28 DSGVO). Diese Texte gehören nicht ins Repository: auf einer eigenen Seite veröffentlichen und als `IMPRESSUM_URL` / `DATENSCHUTZ_URL` eintragen (nur https). Die App verlinkt sie auf der Anmeldeseite und unter Einstellungen → Über.
- Vorlage für die Datenschutzerklärung, abgeleitet aus dem, was der Code tatsächlich speichert: [datenschutz-vorlage.md](datenschutz-vorlage.md).
- Quellcode der laufenden Version (AGPL-3.0 § 13): Standard ist das Projekt-Repository; mit eigenen Änderungen `QUELLCODE_URL` auf den eigenen Fork setzen.
- Spenden für die Serverkosten (optional): `SPENDEN_URL` auf die eigene Spendenseite setzen (https, z. B. Ko-fi). Die App zeigt dann unter Einstellungen → Hilfe und Feedback und Über sowie in der Linkzeile der Anmeldeseite „Serverkosten unterstützen“. Die AGPL-3.0 erlaubt Spenden und auch Bezahlung; Pflicht bleibt nur, den Quellcode der laufenden Version anzubieten. Die Datenquellen (DELFI/gtfs.de CC BY 4.0, OpenStreetMap ODbL) verlangen Namensnennung, verbieten aber keine Einnahmen. Steuerliche Fragen (Spenden an eine Privatperson sind keine steuerbegünstigten Spenden) klärt der Betreiber selbst.
- Belegte Quellen und Lizenzen aller Daten und Komponenten: [quellen-und-lizenzen.md](../quellen-und-lizenzen.md), [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md).
- Standortfreigabe, Push, Fahrgastmeldungen und offizielle Störungen sind getrennte Einwilligungen bzw. Funktionen ([PLAN.md](../PLAN.md)).
