# 0019 – Alles aktualisiert sich automatisch: App und Fahrplan; Sofort-Abgleich, Zwischenhalte, Einstiegs-Verspätung

- **Datum:** 05.12.2026, ~13:30–14:45 MEZ
- **Auslöser (Rückmeldung aus dem Test):**
  - Updates sollen für Nutzer bequem und automatisch laufen, das Backend unbemerkt.
  - Beim Entsperren sofort abgleichen (Punkt 2; Bildschirm anlassen bewusst **nicht**).
  - In der Begleitung fehlen Haltestellen.
  - Ist „12 min später losgefahren“ echt oder eine Folge des gesperrten Bildschirms?

## App aktualisiert sich selbst (`apps/web/src/version.ts`)
- **Beim Zurückholen:** Neue Version (Haupt-Bundle in `index.html` geändert) → sofort neu laden, bevor man etwas tippt.
- **Während die App offen ist:** Prüfung alle 10 min. Neu geladen wird erst nach 2 min ohne Bedienung.
- **Nie mitten in einer Eingabe:** Ist ein Textfeld fokussiert oder ein Melde-Dialog, eine Frage oder eine Antwort offen, wird nicht neu geladen. Dann erscheint der Knopf „Neue Version verfügbar – jetzt laden“.
- **Nach dem Neuladen:** gleicher Reiter, Begleitung und Fahrten laufen weiter (Gerätespeicher), kurz „App aktualisiert ✓“.
- **Test (Playwright):** Bundle künstlich „alt“ gesetzt, App sichtbar gemacht → neu geladen, Reiter „Route“ und Begleitung erhalten, Hinweis sichtbar. Mit fokussiertem Eingabefeld → kein Neuladen, Knopf sichtbar.

## Fahrplan aktualisiert sich selbst (`infra/router/auto-update.sh`, systemd-Timer)
- **Timer:** `radar-fahrplan-update.timer` (Benutzer-Timer, Linger aktiv), täglich 03:20 + bis 10 min Zufall, `Persistent=true`. Vorlagen unter `infra/router/systemd/`.
- **Ablauf:**
  1. HEAD auf gtfs.de, Vergleich mit dem Feed des aktiven Stands (mtime). Nichts Neues → Ende nach ~1 s.
  2. Download mit ZIP-Prüfung.
  3. Wartung setzen (DB `betrieb`, Migration 010), Router stoppen (RAM), `import.sh` mit `BASIS=<aktiv>`.
  4. Haltindex importieren, Bahnsteige übernehmen.
  5. `stand-umschalten.sh` (Prüfung, Smoke-Test, automatischer Rücksprung), Wartung aus, Ergebnis in `betrieb.letztes_update`.
  6. Aufräumen: nur aktiv + vorher behalten (Snapshots, Downloads, DB-Stände).
- **Fehlerfälle:**
  - Download defekt → Ende, nichts geändert.
  - Import scheitert → Router wieder an, Wartung aus, alter Stand bleibt.
  - Prüfung nach dem Umschalten scheitert → automatischer Rücksprung.
  - Sperre (`flock`) gegen Doppelstart.
- **Wartung als eigener Zustand:** `Quellenzustand` um `"wartung"` erweitert (Vertrag). Die API meldet „Der Fahrplan wird gerade aktualisiert – Verbindungen und Abfahrten ab ca. HH:MM Uhr wieder verfügbar.“ Die App zeigt den Chip „Update läuft“ (blau) statt „Störung“ (CLAUDE.md: ein Ausfall braucht einen expliziten Status).
- **Ende-zu-Ende-Test über den echten Timer-Dienst** (05.12. 14:10, aktiver Feed künstlich „älter“):

| Schritt | Ergebnis |
|---|---|
| Router-Import | 305 s (identischer Fahrplan, MOTIS übersprang auch den Fahrplan) |
| Haltindex | fertig nach 605 s |
| Umschalten | nach 622 s auf `20261205b-gtfsde` |
| Aufräumen | `20261204-gtfsde` und alter Download entfernt, 76 GB frei |
| Danach | Router gesund, Wartung entfernt, `letztes_update = ok` |

  - Im Test zeigte die App währenddessen in der App „Update läuft“ mit Uhrzeit.
