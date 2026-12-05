# 0027 – Wirtschaftsplan, Umgebungsdaten (OSM), Kiez-Moderation, Tagesaufgaben, Umhänge und Begleiter

- **Datum:** 05.12.2026
- **Auslöser:** Rückmeldung: Kann man in der eigenen Stadt kaufen? Was macht man damit, verfällt alles nach 2 Wochen? Schals sollten nicht verfallen (einmal kaufen und anziehen). Mengen, die man stückweise verkauft? Ein schlüssiger Wirtschaftsplan. Später Spezial-Läden wie Friseur (Frisuren je Stadt, Grund- und Spitzenfarbe).

## Wirtschaftsplan (Kreislauf)
1. **Verdienen** (Kern, ehrliches Mitfahren): Fahrten, „Alles gut?“, Funkenfunde, Wochen- und Tagesaufgaben, Serie.
2. **Kiez** (Bonus, gedeckelt 30/Tag, nur wenn in den letzten 7 Tagen mitgefahren): Gebäude, Wartende, Stand. Faktoren: Platz, Verkehr, Wohlfühlen (≤ +20 %), Genießen (≤ +10 %).
3. **Ausgeben:** Kiez-Teile, Ausrüstung (Antenne), Ausstattung (Hüte, Umhänge, Begleiter), Einkäufe in fremden Kiezen.
4. **Handel** (Kreislauf zwischen Spielern): In fremden Kiezen kaufen → Rucksack → genießen, sammeln oder ab Markthalle weiterverkaufen (nur Ware aus ≥ 50 km). Verkäufer-Einnahmen gedeckelt (40/Tag).

### Warenarten
| Art | Haltbar | Nutzen |
|---|---|---|
| Getränk | 3 Tage | genießen / handeln |
| Blumen | 4 Tage | aufstellen / handeln |
| Essen | 7 Tage | genießen / handeln |
| Süßes | 21 Tage | genießen / handeln |
| Andenken (Fanschal, Filmplakat, Programmheft, Badeente, Luftballon, Postkarte) | nie | einmal besitzen; Fanschal trägt die Figur; nicht handelbar |

- **Auch in der eigenen Stadt kaufen:** ja – zum Sammeln (Sammelbuch: erstes Mal je Spezialität/Andenken +10 ✦), Genießen (+5 % Kiez-Einnahmen für 24 h, höchstens 2 gleichzeitig) und um Nachbarn zu unterstützen. Geld verdient man mit **Transport** (≥ 50 km).
- **Mengen:** Mit Markthalle kauft man **Kisten** (5 Stück zum Preis von 4) und verkauft stückweise. Der Server führt den **Bestand** der Handelsware (Gerät meldet die Menge, bereits verkaufte, noch nicht abgeholte Stücke werden abgezogen; jeder Kauf zieht ab) – kein Überverkauf.
- **Spezial-Läden (geplant):** je Kiez-Platz Auswahl zwischen Gebäuden (Kiez-Inventar). Erster Spezial-Laden **Friseur**: Frisuren, die es nur in bestimmten Städten gibt, mit Grund- und optionaler Spitzenfarbe, dauerhaft (wie Andenken).

## Umgebung (OSM, ODbL)
- `osmium tags-filter` aus `germany-20261204.osm.pbf` (50 s): `nwr/amenity=cinema,university,college,theatre,marketplace nwr/leisure=stadium,swimming_area,water_park nwr/natural=beach nwr/tourism=zoo,attraction,museum,theme_park`, Export geojsonseq, `radar-worker umgebung-import` (3 s), Tabelle `umgebung` (Migration 014).
- 33.936 Merkmale: Sehenswürdigkeit 8.970 (nur mit Wikipedia/Wikidata), Badestelle 10.454, Hochschule 3.739, Theater 2.902, Stadion 2.680, Markt 2.227, Kino 1.433, Zoo 1.068, Freizeitpark 463.
- `GET /api/umgebung` (Position auf ~100 m gerundet) liefert je Art das nächste Objekt im Umkreis von 800 m; das Gerät speichert es eine Woche am Heimathalt. Beispiel Augustusplatz: Ägyptisches Museum 98 m, Oper 153 m, Gewandhaus 160 m, Universität 177 m.
- Neue Umgebungsprodukte: Pausenbrezel/Programmheft (Theater), Frisches Obst (Markt), Luftballon (Freizeitpark), Badeente/Wassereis (Badestelle).
- **Bei neuem OSM-Auszug:** Extrakt + `umgebung-import` neu ausführen.

## Moderation
- „Kiez melden“ im Besuch (einmal je Person). Ab 3 Meldungen automatisch ausgeblendet. Moderation (Rolle moderator/admin) sieht alle geöffneten Kieze, gemeldete zuerst, und kann ausblenden/freigeben (Freigeben löscht die Meldungen). Besitzer sieht den Hinweis und kann den Spitznamen ändern.

## Tagesaufgaben, Umhänge, Begleiter
- 3 Tagesaufgaben je Tag (für alle gleich, verschiedene Zähler: Fahrt, „Alles gut?“, Fund, Einkauf im fremden Kiez, Kasse leeren, Genießen), 5–12 ✦, alle drei +10 ✦.
- Umhänge (rot, Regenbogen, Sternenhimmel, Vampir zu Halloween; Gold nur für 20 Sammelbuch-Einträge) und Begleiter (Spatz, Katze, Hund; Bahnhofsdackel nur für 100 Fahrten) im Inventar des Editors – reine Optik.

## Messwerte
- Tests 278/278 (neu: Andenken/Sammelbuch/Kiste/Genießen/Haltbarkeit, Tagesaufgaben, Ausstattung; Integration: Kisten-Preis, Bestand, kein Überverkauf, Melden, Moderation, Sperre).
- Browser: Genießen 15,2 → 15,9 ✦/Tag; Markthalle am Augustusplatz verkauft Lebkuchen, Leipziger Lerchen, Popcorn; Figur mit Sternenhimmel-Umhang, Fanschal und Hund. Geräteprüfung 12/12.
