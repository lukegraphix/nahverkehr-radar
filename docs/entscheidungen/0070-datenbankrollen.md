# 0070 – Getrennte Datenbankrollen

Datum: 2026-12-12 · Kennung: 0070 · Anlass: Sicherheitsprüfung 2026-12-12 (Empfehlung „Rollentrennung“)

## Ausgangslage

API, Worker, Migration und Sicherung meldeten sich alle als `radar` an. `radar` ist Eigentümer aller Tabellen und, beim PostGIS-Image, Superuser. Eine Lücke in der API (z. B. SQL-Einschleusung) hätte damit volle Rechte: Tabellen löschen, Rollen anlegen, Dateien des Servers lesen.

## Entscheidung

| Rolle | Wer | Rechte |
|---|---|---|
| `radar` (wie bisher) | nur der Migrationsschritt (`migrate`) und Wartung per `psql` im DB-Container | Eigentümer, legt Schema und Rollen an |
| `DB_APP_USER` (z. B. `radar_app`) | API | `SELECT/INSERT/UPDATE/DELETE` auf alle Tabellen, Sequenzen; keine DDL, kein `TRUNCATE`; höchstens 30 Verbindungen |
| `DB_WORKER_USER` (z. B. `radar_worker`) | Worker (Wecker) und Import-Läufe (`compose run worker …`) | wie App, dazu `TRUNCATE` auf `ueberweg`, `umgebung` und `MAINTAIN` (ANALYZE) auf `stop`, `bahnsteig`, `ueberweg`, `umgebung`; Rohdaten in TEMP-Tabellen; höchstens 15 |
| `DB_BACKUP_USER` (z. B. `radar_backup`) | Sicherung (`pg_dump`) | `pg_read_all_data`, nur lesen; höchstens 3 |

- **Anlegen und Abgleichen:** Das macht `radar-worker migrieren` nach den Migrationen. Es ist mehrfach aufrufbar: Passwort, Attribute und Rechte werden bei jedem Deploy abgeglichen.
- **Rechte für künftige Tabellen:** `ALTER DEFAULT PRIVILEGES FOR ROLE radar` gibt neuen Tabellen künftiger Migrationen dieselben Rechte.
- **Schutz der Passwörter:** Passwörter gehen nur als SCRAM-SHA-256-Prüfwert an den Server. So steht kein Klartext in SQL-Text, Serverprotokoll oder Fehlermeldung.
- **Rückwärtsverträglich:** Ohne `DB_*_USER` bleibt alles beim Eigentümer. Bestehende Installationen laufen unverändert weiter.
- **Migrationsprüfung beim Start:** Dienste prüfen den Schemastand weiter mit `migrieren`. Ohne ausstehende Migration brauchen sie dafür keine Schemarechte (seit 2026-12-12). Steht doch eine aus, scheitert der Dienst sichtbar, statt sie mit Laufzeitrechten anzuwenden.

## Prüfung

- **Integrationstest `rollen.test.ts`** (echte Anmeldung mit den neuen Rollen):
  - App darf nicht `CREATE`, `DROP`, `ALTER` oder `TRUNCATE`.
  - Worker darf TEMP-Tabelle anlegen, `TRUNCATE ueberweg` und `ANALYZE`, aber nicht `TRUNCATE konto` oder `CREATE TABLE`.
  - Backup darf nur lesen.
  - Neue Tabellen des Eigentümers sind sofort nutzbar; ein zweiter Lauf geht fehlerfrei durch.
- **Gesamtsuite:** 354/354.
- **dev:** umgestellt.
  - In `pg_stat_activity` sind `radar_app` und `radar_worker` angemeldet.
  - Testsicherung mit `radar_backup` (56 MB).
  - Fahrplan-Import (`halte-import` mit Fixture) als `radar_worker` in der Testdatenbank.

## Umstellung einer laufenden Installation (z. B. Coolify)

1. Drei Passwörter erzeugen (`openssl rand -hex 24`, nur Hex, weil sie in `DATABASE_URL` stehen).
2. In den Umgebungsvariablen der App setzen: `DB_APP_USER=radar_app`, `DB_APP_PASSWORD=…`, `DB_WORKER_USER=radar_worker`, `DB_WORKER_PASSWORD=…`, `DB_BACKUP_USER=radar_backup`, `DB_BACKUP_PASSWORD=…`
3. Neu deployen. `migrate` legt die Rollen an, danach starten API, Worker und Sicherung mit ihnen. Im Protokoll von `migrate` steht `Rollen: app=…, worker=…, backup=…`.
4. Prüfen:
   - `SELECT usename, count(*) FROM pg_stat_activity GROUP BY 1` zeigt `radar_app` und `radar_worker`.
   - Danach einmal `radar-sichern --jetzt` ausführen.
5. **Zurück:** Die sechs Variablen leeren und neu deployen. Die Rollen bleiben ungenutzt bestehen.

Wartungsskripte (`stand-umschalten.sh`, `auto-update.sh`) nutzen weiter `psql -U radar` im DB-Container. Import-Läufe übernehmen die Umgebung des Worker-Containers und damit die Worker-Rolle.
