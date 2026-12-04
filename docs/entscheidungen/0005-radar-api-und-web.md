# 0005 – Paket 2: Radar-API, Haltestellenindex, DBF-Adapter und Web-App

- **Datum:** 04.12.2026, 16:30–18:30 MEZ
- **Branch:** `feature/daten-import`
- **Datenstand:** `20261204-gtfsde` (Router und Haltestellenindex gemeinsam)
- **Legende:** ✅ gemessen · 📄 laut Quelle · ❓ offen

## Entscheidungen
1. **Ereignisse liefert der Router, nicht die Datenbank.** MODELL.md sieht `trip_instance`/`stop_event` in PostgreSQL vor. Für 49 Mio. Halteereignisse je Stand wäre das ein zweiter, großer Import. MOTIS beantwortet Abfahrten aus demselben Datenstand in 2–3 ms (0004). PostGIS hält deshalb nur den **Haltestellenindex** (Umkreis, Name, Steig, Verkehrsmittel, stabiler Schlüssel). `stop_event` kommt erst, wenn Fahrgastmeldungen (Paket 5) eine eigene Fahrtidentität in der DB brauchen.
2. **Umkreissuche über PostGIS, Abfahrten je Station über MOTIS.** MOTIS gruppiert Bahnhöfe anders als der Feed, Leipzig Hbf liegt z. B. oben und „tief“ getrennt vor. Die API fragt deshalb jede Station (`parent_id IS NULL`) im Umkreis einzeln ab: höchstens 40 Stationen, 8 Anfragen parallel.
3. **Radar-Übersicht begrenzt je Halt, Linie und Richtung auf die nächsten 2 Abfahrten**, insgesamt höchstens 500. Vorher schnitt eine Grenze von 300 Ereignissen das Fenster in Berlin nach 5 von 30 Minuten ab ✅. Die Stationstafel (`/api/board`) bleibt vollständig.
4. **Fernverkehr wird über die Gattung im Liniennamen erkannt** (`packages/contracts/src/verkehrsmittel.ts`), weil der Feed alle Züge als `route_type 2` führt.
5. **DBF nur auf `/api/board`**, also für eine konkrete Station auf Nachfrage. Je Station gilt ein geteilter Cache von 60 s, dazu ein Budget von 20 Abrufen pro Minute, Retry-After wird beachtet, und Fehler werden ebenfalls zwischengespeichert, damit keine Wiederholungsschleife entsteht. Übernommen wird ein DBF-Wert nur, wenn Gattung, Linie und Planminute auf beiden Seiten genau einmal vorkommen. Ersatzbusse und Abfahrten ohne Echtzeit liefern keine Prognose. Befund ✅: Das erste Wort im DBF-Feld `train` ist teils ein Betreiberkürzel (`ABR RB25`, `EB RB76`) statt der Gattung. Nach der Korrektur wurden in Weißenfels 8 von 8 und in Leipzig Hbf 13 von 18 Bahnabfahrten zugeordnet.
6. **Datenschutz:**
   - Die Position wird im Browser und nochmals in der API auf etwa 100 m gerundet (`zelle()`).
   - Logs enthalten nur Methode, Routenmuster und Status, ohne Query-String. Das prüft ein Test.
   - Kachel- und Schriftrouten loggen gar nichts.
   - Es gibt keine Anfragen an Drittanbieter (Playwright: `fremdeHosts: []`).
   - Ein Service Worker cacht nur die App-Shell, nie `/api` oder `/tiles`.
   - Die Sicherheitsheader enthalten CSP und `Permissions-Policy`.
7. **Kartenkacheln und Schriften kommen aus MOTIS und werden über die API ausgeliefert.** MOTIS gibt Kacheln nur mit `Accept-Encoding: gzip` heraus (sonst HTTP 501 ✅). Die API reicht sie deshalb komprimiert durch. Der Kartenstil ist eigen und auf die MOTIS-Layer abgestimmt (`land`, `streets.kind`, `place_labels` …).
8. **MapLibre 6** braucht `setWorkerUrl` und einen von Vite gebündelten ES-Worker. Ohne das bleibt die Karte leer („Worker failed to load“ ✅).

## Messwerte ✅ (API über Compose, warm, 04.12.2026 ca. 17:00 MEZ, „jetzt“)
| Region | `/api/nearby` | Halte | Ereignisse (Spanne) | `/api/board` mit DBF |
|---|---|---|---|---|
| Weißenfels (Sachsen-Anhalt) | 78 ms | 25 | 57 (30 min) | 257 ms, 8/8 DBF |
| Leipzig Augustusplatz | 64 ms | 32 | 340 (30 min) | – |
| Berlin Alexanderplatz | 50 ms | 25 | 278 (30 min) | – |
| München Marienplatz | 58 ms | 34 | 389 (30 min) | – |
| Schönecken, Eifel (ländlich) | 11 ms | 4 | 3 | – |
| Leipzig Hbf | 54 ms | 26 | 328 | 302 ms, 13/18 DBF |
| Fahrtdetail IC 56 | 6–20 ms | 9 Halte | Verlauf geroutet | – |

