# 0048 – Vorschaubilder, Text bleibt in der Karte, Dackel ganz, Standort-Knopf rechts auch auf dem Handy

Datum: 2026-12-07 · Kennung: 0048

## Rückmeldung

1. In den Auszeichnungen laufen Texte über den Kartenrand.
2. Den Ortschafts-Auszeichnungen fehlen Vorschaubilder.
3. Dem Dackel fehlt im Vorschaubild die Schnauze, in der Trick-Pose auch der Kopf.
4. Hochkant auf dem Handy wird der Standort-Knopf oben in der Chip-Leiste schlecht gefunden und stört bei aktiver Begleitung das Label.

## Maßnahmen

- **Auszeichnungen:**
  - Jede Zeile hat jetzt ein rundes Vorschaubild, 44 px wie bei den Kiez-Ausbauten.
  - Ortschaften („Auf dem Land“, „In den Bergen“, Ostsee, Nordsee) zeigen den Hintergrund ihrer Kiez-Szene im Kreis.
  - Hut- und Begleiter-Vorschauen sitzen ebenfalls im Kreis.
  - Der Text bricht um, der Zähler bleibt in der Karte.
- **Karten im Inventar:** Lange Namen wie „Weihnachtsmütze“ trennen deutsch (`hyphens: auto`) und laufen nie über den Rand.
- **Begleiter-Vorschau:** Der Ausschnitt richtet sich nach dem im Browser gemessenen Umriss beider Posen.
  - Dackel: x 30–55, y 33–60 → Ausschnitt „28.5 31.5 28 30.5“
  - Spatz, Katze und Hund ebenso nachgemessen
- **Standort-Knopf:**
  - Er ist auf allen Geräten der runde Knopf rechts unten über dem Panel; der Chip „Standort“ oben entfällt.
  - Bei ungenauer Ortung erscheint ein „!“ am Knopf mit Hinweis.
  - Die Kartenknöpfe der Route/Begleitung stehen auf dem Handy als Reihe links daneben. Übereinander stießen sie auf dem iPhone SE an den Zoom (in der Geräte-QA gemessen).

## Betrieb

- Erster Nachtlauf auf dem Live-Server (07.12., 02:26 UTC) geprüft:
  - Update-Prüfung ok, kein neuer Fahrplan (Stand 05.12., gültig bis 04.01.2027)
  - alle Dienste gesund, Platte 38 % belegt
  - Sicherung (02:30) erstellt und um 04:18 auf den zweiten Ort geholt

## Tests

- Typcheck ok, Integration 315/315, Geräte-QA 12/12 ohne Überlappungen.
- Ende-zu-Ende Lebenszyklus und Sync/Haus/Menü ohne Seitenfehler. Die Testskripte schließen jetzt den Dialog „Daten übernehmen“ (0043).
- Bildprüfung iPhone 15 und iPad: Auszeichnungen, Begleiter, Standort-Knopf.
