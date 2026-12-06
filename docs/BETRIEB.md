# Von VM-Host zu Coolify
## 1. Projekt auf dem Entwicklungsrechner anlegen
Per bestehendem SSH-Zugang (MobaXterm oder VSCodium Remote SSH, unterwegs über Tailscale) als normaler Projektbenutzer anmelden. ZIP in dessen Home-Verzeichnis kopieren. Die folgenden Befehle setzen einen neuen Projektpfad voraus. Bei vorhandenem Checkout darin weiterarbeiten und lokale Änderungen zuerst ansehen.
```bash
mkdir -p ~/projects
cd ~/projects
git clone git@github.com:lukegraphix/nahverkehr-radar.git
cd nahverkehr-radar
git remote -v
git status
```
Ohne eingerichteten GitHub-SSH-Key zum Lesen HTTPS verwenden: https://github.com/lukegraphix/nahverkehr-radar.git. Für Schreibzugriff den eigenen autorisierten GitHub-Zugang der VM verwenden. Bei leerem Repo mit git switch --orphan main den gewünschten ersten Branch anlegen, sofern der aktuelle ungeborene Branch anders heißt. Bei bestehendem Repo zunächst git switch -c feature/projektplan verwenden. Das ZIP enthält die Projektdateien direkt auf Wurzelebene.
```bash
unzip -n ~/nahverkehr-radar.zip
git status --short
```
-n schützt bestehende Dateien. Bei bereits vorhandener README, LICENSE oder CLAUDE.md beide Fassungen aus ZIP und Repo vergleichen und bewusst zusammenführen. Bei abweichender vorhandener Lizenz deren Geltungsbereich klären. Nach Durchsicht die Plan-Dateien committen; nur dafür vorgesehene Dateien stagen. Feature-Branch per Pull Request integrieren. Leeres Repo zuerst mit dem geprüften Start-Commit auf main initialisieren.

## 2. Fernzugriff für Claude Code
```bash
cd ~/projects/nahverkehr-radar
command -v claude
claude --version
claude remote-control --help
```
Im interaktiven Terminal anmelden und diesem Projekt vertrauen. Einmal im Projekt claude remote-control testen, Sitzung auf iPad/iPhone öffnen und danach den Testprozess mit Strg+C beenden. Für Dauerbetrieb den Pfad aus command -v claude in der Vorlage einsetzen. Bestehende Projekt-Units unter anderen Namen weiterbetreiben.
```bash
mkdir -p ~/.config/systemd/user
cp infra/systemd/claude-nahverkehr-radar.service ~/.config/systemd/user/
nano ~/.config/systemd/user/claude-nahverkehr-radar.service
systemctl --user daemon-reload
systemctl --user enable --now claude-nahverkehr-radar.service
systemctl --user status claude-nahverkehr-radar.service
journalctl --user -u claude-nahverkehr-radar.service -n 40
```
Für Betrieb nach Logout bei Bedarf einmal sudo loginctl enable-linger "$USER". Bei „folder is already served“ die manuell gestartete Radar-Sitzung beenden. Bei Startfehlern ExecStart, PATH, Login und WorkingDirectory mit der funktionierenden funktionierenden Unit vergleichen. Remote-Control-Sitzungslinks privat halten.

## 3. Entwicklung und Feature-Test
Claude implementiert Compose in Paket 1–2. Zielstruktur: compose.yaml mit app, worker, router und db; DBF separat. compose.dev.yaml ergänzt Loopback-Bindung und nur für Entwickler bestimmte Einstellungen. Datenbank intern, Secrets außerhalb Git. Für iPhone-Tests internes HTTPS mit gültigem Zertifikat und Tailnet-/LAN-Zugriff einrichten, da GPS und Service Worker einen sicheren Kontext benötigen. Je Feature eigener Git-Worktree, COMPOSE_PROJECT_NAME, Port und Schreibvolumes; große geprüfte Routingdaten read-only teilen. Beispiel nach Implementierung:
```bash
git worktree add ../radar-route -b feature/route
cd ../radar-route
COMPOSE_PROJECT_NAME=radar_route APP_DEV_PORT=4311 docker compose -f compose.yaml -f compose.dev.yaml up -d --build
```
Nach Abnahme im selben Projekt docker compose mit gleichem Projektnamen und gleichen Dateien mit down beenden. Ein privates Mail-Testpostfach und eigene Test-Push-Schlüssel verwenden.

### E-Mail und Zugang (Paket 5)
1. In `.env` (nie in Git) eintragen. Das Passwort steht roh in **einfachen** Anführungszeichen, Sonderzeichen sind erlaubt und werden nicht umkodiert (nur ein `'` im Passwort geht nicht):
   ```
   SMTP_HOST=mail.example.org
   SMTP_PORT=587
   SMTP_USER=radar@example.org
   SMTP_PASS='Passwort mit $onder:zeichen@'
   SMTP_URL=
   MAIL_FROM="Nahverkehr-Radar <radar@example.org>"
   APP_ORIGIN=https://<öffentliche Adresse der App>
   ```
   Port 587 = STARTTLS, 465 = TLS sofort. Die Einzelwerte haben Vorrang vor `SMTP_URL`.
2. `docker compose up -d api` (auf dem Entwicklungsrechner mit `COMPOSE_FILE=compose.yaml:compose.dev.yaml` in `.env`, sonst fehlt Port 4300) – danach meldet `curl -s localhost:4300/api/auth/ich` `"mailBereit":true`.
3. Erste Verwaltungs-Einladung: `docker compose run --rm worker node_modules/.bin/tsx apps/worker/src/cli.ts einladung --email <adresse> --rolle admin`. In der App unter Einstellungen → Konto die Adresse und den Code eingeben.
4. Erst dann `ACCESS_MODE=invite` setzen und `docker compose up -d api`.
5. Entwicklung ohne echtes Postfach: Mailpit aus `compose.dev.yaml` (`SMTP_URL=smtp://mailpit:1025`, Oberfläche http://127.0.0.1:8026).

## 4. Live-Betrieb
Siehe [docs/betrieb/live.md](betrieb/live.md): Voraussetzungen, Anwendung in Coolify oder mit Docker Compose, Fahrplandaten, Umgebungsvariablen, Sicherung, automatisches Update, Recht und Daten.
