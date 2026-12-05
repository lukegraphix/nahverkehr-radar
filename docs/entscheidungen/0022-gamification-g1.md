# 0022 – Gamification G1 „Mein Radar“: Figur fährt mit, „Alles gut?“, Funken, Stempelheft, Wochenziele, Figuren-Editor

- **Datum:** 05.12.2026, ~16:20–17:00 MEZ
- **Auslöser:** Plan „Mein Radar-Kiez“, freigegeben mit Ergänzungen:
  1. Punkte heißen **Funken**.
  2. **Heimatorte:** bis zu 2 feste + 1 temporärer (Urlaub), höchstens eine Änderung pro Woche → G2.
  3. **Halte-Paten mit Fahnen** erlaubt → G3.
  4. **G1 zuerst.**
  5. Die Figur macht zu Hause auch sportliche Aktivitäten → G2.
  6. **Figuren-Editor** frei gestaltbar (männlich/weiblich/divers, LGBTQ+) unter Einstellungen/Profil → mit G1 gebaut.

## Grundsatz
Belohnt wird hilfreiches, ehrliches Verhalten, nicht Bildschirmzeit:
- **Funken für die Fahrt** nur, wenn die Begleitung per GPS **„auf Kurs“ in der Fahrt** ist. Das manuelle „Ich bin drin“ reicht nicht.
- **„Alles gut?“** nur in der Phase Fahrt und auf Kurs, **nie zu Fuß** oder beim Queren.
- **„Pünktlich“ = „Verspätet“ = „Sehr voll“:** gleich viele Funken, damit niemand Probleme erfindet.
- **Jede Belohnung höchstens einmal** je Fahrtabschnitt. „Alles gut?“ höchstens 5× je Fahrt.
- **Keine zusätzliche Ortung**, nur die vorhandenen Begleitungsdaten. Der Spielstand liegt auf dem Gerät (`radar.spiel`, `radar.figur`), Konto-Sicherung folgt in G2.

## Umsetzung
- **`spiel.ts` (reine Regeln + Speicher):**
  - Funken: Fahrt +10, neue Station +5, neue Linie +15, „Alles gut?“ +3, Serie +2 je Tag (höchstens 20), Wochenziel +25/+40.
  - Wochenziele: 3 aus einem Pool von 7, je ISO-Woche fest und für alle gleich, keine zwei mit gleichem Zähler.
  - Stationen werden über Name + ~100 m identifiziert, damit sie einen Fahrplanwechsel überstehen.
- **Begleitung:**
  - **Figur je Phase:** laufen (Beine schwingen), warten (sitzt auf einer Bank, schaut öfter auf die Uhr), Fahrt (sitzt im Fahrzeugfenster in Linienfarbe), Ankunft (hüpft und winkt).
  - **Stempel:** Einstieg bei bestätigter Fahrt, Ausstieg beim Verlassen des Abschnitts.
  - **„Alles gut?“-Karte:** erscheint nach 2, dann je 3 per GPS passierten Halten (Projektion auf die Strecke), mit **✓ Pünktlich · ⏱ Verspätet · 👥 Sehr voll · ⚠ Problem …** (öffnet „Beobachtung melden“). „Später“ schließt sie, nach 90 s verschwindet sie von selbst.
  - **Weitergabe:** Angemeldet geht die Antwort als Fahrgastmeldung an alle. Verspätet nutzt die geschätzte Verspätung aus 0019.
- **Neue Meldungsart `puenktlich`** („Läuft pünktlich“, Migration 011), in Listen grün mit ✓, in der Fahrtansicht als grüne Karte.
- **Funken-Einblendung:** kompakt oben, höchstens 2 gleichzeitig, verschwindet nach ~4 s.
- **Einstellungen → „Mein Radar“ (`ProfilAnsicht.tsx`):** lebende Figur, Funken, Serie, Wochenziele mit Fortschritt, Stempelheft (Linien-Abzeichen, Stationsstempel), zuletzt verdiente Funken.
- **Figuren-Editor:**
  - frei kombinierbar: 6 Hauttöne, 8 Frisuren, 8 Haarfarben, Mütze/Cap/Kopftuch/nichts (mit Farbe), Oberteilfarbe, Hose/Rock/Kleid, Schal, Brille, Ohrringe, Bart (Stoppeln/Voll/Schnurrbart), Anstecker Regenbogen/Trans/Nichtbinär/Bi.
  - „Vorschlag A/B/C“ und „Zufall“ sind nur Startpunkte, ohne Geschlechterbezeichnung.
  - Änderungen erscheinen sofort an allen Figuren auf der Karte.

## Messungen und Tests ✅
- **Unit:** 5 Regeltests (erste Fahrt, keine Doppelbelohnung, Begrenzung von „Alles gut?“, Serie und Lücke, Wochenziele fest und genau einmal).
- **Ende-zu-Ende (Playwright, echte Abfahrt Tram 11 Leipzig Hbf 16:37, simulierte GPS-Fahrt):**
  - Figur im Fenster, „Alles gut in der 11?“ nach 2 passierten Halten.
  - Nach „Pünktlich“: +10 Fahrt, +5 Station, +15 Linie, +3 Danke → 33 Funken.
  - Stempelheft: Linie 11 und Station Hauptbahnhof. Wochenzähler: Fahrten, neue Station, neue Linie, Check-ins je 1. Keine Fehler.
- **Editor:** 6 Varianten gezeichnet (u. a. Kopftuch+Kleid+Regenbogen, Locken+Vollbart+Trans, Dutt+Cap+Bi). Behoben: lange Haare lagen vor der Jacke, jetzt dahinter.
- **Gesamt:** 241/241, Geräte-QA 12/12. Danach Einladungsmodus aktiv.

## Nächstes
- **G2:** Heimatorte (2 fest + 1 temporär, 1 Änderung/Woche), Kiez bauen (≈12 Bauteile), Figur zu Hause mit Sport/Zufallsaktivitäten, Konto-Sicherung des Spielstands.
- **G3:** Halte-Paten mit Fahnen (Spitzname, Opt-in), vom Server bestätigte Belohnung für Meldungen.
