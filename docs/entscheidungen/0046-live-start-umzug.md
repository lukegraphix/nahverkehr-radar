# 0046 – Live-Start: erstes Verwaltungskonto per Umgebung, Umzug von Stand und Konto, Platzschutz

Datum: 2026-12-06 · Kennung: 0046

## Auslöser
Erster Live-Betrieb auf einem Coolify-Server mit 16 GB RAM und ~110 GB freiem Platz. Entwicklung bleibt auf der Entwicklungsinstanz; live geht nur der freigegebene Branch. Der Fahrplan soll sich auf dem Server selbst aktualisieren, ohne dass die Platte vollläuft. Das bestehende Verwaltungskonto samt Daten soll mitkommen.

## Entscheidungen
- **`ADMIN_EMAIL`:** Die API legt beim Start ein Konto mit dieser Adresse an bzw. gibt ihm die Rolle `admin` (idempotent, Daten bleiben). Anmelden mit Adresse und Code, ohne Einladung. Die Adresse erscheint nicht im Protokoll.
- **`infra/betrieb/umzug.sh`:** überträgt Datenbankteile zwischen Instanzen als gzip-SQL mit `COPY` und expliziten Spaltenlisten:
  - `export-stand`: Haltestellenindex, Bahnsteige des Stands, Überwege, Umgebung; der Stand wird auf dem Ziel aktiv (wie `radar-worker aktivieren`).
  - `export-konto <adresse>`: Konto mit Fahrten, Fortschritt, Profil, Heimathalten, Kiez und Freundescode. Ersetzt ein Konto mit derselben Adresse auf dem Ziel (z. B. aus `ADMIN_EMAIL`). Nicht übernommen: Sitzungen, Push-Abos, Freundschaften, Meldungen.
  - `import`: in einer Transaktion, wiederholbar.
- **`infra/betrieb/stand-uebertragen.sh`:** kopiert einen fertigen MOTIS-Stand per rsync (fortsetzbar) und legt die Links auf dem Ziel neu an. Für Server mit wenig RAM oder den ersten Stand.
- **Betriebsskripte als root auf Coolify:** Coolifys Anwendungsverzeichnis darf nur root lesen. Systemweite Units unter `infra/router/systemd/system/`, Einstellungen in `/etc/nahverkehr-radar/host.env`. `import.sh` gibt einen als root gebauten Stand dem Router-Benutzer (`RADAR_UID:RADAR_GID`). `RADAR_COMPOSE` nutzt `-f <verzeichnis>/docker-compose.yaml -p <id>`.
- **Platzschutz:** `auto-update.sh` startet nur mit mindestens `MIN_FREI_GB` (Standard 35) frei; Aufräumen danach wie bisher (nur aktiv + vorher).
- **Compose:** Pflichtvariablen als `${VAR:?}` ohne Meldungstext (Coolify liest die Datei selbst aus).

## Messwerte und Tests
- Export auf der Entwicklungsinstanz: Stand ~30 MB (692 589 Halte, 12 607 Bahnsteige, 522 736 Überwege, 33 936 Umgebungsobjekte), Konto ~40 KB.
- Import in eine frisch migrierte leere Datenbank mit vorher per `ADMIN_EMAIL` angelegtem Konto: alle Zeilen da, Konto-ID der Quelle, Stand aktiv; zweiter Import ohne Fehler.
- Integration `konten.test.ts` 14/14 (neu: `ADMIN_EMAIL`), Typprüfung API ohne Fehler, `docker compose config` gültig.

## Offen
- Erste Prüfung der root-Units und von `RADAR_COMPOSE` auf dem echten Coolify-Server (`$RADAR_COMPOSE ps`, `run --rm worker`).
