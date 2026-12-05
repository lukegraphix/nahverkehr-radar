# 0017 – Steige auf der Karte, Überwege am Fußweg

- **Datum:** 05.12.2026, ~11:40–12:20 MEZ
- **Auslöser (Testrückmeldung, Screenshot Begleitung Leipzig Felsenkeller, Tram 3):**
  - Der Fußweg läuft scheinbar mitten auf der Straße, man erkennt nicht, auf welche Straßenseite man muss.
  - Die Haltestelle ist auf der Karte nicht zu sehen.

## Befund (gemessen)
- **Fußweg:** MOTIS führt über die Straßenachsen „Zschochersche Straße“ und „Karl-Heine-Straße“. Dort sind Gehwege in OSM nur als Eigenschaft der Straße erfasst (`sidewalk=*`), nicht als eigene Wege. Gehwegseite und Überwege kennt der Router deshalb nicht. Das ist eine Frage der Kartendaten, kein App-Fehler. Wo Gehwege eigene Wege sind, folgt die Route ihnen.
- **Ziel des Fußwegs:** Er endet korrekt am **Steig 1** (GTFS-Kindhalt `de_a0zk`, 51.33236/12.338301). Die Haltestellen Felsenkeller haben vier Steige mit genauen Koordinaten. Die App zeichnete in Route und Begleitung aber keinen Haltepunkt, nur Linien.

## Umsetzung
- **Steig-Markierung (alle Verkehrsmittel):** Ein-, Um- und Ausstiege der Reise erscheinen auf der Karte am genauen Steig: Haltsymbol des Verkehrsmittels, Name, darunter „Einstieg · 3 → Sommerfeld · Steig 1“. Bei kleinem Zoom steht nur „Steig 1“ bzw. „Einstieg“. Die Beschriftung ist immer sichtbar, die Randfarbe passt zu Hell/Dunkel.
- **Überwege aus OSM:**
  - **Extrakt:** `osmium tags-filter n/highway=crossing n/railway=crossing` aus `germany-20261204.osm.pbf` (19 s), Import `radar-worker ueberwege-import` (17 s), Tabelle `ueberweg` (Migration 009, 86 MB).
  - **Bestand:** 522.736 Überwege, davon 134.539 Ampeln (45.866 mit Tonsignal), 56.420 Zebrastreifen, 85.017 markierte, 220.277 ungeregelte Querungen, 26.483 Gleisübergänge.
  - **Art aus den Tags:** `ueberwegArt()` liest `crossing`, `crossing:signals`, `crossing:markings` und `crossing_ref`.
- **API:** Jeder Fußweg einer Verbindung bekommt die Überwege höchstens 12 m neben dem Weg (`Fussabschnitt.ueberwege`, PostGIS `ST_DWithin`, höchstens 60). Fehlt die Tabelle, gibt es leere Listen.
- **Karte und Text:** Ab Zoom 15 erscheinen Ampel-, Zebra- und Querungssymbole. Im Fußweg steht z. B. „Überwege am Weg: 2 Ampeln (1 mit Ton) – auf der Karte markiert“, ohne geregelte Querung der Hinweis „bitte aufmerksam queren“.
- **Lizenz:** OSM-Daten (ODbL), die Quelle steht bereits auf der Quellenseite (Karte/Bahnsteige).

## Messung (Testweg, Leipzig-Plagwitz → Leipzig Hbf)
- Fußweg 114 m zu „Leipzig, Felsenkeller“, Steig 1.
- Überwege am Weg: 2 Ampeln an der Kreuzung Felsenkeller (eine mit Tonsignal) und eine ungeregelte Querung.
- **Karte (Playwright, iPhone 15, hell/dunkel, Zoom 17,6):** Steig-Markierung „Einstieg · 3 → … · Steig 1“ und beide Ampeln sichtbar, keine Fehler.

## Grenzen und Nächstes
- Ohne eigene Gehweg-Wege in OSM bleibt die Linie auf der Straßenachse. Die Ampel-Markierungen zeigen dann, wo man sicher quert.
- **Mögliche Verbesserung:** Im letzten Abschnitt eine Anweisung „an der Ampel queren“ erzeugen, wenn der Steig auf der anderen Seite einer Hauptstraße liegt. Das braucht die Straßenseite des Steigs, ist offen.
- **Bei neuem OSM-Auszug:** `ueberwege-import` neu ausführen (siehe 0004 §11).

## Tests ✅
- `ueberwegArt` 9 Fälle, Integration „nur bis 12 m, je Weg getrennt“.
- Gesamt 228/228, Geräte-QA 12/12. Danach Einladungsmodus aktiv.
