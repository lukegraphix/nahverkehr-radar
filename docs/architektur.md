# Architektur

Nahverkehr-Radar ist eine Web-App (PWA) mit eigener API, eigenem Router und eigener Datenbank. Alles, was die App lädt – Karte, Schriften, Ortssuche, Routen –, kommt von der eigenen Instanz; es gibt keine Drittanbieter-Aufrufe aus dem Browser.

```
Browser (PWA) ──HTTPS──► api (Fastify) ──► router (MOTIS: Routing, Ortssuche, Kacheln)
                             │   └──────► db (PostgreSQL/PostGIS)
                             └──────────► eigene DBF-Instanz (optional: Bahnhofstafeln, Verspätungen)
worker ──► db, router, Push-Dienste der Browser, SMTP
backup ──► db  (tägliche pg_dump-Sicherung)
Host: infra/router/auto-update.sh baut neue Fahrplanstände und schaltet geprüft um
```

## Dienste

| Dienst | Aufgabe |
|---|---|
| `api` | HTTP-Schnittstelle unter `/api`, liefert die gebaute Web-App, Kartenkacheln (`/tiles`) und Schriften (`/glyphs`) vom selben Ursprung. Konten, Meldungen, Freunde, Spielstand, Abgleich mit DBF |
| `worker` | Losgeh-Erinnerungen und Push-Versand, Einladungen per Push, Importe (Haltestellenindex, Bahnsteige, Überwege, Umgebung), Kommandozeile (`apps/worker/src/cli.ts`) |
| `router` | [MOTIS](https://github.com/motis-project/motis) mit Deutschlandprofil (`infra/router/config.de.yml`), nur intern erreichbar |
| `db` | PostgreSQL 17 mit PostGIS; getrennte Rollen für API, Worker und Sicherung |
| `migrate` | spielt beim Start neue Migrationen aus `db/migrations/` ein (Sperre verhindert parallele Läufe) und beendet sich |
| `backup` | tägliche Sicherung mit Aufbewahrungsfrist |

## Datenstände

Ein Datenstand umfasst den MOTIS-Index (aus OSM-Extrakt und GTFS) und den Haltestellenindex in der Datenbank (`snapshot`, `stop`, `bahnsteig`). Neue Stände werden neben dem aktiven gebaut, geprüft und per Link umgeschaltet; der vorige bleibt als Rücksprung (`infra/router/aktivieren.sh`, `stand-umschalten.sh`). Haltestellen-IDs des Feeds sind nicht über Stände hinweg stabil; gespeicherte Favoriten und Fahrten nutzen deshalb Name und Koordinate.

## Soll- und Live-Daten

- **Sollfahrplan:** deutschlandweiter Fahrplan (GTFS) im Router. Fahrzeugpositionen auf der Karte werden aus Fahrplan und Linienverlauf berechnet, nicht gemessen; die App kennzeichnet das.
- **Live:** optional aus einer eigenen DBF-Instanz für Bahnhöfe (Verspätung, Ausfall, Hinweise, Gleis). Die API gleicht Abfahrten nur bei eindeutiger Zuordnung ab, merkt sich Verspätungen je Fahrt für begrenzte Zeit und verschiebt damit Tafeln, Fahrtverläufe und simulierte Fahrzeuge. Ohne Live-Eintrag gilt „Fahrplan“.
- **Fahrzeugabruf:** Die API fragt den Router in einem festen Kachelraster (0,2° × 0,3°) und schmalen Zeitfenstern ab; verspätete Fahrten bekommen eigene Fenster. Alle Nutzer im selben Gebiet teilen sich je Kachel und Minute einen Abruf, höchstens vier laufen gleichzeitig. Lehnt der Router einen Abruf wegen zu vieler Fahrten ab, wird die Kachel geteilt; fällt nur ein Teil aus, kommt der Rest.
- **Fahrgastmeldungen:** eigene Kategorie, nie als amtliche Störung dargestellt; Moderation durch die Verwaltung, Antworten von Verkehrsunternehmen möglich.

Jeder Live-Wert trägt Quelle, Beobachtungszeit und Gültigkeit (`packages/contracts`).

## Web-App

- React mit MapLibre GL; Fahrzeuge bewegen sich in einer eigenen DOM-Ebene über der Karte (Bewegung durch den Compositor des Browsers, Rechnen nur bei neuen Zielpunkten).
- Zeitgeber ruhen, solange die App im Hintergrund ist.
- Begleitung, „Meine Fahrten“, Spielstand und Figur liegen im Gerätespeicher; mit Anmeldung optional im Konto gesichert (Opt-in).
- **Aktualisierung:** Der Service Worker (`apps/web/public/sw.js`) hält nur die App-Shell offline vor, nie `/api`- oder Kachelantworten. `apps/web/src/version.ts` erkennt eine neu ausgelieferte Version am Bundle-Namen und lädt neu, sobald niemand etwas eingibt.
- **Versionsanzeige:** Version aus der `package.json` im Wurzelverzeichnis, Revision aus `RADAR_REVISION`/`SOURCE_COMMIT`/Git, beide beim Build eingesetzt (`apps/web/vite.config.ts`, `apps/web/src/appVersion.ts`).
- Zweiter Einstieg `/installieren/`: Installationsanleitung mit Geräteauswahl und QR-Code.

## Datenmodell (Auszug)

| Bereich | Tabellen | Aufbewahrung |
|---|---|---|
| Datenstand | `snapshot`, `stop`, `bahnsteig`, `ueberweg`, `umgebung` | je Stand, alte Stände werden aufgeräumt |
| Konten | `konto`, `einladung`, `login_token`, `sitzung`, `zugang_anfrage`, `sperre` | Anmeldecode 15 min, einmalig; Konten bis zur Löschung |
| Meldungen | `meldung`, `meldung_stimme`, `meldung_antwort`, `moderation` | Meldungen 7 Tage, Moderation 30 Tage |
| Begleitung und Push | `wache`, `wache_live`, `konto_push` | bis Ende der Reise; Opt-out löscht Abo und Aufträge |
| Konto-Sicherung (Opt-in) | `konto_fahrt`, `konto_spiel`, `konto_outfit`, `konto_heimat`, `konto_profil` | bis zur Löschung durch die Person |
| Freunde | `freund_code`, `freundschaft`, `standort_live`, `fahrt_geteilt`, `gemeinsam_fahrt`, `funken_geschenk` | Standort teilen nur aktiv und befristet |
| Spiel | `kiez_oeffentlich`, `kiez_verkauf`, `kiez_meldung`, `extra_freischaltung`, `kofi_eingang` | |
| Betrieb | `betrieb`, `betrieb_einstellung`, `nutzung_tag`, `leistung_messung`, `leistung_alarm`, `fehlerbericht`, `app_geheimnis`, `schema_migration` | |

Alle Zeitstempel in UTC mit Zeitzone; der Betriebstag wird getrennt in der Zeitzone des Feeds geführt. GTFS-Zeiten über 24:00 gelten als Sekunden seit Betriebsbeginn.

## Datenschutz im Entwurf

- Exakte Position und Richtungsverlauf nur flüchtig auf dem Gerät. Für genaue Fußwege erhält der eigene Router Start und Ziel kurzzeitig, ohne Protokollierung von Body, Query oder Kachelpfaden.
- Kein Analyse-SDK; Schriften, Ortssuche und Kacheln vom eigenen Server.
- Berechtigungen werden bei der jeweiligen Aktion getrennt erklärt. Standortfreigabe, Push, Fahrgastmeldung und offizielle Störung sind vier getrennte Entscheidungen.
- Sitzungs-Cookies `Secure`, `HttpOnly`, `SameSite`; Origin-Prüfung bei schreibenden Anfragen; Begrenzung von Anmelde- und Meldeversuchen. Die Antwort auf eine Anmeldeanfrage verrät nicht, ob eine Adresse registriert ist.
- Ein Ausfall braucht einen expliziten Status; die App zeigt Wartung („Update läuft“) und fehlende Live-Daten ausdrücklich an.
