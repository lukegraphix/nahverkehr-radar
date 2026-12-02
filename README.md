# Nahverkehr-Radar
Projektpaket für eine selbst hostbare ÖPNV-Karte in Deutschland. Stand 02.12.2026. Dieses Repository startet mit einem umsetzbaren Projektplan, Arbeitsaufträgen, Agenten und Betriebsvorlagen. Die Implementierung und Feldabnahme folgen auf dem Entwicklungsrechner.

**Start für der Betreiber:** [VM einrichten und Archiv übernehmen](docs/BETRIEB.md). **Start für Claude Code:** [CLAUDE.md](CLAUDE.md), dann [erster Auftrag](docs/START.md). **Produkt und technische Entscheidungen:** [Projektplan](docs/PLAN.md). **Daten, Voraussetzungen, Upstream und Lizenzen:** [Selbsthosting](docs/DATEN.md). **Verträge und Abnahme:** [Datenmodell](docs/MODELL.md), [Testplan](docs/ABNAHME.md).

Öffentliches Quellrepo: https://github.com/lukegraphix/nahverkehr-radar. Vorgesehene Produktadresse: https://radar.example.org. Bei Veröffentlichung im App-Menü „Über / Selbst hosten“ auf dieses Repository, die zum Deployment passende Revision und https://github.com/derf/db-fakedisplay verlinken.

## Weg vom Standort zum Fahrzeug
1. Standort freigeben oder Haltestelle bzw. Ort eingeben. Karte und Liste zeigen standardmäßig die nächsten 30 Minuten im Umkreis von 1 km.
2. Fahrt antippen oder Ziel suchen. Alternativen mit Fußweg, Umstiegen und barrierearmen Optionen vergleichen. Gewählte Verbindung und Fahrzeug auf der Karte verfolgen.
3. Losgeh-Erinnerung aktivieren. Während der sichtbaren Fahrtbegleitung kann das Gerät bei einer Richtungsabweichung nachfragen. Fahrgäste melden Beobachtungen zu einem konkreten Halt.
4. Zum Start ist die Installation für eingeladene Tester zugänglich. Die spätere öffentliche Instanz ermöglicht Lesen ohne Konto. Schreiben erfordert einen E-Mail-Link.

Neue Eigenentwicklungen in diesem Paket stehen unter AGPL-3.0-only, siehe LICENSE. Daten, Kartenmaterial, DBF und andere Drittkomponenten behalten ihre jeweiligen Bedingungen.
