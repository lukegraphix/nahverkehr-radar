# 0047 – Repository ohne Betreiberdaten, Rechtstexte je Instanz, belegte Quellen

Datum: 2026-12-06 · Kennung: 0047 · setzt [0045](0045-plan-oeffentliches-repo.md) um

## Entscheidungen
- **Inhalt allgemein:** Arbeitsanweisungen (`CLAUDE.md`, `docs/START.md`, `docs/BETRIEB.md`), Entscheidungsprotokolle, Beispiele und Tests nennen keine Personen, Domains, Hostnamen, Netze, Server-Anbieter oder persönlichen Wege mehr. Personen erscheinen als Rolle („Betreiber“, „Rückmeldung aus dem Test“), Geräte als „Entwicklungsrechner“ bzw. „Live-Server“, Beispiele mit `example.org`. Messwerte bleiben.
- **Eigene Werte nur lokal:** `.privat/` und `CLAUDE.local.md` sind nicht versioniert (`.gitignore`); Claude Code liest `CLAUDE.local.md` zusätzlich zu `CLAUDE.md`.
- **Rückfallschutz:** `scripts/oeffentlich-pruefen.sh` gegen eine nicht versionierte Sperrliste, als Pre-Commit-Hook in `.githooks/` (`git config core.hooksPath .githooks`). Ohne Sperrliste prüft der Hook nichts, fremde Klone werden nicht blockiert.
- **Historie umgeschrieben** (Variante b aus 0045) mit `git filter-repo` (Textersetzung in allen Dateiständen und Commit-Nachrichten), danach erzwungener Push aller Branches. Vorher vollständige Spiegelkopie außerhalb des Repos.
- **Rechtstexte je Instanz:** `IMPRESSUM_URL`, `DATENSCHUTZ_URL` (nur https) und `QUELLCODE_URL` (AGPL-3.0 § 13, Standard: Projekt-Repository) über `/api/instanz` (ohne Anmeldung lesbar); die App verlinkt sie auf der Anmeldeseite und unter Einstellungen → Über.
- **Datenschutz-Vorlage** aus dem tatsächlichen Verhalten des Codes (Speicherorte, Fristen, Opt-ins): `docs/betrieb/datenschutz-vorlage.md`, mit Normen-Links (DSGVO, § 25 TDDDG, § 5 DDG). Keine Rechtsberatung.
- **Quellen belegt:** `docs/quellen-und-lizenzen.md` (Daten, MOTIS, MapLibre, Schriften, Datenbank; je Lizenz an der Originalquelle geprüft am 06.12.2026, alle Links erreichbar) und `THIRD_PARTY_NOTICES.md` (135 npm-Laufzeitpakete, alle mit AGPL-3.0 vereinbar), erzeugt mit `scripts/lizenzen.mjs`.

## Tests
- Typprüfung Web und API ohne Fehler; Unit 285 bestanden (30 ohne DB übersprungen), neu: Instanz-Angaben (https-Pflicht, Standardwerte).
- Integration `konten.test.ts` 14/14; Abnahme `tests/abnahme/paket3_routen.py` mit den neutralen Beispielorten bestanden.
- `scripts/oeffentlich-pruefen.sh`: keine Treffer in den Dateien; nach dem Umschreiben auch in der Historie.
