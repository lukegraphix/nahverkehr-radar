# 0069 – Akku: keine Dauer-Animationen in ständig sichtbaren Figuren

Datum: 2026-12-12 · Kennung: 0069 · Folge von 0062 (dort als „nächster Kandidat“ genannt)

## Anlass

Ziel bleibt etwa 1 % Akku je halbe Stunde Begleitung. Nach 0062 ruhen Karte und GPS bei gesperrtem Bildschirm. Bei offenem Bildschirm waren als nächste Verbraucher genannt: dauerhafte CSS-Animationen der Figur und das sekündliche Neuzeichnen der Karte.

## Ursache (gemessen)

- Eine Endlos-Animation in einer SVG-Grafik (Atmen `f-atmen`, Blinzeln `f-blinzeln`) wird nicht vom Grafikchip übernommen. Der Browser rechnet Stil und Bild jedes Mal neu, also bis zu 60× je Sekunde.
- Solange **irgendeine** solche Animation läuft, wird die ganze Figur neu gezeichnet. Das Abschalten einzelner Animationen bringt deshalb wenig.
- Größter Einzelposten war nicht die Kartenfigur, sondern das kleine **Figurenkopfbild in der Navigation** („Mein Radar“) und am Kartenknopf. Beide sind fast immer sichtbar und atmeten und blinzelten dauerhaft.
- Der Puls-Ring unter der eigenen Figur (HTML, nur Transform und Deckkraft) ist günstig: etwa +4 Neuzeichnungen je Sekunde.

## Umsetzung

| Stelle | Änderung |
|---|---|
| Kartenfiguren (`.maplibregl-marker`) | Keine Endlos-Animationen in der Grafik: Atmen, Blinzeln, Funken der Antenne, Begleiter-Schleifen (Schwanz, Ballon, Fiete), Glanz und Funkeln. Gesten (umschauen, winken, auf die Uhr sehen), Gehen und Ankunft laufen weiter, weil sie mit spezifischeren Regeln Vorrang haben. |
| Blinzeln | Kurzer Takt in `figurErzeugen`: alle 3–7 s für 0,24 s (`.f-blinzelt`), nur bei sichtbarer App und ohne Pause. Dazwischen wird nichts neu gezeichnet. |
| Fahrzeug | Das Ruckeln läuft in zwei Stufen statt fließend. Die Anzeige blinkte schon in Stufen. |
| Kopfbilder (`.kopf-bild`, `.fr-kopf`, `.outfit-bild`, `.ck-figur`) | Ohne Atmen und Blinzeln. |
| Bewusst unverändert | Editor-Vorschau, Freundesprofil und Kiez-Bühne. Dort ist die Bewegung gewollt, und sie sind nur beim Öffnen sichtbar. „Bewegung reduzieren“ schaltet ohnehin alles ab. |

## Messung

**Aufbau:** Chromium, dev-Daten, Fahrzeuge aus, eine Figur auf der GPS-Position. Je 20 s gemessen, 3 Durchläufe, Werte als Median.
**Werte:** Paint-Ereignisse (Tracing), Hauptthread-Zeit (`Performance.getMetrics`).

| Zustand | Neuzeichnungen vorher | nachher | Hauptthread vorher | nachher |
|---|---|---|---|---|
| Ruhe (Figur steht) | 1.015 | 237 (−77 %) | 704 ms | 312 ms (−56 %) |
| Fahrt (Figur im Fahrzeug) | 1.218 | 243 (−80 %) | 873 ms | 344 ms (−61 %) |
| Untergrenze: alle Figuren-Animationen aus | 144–158 | – | ≈ 200 ms | – |

Die verbleibende Spanne kommt von den zufälligen Gesten alle 4–9 s. Sie sind gewollt (Charakter der Figur) und kurz.

## Offen

- **Feldtest auf dem Gerät:** dieselbe S-Bahn-Strecke vorher und nachher, gleiche Helligkeit, Begleitung offen. Erst danach gibt es eine Prozentangabe.
- **Kartenbild:** Die Karte wird bei sichtbaren Fahrzeugen einmal je Sekunde neu gezeichnet (0062). Ein seltenerer Takt würde die Fahrzeugbewegung ruckeln lassen. Das wird erst nach dem Feldtest entschieden.
