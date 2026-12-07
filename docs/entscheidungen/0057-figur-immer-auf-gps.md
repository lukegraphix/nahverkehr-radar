# 0057 – Figur immer genau auf dem GPS-Punkt, kein Ausweichen

Datum: 2026-12-07 · Kennung: 0057 (ersetzt das Ausweichen aus 0042 und 0055)

## Rückmeldung

Auf dem iPhone stand die Figur deutlich neben dem GPS-Punkt, etwa 58 CSS-Pixel darunter, sowohl im Radar als auch in der Begleitung. Beim Herauszoomen wirkte es schlimmer. Wunsch: Die Figur liegt immer auf dem GPS-Punkt. Ein Ausweichen vor Haltestellen-Symbolen verwirrt beim Navigieren.

## Ursache

Der Versatz zur Figurenmitte wurde gemessen (0042: einmal gegen die Karte, 0055: aus Marker und Grafik). WebKit liefert für die Grafik (`overflow: visible`, Mütze, Aura, Animationen) einen anderen Rahmen als Chromium. Daraus entstand auf dem iPhone ein falscher Versatz. Das Ausweichen kam noch hinzu.

## Lösung

- **Keine Messung, kein Ausweichen:** Der Marker hängt mit `anchor: "center"`. Element und Grafik sind gleich groß (`.figur` 46 × 59 px, es ist immer genau eine Grafik sichtbar: Figur oder Fahrzeug). Damit liegt die Grafikmitte ohne Rechnung genau auf dem Punkt.
- Gilt für die Figur im Radar und in der Begleitung, im Fahrzeug für die Fahrzeugmitte auf der Linie.
- Entfernt: `platzieren`, `mitteMessen`, der Zoom-Abgleich und der kleine Ersatzpunkt.
- Haltestellen-Symbole können unter der Figur liegen. Die Figur hat Vorrang, die Haltestelle bleibt antippbar, sobald man näher zoomt.

## Tests

Abstand der Figurenmitte zum projizierten GPS-Punkt nach `flyTo` auf Zoom 10, 12, 14, 15,5, 17 und 18,5:

| Browser | Abstand |
|---|---|
| Chromium (iPad quer) | 0/0 px bei allen Stufen |
| WebKit (iPhone 15) | 0/0 px bei allen Stufen |

Typcheck ok, keine Seitenfehler.
