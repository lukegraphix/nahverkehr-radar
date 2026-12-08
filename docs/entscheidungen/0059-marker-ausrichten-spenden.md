# 0059 – Alle Karten-Marker gegen die Karte ausrichten; Spendenlink je Instanz

Datum: 2026-12-08 · Kennung: 0059

## „Mein Kiez“ in der Begleitung neben der Haltestelle

**Rückmeldung (iPad, installierte App):** Ohne Begleitung sitzt das Fähnchen „Mein Kiez“ genau über dem Stationssymbol. In der Begleitung rutscht es nach unten weg.

**Ursache:** Dieselbe wie in 0058. In der installierten App liegen DOM-Marker gegenüber dem Kartenbild versetzt, hier je nach Layout (Live-Leiste der Begleitung). 0058 hat nur die Figur ausgerichtet.

**Lösung:** `ausrichten(marker, anker, soll)` gilt jetzt für alle DOM-Marker:

| Marker | Bezugspunkt | Soll-Versatz |
|---|---|---|
| Figur | Mitte | – |
| Standortpunkt | Mitte | – |
| Stecknadel | unten | – |
| „Mein Kiez“ | unten | 16 px über dem Halt |
| Freunde | unten | – |

Ausgerichtet wird nach dem Anlegen, nach `moveend` und `resize` und zusätzlich alle 2 s. Die 2-s-Prüfung fängt Layoutänderungen um die Karte ab und kostet nur wenige `getBoundingClientRect`-Aufrufe.

**Tests:** zwei Heimathalte, gemessen der Abstand der Fähnchenspitze zum Halt.

| Fall | Radar | Begleitung |
|---|---|---|
| WebKit iPad | 0/0 px | 0/0 px |
| WebKit iPad, Marker künstlich 40 px versetzt | 0/0 px | 0/0 px |
| Chromium iPhone, 58 px versetzt | 0/0 px | 0/0 px |

Keine Seitenfehler.

## Spenden für die Serverkosten

- **Umsetzung:** neue Umgebungsvariable `SPENDEN_URL` (nur https, optional). Ist sie gesetzt, zeigt die App „☕ Serverkosten unterstützen“:
  - unter Einstellungen → Hilfe und Feedback, mit kurzem Hinweis „freiwillig, alle Funktionen bleiben gleich“
  - unter Einstellungen → Über
  - in der Linkzeile der Anmeldeseite

  Ohne die Variable erscheint nichts. Das Repository nennt keinen Betreiberwert. Die Demo-Instanz setzt den Wert in ihrer Umgebung.
- **GitHub:** `.github/FUNDING.yml` (Ko-fi) zeigt den Sponsor-Knopf, die README hat einen Hinweis für die Demo. Beide Stellen sind in der Repo-Prüfung bewusst freigegeben.
- **Recht:**
  - Die AGPL-3.0 erlaubt Spenden und auch Bezahlung. Pflicht bleibt nur, den Quellcode der laufenden Version anzubieten (§ 13), das ist erfüllt.
  - Die Datenquellen verlangen nur Namensnennung und verbieten keine Einnahmen: DELFI über gtfs.de unter CC BY 4.0, OpenStreetMap unter ODbL. Bei MOTIS (MIT) und MapLibre (BSD) gilt dasselbe.
  - Steuerliches (Zuwendungen an eine Privatperson sind keine steuerbegünstigten Spenden) klärt der Betreiber. Das ist keine Rechtsberatung.
- **Tests:** `instanz.test.ts` (`spenden: null` ohne Variable), Typcheck.
