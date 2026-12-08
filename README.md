<div align="center">

<img src="apps/web/public/icon.svg" alt="" width="96" height="96">

# Nahverkehr-Radar

**Selbst hostbare ÖPNV-Karte für ganz Deutschland:** Abfahrten in der Nähe, Routen mit Fußwegen, Fahrzeuge auf der Karte, Fahrtbegleitung mit Push, Fahrgastmeldungen und ein kleines Spiel rund um die eigenen Fahrten.

[![Live-Demo öffnen](https://img.shields.io/badge/%F0%9F%9A%8B%20Live--Demo-%C3%B6ffnen-2563eb?style=for-the-badge)](https://radar.lukegraphix.de) [![Selbst hosten](https://img.shields.io/badge/Selbst%20hosten-Anleitung-0f172a?style=for-the-badge&logo=docker&logoColor=white)](docs/betrieb/live.md) [![Auf Ko-fi unterstützen](https://img.shields.io/badge/Ko--fi-unterst%C3%BCtzen-FF5E5B?style=for-the-badge&logo=kofi&logoColor=white)](https://ko-fi.com/lukegraphix)

[![Lizenz: AGPL-3.0-only](https://img.shields.io/badge/Lizenz-AGPL--3.0--only-16a34a?style=flat-square)](LICENSE) [![PWA](https://img.shields.io/badge/App-PWA%20f%C3%BCr%20iOS%20%26%20Android-ea580c?style=flat-square)](#app-installieren) [![Daten](https://img.shields.io/badge/Fahrplan-GTFS%20Deutschland-9333ea?style=flat-square)](docs/DATEN.md)

</div>

---

## Demo

> [!TIP]
> **Die öffentliche Demo von Nahverkehr-Radar ist ohne Einladung nutzbar:** https://radar.lukegraphix.de
>
> Karte, Abfahrten und Routen gehen ohne Konto. Für Fahrgastmeldungen, „Meine Fahrten“ auf mehreren Geräten und Freunde meldest du dich mit deiner E-Mail-Adresse an (6-stelliger Code, kein Passwort).

Die Demo ist eine einzelne Instanz dieses Projekts. Jede Instanz hat eigene Daten, eigenen Mailversand und eigene Schlüssel. Dieses Repository enthält keine Betreiberdaten.

## Was die App kann

| Funktion | Was sie macht |
|---|---|
| 📍 **In der Nähe** | Abfahrten der nächsten 30 Minuten im Umkreis von 1 km, auf Karte und Liste |
| 🧭 **Route** | Verbindungen mit Fußwegen, Umstiegen und barrierearmen Optionen, für ganz Deutschland |
| 🚋 **Fahrzeuge** | Linien folgen Straßen und Gleisen, Fahrzeuge bewegen sich auf der Karte |
| 🔔 **Fahrtbegleitung** | Losgeh-Erinnerung, Umstiegshilfe und Push-Mitteilungen. Erkennt per GPS, ob du eingestiegen bist |
| 📣 **Fahrgastmeldungen** | Beobachtungen zu einem konkreten Halt oder einer Fahrt, mit Moderation und Antworten der Verkehrsunternehmen |
| ✦ **Spiel** | Funken für begleitete Fahrten, eigener Kiez, Figur, Stempelheft, Freunde. Nichts davon lässt sich mit Geld kaufen |

## So kommst du zum Fahrzeug

1. Standort freigeben oder Haltestelle bzw. Ort eingeben.
2. Fahrt antippen oder Ziel suchen. Alternativen vergleichen, dann gewählte Verbindung und Fahrzeug auf der Karte verfolgen.
3. Losgeh-Erinnerung aktivieren. Während der Fahrtbegleitung fragt das Gerät bei einer Richtungsabweichung nach. Beobachtungen meldest du zu einem konkreten Halt.
4. Die öffentliche Demo von Nahverkehr-Radar ist ohne Einladung nutzbar. Lesen geht ohne Konto, Schreiben erfordert eine Anmeldung per E-Mail-Code.

### App installieren

Die Demo öffnen, dann im Browser **„Zum Home-Bildschirm“** (Safari auf iPhone/iPad) bzw. **„App installieren“** (Chrome, Edge) wählen. Neue Versionen lädt die App nur per Knopf.

## Selbst betreiben

| Ziel | Anleitung |
|---|---|
| 🛠️ Entwickeln | [Entwicklungsumgebung](docs/BETRIEB.md) |
| 🚀 Live betreiben | [Docker Compose oder Coolify](docs/betrieb/live.md) |
| 🗺️ Daten und Lizenzen | [Selbsthosting, Upstream, Fahrplandaten](docs/DATEN.md) |
| 📐 Produkt und Technik | [Projektplan](docs/PLAN.md) · [Datenmodell](docs/MODELL.md) · [Testplan](docs/ABNAHME.md) · [Entscheidungen](docs/entscheidungen/) |
| 🤖 Mit Claude Code | [CLAUDE.md](CLAUDE.md), dann [erster Auftrag](docs/START.md) |

Eigene Instanzen können einen **Einladungsmodus** einschalten: Nur eingeladene Personen nutzen sie, und auf der Startseite lässt sich unter „Zugang anfragen“ um eine Einladung bitten. Die Verwaltung schaltet das zur Laufzeit unter „Betrieb“ um.

Wer eine Instanz öffentlich betreibt, ist selbst Anbieter (Impressum, Datenschutz) und verlinkt im App-Menü „Über / Selbst hosten“ auf das Repository und die passende Revision (AGPL-3.0, § 13). Siehe [Recht und Daten](docs/betrieb/live.md#8-recht-und-daten).

## Unterstützen

Die App ist kostenlos und ohne Werbung. Wer mag, hilft auf **[Ko-fi](https://ko-fi.com/lukegraphix)** bei den Serverkosten der Demo. Das ist freiwillig, alle Funktionen bleiben gleich. Eigene Instanzen zeigen ihren Spendenlink über `SPENDEN_URL` (siehe [Live-Betrieb](docs/betrieb/live.md#8-recht-und-daten)).

Fehler und Ideen gern als [Issue](https://github.com/lukegraphix/nahverkehr-radar/issues).

## Lizenz

Die Eigenentwicklungen in diesem Repository stehen unter **AGPL-3.0-only**, siehe [LICENSE](LICENSE). Fahrplan- und Kartendaten, DBF und andere Drittkomponenten behalten ihre eigenen Bedingungen, siehe [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) und [Quellen und Lizenzen](docs/quellen-und-lizenzen.md).
