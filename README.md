# Nahverkehr-Radar
Selbst hostbare ÖPNV-Karte für Deutschland: Abfahrten in der Nähe, Routen mit Fußwegen, Fahrzeuge auf der Karte, Fahrtbegleitung mit Push, Fahrgastmeldungen und ein kleines Spiel rund um die eigenen Fahrten. Jede Instanz läuft mit eigenen Daten, eigenem Mailversand und eigenen Schlüsseln; dieses Repository enthält keine Betreiberdaten.

**Selbst entwickeln:** [Entwicklungsumgebung](docs/BETRIEB.md). **Selbst betreiben:** [Live-Betrieb mit Docker Compose oder Coolify](docs/betrieb/live.md). **Start für Claude Code:** [CLAUDE.md](CLAUDE.md), dann [erster Auftrag](docs/START.md). **Produkt und technische Entscheidungen:** [Projektplan](docs/PLAN.md). **Daten, Voraussetzungen, Upstream und Lizenzen:** [Selbsthosting](docs/DATEN.md). **Verträge und Abnahme:** [Datenmodell](docs/MODELL.md), [Testplan](docs/ABNAHME.md).

**Demo:** https://radar.lukegraphix.de – nur mit Einladung; auf der Startseite kann man unter „Zugang anfragen“ mit kurzem Zweck um eine Einladung bitten.

**Unterstützen:** https://ko-fi.com/lukegraphix – freiwillig, hilft bei den Serverkosten der Demo. Eigene Instanzen setzen dafür `SPENDEN_URL` (siehe [Live-Betrieb](docs/betrieb/live.md#8-recht-und-daten)).

Quellrepo: https://github.com/lukegraphix/nahverkehr-radar. Wer eine Instanz öffentlich betreibt, verlinkt im App-Menü „Über / Selbst hosten“ auf das Repository und die zum Deployment passende Revision (AGPL-3.0, § 13) und ist selbst Anbieter (Impressum, Datenschutz, siehe [Live-Betrieb](docs/betrieb/live.md#8-recht-und-daten)).

## Weg vom Standort zum Fahrzeug
1. Standort freigeben oder Haltestelle bzw. Ort eingeben. Karte und Liste zeigen standardmäßig die nächsten 30 Minuten im Umkreis von 1 km.
2. Fahrt antippen oder Ziel suchen. Alternativen mit Fußweg, Umstiegen und barrierearmen Optionen vergleichen. Gewählte Verbindung und Fahrzeug auf der Karte verfolgen.
3. Losgeh-Erinnerung aktivieren. Während der sichtbaren Fahrtbegleitung kann das Gerät bei einer Richtungsabweichung nachfragen. Fahrgäste melden Beobachtungen zu einem konkreten Halt.
4. Zum Start ist die Installation für eingeladene Tester zugänglich. Die spätere öffentliche Instanz ermöglicht Lesen ohne Konto. Schreiben erfordert einen E-Mail-Link.

Neue Eigenentwicklungen in diesem Paket stehen unter AGPL-3.0-only, siehe LICENSE. Daten, Kartenmaterial, DBF und andere Drittkomponenten behalten ihre jeweiligen Bedingungen.
