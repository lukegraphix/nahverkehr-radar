# Mitarbeit an Nahverkehr-Radar

Danke für dein Interesse! Fehlerberichte, Ideen, Dokumentation und Code sind willkommen. Das Projekt hat einen Hauptentwickler; Antworten können ein paar Tage dauern.

## Fehler und Ideen

- [Fehler melden](https://github.com/lukegraphix/nahverkehr-radar/issues/new?template=fehler.yml) oder [Verbesserung vorschlagen](https://github.com/lukegraphix/nahverkehr-radar/issues/new?template=verbesserung.yml). Die Version steht in der App unter Einstellungen → Über / Selbst hosten.
- Vor einem neuen Issue kurz in den [vorhandenen Issues](https://github.com/lukegraphix/nahverkehr-radar/issues) suchen.
- Keine persönlichen Daten (Wohnadresse, E-Mail, Zugangsdaten) in Issues, Logs oder Screenshots.
- Sicherheitslücken nicht öffentlich melden, sondern wie in [SECURITY.md](SECURITY.md) beschrieben.

## Code beitragen

1. Repository auf GitHub **forken** und den Fork klonen.
2. Einen Branch anlegen, z. B. `fix/abfahrten-sortierung` oder `feat/neue-ansicht`.
3. Einrichten und prüfen, wie in [docs/entwicklung.md](docs/entwicklung.md) beschrieben:
   ```bash
   npm ci
   npm run typecheck
   npm test
   npm run build:web
   python3 -I -m unittest discover -s tests/worker
   scripts/repo-pruefen.sh
   ```
4. Für größere Änderungen vorher ein Issue öffnen und die Idee abstimmen.
5. Pull Request gegen `main` öffnen und die Vorlage ausfüllen. GitHub Actions führt dieselben Prüfungen aus.

### Commit-Nachrichten

Kurz, sachlich, auf Deutsch, im Stil von [Conventional Commits](https://www.conventionalcommits.org/de/v1.0.0/):

```
fix(karte): Überlagerung stehender Fahrzeuge verhindern
feat(fahrten): Gemeinsame Fahrten unterstützen
docs(installation): Speicherbedarf ergänzen
```

Übliche Bereiche: `karte`, `route`, `fahrten`, `begleitung`, `konto`, `freunde`, `kiez`, `editor`, `api`, `worker`, `import`, `betrieb`, `docs`.

### Qualität und Datenschutz

- TypeScript ohne Typfehler; Tests für neue Logik (Vitest, Python `unittest` für die Fahrplanaufbereitung).
- Datenbankänderungen nur als **neue** Migration in `db/migrations/`; bestehende Migrationen werden nie geändert.
- Keine echten Feeds, Zugangsdaten, Domains oder Personennamen im Repository; Beispiele mit `example.org` und die kleinen Testdaten unter `tests/fixtures/`.
- Neue Abhängigkeiten nur mit AGPL-3.0-verträglicher Lizenz; danach `scripts/node.sh node scripts/lizenzen.mjs` ausführen und `THIRD_PARTY_NOTICES.md` mit committen.
- Standort nur flüchtig auf dem Gerät, keine Analyse-Dienste, keine externen Aufrufe aus dem Browser. Standortfreigabe, Push, Fahrgastmeldungen und offizielle Störungen bleiben getrennte Entscheidungen.

## Verantwortung und Autorenschaft

- Jeder Beitrag braucht eine verantwortliche Person, die ihn geprüft hat und erklären kann. Werkzeuge (auch KI-Assistenten) sind erlaubt, ersetzen aber nicht die eigene Prüfung.
- Deine Commits behalten dich als Autorin bzw. Autor. Wird ein Pull Request zusammengefasst (Squash), bleibt die Autorenschaft erhalten; bei mehreren Beteiligten mit `Co-authored-by:`.
- Mit dem Einreichen stimmst du zu, dass dein Beitrag unter der Lizenz des Projekts ([AGPL-3.0-only](LICENSE)) veröffentlicht wird. Übernimm nur Code, an dem du die nötigen Rechte hast, und nenne fremde Quellen mit Lizenz.
- Automatische Commits von Bots auf `main` gibt es nicht; jede Änderung kommt über einen geprüften Pull Request oder vom Maintainer.
