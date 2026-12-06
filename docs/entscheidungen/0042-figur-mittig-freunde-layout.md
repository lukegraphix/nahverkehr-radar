# 0042 – Figur mittig auf der GPS-Position, Freunde-Layout, „Nazi“ im Filter

Datum: 2026-12-06 · Kennung: 0042

- **Figur auf der GPS-Position**, gilt für „In der Nähe“ und die Begleitung zu Fuß:
  - Die Figur steht jetzt **mittig** auf der echten Position. Die Mitte des gezeichneten Bildes wird im Browser einmal gemessen; vorher standen die Füße am Punkt, die Figur also darüber.
  - Liegen im Umkreis von 22 px Haltestellen-Symbole, rückt die Figur 34 px zur Seite, und ein kleiner blauer Punkt markiert die echte Position.
  - Geprüft wird bei jeder Position, beim Zoomen und beim Verschieben.
  - Im Fahrzeug bleibt die Fahrzeugmitte auf der Linie (0041, gemessen 1 px).
- **Freunde-Ansicht:**
  - Code-Feld und Knöpfe ragen auf dem Tablet nicht mehr über den Rand: `min-width: 0`, Feld höchstens 16 rem breit, Zeile bricht um.
  - „Meinen Code erzeugen“ sieht jetzt wie ein Knopf aus.
  - Geprüft auf iPad Pro quer und iPhone 15: alle Elemente innerhalb des Panels.
- **Wortfilter:** „Nazi“ (auch „Nazis“, „Neonazi“, „N4zi“) ist gesperrt.
- **Tests:**
  - Integration 309/309, Geräte-QA 12/12
  - Ende-zu-Ende: Begleitung mit Fahrzeuglage, Sim-Uhr und Konfetti
  - Sync, Haus und Menü
  - Freunde-Layout und Figur auf iPad und iPhone
