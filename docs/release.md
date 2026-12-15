# Releases

Versionen folgen [Semantic Versioning](https://semver.org/lang/de/): `v0.1.1` Fehlerbehebungen, `v0.2.0` neue Funktionen, `v1.0.0` erste stabile Hauptversion. Datenbankmigrationen haben eine eigene, unabhängige Nummerierung und werden nie umbenannt.

**Einzige Versionsquelle** ist das Feld `version` in der `package.json` im Wurzelverzeichnis; die Web-App übernimmt sie beim Build (Einstellungen → Über / Selbst hosten). Die Arbeitsbereiche (`apps/*`, `packages/*`) tragen dieselbe Nummer und werden mit demselben Befehl gesetzt – nie von Hand.

Veröffentlicht werden die von GitHub automatisch erzeugten Quellcode-Archive (*Source code (zip)* und *(tar.gz)*); ein eigener Archivgenerator ist nicht nötig.

## Ablauf

Ein Release wird erst veröffentlicht, wenn das **von GitHub erzeugte** Quellcode-Archiv des Tags geprüft ist. Release und Deployment einer Instanz sind getrennte Schritte.

**Vorbereiten (lokal)**
1. **Stand prüfen:** `main` aktuell, Arbeitsverzeichnis sauber (`git status`), CI auf `main` grün.
2. **Änderungen auswerten:** `git log --oneline v<letzte>..HEAD`, geschlossene Issues/PRs; neue Migrationen: `git diff --stat v<letzte>..HEAD -- db/migrations`; neue Umgebungsvariablen: `git diff v<letzte>..HEAD -- .env.example`.
3. **Version setzen** (Patch, Minor oder Major):
   ```bash
   npm version <x.y.z> --workspaces --include-workspace-root --no-git-tag-version
   git diff --stat   # nur package.json-Dateien und package-lock.json dürfen sich ändern
   ```
4. **CHANGELOG.md:** Abschnitt „Unveröffentlicht“ in `## [x.y.z] – <Datum>` umbenennen, gegliedert nach *Neu*, *Geändert*, *Behoben*, *Aktualisierung* (Migrationen, Umgebungsvariablen, nötige Handgriffe); neuen leeren Abschnitt „Unveröffentlicht“ anlegen.
5. **Release-Commit:** `git commit -am "chore(release): v<x.y.z>"`.
6. **Finale Version erneut testen:**
   ```bash
   npm ci && npm run typecheck && npm test && npm run build:web
   python3 -I -m unittest discover -s tests/worker
   scripts/repo-pruefen.sh
   ```
   Bei sichtbaren Änderungen zusätzlich die Browser-Tests aus [docs/entwicklung.md](entwicklung.md#browser-tests).
7. **Tag lokal setzen:** `git tag -a v<x.y.z> -m "v<x.y.z>"`.

**Veröffentlichen (nach Freigabe)**
8. **Gezielt pushen** – nur `main` und genau diesen Tag, kein `--all`, kein `--tags`, kein Force-Push: `git push origin main v<x.y.z>`. CI abwarten (muss grün sein).
9. **Archiv von GitHub prüfen:** `https://github.com/<besitzer>/nahverkehr-radar/archive/refs/tags/v<x.y.z>.zip` in einen leeren Ordner herunterladen und entpacken – ohne `.git`, ohne private oder lokale Konfiguration. Dort:
   - `npm ci`, `npm run typecheck`, `npm test`, `npm run build:web`
   - Compose-Konfiguration: `docker compose config --quiet` mit einer `.env` aus `.env.example` (Pflichtwerte gefüllt)
   - Versionsanzeige: im gebauten Bundle steht `<x.y.z>`; in der App unter Einstellungen → Über / Selbst hosten
   - Installationsanleitung praktisch nachvollziehen (mindestens Build und Start mit vorhandenem Fahrplanstand)
10. **Release-Entwurf:** GitHub → *Releases* → *Draft a new release*, Tag `v<x.y.z>`, Titel `v<x.y.z>`, Text aus dem CHANGELOG (Vorlage unten). Als Entwurf speichern.
11. **Veröffentlichen** erst nach Freigabe („Publish release“).
12. **Abschließender Downloadtest:** *Source code (zip)* der veröffentlichten Release-Seite herunterladen und mit dem in Schritt 9 geprüften Archiv vergleichen.

**Deployment einer Instanz** ist ein eigener Schritt ([docs/betrieb.md](betrieb.md#aktualisierung-auf-eine-neue-version)): Tag, `main` und ausgelieferter Commit müssen übereinstimmen.

## Roadmap-PDF austauschen

Die öffentliche Roadmap liegt unter `apps/web/public/roadmap/roadmap.pdf` und ist dauerhaft unter `/roadmap/roadmap.pdf` erreichbar (Link in Einstellungen → Über / Selbst hosten). Für eine neue Fassung wird nur diese Datei ersetzt – gleicher Name, keine Jahreszahl oder Version im Dateinamen, keine Codeänderung.

- Datei austauschen und als Dokumentationscommit auf `main` übernehmen (`docs(roadmap): Roadmap aktualisieren`).
- Keine neue App-Version und kein eigener GitHub-Release für reine PDF-Pflege. **Ausnahme** zur Regel „Tag, `main` und ausgelieferter Commit stimmen überein“: Liegen zwischen letztem Tag und `main` ausschließlich solche PDF-Commits, darf `main` ausgeliefert werden; die angezeigte App-Version bleibt die des letzten Tags.
- Die Datei steckt im Web-Build; sichtbar wird sie erst nach einem normalen Deployment der Instanz.
- Auslieferung mit `Cache-Control: public, max-age=0` und ETag: Browser prüfen bei jedem Öffnen auf eine neue Fassung. Der Service Worker speichert die PDF nicht.

## Vorlage für Release Notes

```markdown
## Nahverkehr-Radar v<x.y.z>

<ein bis zwei Sätze: worum geht es in dieser Version>

### Neu
- …

### Behoben
- …

### Aktualisierung
- Sicherung anlegen, neuen Stand holen, `docker compose up -d --build` (Anleitung: docs/betrieb.md).
- Datenbankmigrationen: <keine | 028_… wird automatisch eingespielt>.
- Umgebungsvariablen: <keine Änderung | neu: …>.

**Vollständige Änderungen:** https://github.com/lukegraphix/nahverkehr-radar/compare/v<vorher>...v<x.y.z>
```
