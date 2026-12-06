# 0044 – Live-Betrieb vorbereitet: Compose für Coolify, Sicherung, Betriebsskripte ohne feste Pfade

Datum: 2026-12-06 · Kennung: 0044

## Entscheidungen
- **Eine Compose-Datei für Entwicklung und Live** (`compose.yaml`); `compose.dev.yaml` ergänzt nur App-/DB-Port und Mailpit. Coolify nutzt `compose.yaml` direkt (Build Pack „Docker Compose“, Domain nur am Dienst `api`, Port 3000).
  - `worker` baut jetzt selbst (vorher nur `image:` – in einer frischen Umgebung hätte es das Image erst nach dem Bau von `api` gegeben).
  - Router-Port **nur auf 127.0.0.1** in `compose.yaml` (`ROUTER_HOST_PORT`, Standard 8091), damit Smoke-Test und Umschalten auch live laufen. Nach außen bleibt nur `api` über den Proxy.
- **Datenbanksicherung als Dienst `backup`** (`infra/backup`): gleiche PostGIS-Version wie `db`, täglich `pg_dump -Fc` mit Lesbarkeitsprüfung (`pg_restore --list`), Aufbewahrung `BACKUP_TAGE`. Kopie außer Haus bleibt ein eigener Schritt (gleicher Server ≠ Sicherung).
- **Betriebsskripte unabhängig vom Ort:** `auto-update.sh` und `stand-umschalten.sh` sprechen Compose über `RADAR_COMPOSE` an (Coolify: `--project-directory /data/coolify/applications/<id> -p <id>`); Einstellungen aus `host.env` (`infra/betrieb/host.env.example`). Der Haltindex-Import läuft im Worker-Image im Compose-Netz statt mit Host-Node und DB-Port. `import.sh` läuft auch als root (`systemd-run` ohne `--user`).
- **`.env.example` neu gegliedert** (Pflicht, E-Mail, optional, nur Entwicklung); nie genutzte Variablen entfernt (`SESSION_SECRET`, `DELFI_*`, `OSM_PBF_PATH`, `ROUTER_BASE_URL`).
- **Anleitung allgemein** in `docs/betrieb/live.md` (Platzhalter statt eigener Domains/Server). Eigene Werte und die Abhak-Liste liegen in `.privat/` (in `.gitignore`).

## Messwerte / Prüfung
- Stack mit neuer `compose.yaml` neu erstellt: api/db/router gesund, Router weiter auf 127.0.0.1:8091.
- Sicherung: `docker compose run --rm backup --jetzt` → 48 MB für ~0,8 GB Datenbank (Haltindex komprimiert gut).
- Wiederherstellung in leere, getrennte PostGIS-Instanz: alle Tabellen da (z. B. `stop` 1.385.178 Zeilen, Konten, Spielstände); nur „schema tiger/topology already exists“ (PostGIS, harmlos).
- `auto-update.sh --pruefen` mit neuer Compose-Anbindung: „kein neuer Fahrplan“.

## Offen (Live)
- Server-Ressourcen messen → Import auf dem Server oder extern bauen und übertragen (Import-Spitze ~10,5 GB RAM, 0004).
- DNS/TLS, Umgebungsvariablen in Coolify, erster Datenstand, Admin-Einladung, Timer auf dem Host, Sicherung außer Haus, Impressum/Datenschutz der eigenen Instanz.
- Coolify zeigt den einmaligen Dienst `migrate` nach dem Start als beendet (Exit 0) – beabsichtigt.
