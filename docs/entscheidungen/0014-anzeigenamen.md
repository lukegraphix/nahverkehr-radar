# 0014 – Anzeigenamen für Flix-Halte

- **Datum:** 05.12.2026, ~10:15 MEZ
- **Auslöser:** Halt- und Fußwegnamen zeigten „Leipzig Central Station (FlixTrain)“ (Rest aus 0013).
- **Befund:** Der Datenstand `20261204-gtfsde` enthält 385 Haltnamen mit englischen Flix-Mustern, z. B. „… Central Station (FlixTrain)“, „… central bus station“, „… train station“.
- **Entscheidung:** `anzeigeName()` im Vertrag (`packages/contracts/src/anzeigename.ts`) übersetzt nur eindeutige Muster:
  - „X Central Station (FlixTrain)“ → „X Hbf“, „X (FlixTrain)“ → „X“
  - „X central bus station“ → „X ZOB“, „X central train station“ → „X Hbf“, „X train station“ → „X Bahnhof“
  - **Unverändert:** ausländische Namen wie „Amsterdam Central Station (…)“, „… (Bus)“, „FlixBus stop (…)“, „S+U …“
- **Angewendet** an allen API-Ausgaben: Halte, Abfahrten, Fahrtverlauf, Verbindungen (Ein- und Ausstieg, Zwischenhalte, Fußwege, Abbiegehinweise), Ortssuche.
- **Nicht angewendet** auf Haltschlüssel und DB-Abfragen: Gespeicherte Fahrten bleiben gültig, weil der Schlüssel weiter aus dem Originalnamen gebildet wird. DBF nutzt `dbfStationsName()` (0013).
- **Nachweis:**
  - 11 Namensfälle als Unit-Test, gesamt 195/195
  - Live: Tafel „Leipzig Hbf“ (12/13 DBF), Verbindung Halle → Leipzig mit Fußweg „Leipzig Hbf (tief) → Leipzig Hbf“
  - Geräte-QA 12/12
