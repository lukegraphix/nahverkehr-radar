# Arbeitsauftrag für Claude Code
Lies README.md, docs/PLAN.md, docs/DATEN.md, docs/MODELL.md, docs/BETRIEB.md und docs/ABNAHME.md. Arbeite im zugewiesenen Worktree. Eine eigene DBF-Instanz und andere Dienste auf demselben Host sind eigenständige Projekte.
- Vor Änderungen bestehende Dateien, Lizenz, Branch und git status prüfen. Neue Entscheidungen unter docs/entscheidungen/ mit Datum, Grund und Messwerten dokumentieren.
- Nationaler Datenimport ist ein Release-Kriterium. Lokale Fixtures dienen Entwicklung und CI. Bei fehlenden Zugangsrechten Adapter sauber deaktivieren und offene Quelle konkret dokumentieren.
- Eigene DBF-Instanz über konfigurierbare Server-URL, keine Standardanfragen an fremde Installationen. Fremddaten und Softwarelizenzen einzeln prüfen.
- Pro Paket implementieren, über normale Einstiegspunkte testen und im Übergabeprotokoll Befehle, Ergebnis, offene Abweichungen und nächste Arbeit festhalten. Keine Produktionsgeheimnisse in Git, Fixtures, Logs, Screenshots oder Prompts.
- Ins Repository nur Allgemeines: keine eigenen Domains, Hostnamen, Server-Anbieter, Personennamen oder persönlichen Wege; Platzhalter wie `<domain>` oder `example.org` verwenden. Eigene Werte gehören nach `.privat/` oder `CLAUDE.local.md` (beide nicht versioniert). Vor jedem Commit `scripts/oeffentlich-pruefen.sh`.
- Agentendateien liegen in .claude/agents/. Weise jeder Aufgabe einen eindeutigen Schreibbereich zu. Änderungen am gemeinsamen Vertrag koordiniert der Hauptagent.
- Veröffentlichung startet einladungsbeschränkt auf der Live-Domain. Standortfreigabe, Push, Fahrgastmeldung und offizielle Störung sind vier getrennte Entscheidungen. Ein Ausfall braucht einen expliziten Status.
