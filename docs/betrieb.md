# Betrieb, Sicherung und Aktualisierung

Voraussetzung: eine laufende Instanz nach [Installation](installation.md). Platzhalter wie dort.

## Aktualisierung auf eine neue Version

1. [Release Notes](https://github.com/lukegraphix/nahverkehr-radar/releases) und [CHANGELOG](../CHANGELOG.md) lesen, besonders den Abschnitt zu Datenbankmigrationen.
2. Sicherung anlegen: `docker compose run --rm backup --jetzt`.
3. Neuen Stand holen: `git fetch --tags && git checkout v<version>` bzw. das neue Release-Archiv entpacken (`.env` übernehmen). In Coolify den Branch bzw. Tag setzen.
4. Neu bauen und starten: `docker compose up -d --build` bzw. in Coolify „Deploy“. Der Dienst `migrate` spielt neue Datenbankmigrationen automatisch ein (bestehende Migrationen werden nie verändert, nur ergänzt) und beendet sich.
5. Prüfen: `curl -fsS https://<domain>/api/status`, Anmeldung, eine Route.
6. Wird das [automatische Fahrplan-Update](#automatisches-fahrplan-update) genutzt: die Skript-Kopie auf dem Host erneuern (Schritt 5 dort).

Die installierte App (PWA) aktualisiert sich selbst: Beim Zurückholen in den Vordergrund und alle 10 Minuten prüft sie, ob eine neue Version ausgeliefert wird, und lädt neu, sobald niemand gerade etwas eingibt. Begleitungen und gespeicherte Fahrten bleiben dabei erhalten. Die laufende Version steht unter Einstellungen → Über / Selbst hosten.

**Zurück auf die vorige Version:** vorigen Tag auschecken und neu bauen. Hat das neue Release eine Migration eingespielt, vorher die Release Notes prüfen; im Zweifel die Sicherung aus Schritt 2 in eine getrennte Instanz einspielen und vergleichen.

## Sicherung und Wiederherstellung

- Der Dienst `backup` sichert täglich (`BACKUP_UHRZEIT`, Standard 02:30) mit `pg_dump -Fc` ins Volume `db-backups` und löscht Dateien nach `BACKUP_TAGE` (Standard 14). Sofort sichern: `docker compose run --rm backup --jetzt`.
- **Kopie an einem zweiten Ort:** Das Volume liegt auf demselben Server. `infra/betrieb/sicherung-holen.sh` holt neue Dumps täglich per ssh auf einen anderen Rechner (nur Docker-Rechte auf dem Server nötig), prüft die Prüfsumme, hält sie `SICHERUNG_TAGE` Tage und warnt, wenn die jüngste älter als 48 h ist. Einstellungen im Kopf des Skripts, Benutzer-Units in `infra/betrieb/systemd/`. Alternativ `restic`/`rsync` auf Speicher an einem anderen Standort.
- **Wiederherstellen zuerst testen**, in eine leere, getrennte Instanz:
  ```bash
  docker run -d --rm --name restore-test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=radar -v <volume>:/backups:ro postgis/postgis:17-3.5
  docker exec restore-test pg_restore -U postgres -d radar --no-owner /backups/<datei>.dump
  ```
  Meldungen „schema tiger/topology already exists“ sind harmlos (PostGIS-Erweiterungen). Danach Anmeldung, Route und Testmeldung gegen die Testinstanz prüfen.
- Der Fahrplanstand (`<daten>`) muss nicht gesichert werden; er lässt sich jederzeit neu bauen. Der Rücksprung-Stand `vorher` bleibt beim Update erhalten.
- Vor jedem Update mit neuer Migration zusätzlich `--jetzt` sichern.

## Automatisches Fahrplan-Update

`infra/router/auto-update.sh` prüft täglich die GTFS-Quelle, baut bei neuem Stand Router und Haltestellenindex, schaltet geprüft um und springt bei Fehlern automatisch zurück. Es läuft auf dem Host, nicht im Container:

1. Eine Kopie des Repositorys auf den Server legen (nur für die Skripte), z. B. `/opt/nahverkehr-radar`: per `git clone`, Release-Archiv oder `git archive <tag> | ssh <server> 'tar -x -C /opt/nahverkehr-radar'`.
2. [`infra/betrieb/host.env.example`](../infra/betrieb/host.env.example) ausfüllen.
   - **Coolify:** `RADAR_COMPOSE="docker compose -f /data/coolify/applications/<id>/docker-compose.yaml -p <id>"`. Dieses Verzeichnis darf nur root lesen, deshalb laufen die Skripte dort als root: Datei nach `/etc/nahverkehr-radar/host.env` (Rechte 600), Units aus `infra/router/systemd/system/` nach `/etc/systemd/system/`.
   - **Ohne Coolify** unter einem eigenen Benutzer: `~/.config/nahverkehr-radar/host.env` und die Benutzer-Units aus `infra/router/systemd/` (`WorkingDirectory` anpassen, `loginctl enable-linger`).
3. Probe: `infra/router/auto-update.sh --pruefen` (als root mit `RADAR_HOST_ENV=/etc/nahverkehr-radar/host.env` davor) und einmal `$RADAR_COMPOSE ps`. Coolify legt im Anwendungsverzeichnis nur `docker-compose.yaml` ab und übergibt die Werte trotzdem; prüfen mit `$RADAR_COMPOSE run --rm -T worker node -v`.
4. Timer aktivieren: `systemctl enable --now radar-fahrplan-update.timer` (Benutzer-Unit: `systemctl --user …`).
5. **Nach jedem Update der Anwendung die Skript-Kopie erneuern**, sonst baut der Server nachts mit alten Skripten. Soll eine geänderte Aufbereitung sofort gelten: `ERZWINGEN=1 infra/router/auto-update.sh`. Ohne sudo als Benutzer in der docker-Gruppe, dem `RADAR_DATA` gehört: mit `infra/betrieb/compose-ohne-datei.sh` als `RADAR_COMPOSE` (Aufruf im Kopf der Datei).

Während des Imports ist der Router aus (bis ~1 h); die App zeigt „Update läuft“ (Wartung, kein Fehler). Bei Platzmangel werden zuerst alte Stände gelöscht. Wird der Stand woanders gebaut: übertragen (`infra/betrieb/stand-uebertragen.sh`) und auf dem Server `infra/router/stand-umschalten.sh <stand>` ausführen.

In Coolify die automatische Docker-Bereinigung des Servers eingeschaltet lassen (alte Images und Build-Cache).

## Recht und Daten

- Pflichtangaben der Datenquellen: Seite `/quellen.html` der App und [Quellen und Lizenzen](quellen-und-lizenzen.md).
- Impressum, Datenschutzerklärung und Quellcode-Link der Instanz: [Konfiguration](konfiguration.md#angaben-der-instanz). Auftragsverarbeitung mit Hoster und Mail-Anbieter (Art. 28 DSGVO) schließt der Betreiber selbst.
- Die AGPL-3.0 erlaubt Spenden und Bezahlung; Pflicht ist, den Nutzern den Quellcode der laufenden Version anzubieten. Die Datenquellen (DELFI/gtfs.de CC BY 4.0, OpenStreetMap ODbL) verlangen Namensnennung, verbieten aber keine Einnahmen. Keine Rechtsberatung.
- Aufbewahrung: Rohmeldungen werden nach 7 Tagen, Moderationsereignisse nach 30 Tagen automatisch gelöscht; Sicherungen nach `BACKUP_TAGE` (Standard 14). Anmeldecodes sind 15 Minuten gültig. Bei Kontolöschung werden Anmeldedaten, Zuordnungen und Push-Ziele gelöscht; personenbezogene Inhalte aus wiederhergestellten Sicherungen erneut entfernen.
