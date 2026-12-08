# 0060 – Getrennte Kieze: ein Kiez, dann ein zweiter, dann bis zu drei Urlaubskieze

Datum: 2026-12-08 · Kennung: 0060 · Status: umgesetzt

## Ausgangslage

Es gab drei Heimathalte (Heimat 1, Heimat 2, Urlaub, 0041), aber nur **einen** Kiez. Gekauftes, Gebäudewahl, Ortschaft und Kasse galten für alle drei, deshalb standen an jedem Heimathalt dieselben Häuser.

## Entscheidungen (Rückmeldung 08.12.)

1. **„Voll“** heißt: alle dauerhaften Teile unter „Bauen“ sind gebaut, also nichts zeitlich Begrenztes. Saison- und Osterteile sowie das Schild (kostenlos) zählen nicht. Das sind 18 Teile; der Funkturm gilt für alle Kieze.
2. **Der zweite Kiez** liegt an der anderen festen Heimat und darf nicht in derselben Stadt liegen wie der erste.
3. **Urlaubskieze** bleiben bestehen, auch wenn der Urlaubshalt abläuft. Jeder liegt in einer neuen Stadt. Als Endgame gibt es bis zu 3, die nacheinander freigeschaltet werden (der vorige muss voll sein).
4. **Namen** kommen von der Stadt, wie bei Airbnb: „Kiez Weißenfels“, „🧳 Kiez Dresden“.

## Umsetzung

- **Speicherung im bestehenden Kaufbuch** (`apps/web/src/kieze.ts`):
  - Kiez 1 nutzt die bisherigen Schlüssel. Vorhandene Spielstände sind ohne Umbau Kiez 1, niemand verliert etwas.
  - Weitere Kieze stellen ihre Kennung voran (`k2:kiez.cafe`, Platz `k2:eck`).
  - Funken-Abrechnung, Zusammenführen beim Sync und Server-Prüfung (Funkenwachstum ≤ 400/Tag) bleiben dadurch unverändert.
- **Neue Felder im Spielstand:**
  - `kieze` (Stadt, Gründung, bei Urlaubskiezen fester Halt und eigener Verkehrs-/Umgebungsstand)
  - `kiezAktiv`, `kiezOrte`, `kassen`
  - Zusammenführen: frühere Gründung gewinnt, Kassen als Maximum.
- **Stadt eines Halts:** neue Route `GET /api/stadt` mit Rückwärtssuche im eigenen Router (Gemeinde = Standardgebiet). Die Lage wird auf ca. 1 km gerundet zwischengespeichert, nicht protokolliert, keine Fremddienste.
- **Kiez-Ansicht:**
  - Kopf „Kiez ‹Stadt› · n/18 gebaut“, Auswahl der Kieze als Chips.
  - Karte für den nächsten Kiez: Fortschritt, fehlender Halt (mit Hinweis), Stadt schon belegt oder „Kiez ‹Stadt› gründen“.
  - Bauen, Gebäudewahl, Ortschaft, Kasse und Einsammeln gelten je Kiez, jeder Kiez hat eine eigene Kasse.
- **Karte:** „Mein Kiez“ erscheint nur an vorhandenen Kiezen. Ein Tipp öffnet genau diesen Kiez. Urlaubskieze bleiben auf der Karte.
- **„Mein Radar“-Hinweise:** Kassenstand je Kiez, mit Namen, sobald es mehrere gibt.
- **Besuche:** Veröffentlicht wird der gerade gewählte Kiez (wie bisher einer je Konto). Mehrere öffentliche Kieze je Konto sind vorgemerkt.
- **Später:** eigene Urlaubshintergründe und neue Häuser für Urlaubskieze.

## Ressourcen

| Was | Heute | Mit mehreren Kiezen |
|---|---|---|
| Spielstand je Konto | Ø 1,5 KB (gemessen, Grenze 200 KB) | + ca. 1–3 KB je weiterem Kiez |
| Server-Tabellen | – | unverändert (ein öffentlicher Kiez je Konto) |
| Rechenzeit | – | unverändert, es wird immer ein Kiez gezeichnet |

## Tests

- **`kieze.test.ts`**, 7 Tests:
  - alter Stand = Kiez 1; gemeinsame Teile
  - Kauf im zweiten Kiez
  - Definition „voll“
  - Reihenfolge k1 → k2 → u1 → u2
  - Stadtregel
  - Urlaubskiez nach Ablauf
  - Kasse je Kiez und Zusammenführen
- **Integrationstests** 329/329, Geräte-QA 12/12 ohne Probleme.
- **Ende-zu-Ende** (WebKit iPad) mit vollem Kiez Weißenfels und Heimat 2 Leipzig:
  - Karte „Kiez Leipzig gründen“ → Kiez Leipzig mit 1/18 (Funkturm gemeinsam)
  - Bank gebaut → 2/18, 20 ✦ abgezogen, gespeichert als `k2:kiez.bank`
  - zurück zu Weißenfels mit 18/18
  - zwei Kiez-Fähnchen auf der Karte, keine Seitenfehler
