# 0041 – Fahrzeug exakt auf der Linie, Erinnerung zieht mit, Filter erweitert, Sim-Uhr, Konfetti, Wirtschaft und Fernanfragen absichern

Datum: 2026-12-06 · Kennung: 0041

## Begleitung

- **Fahrzeug auf der Linie:**
  - Ursache: Das Fahrzeugbild liegt innerhalb der Figur 26 px tiefer, als in 0039 angenommen.
  - Jetzt wird die Fahrzeugmitte einmal im Browser gemessen und genau auf den Linienpunkt gesetzt (gemessen 0–1 px Abweichung).
  - Zu Fuß an einer Haltestelle steht die Figur 24 px neben dem Symbol, damit nichts verdeckt wird.
- **Losgeh-Erinnerung zieht mit:**
  - Beim Einstiegswechsel wird die aktive Erinnerung mit demselben Push-Abo auf den neuen Halt und die neue Zeit umgestellt; Live-Updates bleiben an.
  - Gibt es kein Abo, erscheint ein klarer Hinweis.
- **Simulationsuhr (nur Testmodus/Admin):** Im Testbanner läuft die simulierte Uhrzeit mit Faktor, z. B. „🕒 15:58:15 · 15×“. Bei der Ankunft bleibt die simulierte Zeit bestehen, bis die Begleitung schließt; vorher sprang die Live-Leiste zurück in die echte Zeit.
- **Ankunft:** Konfetti regnet dreimal über dem Kopf der Figur; bei „Bewegung reduzieren“ nicht.

## Wortfilter erweitert

- Neu sind anzügliche und sexuelle Begriffe (deutsch und englisch) und Abkürzungen: wtf, stfu, gtfo, fck, kys, hdf, nsfw und andere.
- Wendungen wie „halt die Fresse“ oder „verpiss dich“ werden erkannt.
- Harmlose Treffer bleiben frei, mit Tests: Schwanenteich, „Dickes Lob“, Blasewitz, Busenfreund, Sexualkunde, Bummeln, Popcorn.
- Bereits gespeicherte Kommentare werden beim Ausliefern ebenfalls gefiltert; der Kommentar aus dem Screenshot erscheint nicht mehr.

## Wirtschaft: Prüfung auf Ausnutzung

| Möglicher Trick | Schutz |
|---|---|
| Spielstand im Browser bearbeiten (Funken erfinden) | Der Server nimmt beim Konto-Abgleich höchstens 400 ✦ Zuwachs pro Tag seit der letzten Sicherung an (normales Spiel liegt weit darunter: Funde ≤ 10/Tag, Kasse ≤ 30/Tag, Verkäufe ≤ 40/Tag, Ziele). Sonst 409 „unplausibel“ und ein Eintrag im Log. Die erste Sicherung bleibt erlaubt, wer lange ohne Konto gespielt hat, verliert nichts. |
| Zweitkonto kauft im eigenen Kiez (Funken schieben) | bestand: höchstens 40 ✦ Einnahmen je Verkäufer und Tag, 2 Käufe je Kiez und Tag, 10 Käufe je Käufer und Tag, kein Kauf im eigenen Kiez |
| Handel zwischen den eigenen Heimatorten (z. B. am Bahnhofs-Kiez der zweiten Heimat kaufen, an der ersten ×1,5 verkaufen) | Ware aus 15 km um einen **eigenen** Heimathalt ist kein Handel; der Rucksack sagt „Aus deiner eigenen Heimat – kein Handel mit dir selbst“ |
| Fake-GPS / Begleitungen ohne echte Fahrt | bestand: Funken gibt es nur auf Kurs entlang der Strecke. Neu: Plausibilität (Sprung > 800 m mit > 430 km/h; dreimal schneller als 1,5 × Höchsttempo des Verkehrsmittels; 25 bewegte Messungen mit exakt gleicher Genauigkeit, typisch für Fälschungs-Apps). Bei Verdacht gibt es für die ganze Fahrt keine Funken, mit Hinweis „Standort-Fälschungen sind nicht erlaubt“. Im Testmodus abgeschaltet. |
| Gerätezeit vorstellen (Kasse füllt sich) | bestand: Kasse gedeckelt (7 Tage, nur nach Fahrt). Neu: Die Server-Plausibilität rechnet mit Serverzeit. |
| Heimat ständig wechseln | Monatsregel (siehe unten) |
| Fundorte „abklappern“ | bestand: höchstens 10 Funde am Tag, Fundorte je Begleitung zufällig |

Grenzen: Eine reine Web-App kann gefälschtes GPS nicht sicher erkennen. Die Regeln machen Betrug unattraktiv, ohne ehrliche Fahrgäste zu stören. Der Server bleibt für alles maßgeblich, was andere betrifft (Käufe, Einnahmen).

## Heimathalte: einmal im Monat, mit Server

- Die Regel wurde von einer Woche auf **30 Tage** verlängert, über alle Plätze.
- Erstes Belegen ist frei; Entfernen und neu Belegen zählt als Änderung.
- Beim ersten Festlegen und beim Entfernen erscheint eine Bestätigung mit dem Hinweis auf die Monatsregel und dem nächsten möglichen Datum.
- Mit Konto prüft der **Server** die Regel (Tabelle `konto_heimat`, Migration 018). Löschen der App-Daten hilft also nicht. Gespeichert wird nur der auf 0,05° (~5 km) gerundete Ort, kein Haltename.
- Beim Anmelden werden vorhandene Heimathalte einmalig nachgetragen.

## Entfernungsregel (Last sparen)

- Mehr als 10 Erkundungs-Anfragen in 10 Minuten, die über 100 km von allen Heimathalten entfernt liegen (In der Nähe, Fahrzeuge, Routensuche, Kieze am Halt), lösen eine **5-Minuten-Pause** aus: 429 mit `Retry-After` und dem Hinweis, einen Halt „unterwegs“ anzulegen.
- Fußwege und Tafeln während einer Begleitung zählen nie.
- Ausgenommen sind Admins und **Freunde eines Admins** (also auch die Partnerin). Ohne Heimathalt greift die Regel nicht.
- Die Karte zeigt die Pausen-Meldung statt „Fahrzeuge nicht verfügbar“.

## Tests

- Integration 309/309, neu:
  - Heimatregel serverseitig (Rundung, Monatsregel, Entfernen und neu Belegen, Pause nach 10 fernen Anfragen, ohne Heimat keine Regel, Admin-Freund ausgenommen)
  - GPS-Plausibilität (4 Fälle)
  - Filter (anzüglich und Abkürzungen, harmlose Wörter)
- Ende-zu-Ende ohne Seitenfehler:
  - Simulation: Fahrzeugmitte 0–1 px vom Linienpunkt, Sim-Uhr sichtbar, Konfetti mit 22 Teilen bei „Angekommen“
  - Freunde (zwei Geräte)
  - Sync/Haus/Menü
  - Lebenszyklus
  - Breisgaustraße (echter Fußweg, besserer Einstieg)
- Pentest 73/73, Geräte-QA 12/12.
- Danach Einladungsmodus wiederhergestellt, Testkonten gelöscht.
