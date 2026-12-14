# Sicherheit

## Sicherheitslücke melden

Bitte Sicherheitsprobleme **nicht** als öffentliches Issue melden, sondern vertraulich über GitHub:
**Security → [Report a vulnerability](https://github.com/lukegraphix/nahverkehr-radar/security/advisories/new)**.

Sollte der Link einmal nicht erreichbar sein, bitte ein Issue mit dem Titel „Sicherheitskontakt erbeten“ **ohne** technische Details eröffnen; der Maintainer meldet sich dann für einen vertraulichen Austausch.

Hilfreich sind: betroffene Version (Einstellungen → Über / Selbst hosten), Schritte zum Nachstellen, mögliche Auswirkungen. Keine echten Nutzerdaten anhängen und keine Tests gegen fremde Instanzen oder die öffentliche Demo, die deren Betrieb stören oder auf Daten anderer zugreifen.

Der Maintainer meldet sich so bald wie möglich. Nach der Behebung erscheint ein Hinweis in den Release Notes; auf Wunsch mit Namensnennung.

## Unterstützte Versionen

Sicherheitskorrekturen gibt es für die jeweils neueste veröffentlichte Version. Selbst betriebene Instanzen sollten zeitnah aktualisieren ([docs/betrieb.md](docs/betrieb.md#aktualisierung-auf-eine-neue-version)).

## Hinweise für Betreiber

- Eigene, zufällige Werte für alle Passwörter und Schlüssel (`.env.example`); `.env` nie in Git.
- Getrennte Datenbankrollen nutzen (`DB_APP_*`, `DB_WORKER_*`, `DB_BACKUP_*`).
- Nur der Dienst `api` ist von außen erreichbar, und nur über HTTPS hinter einem Reverse-Proxy.
- Sicherungen an einem zweiten Ort aufbewahren und die Wiederherstellung testen ([docs/betrieb.md](docs/betrieb.md#sicherung-und-wiederherstellung)).
