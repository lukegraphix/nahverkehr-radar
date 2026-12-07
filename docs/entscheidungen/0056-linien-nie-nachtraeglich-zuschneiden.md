# 0056 – Linienverläufe nie nachträglich zuschneiden

Datum: 2026-12-07 · Kennung: 0056

## Fehler

Testrückmeldung von dev: Linien wurden nicht mehr um Kurven gezogen, sondern liefen abgekürzt quer über Häuser, z. B. an einer Kurve vor einem Zwischenhalt. Haltestellen lagen mit einem Knick neben der Straße.

## Ursache

0052 hat in der API Linienverläufe und Fußwege um ersetzte Steige herum zurechtgeschnitten: Stichstraße am Anfang weg, Schleife durch einen Hof weg, Anschluss am „besten“ Punkt.

- Bei Zwischenhalten galt als Schnittstelle der Punkt mit der größten Wegersparnis. An Kurven ist eine Abkürzung immer kürzer, also wurde die Kurve abgeschnitten.
- Am Anfang und Ende fehlte die Straße, wenn der Verlauf der Haltestelle nicht nahe kam. Dann entstand eine gerade Ergänzung bis 250 m.

Das war der falsche Ansatz. Verläufe folgen Straßen, Schienen, Wasserwegen und Seilen nur dann, wenn der Router sie legt.

## Lösung

- **Kein Zuschneiden mehr:** Die API verändert keine Verläufe und keine Fußwege. `verlaufAnpassen` und die Schnittregeln sind entfernt.
- **Regel aus 0052 bleibt:** Unzuverlässige Bus-/Tramsteige (über 30 m) stehen an der Haltestellenmitte, als Zeichen und als Ziel des Fußwegs. So passt das Zeichen zum Radar auch für Stände, die vor 0054 gebaut wurden.
- **Richtige Verläufe zur Haltestelle** entstehen durch die Korrektur beim Import (0054): Der Router bekommt die Haltestellenmitte und legt Linie und Fußweg selbst über die Straßen dorthin.
- **Entwicklungsrechner:** Der Docker-Build-Cache belegte 73,6 GB und ist geleert (nur Zwischenspeicher, keine Daten). Danach waren 95 GB frei, und der Fahrplan wird mit 0054 neu gebaut. Der Rückfall-Stand bleibt erhalten.

## Tests

- `steiglage.test.ts`: Halte an der Mitte. Linienverlauf und Fußweg bleiben Zeichen für Zeichen wie vom Router geliefert. Züge bleiben unberührt.
- Integrationstests 322/322, Worker-Tests 10/10.
- **Neubau auf dev (0054) und Sichtprüfung** mit dem Fahrtverlauf einer Linie 800 aus der API, auf der Karte am gemeldeten Ort:
  - durchgehend auf der Straße
  - Kurve vor dem Zwischenhalt wird nachgezogen
  - Haltestellen auf der Linie
  - Ende in der Busbahnhof-Schleife
  - keine Seitenfehler
