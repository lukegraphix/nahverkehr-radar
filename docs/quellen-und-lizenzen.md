# Quellen und Lizenzen

Geprüft am 06.12.2026 an der jeweiligen Originalquelle (Links unten). **Keine Rechtsberatung:** Wer eine Instanz betreibt, prüft die Bedingungen für die eigene Nutzung selbst; Lizenzen können sich ändern. In der App stehen die Pflichtangaben unter `/quellen.html` (Anmeldeseite und Einstellungen → Über / Selbst hosten) und als Kartenhinweis.

## Eigener Code
Nahverkehr-Radar: **AGPL-3.0-only** ([LICENSE](../LICENSE)). Wer die Software über ein Netzwerk anbietet, muss den Nutzern den Quellcode der laufenden Version anbieten (§ 13). Die App verlinkt ihn; bei eigenen Änderungen `QUELLCODE_URL` auf den eigenen Fork setzen.

## Daten

| Quelle | Verwendung | Lizenz / Bedingungen | Pflichtangabe | Beleg |
|---|---|---|---|---|
| Deutschlandweiter Sollfahrplan der DELFI e.V., als GTFS von gtfs.de (`de_full`) | Haltestellen, Linien, Fahrten (Router und Haltestellenindex) | Creative Commons 4.0 (Namensnennung, CC BY 4.0) | Herausgeber und Lizenz nennen, Änderungen kenntlich machen (Daten werden für das Routing umgewandelt) | <https://gtfs.de/de/feeds/de_full/>, <https://creativecommons.org/licenses/by/4.0/deed.de> |
| OpenStreetMap (Deutschland-Extrakt von Geofabrik) | Straßen und Fußwege, Adresssuche, Kartenkacheln, Bahnsteige, Überwege, Umgebung | Open Database License (ODbL) 1.0 | „© OpenStreetMap-Mitwirkende“ mit Link; abgeleitete Datenbanken unter ODbL | <https://www.openstreetmap.org/copyright>, <https://download.geofabrik.de/europe/germany.html> |
| Eigene db-infoscreen-Instanz (optional, `DBF_BASE_URL`) | Bahnhofstafeln, Verspätungen und Ausfälle an Bahnhöfen (Gleis, Hinweise) | Software AGPL-3.0 (eigenständiger Dienst); Daten der jeweiligen Anbieter | Hinweis auf die Quelle der Tafel | <https://github.com/derf/db-fakedisplay> |

Weitere Echtzeitquellen (z. B. GTFS-Realtime) sind nicht eingebunden. Ohne Live-Eintrag kennzeichnet die App Planzeiten; Fahrzeugpositionen werden aus dem Fahrplan berechnet, nicht gemessen.

## Software und Schriften (außerhalb von npm)

| Komponente | Verwendung | Lizenz | Beleg |
|---|---|---|---|
| MOTIS (v2.11.4) | Routing, Geokodierung, Kacheln (eigener Container) | MIT | <https://github.com/motis-project/motis/blob/master/LICENSE> |
| MapLibre GL JS | Kartendarstellung im Browser | BSD-3-Clause (enthält Teile unter weiteren freien Lizenzen, siehe Datei) | <https://github.com/maplibre/maplibre-gl-js/blob/main/LICENSE.txt> |
| Noto Sans | Schrift der Kartenbeschriftung (vom eigenen Server) | SIL Open Font License 1.1 | <https://github.com/notofonts/latin-greek-cyrillic/blob/main/OFL.txt> |
| PostgreSQL / PostGIS (Container-Images, unverändert) | Datenbank | PostgreSQL License / GPL-2.0-or-later | <https://www.postgresql.org/about/licence/>, <https://github.com/postgis/postgis/blob/master/LICENSE.TXT> |

Laufzeit-Abhängigkeiten aus npm (135 Pakete; MIT, ISC, BSD, Apache-2.0, BlueOak-1.0.0, MPL-2.0 für `web-push`): [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md), erzeugt mit `scripts/node.sh node scripts/lizenzen.mjs`. Alle sind mit AGPL-3.0 vereinbar.

## Grafiken
Logo, Symbole, Fahrzeug- und Spielgrafiken sind eigene Werke dieses Projekts (AGPL-3.0, wie der Code). Neue fremde Grafiken nur mit geprüfter Lizenz und Eintrag hier.

## Bei Änderungen
- Neue Datenquelle oder Komponente: Zeile hier ergänzen (Lizenz an der Originalquelle prüfen, Link, Datum) und `/quellen.html` anpassen.
- Neue npm-Abhängigkeit: `scripts/node.sh node scripts/lizenzen.mjs` und das Ergebnis committen.

## Weitere Primärquellen und Spezifikationen
- Deutschlandfahrplan (DELFI): <https://data.gov.de/suche/daten/delfi-timetable-gtfs>
- DELFI-Prognosen (GTFS-RT, nicht eingebunden): <https://data.gov.de/suche?publisher=DELFI+e.V.&tags=echtzeitdaten>
- db-infoscreen, JSON-Schnittstelle: <https://github.com/derf/db-fakedisplay>
- GTFS-Realtime-Referenz: <https://gtfs.org/documentation/realtime/reference/>
- MOTIS: <https://github.com/motis-project/motis>, MapLibre: <https://maplibre.org/maplibre-gl-js/docs/>
- Geolocation und Web Push: <https://www.w3.org/TR/geolocation/>, <https://webkit.org/blog/13878/>
- DSGVO: <https://eur-lex.europa.eu/eli/reg/2016/679/oj>
