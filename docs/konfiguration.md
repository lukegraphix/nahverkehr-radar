# Konfiguration

Alle Einstellungen kommen aus Umgebungsvariablen. Die vollständige, kommentierte Liste steht in [`.env.example`](../.env.example). Mit Docker Compose in `.env` eintragen (nie in Git), in Coolify unter „Environment Variables“.

Für jede Instanz eigene Werte erzeugen, nie die einer anderen Umgebung übernehmen.

## Pflichtwerte

| Variable | Bedeutung |
|---|---|
| `POSTGRES_PASSWORD` | Datenbank-Passwort, zufällig (`openssl rand -base64 32`) |
| `DB_APP_*`, `DB_WORKER_*`, `DB_BACKUP_*` | Empfohlen: getrennte Datenbankrollen für API, Worker und Sicherung (Passwörter `openssl rand -hex 24`). Leer = alle Dienste als Eigentümer |
| `APP_ORIGIN` | Öffentliche Adresse, z. B. `https://radar.example.org` (Anmeldecodes, Origin-Prüfung) |
| `ROUTER_DATA_DIR` | Aktiver Fahrplanstand, z. B. `/srv/radar-data/aktiv/data` ([Installation](installation.md#3-fahrplandaten-bereitstellen-vor-dem-ersten-start)) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Schlüsselpaar für Push-Mitteilungen (siehe unten) |
| `SMTP_*`, `MAIL_FROM` | Postfach für die Anmeldecodes (siehe unten) |

## Zugang und Verwaltung

- `ACCESS_MODE=invite` (Standard): nur eingeladene Konten. `offen`: Lesen ohne Konto, Schreiben (Meldungen, Fahrten im Konto) nur mit Anmeldung. Die Verwaltung schaltet den Modus danach in der App um (Einstellungen → Konto); der Wert hier ist nur der Startwert.
- Im Einladungsmodus kann man auf der Startseite unter „Zugang anfragen“ um eine Einladung bitten.
- `ADMIN_EMAIL`: legt beim Start das erste Verwaltungskonto an (Anmeldung mit Adresse und Code, ohne Einladung).
- `BERICHT_EMAIL`: Empfänger des Leistungsberichts bei Auffälligkeiten (leer = alle Verwaltungskonten).

## E-Mail (Anmeldecodes)

```dotenv
SMTP_HOST=mail.example.org
SMTP_PORT=587
SMTP_USER=radar@example.org
SMTP_PASS='Passwort mit $onder:zeichen@'
MAIL_FROM="Nahverkehr-Radar <radar@example.org>"
```

- Das Passwort in `.env` roh in **einfachen** Anführungszeichen; Sonderzeichen werden nicht umkodiert (nur ein `'` im Passwort geht nicht). In Coolify Werte **ohne** Anführungszeichen eintragen; enthält ein Wert `$`, die Variable als „literal“ markieren.
- Port 587 = STARTTLS, 465 = TLS sofort. Alternativ `SMTP_URL=smtp://user:pass@host:587` (URL-kodiert); die Einzelwerte haben Vorrang.
- Prüfen: `curl -s https://<domain>/api/auth/ich` meldet `"mailBereit":true`.
- Entwicklung ohne echtes Postfach: Mailpit aus `compose.dev.yaml` (`SMTP_URL=smtp://mailpit:1025`, Oberfläche http://127.0.0.1:8026).

## Push-Mitteilungen

Einmalig ein Schlüsselpaar erzeugen:

```bash
docker compose run --rm worker node_modules/.bin/tsx apps/worker/src/cli.ts vapid-schluessel
```

Den privaten Schlüssel sicher aufbewahren; ein Wechsel macht alle bestehenden Push-Abos ungültig. Ohne Schlüssel bleibt die Push-Funktion aus. Push-Texte auf dem Sperrbildschirm sind bewusst neutral.

## Angaben der Instanz

Wer eine Instanz öffentlich betreibt, ist selbst Anbieter. Diese Texte gehören nicht ins Repository, sondern auf eine eigene Seite; die App verlinkt sie auf der Anmeldeseite und unter Einstellungen → Über / Selbst hosten.

| Variable | Bedeutung |
|---|---|
| `IMPRESSUM_URL` | Impressum (§ 5 DDG), nur https |
| `DATENSCHUTZ_URL` | Datenschutzerklärung (Art. 13 DSGVO), nur https. Vorlage aus dem tatsächlichen Verhalten des Codes: [datenschutz-vorlage.md](datenschutz-vorlage.md) |
| `QUELLCODE_URL` | Quellcode der laufenden Version (AGPL-3.0 § 13). Leer = Projekt-Repository. Mit eigenen Änderungen auf den eigenen Fork zeigen |
| `RADAR_REVISION` | Commit des Builds für den versionsgenauen Quellcode-Link (Build-Zeit). Leer = `SOURCE_COMMIT` (z. B. von Coolify) oder Git; ohne beides verlinkt die App den Release-Tag `v<version>` |
| `SPENDEN_URL` | Optional: Spendenseite für die Serverkosten (https, z. B. Ko-fi). Leer = kein Spendenhinweis |
| `KOLLEKTIONEN_AKTIV` | [Kiezkollektionen](kollektionen.md) mit Etappen (Standard `true`). `false` beendet neue Etappen und Vergaben; erspielte Gegenstände bleiben |
| `KOFI_TIERS_AKTIV` | Ko-fi-Mitgliedsstufen automatisch zuordnen (Standard `false`), siehe [Ko-fi-Mitgliedschaften](kofi-mitgliedschaften.md) |
| `KOFI_VERIFICATION_TOKEN` | Optional, nur mit `KOFI_TIERS_AKTIV=true`: Ko-fi-Webhook (Dankeschön-Gegenstände im Spiel), Adresse `https://<domain>/api/kofi/webhook` |

Ist `QUELLCODE_URL` eine Repository-Adresse der Form `https://<host>/<besitzer>/<projekt>`, zeigt die App unter „Über / Selbst hosten“ zusätzlich „Was ist neu?“ (CHANGELOG des Stands), „Selbst hosten“ und Links für Fehlermeldungen und Vorschläge (Issue-Vorlagen).

Die Pflichtangaben der Datenquellen zeigt die App unter `/quellen.html`; Hintergrund: [Quellen und Lizenzen](quellen-und-lizenzen.md).

## Eigene DBF-Instanz

Optional zeigt die App Bahnhofstafeln, Verspätungen und Ausfälle aus einer **eigenen** [db-infoscreen](https://github.com/derf/db-fakedisplay)-Instanz (`DBF_BASE_URL`, z. B. `https://dbf.example.org`). Leer bedeutet: Funktion aus, keine Anfragen an fremde Installationen. Weder eine fremde Domain noch der öffentliche Upstream sind ein Standard des Projekts.

- Den Dienst separat betreiben (eigenständiges Projekt). Aus dem Radar-Container ist `localhost` der Container selbst: per internem Docker-Netz oder eigener HTTPS-Adresse verbinden.
- Vertrag prüfen: eine Stations-URL aus der eigenen DBF-Oberfläche mit JSON-Version 3 abrufen:
  ```bash
  curl --fail --max-time 10 -H 'Accept: application/json' --get --data-urlencode 'version=3' --data-urlencode 'limit=10' "$DBF_STATION_URL"
  ```
- Die API fragt je Station höchstens alle 60 s an, bündelt gleichzeitige Anfragen und hält ein globales Budget (20 Abrufe je Minute) ein. Ein übersprungener Halt ist kein Gesamtausfall; ohne Live-Eintrag zeigt die App „Fahrplan“.

## Betrieb des Routers und der Sicherung

| Variable | Standard | Bedeutung |
|---|---|---|
| `ROUTER_MEM_LIMIT` | `9g` | RAM-Grenze des Routers im Betrieb |
| `ROUTER_HOST_PORT` | `8091` | Router-Port, nur an 127.0.0.1 (für Betriebsskripte) |
| `RADAR_UID`, `RADAR_GID` | `1000` | Kennung, unter der der Router den Datenordner liest |
| `BACKUP_UHRZEIT`, `BACKUP_TAGE` | `02:30`, `14` | Tägliche Datenbanksicherung und Aufbewahrung |
| `TZ` | `Europe/Berlin` | Zeitzone der Dienste |

Für das automatische Fahrplan-Update auf dem Host gibt es eine eigene Datei: [`infra/betrieb/host.env.example`](../infra/betrieb/host.env.example), siehe [Betrieb](betrieb.md#automatisches-fahrplan-update).

## Datenschutz-Grundsätze der Konfiguration

- Standortfreigabe, Push, Fahrgastmeldungen und offizielle Störungen sind vier getrennte Entscheidungen bzw. Funktionen; jede wird bei der jeweiligen Aktion einzeln erklärt und erfragt.
- Keine Analyse-Dienste; Schriften, Ortssuche und Kartenkacheln liefert die eigene Instanz.
- Der genaue Standort verlässt das Gerät nur kurz für die Fußweg-Berechnung im eigenen Router (ohne Protokollierung).