- **Fehler beim Testen (meiner, behoben):** Bei `Type=oneshot` lautet der Zustand während der Arbeit `activating`. Meine erste Warteschleife prüfte nur `active` und startete den Router 2 min zu früh neu. Ich habe ihn sofort wieder gestoppt und die Wartung wieder gesetzt, der Import lief ungestört weiter. Das Skript selbst war nicht betroffen.
- **Auf dem Live-Server (Paket 6):** Import auf dem Entwicklungsrechner, fertiger Stand per rsync. Dort entfällt die Router-Pause.

## Sofort-Abgleich beim Entsperren (Begleitung)
- **Beim Zurückholen:**
  - zusätzlich zur GPS-Beobachtung eine sofortige Messung mit `maximumAge: 0`
  - Phase neu berechnen
  - Erinnerungsstatus und Bahnhofstafel (Gleis, Prognose, Hinweise) sofort neu abfragen
- **Nicht umgesetzt (Entscheidung des Betreibers):** Bildschirm anlassen. Echtes Hintergrund-GPS bei gesperrtem Bildschirm geht nur mit einer nativen App.

## Haltestellen in der Begleitung
- **Vorher:** Route und Begleitung zeigten nur Linien sowie Ein-, Um- und Ausstieg (0017), aber keine Zwischenhalte.
- **Jetzt:** Ebene `reisezwischen`: Punkt in Linienfarbe ab Zoom 11, Name ab Zoom 14 (hell/dunkel). Test: Zwischenhalte der Tram 2 mit Namen sichtbar.

## „X min später losgefahren“ – gesperrter Bildschirm
- **Befund:** Ohne Messung beim Losfahren (Bildschirm an der Haltestelle gesperrt) galt die erste Messung nach dem Entsperren als Losfahrzeit. Die Angabe maß dann das Entsperren. Die gemeldeten „12 min später“ kann echt sein (Fußballspiel, lange Wartezeit) oder daher kommen. Für Trams gibt es keine offizielle Echtzeit zum Gegenprüfen.
- **Neu:**
  - **Gemessen** („per GPS gemessen“) nur, wenn zwischen der letzten Messung am Halt und der ersten unterwegs ≤ 2 min liegen.
  - **Sonst geschätzt:** aus Ort und Zeit in der Bahn gegen die Planzeiten der Zwischenhalte (`planzeitBei`), Text „etwa X min hinter Plan (aus deiner Position geschätzt)“.
  - Ohne Planzeiten: nur „Eingestiegen“.
- **Tests:** Lücke 8,5 min mit Position bei 1.000 m → 5 min (die Entsperrzeit hätte 8 ergeben), ohne Fahrplan keine Minuten, Interpolation.

## Tests ✅
- Gesamt 234/234, Geräte-QA 12/12.
- Browser: Auto-Update, Eingabeschutz, Zwischenhalte, Straßenseiten-Hinweis in der Begleitung.
- Danach Einladungsmodus aktiv, nächster Timer-Lauf 06.12. 03:28.

## Nachtrag 05.12.2026 ~15:20 – Löschen beendet die Begleitung ✅
- **Fehler (Testrückmeldung, Screenshot):** Nach dem Löschen der begleiteten Fahrt in „Meine Fahrten“ liefen Live-Leiste („Gleich aussteigen“) und der Chip „Begleitung“ weiter. Erinnerung und Live-Updates auf dem Server waren schon gestoppt (`loeschen()`), aber der Begleitungszustand der App kannte „Meine Fahrten“ nicht.
- **Fix (`App.tsx`):**
  - Die App beobachtet „Meine Fahrten“. Fehlt die begleitete Fahrt oder ist sie dort nicht mehr begleitet, endet die Begleitung in der App sofort (Leiste, Chip, Position). Das gilt auch, wenn die Löschung per Konto-Sicherung von einem anderen Gerät kommt.
  - `begleiten()` trägt die Fahrt sofort in „Meine Fahrten“ ein. Dadurch beendet auch eine schon vor dem Update gelöschte, noch gespeicherte Begleitung sich beim nächsten Start selbst (der gemeldete Fall).
- **Test (Playwright):**
  - Begleitung gestartet (Chip da) → in „Meine Fahrten“ gelöscht → Chip weg, `radar.begleitung` leer.
  - Gespeicherte Begleitung ohne Fahrt → beim Start beendet.
  - Gesamt 234/234, Geräte-QA 12/12.