- Antwortgröße `/api/nearby` in der Innenstadt: 130–175 KB unkomprimiert.
- Haltestellenindex: 693.898 Halte, Import 296 s, 582 MB Spitzen-RAM, 229 MB Tabelle plus Indizes. Eine Umkreisabfrage dauert 12 ms bei kaltem Cache.
- Betrieb über Compose: `api` 120 MB RAM, `db` 170 MB, `router` 4,1 GB.
- Web-Bundle: 371 KB gzip (überwiegend MapLibre) plus 524 KB Worker. Die API komprimiert statische Dateien noch nicht.

## Tests ✅
- `scripts/node.sh npx vitest run`: **68 bestanden**. Abgedeckt sind Vertrag, Abbildung, DBF-Grenzfälle (Mitternacht, Sommerzeit, mehrdeutige Zuordnung, Ersatzbus, Betreiberkürzel, Budget, Retry-After, Fehler-JSON) und die API-Endpunkte (Validierung, Routerausfall, abgelaufener Fahrplan, Datenschutz-Logs).
- `scripts/test-integration.sh`: zusätzlich 5 PostGIS-Tests (Import, Vererbung der Verkehrsmittel, Umkreis, aktiv/vorher/verworfen, Rücksprung), alle bestanden.
- `python3 -I tests/abnahme/paket2_regionen.py --api http://127.0.0.1:4300`: **bestanden**.
- Playwright im Container `mcr.microsoft.com/playwright:v1.65.2-noble`, iPhone 15 und iPad Pro 11 quer: Standort, Liste (334 Zeilen), Fahrtdetail (30 Halte), keine Konsolenfehler, keine fremden Hosts. Hinweis: Headless-Chromium rendert WebGL ohne `--use-angle=swiftshader` stellenweise weiß. Das ist ein Testartefakt, kein App-Fehler.

## Offene Punkte
- **Kein Einladungsschutz:** `ACCESS_MODE=invite` ist noch nicht umgesetzt (Paket 5). Der Stack darf bis dahin nur an Loopback bzw. im Tailnet laufen. `compose.dev.yaml` bindet ausschließlich 127.0.0.1.
- **Test auf echten Geräten** (iPhone/iPad, VoiceOver, große Schrift) durch den Betreiber. Internes HTTPS ist seit 04.12.2026 eingerichtet: `tailscale serve --bg --https=4300 http://127.0.0.1:4300` (nur Tailnet, kein Funnel), Let's-Encrypt-Zertifikat für `dev.tailnet.example` ✅. Der Betreiber hat `developer` als Tailscale-Operator gesetzt.
- **Router und Haltestellenindex werden noch getrennt umgeschaltet**: `infra/router/aktivieren.sh` und `radar-worker aktivieren`. Beide sollen in einen Befehl zusammengeführt werden. Bis dahin müssen beide nacheinander laufen.
- Mehrdeutige oder unzugeordnete DBF-Einträge werden weggelassen (DATEN.md). Eine getrennte Anzeige fehlt noch.
- „Zu Fuß erreichbar“ (gerouteter Fußweg statt Luftlinie), Haltestellensuche nach Namen und die Zielsuche kommen mit Paket 3.
- Die Fahrtansicht zeigt vergangene Halte blass, springt aber noch nicht zum aktuellen Halt.

## Befehle
```bash
# Abhängigkeiten, Typprüfung, Tests (Node nur im Container)
scripts/node.sh npm ci && scripts/node.sh npm run typecheck && scripts/node.sh npx vitest run
scripts/test-integration.sh

# Haltestellenindex für einen Stand (nach infra/router/import.sh)
NODE_ENV_FILE=<datei mit DATABASE_URL> scripts/node.sh npx tsx apps/worker/src/cli.ts halte-import <stand> <gtfs.zip> --profil <gtfs-profil.json>
NODE_ENV_FILE=<datei mit DATABASE_URL> scripts/node.sh npx tsx apps/worker/src/cli.ts aktivieren <stand>

# Gesamter Stack (Entwicklung, nur Loopback)
docker compose -f compose.yaml -f compose.dev.yaml up -d --build
python3 -I tests/abnahme/paket2_regionen.py --api http://127.0.0.1:4300
```
