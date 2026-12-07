# 0053 – Im Fahrzeug erst nach erkanntem oder bestätigtem Einstieg

Datum: 2026-12-07 · Kennung: 0053

## Fehler

Testrückmeldung: Beim Begleiten fehlte der Gehweg zur gewählten Haltestelle. Die Figur saß sofort im Bus, und der Bus blieb stehen, und zwar genau dort, wo man selbst war. Die Live-Leiste meldete „Gleich aussteigen“.

## Ursache

- **Phase nach Fahrplan:** Die Phase richtete sich nur nach der Uhr. Ab der geplanten Abfahrt galt man als „unterwegs“.
- **Schutz aus 0039 griff nicht:** Die Figur lief nur dann zu Fuß, wenn man mehr als 250 m von der Strecke entfernt war. Führt die Linie nah am eigenen Standort vorbei, etwa an der Straße vor der Haustür, galt man als im Bus. Die Figur wurde auf die Linie gezogen, und das Fahrzeug stand dort still.
- **Kein Gehweg:** Die Gehlinie zum Einstieg wird nur zu Fuß berechnet.
- **Live-Leiste:** Sie zeigte immer den nächsten Schritt in der Zukunft. Kurz vor der Abfahrt war das schon „Gleich aussteigen“, obwohl man noch am Halt wartete.

## Lösung

Für die erste Fahrt der Reise gilt man erst als eingestiegen, wenn die App den Einstieg erkannt hat oder man ihn bestätigt.

- **Erkannt** heißt: Das Gerät entfernt sich nach der Abfahrt mit Fahrzeugtempo entlang der Strecke vom Halt (`einstiegPruefen`).
- **Bestätigt** heißt: „Ich bin schon drin“ oder „Ja, ich bin drin“.

Bis dahin, bei einer GPS-Genauigkeit unter 150 m:

| Lage | Anzeige |
|---|---|
| Höchstens 100 m vom Einstieg (`EINSTIEG.amHaltM`) | „Warten am Halt“, Figur wartet. Die bestehende Nachfrage „Hast du die … erwischt?“ kommt wie bisher, wenn man nach der Abfahrt noch am Halt ist. |
| Weiter weg | „Weg zum Einstieg“: Figur läuft, echter Gehweg zum Einstieg (0040), Vorschlag „weiter vorne zusteigen“, wenn erreichbar. Dazu der Hinweis: „Die 800 ist laut Plan um 14:55 abgefahren. Du bist noch 140 m von … entfernt“ mit „Ich bin schon drin“ und „Alternative suchen“. |

Die Live-Leiste zeigt dann „Zum Einstieg“ bzw. „Am Halt – Bus kommt?“ statt „Gleich aussteigen“.

Vor dem Einstieg zeigt die Live-Leiste nur Schritte bis zum Einstieg („Losgehen“, „800 kommt gleich“). Nach dem Einstieg zeigt sie wie bisher den nächsten Schritt.

Für spätere Fahrten (nach Umstiegen) bleibt die 250-m-Regel aus 0039.

## Tests

- **Typcheck** Web und API: ok
- **Integrationstests:** 322/322
- **Ende-zu-Ende mit verstellter Uhr** (iPad quer), Bus 800 mit Einstieg 140 m entfernt, Linie nah am Standort:
  - nach der Abfahrt weit weg: „Weg zum Einstieg“, Gehlinie mit 17 Punkten, Hinweis mit 140 m
  - am Halt: „Warten am Halt“, „Am Halt – Bus kommt?“, kein Hinweis
  - „Ich bin schon drin“: „Unterwegs“
- **Ende-zu-Ende in Echtzeit:** am Halt bis nach der Abfahrt warten, dann mit etwa 12 m/s entlang der Strecke fahren. Ergebnis siehe Übergabe.
- **Hinweis zu den Testskripten:** Die Einstiegserkennung nutzt die Zeitstempel der GPS-Messungen. Mit verstellter Browser-Uhr lässt sich das Mitfahren deshalb nicht prüfen, dafür braucht es den Echtzeit-Test.
- **Ältere Skripte** (k21, k26) melden sich noch über die alte Anmeldemaske an und müssen an die Anmeldeseite aus 0050 angepasst werden.
