# 0002 – DBF nur als Ergänzung, nationale Grundlage aus DELFI

- **Datum:** 03.12.2026
- **Status:** entschieden
- **Bezug:** [0001-bestand.md](0001-bestand.md), docs/DATEN.md, CLAUDE.md

## Frage
Kann der Radar ausschließlich auf der eigenen DBF-Instanz (`derfnull/db-fakedisplay`, https://dbf.example.org) aufbauen, ohne Konto bei opendata-oepnv.de bzw. DELFI?

## Entscheidung
Nein. Grundlage für Halte, Sollfahrplan und Routing ist der DELFI-GTFS-Feed, für Prognosen DELFI GTFS-RT, sobald der Zugang geklärt ist. DBF bleibt ein optionaler Zusatzdienst: Er liefert die Abfahrtstafel einzelner Stationen auf Nachfrage, zwischengespeichert und für alle Nutzer geteilt.

## Gründe (Messwerte aus 0001, Abruf 02.12.2026)
1. **Abdeckung:** Das Standard-Backend IRIS-TTS deckt nur Schiene im DB-Netz ab. Bus, Tram und U-Bahn gibt es nur über einzelne EFA/HAFAS-Verbünde. DBF schreibt selbst: „Ein Backend, welches Nah- und Fernverkehr in ganz Deutschland abdeckt, ist aktuell leider nicht verfügbar.“
2. **Kein Haltestellenindex:** DBF beantwortet nur Abfragen zu einer bekannten Station (Name/EVA/DS100). Halte im Umkreis mit Koordinaten braucht der PostGIS-Index aus GTFS.
3. **Kein Routing:** MOTIS braucht einen GTFS-Fahrplan plus OSM. DBF liefert nur Abfahrtstafeln.
4. **Abfragebudget:** Eine flächendeckende Abfrage aller Stationen über DBF wäre eine Serienabfrage gegen DB- und Verbundsysteme. DATEN.md verbietet Stationsschleifen, die Bedingungen der Anbieter vermutlich ebenso.
5. **Rechte:** Die AGPL-Lizenz von DBF deckt nur die Software ab. Für die Daten gelten die Bedingungen der jeweiligen Backends.
6. **Vertragsqualität:** IRIS-v3 liefert Zeiten als `HH:MM` ohne Datum und keine Fahrt-ID. Die HAFAS/VBB-Gegenprobe ergab HTTP 500.
7. **Release-Kriterium:** Der nationale Datenimport ist eine Bedingung für das Release (CLAUDE.md).

## Folgen
- Registrierung auf opendata-oepnv.de nur für die Benutzergruppe **DELFI** (Deutschlandfeed). Verbundzugänge erst bei konkretem Bedarf, also nach dem Abgleich in Paket 2.
- Ohne DBF bleibt der Radar im Sollfahrplan-Modus nutzbar. Fällt DBF aus, entfällt nur diese Fähigkeit, und die App zeigt einen expliziten Status.
- Für GTFS-RT eine Anfrage an DELFI bzw. die Mobilithek stellen (Zugang, Lizenz, Abrufintervall, Feed-Stand, ICE/IC).
