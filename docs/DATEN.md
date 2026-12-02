# Datenquellen und Selbsthosting

| Baustein | Aufgabe | Vor Aktivierung prüfen |
|---|---|---|
| DELFI Timetable GTFS | Nationale Sollzeiten, Betriebskalender, Linien, Halte, Verläufe soweit vorhanden | Bezug/Registrierung, konkreter Feed, Lizenz, Attribution, Datenzeitraum, Importgröße |
| DELFI-Realtime GTFS-RT Trip Updates | Ankunfts-/Abfahrtsprognosen, Ausfälle soweit gemeldet | Zugang, Aktualität, Betreiberabdeckung, Abgleich mit genau passendem Sollfeed |
| db-infoscreen (früher db-fakedisplay) | Abfahrtstafel für einzelne Stationen als Ergänzung | eigene Installation, Backend und Quellenbedingungen; JSON-Vertrag anhand realer Antworten verifizieren |
| Regionale Betreiber / GTFS-RT VehiclePositions und Alerts | Gemeldete Fahrzeugpunkte, Bewegung und Störungsmeldungen | explizite Rechte, Fahrtzuordnung, Zeitstempel, Geltungsbereich; Quelle je Betreiber zuschaltbar |
| OSM + MOTIS | Fußwege, Deutschlandrouting, Adressen und kartografische Grundlage | Deutschlandextrakt, Attribution, Lizenzhinweise und Bedingungen für abgeleitete Datenbanken; eigener Kachelbetrieb |
| Fahrgastmeldungen | Lokale Zusatzinformation | Verfallsfrist, eindeutige Fahrt/Halt, unabhängige Bestätigung, Moderation |

Nationale Soll- und Prognosedaten sind katalogisiert. Aktive Zugangsdaten, konkrete Lizenzfassungen, aktuelle Betreiberabdeckung und echte Fahrzeugpositionsfeeds sind auf der Zielinstanz zu prüfen. Für Fernverkehr eine Fernverbindung samt ICE/IC im aktiven Feed nachweisen; bei Lücke eine zulässige kompatible Quelle anbinden und Dubletten prüfen. Eine Feed-Lücke kenntlich machen. LVB/PVG eignen sich als gezielte Ergänzung nach Vergleich. Fehlender Live-Eintrag bedeutet „Fahrplan“, eine abgelaufene Prognose „letzter Stand …“. Ein übersprungener Halt ist kein Gesamtausfall. Textwarnungen können mehrere Linien oder nur einen Zeitraum betreffen.

## Eigene DBF-Instanz anbinden
Eine eigene Instanz wird über `DBF_BASE_URL` angebunden (z. B. https://dbf.example.org). Fremde Installationen setzen DBF_BASE_URL auf ihre **eigene** Instanz. Weder eine fremde Domain noch der öffentliche Upstream dienen als Produkt-Standard. Im Sollfahrplan-Modus ist der Radar ohne DBF nutzbar; für die DBF-Funktionen gehört der Dienst zu den Voraussetzungen. Upstream separat betreiben; unter Linux/Docker z. B. zunächst intern unter Port 8092, für lokale Tests Host-Port nur an Loopback binden. Das Upstream-README beschreibt das Containerimage derfnull/db-fakedisplay, Templates für Impressum und Datenschutz sowie Backend-Konfiguration. Passenden Digest nach Funktionstest pinnen. Für einen separaten Container bedeutet localhost den Container selbst; per internem DNS oder eigener HTTPS-Adresse verbinden.

In einem bewusst ausgewählten Bahnhof dessen URL aus der eigenen DBF-Oberfläche übernehmen und mit Accept: application/json und version=3 abrufen. Stabile v3-Tafeln sind für IRIS/HAFAS dokumentiert, andere Backends brauchen eigene Vertragstests. Beispiel im Terminal (URL auf tatsächlich gefundenen Stationspfad setzen):
```bash
curl --fail --max-time 10 -H 'Accept: application/json' --get --data-urlencode 'version=3' --data-urlencode 'limit=10' "$DBF_STATION_URL"
```
Pro Station frühestens nach 60 s neu anfragen, gleichzeitige Anfragen bündeln, globales Budget und Retry-After respektieren. Provider-Limits zusätzlich prüfen. Keine nationale Stationsabfrage in Schleife. Fehlerquote und Latenz je Provider aggregieren. Ausgewählte synthetische Vertragsbeispiele ins Repo, keine kompletten fremden Feeds hinein. Nur sehr sichere Identität (externe ID/Crosswalk, Zeit, Richtung, Halt, Betriebstag) zusammenführen. Mehrdeutiges separat anzeigen oder weglassen.

## Betreiberbedarf
Linux-Host mit Docker Compose, private persistente Volumes, ausreichender Platz für Import, zwei Datenstände und Backups, DNS+HTTPS, eigene DBF-Instanz für deren Zusatzdaten, berechtigter Feedzugang, SMTP für Magic Links, eigener VAPID-Schlüssel für Push. Bandbreite, Datenspeicher, Mail und Backups können Geld kosten. Auf Ubuntu zuerst mit identischem Deutschlandprofil benchmarken. Reicht der Live-Server-Host nicht, Import auf der VM erstellen und geprüfte, lizenzrechtlich zulässige Artefakte privat zum Live-Host übertragen. Reicht dessen Laufzeit-RAM nicht, vor Freigabe Ressourcen anpassen.

## Primärquellen und Spezifikationen (Recherche 02.12.2026)
- Deutschlandfahrplan: https://data.gov.de/suche/daten/delfi-timetable-gtfs
- DELFI-Prognosen, Katalog (Titel „DELFI-Realtime GTFS-RT Trip Updates“): https://data.gov.de/suche?publisher=DELFI+e.V.&tags=echtzeitdaten
- Regionale Fahrpläne: https://opendata.leipzig.de/dataset/?organization=lvb und https://www.govdata.de/ (Suche „PVG Burgenlandkreis“).
- DBF und Betrieb: https://github.com/derf/db-fakedisplay ; JSON-Vertrag: https://dbf.finalrewind.org/Helpup
- GTFS-Semantik: https://gtfs.org/documentation/realtime/reference/
- Router: https://github.com/motis-project/motis ; Kartenclient: https://maplibre.org/maplibre-gl-js/docs/
- Kartenrechte: https://www.openstreetmap.org/copyright ; Deutschlandextrakt: https://download.geofabrik.de/europe/germany.html
- GPS und Push: https://www.w3.org/TR/geolocation/ und https://webkit.org/blog/13878/
- Datenschutzgrundlagen: https://eur-lex.europa.eu/eli/reg/2016/679/oj
- Betrieb: https://coolify.io/docs/applications/choose-deployment-method und https://code.claude.com/docs/en/remote-control
- Agenten: https://code.claude.com/docs/en/sub-agents
