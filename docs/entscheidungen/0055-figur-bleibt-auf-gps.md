# 0055 – Figur bleibt auf der GPS-Position

Datum: 2026-12-07 · Kennung: 0055

## Fehler

Testrückmeldung: Die Figur stand oft deutlich neben dem eigenen GPS-Punkt, herausgezoomt schlimmer. Auf dem Screenshot sind es etwa 30 × 57 Pixel.

## Ursache

1. **Messung fiel in Kartenbewegungen:** Den Versatz, der die Figurenmitte auf die Position legt (0042), maß die App einmal gegen die Karte und merkte ihn sich für immer. Fiel diese erste Messung in ein Einpassen oder Zoomen, verschoben sich Karte und Figur zwischen den beiden Messpunkten, und der falsche Versatz blieb.
2. **Ausweichen auch herausgezoomt:** Liegt ein Haltestellen-Symbol unter der Figur, rückt sie zur Seite. Herausgezoomt liegen fast immer Symbole in der Nähe, also wich die Figur fast immer aus.

## Lösung

- **Versatz neu gemessen:** Er wird jetzt bei jedem Platzieren aus dem Marker-Element und der Figurengrafik im selben Moment gemessen. Beide bewegen sich gemeinsam, deshalb stören Kartenbewegungen nicht mehr.
- **Ausweichen nur nah herangezoomt:** erst ab Zoom 15 und nur, wenn ein Symbol in 16 px Umkreis liegt (vorher 22 px). Die Figur rückt dann 30 px zur Seite, ein Punkt markiert die echte Position. Weiter draußen bleibt sie immer auf der Position.
- Gilt für die Figur im Radar und in der Begleitung. Im Fahrzeug bleibt die Fahrzeugmitte auf der Linie.

## Tests (iPad quer, Wechsel der Zoomstufen per `flyTo`, gemessen 1,5 s danach)

| Ansicht | Zoom 10–14 | Zoom 15–17,5 mit Haltestelle unter der Figur |
|---|---|---|
| Radar | 1 px Abstand der Figurenmitte zum GPS-Punkt | 30 px, mit Punkt |
| Begleitung | 1 px | 30 px, mit Punkt |

Vorher lag der Abstand bei 30 px, obwohl gar kein Ausweichen nötig war. Typcheck ok, keine Seitenfehler.
