# 0009 – Bedienkonzept v2, Live-Vorschau, Logo „Ringlinien“

- **Datum:** 04.12.2026, 22:15–23:00 MEZ
- **Auslöser:** iPhone-Test. Der Fahrtverlauf sprang beim Scrollen ständig zum aktuellen Halt zurück, das ziehbare Blatt war unpräzise. Gewünscht waren eine Aufklapp-Bedienung mit Knöpfen, sichtbare Status-Symbole, eine Live-Vorschau wie bei Live-Aktivitäten und ein eigenständiges Logo.
- **Konzept:** [docs/design/bedienkonzept.md](../design/bedienkonzept.md)

## Fehler ✅
- **Ursache:** Die Fahrtansicht rief `scrollIntoView` über einen Inline-`ref` auf, der bei jedem Neuzeichnen (alle 5–15 s) erneut lief. Dasselbe galt für die Abweichungsfrage der Begleitung.
- **Fix:** Gescrollt wird nur einmal beim Öffnen einer Fahrt (`useEffect` auf `fahrtId`) bzw. beim Erscheinen der Frage.
- **Nachweis (Playwright, iPhone und PC):** Nach manuellem Scrollen an den Listenanfang steht die Liste auch nach 20 s noch dort (`scrollTop = 0`).

## Bedienung
- **Panel ohne Ziehen:** Ein Kopf mit Titel und Kurzinfo, dazu die Knöpfe Auf/Zu (Haupt) und Vergrößern/Verkleinern. Drei feste Zustände (zu, auf, groß). Jede Ansicht startet oben.
- **Kopfbereich auf der Karte:** Suchfeld „Wohin?“ öffnet die Route mit Fokus im Zielfeld. Status-Chips zeigen Planzeiten/Echtzeit/Störung, Standort, Fahrzeuge (Anzahl, an/aus), laufende Begleitung und Erinnerung (Uhrzeit oder ✓).
- **Filter im Radar** sind eine einklappbare Zeile mit Zusammenfassung.
- **Tab-Leiste:** In der Nähe, Route, Info. Der Fahrzeug-Schalter ist in die Chips gewandert.

## Live-Vorschau
- **In der App:** Die Live-Leiste zeigt den nächsten Schritt (Losgehen, „S1 kommt gleich“, Umstieg, Aussteigen, Angekommen) mit Linie und Countdown. Ein Tipp öffnet die Begleitung. Die Schritte stammen aus `liveSchritte()` (Contracts, getestet).
- **Sperrbildschirm (Opt-in je Reise):**
  - `PUT /api/wachen/:id/live` (Token), Tabelle `wache_live` (Migration 004).
  - Der Wecker sendet die Schritte mit gemeinsamem `tag` `live-<id>`, sodass jede Mitteilung die vorige ersetzt.
  - Die Mitteilungen sind leise (`silent`). Schritte, die mehr als 3 min zu spät wären, entfallen. Bei Widerruf entfallen alle.
  - Der Schalter erklärt: „Zeigt Linie und Halt auf dem Sperrbildschirm.“
- **Grenze:** Echte iOS-Live-Aktivitäten bzw. Dynamic Island gibt es nur für native Apps (PLAN.md: eigenes natives Paket). Ob iOS Web-Push-Mitteilungen per `tag` ersetzt, muss der Gerätetest zeigen ❓.

## Logo
- **Runde 2:** sechs eigene Entwürfe rund um „Radar“ (`docs/design/logo-entwuerfe.html`, `docs/design/logos/*.svg`, in der App unter `/logo-entwuerfe.html`).
- **Eingebaut:** „Ringlinien“. Die Radarringe sind Nahverkehrslinien in den Farben der Verkehrsmittel, mit Haltestellen. Ein Strahl tastet sie ab, in der Mitte steht der eigene Standort.
- **Verwendung:** App-Symbol (`icon.svg`), Logo in Suchzeile (Smartphone) und Navigation (Tablet/PC). Austauschbar, bis der Betreiber entscheidet.

## Tests ✅
- 140 Tests (Unit und Integration), darunter neu: Live-Schritte sowie Live-Updates (Opt-in, ersetzendes `tag`, verspätete Schritte entfallen, Abschalten, Widerruf).
- Integrationstests laufen jetzt nacheinander, weil sie sich eine Test-Datenbank teilen.
- Abnahme Paket 2 und 3 bestanden. Playwright auf iPhone und PC ohne Seitenfehler.
