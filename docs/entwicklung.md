# Entwicklung

Für Installation, Tests und Entwicklung werden nur Node.js, Docker und optional Python gebraucht – kein bestimmter Editor und kein KI-Werkzeug.

## Voraussetzungen

- Node.js 24 und npm (Lockfile `package-lock.json`)
- Docker mit Compose v2 (Datenbank, Router, vollständiger Stack)
- Python 3 für die Fahrplanaufbereitung und deren Tests (nur Standardbibliothek)
- Für Browser-Tests: Playwright (z. B. das Image `mcr.microsoft.com/playwright`)

Wer kein Node auf dem Rechner installieren möchte: `scripts/node.sh <befehl>` führt jeden Befehl in einem `node:24`-Container mit dem Projektordner aus (z. B. `scripts/node.sh npm test`).

## Fork und lokaler Klon

1. Auf GitHub oben rechts **Fork** wählen.
2. Klonen und Abhängigkeiten installieren:
   ```bash
   git clone https://github.com/<dein-name>/nahverkehr-radar.git
   cd nahverkehr-radar
   npm ci
   ```
3. Für Änderungen einen eigenen Branch anlegen: `git switch -c fix/kurze-beschreibung`.

## Prüfen ohne Fahrplandaten

Typprüfung, Unit-Tests und Build brauchen weder Datenbank noch Router:

```bash
npm run typecheck
npm test                 # Datenbanktests werden ohne Testdatenbank übersprungen
npm run build:web
python3 -I -m unittest discover -s tests/worker
scripts/repo-pruefen.sh  # keine privaten Dateien, Dokumentationslinks in Ordnung
```

Datenbanktests mit einer leeren, getrennten PostGIS-Testdatenbank (nie eine produktive Datenbank verwenden):

```bash
docker run -d --rm --name radar-testdb -e POSTGRES_USER=radar -e POSTGRES_PASSWORD=radar -e POSTGRES_DB=radar_test -p 127.0.0.1:5439:5432 postgis/postgis:17-3.5
RADAR_TEST_DATABASE_URL=postgres://radar:radar@127.0.0.1:5439/radar_test npx vitest run --no-file-parallelism
docker stop radar-testdb
```

Genau diese Prüfungen laufen auch in GitHub Actions bei jedem Pull Request (`.github/workflows/pruefung.yml`).

## App lokal starten

Der vollständige Stack braucht einen Fahrplanstand ([Installation, Abschnitt 3](installation.md#3-fahrplandaten-bereitstellen-vor-dem-ersten-start); für die Entwicklung reicht ein regionaler OSM-Extrakt).

```bash
cp .env.example .env     # COMPOSE_FILE=compose.yaml:compose.dev.yaml einkommentieren, Werte setzen
docker compose up -d --build
```

Die App läuft dann unter http://127.0.0.1:4300 (nur Loopback), Mailpit für Anmeldecodes unter http://127.0.0.1:8026. Für Tests auf dem Handy wird HTTPS mit gültigem Zertifikat gebraucht (GPS und Service Worker verlangen einen sicheren Kontext), z. B. über einen Reverse-Proxy im eigenen Netz.

**Oberfläche mit Hot Reload:** `npm run dev -w @radar/web` startet Vite auf Port 4300 und leitet `/api`, `/tiles` und `/glyphs` an eine API auf Port 4310 weiter. Eine passende API startet man z. B. mit `API_PORT=4310 DATABASE_URL=postgres://… ROUTER_BASE_URL=http://127.0.0.1:8091 npm start -w @radar/api` (weitere optionale Variablen: `apps/api/src/server.ts`).

Mehrere Stände gleichzeitig: je Branch ein eigenes Arbeitsverzeichnis (`git worktree add ../radar-xyz -b feature/xyz`), eigener `COMPOSE_PROJECT_NAME`, eigener `APP_DEV_PORT`. Große Router-Daten nur lesend teilen.

## Browser-Tests

| Test | Aufruf |
|---|---|
| Installationsseite `/installieren/` (Desktop, iPhone, iPad, Android) | `docker run --rm --network host -v "$PWD":/w -w /w mcr.microsoft.com/playwright:v1.65.2-noble node tests/installieren/e2e.cjs http://127.0.0.1:4300` |
| Über / Selbst hosten, Versionsanzeige (Desktop, iPhone, iPad) | `docker run --rm --network host -v "$PWD":/w -w /w mcr.microsoft.com/playwright:v1.65.2-noble node tests/ueber/e2e.cjs http://127.0.0.1:4300` |
| „Mein Standort“: Erfolg, Ablehnung, keine Rückmeldung, späte Antwort (Desktop Chrome/Firefox, iPhone, Android; Ortung simuliert) | `docker run --rm --network host -v "$PWD":/w -w /w mcr.microsoft.com/playwright:v1.65.2-noble node tests/standort/e2e.cjs http://127.0.0.1:4300` |
| Figur und Outfits | [tests/figur/README.md](../tests/figur/README.md) |
| Abnahme gegen eine laufende API mit Deutschland-Datenstand | `python3 -I tests/abnahme/regionen.py --api http://127.0.0.1:4300`, `python3 -I tests/abnahme/routen.py --api …` |

Die Videos der Kurzanleitung werden mit [tests/anleitung](../tests/anleitung/README.md) neu aufgenommen.

## Projektstruktur

```
apps/api        Fastify-API, liefert auch die gebaute Web-App aus
apps/web        Web-App (React, MapLibre, PWA) und Installationsseite /installieren/
apps/worker     Erinnerungen/Push, Importe (Haltestellen, Bahnsteige …), CLI, Fahrplan-Aufbereitung (Python)
packages/contracts  gemeinsame Typen und reine Logik (Begleitung, Projektion) für API, Worker und Web
db/migrations   SQL-Migrationen, nummeriert; bestehende Dateien werden nie geändert
infra/          Dockerfiles, Router (MOTIS), Sicherung, Betriebsskripte, systemd-Units
tests/          Beispieldaten (fixtures), Python- und Browser-Tests, Abnahmeskripte
docs/           diese Dokumentation
```

Mehr zur Arbeitsweise der Dienste: [Architektur](architektur.md).

## Hinweise zu Code und Daten

- Sprache im Code und in der Oberfläche ist Deutsch; kurze, klare Texte.
- Neue Datenbankänderungen nur als **neue** Migration mit der nächsten Nummer.
- Keine echten Feeds, Zugangsdaten oder Betreiberwerte (Domains, Server, Namen) im Repository. Beispiele mit `example.org`. Tests nutzen die kleinen Beispieldaten unter `tests/fixtures/` und synthetische Router-Antworten.
- Neue Abhängigkeit: Lizenz prüfen, danach `scripts/node.sh node scripts/lizenzen.mjs` ausführen und `THIRD_PARTY_NOTICES.md` mit committen; neue Datenquellen in [Quellen und Lizenzen](quellen-und-lizenzen.md) eintragen.
- Datenschutz: Standort nur flüchtig auf dem Gerät, keine Analyse-Dienste, Push-Texte neutral. Standortfreigabe, Push, Fahrgastmeldungen und offizielle Störungen bleiben getrennte Entscheidungen.
- Eigene, nicht versionierte Betreiberwerte gehören nach `.privat/` (in `.gitignore`). Optional prüft `scripts/oeffentlich-pruefen.sh` vor jedem Commit gegen eine eigene Sperrliste (`.privat/sperrliste.txt`); aktivieren mit `git config core.hooksPath .githooks`.
