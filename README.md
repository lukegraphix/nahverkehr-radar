<div align="center">

<img src="apps/web/public/icon.svg" alt="Nahverkehr-Radar Logo" width="96" height="96">

# Nahverkehr-Radar

**Selbst hostbare ÖPNV-Karte für ganz Deutschland** – Abfahrten in der Nähe, Routen mit Fußwegen, Fahrzeuge auf der Karte, Fahrtbegleitung mit Push, Fahrgastmeldungen und ein kleines Spiel rund um die eigenen Fahrten.

[Live-Demo](https://radar.lukegraphix.de) · [App installieren](https://radar.lukegraphix.de/installieren/) · [Selbst hosten](docs/installation.md) · [Roadmap (PDF)](apps/web/public/roadmap/roadmap.pdf) · [Mitmachen](CONTRIBUTING.md) · [Ko-fi](https://ko-fi.com/lukegraphix)

</div>

---

<p align="center">
  <img src="docs/bilder/naehe.png" alt="In der Nähe: Karte mit Fahrzeugen und Abfahrten, Verspätungen in Rot" width="200">
  <img src="docs/bilder/fahrt.png" alt="Fahrtverlauf einer S-Bahn mit erwarteten Zeiten" width="200">
  <img src="docs/bilder/route.png" alt="Route planen mit Verbindung auf der Karte" width="200">
  <img src="docs/bilder/mein-radar.png" alt="Mein Radar: Figur, Kiez, Freunde" width="200">
</p>

## Live-Demo

Die öffentliche Demo läuft unter **https://radar.lukegraphix.de**. Karte, Abfahrten und Routen funktionieren ohne Konto; für Fahrgastmeldungen, „Meine Fahrten“ auf mehreren Geräten und Freunde meldet man sich mit der E-Mail-Adresse an (6-stelliger Code, kein Passwort).

Auf iPhone, iPad und Android lässt sich die App vom Browser aus auf den Home-Bildschirm legen: [Installationsanleitung der Demo](https://radar.lukegraphix.de/installieren/). Jede eigene Instanz hat dieselbe Anleitung unter `/installieren/`.

Die Demo ist eine Instanz dieses Projekts mit eigenen Daten, eigenem Mailversand und eigenen Schlüsseln. Dieses Repository enthält keine Betreiberdaten.

## Funktionen

| | Funktion | Was sie macht |
|---|---|---|
| 📍 | **In der Nähe** | Abfahrten der nächsten 30 Minuten im Umkreis von 1 km, auf Karte und Liste |
| 🧭 | **Route** | Verbindungen mit Fußwegen, Umstiegen und Umstiegsreserve für ganz Deutschland |
| 🚋 | **Fahrzeuge** | Linien folgen Straßen und Gleisen; Fahrzeuge bewegen sich auf der Karte, die Kamera folgt auf Wunsch. Die Positionen sind aus Fahrplan und bekannten Verspätungen berechnet, keine GPS-Daten der Fahrzeuge |
| ⏱️ | **Echtzeit** | Erwartete Zeiten und Ausfälle an Bahnhöfen aus einer optionalen eigenen [db-infoscreen](https://github.com/derf/db-fakedisplay)-Instanz. Für Busse und Straßenbahnen gibt es keinen Echtzeit-Datenstrom; dort gelten deutlich gekennzeichnete Planzeiten |
| 🔔 | **Fahrtbegleitung** | Losgeh-Erinnerung, Umstiegshilfe, Ersatzverbindungen und Push-Mitteilungen; erkennt per GPS, ob man eingestiegen ist |
| 📣 | **Fahrgastmeldungen** | Beobachtungen anderer Fahrgäste zu Halt oder Fahrt, mit Moderation und Antworten der Verkehrsunternehmen – nie als amtliche Störung ausgegeben |
| 👥 | **Freunde** | Fahrten teilen, gemeinsam fahren, zu einer Fahrt einladen |
| ✦ | **Spiel** | Funken für begleitete Fahrten, eigener Kiez, Figur mit Editor, Erfolge. Nichts davon lässt sich mit Geld kaufen |

Datenschutz von Anfang an: Der genaue Standort bleibt auf dem Gerät, es gibt keine Analyse-Dienste, und Karte, Schriften und Ortssuche kommen vom eigenen Server. Standortfreigabe, Push, Fahrgastmeldungen und offizielle Störungen sind getrennte Entscheidungen.

<p align="center"><img src="docs/bilder/desktop.jpg" alt="Desktop-Ansicht mit Abfahrtsliste und Karte im dunklen Design" width="820"></p>

## Selbst hosten

Nahverkehr-Radar läuft mit Docker Compose auf einem eigenen Linux-Server, optional über [Coolify](https://coolify.io).

**Systemvoraussetzungen** (gemessen mit Deutschland-Datenstand; Details in der [Installationsanleitung](docs/installation.md#1-systemvoraussetzungen)):

- RAM: mindestens 16 GB, wenn der Server den Fahrplan selbst importiert (Spitze ~10,5 GB, Router im Betrieb 4–7 GB); empfohlen 24–32 GB
- Speicher: mindestens 120 GB frei, empfohlen 200 GB SSD – ein Fahrplanstand hat ~37 GB, im Betrieb liegen zwei Stände, beim Update kurz ein dritter
- Docker mit Compose v2, eine Domain mit HTTPS, ein SMTP-Postfach für Anmeldecodes

```bash
git clone https://github.com/lukegraphix/nahverkehr-radar.git
cd nahverkehr-radar
cp .env.example .env               # Werte eintragen
# Fahrplandaten bereitstellen: docs/installation.md, Abschnitt 3
docker compose up -d --build
```

| Thema | Anleitung |
|---|---|
| Installation, Fahrplandaten, Coolify | [docs/installation.md](docs/installation.md) |
| Umgebungsvariablen, E-Mail, Push, Impressum/Datenschutz | [docs/konfiguration.md](docs/konfiguration.md) |
| Aktualisierung, Sicherung, automatisches Fahrplan-Update | [docs/betrieb.md](docs/betrieb.md) |
| Aufbau und Datenmodell | [docs/architektur.md](docs/architektur.md) |
| Entwicklungsumgebung und Tests | [docs/entwicklung.md](docs/entwicklung.md) |
| Veröffentlichung neuer Versionen | [docs/release.md](docs/release.md) |

Eigene Instanzen können einen Einladungsmodus nutzen; die Verwaltung schaltet ihn in der App um. Wer eine Instanz öffentlich betreibt, ist selbst Anbieter (Impressum, Datenschutz) und verlinkt den Quellcode der laufenden Version – die App erledigt das unter Einstellungen → Über / Selbst hosten ([Konfiguration](docs/konfiguration.md#angaben-der-instanz)).

## Aktualisierung

Neue Versionen erscheinen als [GitHub Releases](https://github.com/lukegraphix/nahverkehr-radar/releases); Änderungen stehen im [CHANGELOG](CHANGELOG.md). Aktualisieren heißt: sichern, neuen Stand holen, `docker compose up -d --build`. Datenbankmigrationen laufen automatisch, die installierte App lädt sich selbst neu. Ablauf: [docs/betrieb.md](docs/betrieb.md#aktualisierung-auf-eine-neue-version).

## Datenquellen

| Quelle | Lizenz |
|---|---|
| Deutschlandweiter Sollfahrplan der DELFI e.V. (GTFS über [gtfs.de](https://gtfs.de/de/feeds/de_full/)) | CC BY 4.0 |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) (Straßen, Fußwege, Karte, Adressen) | ODbL 1.0 |
| Eigene [db-infoscreen](https://github.com/derf/db-fakedisplay)-Instanz (optional, Bahnhofstafeln) | Daten der jeweiligen Anbieter |
| Routing und Kacheln: [MOTIS](https://github.com/motis-project/motis) | MIT |

Pflichtangaben, geprüfte Lizenzen und alle Software-Abhängigkeiten: [Quellen und Lizenzen](docs/quellen-und-lizenzen.md) und [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Mitarbeit

Beiträge sind willkommen: Fehlerberichte, Ideen, Dokumentation und Code. Wie man das Projekt forkt, lokal startet und testet, steht in [CONTRIBUTING.md](CONTRIBUTING.md).

- **Fehler melden:** [Issue „Fehler melden“](https://github.com/lukegraphix/nahverkehr-radar/issues/new?template=fehler.yml)
- **Verbesserung vorschlagen:** [Issue „Verbesserung vorschlagen“](https://github.com/lukegraphix/nahverkehr-radar/issues/new?template=verbesserung.yml)
- **Sicherheitslücke:** bitte vertraulich, siehe [SECURITY.md](SECURITY.md)

## Unterstützung

Die App ist kostenlos und ohne Werbung. Wer mag, hilft auf **[Ko-fi](https://ko-fi.com/lukegraphix)** bei den Serverkosten der Demo. Das ist freiwillig; alle Funktionen bleiben gleich. Eigene Instanzen zeigen ihren eigenen Spendenlink über `SPENDEN_URL`.

## Lizenz

Nahverkehr-Radar steht unter der **GNU Affero General Public License v3.0 only** ([LICENSE](LICENSE)). Wer eine geänderte Fassung über ein Netzwerk anbietet, muss den Nutzern deren Quellcode zugänglich machen. Fahrplan- und Kartendaten sowie Drittkomponenten behalten ihre eigenen Bedingungen ([THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), [Quellen und Lizenzen](docs/quellen-und-lizenzen.md)).
