# 0043 – Leere App ohne Anmeldung behoben, Heimathalte in der Konto-Sicherung, Übernahme auf neuem Gerät

Datum: 2026-12-06 · Kennung: 0043

## Auslöser
- Installierte Desktop-App (Windows 11, Chromium-PWA) zeigte nur die dunkle Hintergrundfläche.
- Nach Anmeldung und eingeschalteter Sicherung fehlte „Heimathalt 1“ auf dem neuen Gerät. Neu setzen war dort wegen der Monatsregel (0041) gesperrt, weil der Server den Platz als belegt kennt.

## Entscheidungen
- **Leere Seite:** In `App.tsx` stand ein Hook (`useTestmodus`) hinter dem frühen Return für die Anmeldeseite. Traf „nicht angemeldet“ ein, rief React weniger Hooks auf als im ersten Durchlauf und verwarf die Oberfläche. Der Hook steht jetzt davor. Betroffen war jedes noch nicht angemeldete Gerät im Einladungsmodus (seit 0012).
- **Heimathalte gehen mit „Mein Radar mit Konto sichern“ ins Konto** (Opt-in wie bisher; ändert 0023):
  - Übertragen werden Name, Zusatz, Lage, `seit`, `bis`, die belegten Plätze und der Zeitpunkt der letzten Änderung. Lokale Messwerte (Verkehr, OSM-Umgebung) bleiben auf dem Gerät.
  - Neuere Änderung gewinnt (`geaendert`, auch beim Entfernen gesetzt).
  - Server prüft das Schema streng (`HEIMAT_SYNC`) und **behält nur Halte, deren auf 0,05° gerundeter Ort zu `konto_heimat` passt**. Die Sicherung ist damit kein Weg an der Monatsregel vorbei; Setzen läuft weiter über `PUT /api/konto/heimat/:platz`.
  - Halte außerhalb der Deutschland-Grenzen des Servers bleiben auf dem Gerät, statt die ganze Sicherung scheitern zu lassen.
  - Ausschalten der Sicherung und Kontolöschung entfernen die Kopie (unverändert).
- **Übernahme zählt nicht als Änderung:** Das Gerät übernimmt den Kontostand direkt (ohne Regelprüfung, ohne Serveraufruf), inkl. `benutzt` und `letzteAenderung`.
- **Abfrage auf neuem Gerät:** Nach dem Anmelden fragt ein Dialog einmal je Konto und Gerät „Daten aus deinem Konto übernehmen?“ – nur, wenn im Konto Fahrten oder Fortschritt liegen und auf dem Gerät eine Sicherung aus ist. „Übernehmen“ schaltet die fehlenden Sicherungen ein und gleicht ab; „Nicht jetzt“ fragt nicht erneut. Nie im Admin-Testmodus.

## Datenschutz
- Neu im Konto (nur mit Opt-in): genauer Heimathalt (immer Haltestelle, nie Adresse). Grund: Ohne ihn ist ein Gerätewechsel praktisch blockiert. Texte unter Einstellungen → Konto und im Kiez-Heimatbereich sagen das ausdrücklich.

## Tests
- Typprüfung aller Pakete ohne Fehler; Unit 282/282 (29 Integrationstests ohne DB übersprungen) (neu: Heimat-Sicherung, Übernahme ohne Änderungszählung, Entfernen kommt an).
- Integration `konten.test.ts` 13/13 (neu: nur zum Server passende Halte gespeichert, lokale Messwerte abgelehnt).
- Browser ohne Anmeldung: Anmeldeseite erscheint, keine Seitenfehler.

## Offen
- Gerätetest Windows-App + iPhone: Heimathalt auf zweitem Gerät nach „Übernehmen“.
