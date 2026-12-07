# 0058 – Figur gegen die Karte abgleichen (installierte iPhone-App)

Datum: 2026-12-07 · Kennung: 0058 (ergänzt 0057)

## Fehler

Auch nach 0057 stand die Figur in der installierten iPhone-App etwa 58 CSS-Pixel unter dem GPS-Punkt, sowohl im Radar (Mitte des Umkreises) als auch in der Begleitung (blauer Punkt). Der Abstand war bei jeder Zoomstufe gleich. Die Fassung aus 0042 hatte das ausgeglichen, ohne dass es aufgefallen war.

## Ursache

In der installierten App liegen DOM-Marker konstant um etwa die Höhe der Statusleiste (iPhone 15: 59 px) anders als das, was die Karte selbst zeichnet: Kreis, Punkt, Linien.

- In Playwright-WebKit und Chromium tritt das nicht auf. Dort ergab 0057 0 px.
- 0042 maß gegen das Kartenbild und glich den Abstand deshalb zufällig aus. 0055 und 0057 maßen ihn nicht mehr.

## Lösung

Die Figur wird gegen das Kartenbild abgeglichen. Ausgelöst wird der Abgleich durch jede Positionsänderung sowie `moveend` und `resize` der Karte. Er läuft so:

1. Den Kartenpunkt der Figur auf dem Bildschirm bestimmen: Lage der Karte plus `project`.
2. Mit der Mitte des Figuren-Elements vergleichen. Das Element ist fest 46 × 59 px. Die SVG-Grafik misst WebKit anders, deshalb wird sie nicht verwendet.
3. Den Unterschied als Versatz ausgleichen.

Das funktioniert unabhängig von der Ursache. Ohne Abweichung bleibt der Versatz 0.

Der Service-Worker-Cache ist auf v7 hochgezählt, damit installierte Apps sofort neu laden.

## Tests

Der Versatz des iPhones wurde nachgestellt, indem alle Marker per CSS um 58 px nach unten verschoben wurden. Gemessen wurde der Abstand der Figurenmitte zum Kartenpunkt.

| Fall | Ergebnis |
|---|---|
| WebKit iPhone 15 ohne Versatz, Radar, Zoom 10–18,5 | 0/0 px |
| WebKit iPhone 15 mit 58 px, Radar | 0/0 px; Marker-CSS mit `margin-top` 58 px nachweislich aktiv, die Transformation gleicht aus |
| Chromium iPad mit 58 px, Radar | 0/0 px |
| WebKit iPhone 15 mit 58 px, Begleitung, Zoom 11–17,5 | ≤ 1 px |

Keine Seitenfehler. Der echte Gerätetest steht noch aus.
