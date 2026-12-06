# 0045 – Plan: Öffentliches Repo ohne Betreiberdaten, nachbaubar und mit belegten Quellen

Datum: 2026-12-06 · Kennung: 0045 · Status: **umgesetzt (0047)**

## Ziel
Jede Person mit eigenem Server, eigener Domain und eigenem Mail-Zugang kann die App aus dem Repo nachbauen und erweitern. Das Repo enthält keine Angaben über die Server, Domains, Netze, Wege oder Personen einer bestimmten Instanz. Jede fremde Quelle (Daten, Software, Schriften, Grafiken) ist mit Lizenz, Pflichtangabe und Beleg verlinkt.

## Bestand (06.12.2026)
- `scripts/oeffentlich-pruefen.sh` prüft versionierte Dateien und Historie gegen eine **nicht versionierte** Sperrliste (`.privat/sperrliste.txt`). Erster Lauf: 53 Treffer in 23 Dateien, 18 Commits in der Historie.
- Betroffene Arten: Projekt- und Betreiberdomains, Hostnamen und Tailnet-Namen der Entwicklungsmaschine, Server-Anbieter und Vorgängersystem, Vornamen in Entscheidungsprotokollen, persönliche Pendelstrecken in Beispielen und Tests, Absenderadresse im Mail-Code, Pfade in Agenten-/Arbeitsanweisungen.

## Schritte
1. **Arbeitsanweisungen allgemein:** `CLAUDE.md`, `docs/START.md`, `docs/BETRIEB.md`, `.claude/agents/` ohne Hostnamen, Domains, Anbieter und Fremdprojekte; eigene Werte nach `.privat/`.
2. **Entscheidungsprotokolle:** Personen als Rolle („Betreiber“, „Testerin“), Geräte und Netze allgemein („Entwicklungs-VM“, „privates VPN“), Messwerte bleiben.
3. **Beispiele und Tests:** persönliche Strecken durch neutrale Beispiele (große Knoten, z. B. Hauptbahnhöfe) ersetzen; Testlogik unverändert, Tests grün.
4. **Code:** Absender, Kontakt und Instanzname nur aus Umgebungsvariablen; Rechtstexte (Impressum, Datenschutz) als konfigurierbare Seiten der Instanz, nicht im Repo.
5. **Quellen und Lizenzen belegen:** `docs/quellen-und-lizenzen.md` + `THIRD_PARTY_NOTICES.md` aus den Paket-Abhängigkeiten erzeugen; je Datenquelle (GTFS, OSM, DBF, Kartenstil, Schriften) Lizenz, Pflicht-Namensnennung, Link zur Lizenz und Abrufdatum; `/quellen.html` daraus speisen. Jede Lizenz einzeln an der Originalquelle prüfen (keine Rechtsberatung, Zweifelsfälle markieren).
6. **Nachbau-Anleitung:** README „Selbst betreiben“ → Voraussetzungen, `docs/betrieb/live.md`, Hinweis auf eigene Pflichten als Anbieter (Impressum, Datenschutz, Auftragsverarbeitung).
7. **Schutz vor Rückfall:** Prüfskript als Pre-Commit-Hook und CI-Schritt (Sperrliste als CI-Geheimnis), GitHub Secret Scanning und Push Protection einschalten.
8. **Historie (Entscheidung des Repo-Inhabers):** Variante a) Historie behalten, nur künftig sauber; b) Historie mit `git filter-repo` umschreiben und erzwungen pushen (alle Klone/Forks/PR-Verweise veralten; bereits öffentlich gewesene Inhalte können in Caches/Forks bleiben); c) neues Repo mit einem bereinigten Start-Commit.

## Abnahme
- `scripts/oeffentlich-pruefen.sh` ohne Treffer (bei b/c auch `--verlauf`).
- Frischer Klon + `docs/betrieb/live.md` reicht für eine lauffähige Instanz mit eigener Domain (Probe in leerer VM).
- Jede Quelle in `/quellen.html` mit Lizenzlink; Tests grün.
