# 0016 – Fahrzeuge schauen in Fahrtrichtung, Standwechsel mit einem Befehl

- **Datum:** 05.12.2026, ~11:00 MEZ
- **Auslöser (Rückmeldung aus dem Test):** Die beiden offenen Punkte aus 0015 und 0004 §11 sollen umgesetzt werden.

## Fahrzeuge schauen in Fahrtrichtung ✅
- `ostwaerts()` (`apps/web/src/fahrzeuge.ts`) vergleicht die Fahrplanposition 45 s vor und nach jetzt:
  - nach Osten: Bild nach rechts
  - nach Westen: gespiegeltes Bild (`fz-<typ>-w`)
  - überwiegend Nord/Süd (|Ost-West-Anteil| < 30 % der Nord-Süd-Bewegung) oder Stillstand: letzte Richtung bleibt, damit das Bild nicht flackert
- **Spiegelung:** Das gespiegelte Bild spiegelt jede Aufschrift (ICE, IC, RE, RB, S, U, SEV) um ihre eigene Achse zurück, sie bleibt lesbar. Ein Test prüft das für alle Typen.
- **Messung (Berlin Hbf, Zoom 14,6):** 9 Fahrzeuge sichtbar, davon 5 nach Westen. Zwei S7 in Gegenrichtung zeigen gegensätzlich, keine Fehler.

## Standwechsel mit einem Befehl (`infra/router/stand-umschalten.sh`) ✅
- **Ablauf:** prüft Vorbedingungen (Router-Stand erfolgreich gebaut, Haltindex importiert, Warnung ohne Bahnsteige) → schaltet Router-Link und Haltindex um → startet den Router neu → prüft (echte Datenabfrage + Smoke-Test, Protokoll unter `~/radar-data/protokoll/smoke-*.json`) → startet die API neu (Haltestellen-Cache).
- **Fehlschlag:** Schlägt die Prüfung fehl, springt das Skript automatisch auf Router und Haltindex des vorigen Stands zurück (Exit 2). `--zurueck` macht den Rücksprung von Hand.
- **Gesundheitsprüfung des Routers:** Der Docker-Healthcheck fragt jetzt eine echte Ortssuche ab (`/api/v1/geocode?text=Berlin` muss Treffer liefern) statt nur `/api/v1/health`. So fällt ein Router ohne geladenen Stand auf (Fehler vom 05.12., 0004 §11).
- **Messung:**

| Test | Ergebnis |
|---|---|
| Umschalten 20261205 → 20261204 | 15 s inkl. Smoke-Test, Exit 0, DB-Status aktiv/vorher stimmt |
| `--zurueck` | Router bereit nach 4 s, Smoke-Test bestanden |
| unbekannter Stand | Exit 1, nichts umgeschaltet |
| erzwungener Fehlschlag (`WARTEN_SEK=0`) | Exit 2, automatisch zurück auf 20261205, Smoke-Test danach bestanden |

- **Ausfallzeit beim Wechsel:** etwa 4–6 s Router-Neustart.

## Tests ✅
- 218/218 Unit- und Integrationstests, Geräte-QA 12/12.
- Danach Einladungsmodus wieder aktiv, alle Dienste gesund.
