# 0062 – Akku: unnötige Kartenarbeit, Abrufe und GPS-Doppelanforderungen abschalten

Datum: 2026-12-12 · Kennung: 0062 · Ausgangsstand: `bc06fef`

## Anlass

Rückmeldung: Eine S-Bahn-Fahrt mit Begleitung kostet etwa 20 % Akku. Ziel ist etwa 1 % je Begleitung bzw. je halbe Stunde Nutzung. Zuerst wird abgestellt, was nachweislich unnötig läuft. Längere Pauschalintervalle oder einen Stromsparmodus gibt es bewusst nicht.

## Bestätigte Ursachen (Code und Messung)

1. **Sekundentakt der Fahrzeugkarte läuft immer** (`Karte.tsx`):
   - auch bei ausgeschalteten Fahrzeugen (`setData(LEER)` jede Sekunde), bei 0 Treffern und bei verborgener App;
   - meldet jede Sekunde ein **neues Statusobjekt** an `App.tsx`.
2. **Folge daraus: Die ganze App rendert jede Sekunde.** Mit jedem Render erzeugt `halte={… ?? []}` eine neue leere Liste, wodurch die Halte- und Steigebene jedes Mal neu geschrieben wurde. Zusätzlich passierte das alle 5 s durch `useJetzt(5000)`.
3. **Fahrzeugabruf nach jeder Kamerabewegung** (`moveend` + 350 ms). Beim Folgen der GPS-Position führte jede Kamerafahrt zu einem neuen Abruf.
4. **Begleitung:** Beim Zurückholen der App liefen gleichzeitig ein genaues `watchPosition` und ein genaues `getCurrentPosition` (`maximumAge: 0`). Beim ersten Start wurde die Sichtbarkeit nicht geprüft. Nach Fahrtende blieb GPS bis zum Schließen an.
5. **Testmodus-Uhr:** tickte zweimal je Sekunde, auch ohne Simulation (nur im Testmodus sichtbar).

## Umsetzung

| Datei | Änderung |
|---|---|
| `Karte.tsx` | **Fahrzeuge:** <ul><li>Ausgeschaltet: einmal leeren, danach nichts mehr.</li><li>Positionstakt nur, solange Fahrzeuge fahren. Sonst schläft er bis zum Beginn des nächsten geladenen Abschnitts.</li><li>Schreiben und Status nur bei Änderung. Ein Fehlerhinweis bleibt bis zum nächsten Erfolg.</li><li>Abruf nur, wenn der sichtbare Ausschnitt nicht mehr von frischen Daten (60 s) derselben Zoomstufe abgedeckt ist. Angefordert wird das 1,6-Fache des sichtbaren Bereichs, im Server-Limit.</li><li>Eine laufende gleiche Anfrage wird nicht doppelt gestartet. Ältere Antworten werden verworfen, auch nach der Rückkehr in ein versorgtes Gebiet.</li><li>Bei verborgener App: kein Takt, kein Abruf. Beim Zurückkommen sofort zur aktuellen Zeit zeichnen.</li></ul>**Figuren-Abgleich** alle 2 s nur bei sichtbarer App. |
| `App.tsx` | Stabile leere Halteliste `KEINE_HALTE`. Testmodus-Uhr tickt nur während einer Simulation. |
| `gpsSitzung.ts` (neu), `Begleitung.tsx` | <ul><li>Je Sitzung genau eine Beobachtung. Eine Einzelmessung nur als Rückfall, wenn nach 3 s keine frische (≤ 5 s alte) und ausreichend genaue Position (≤ 50 m = `RICHTUNG.maxGenauigkeitM`) kam.</li><li>Späte Ergebnisse nach Pause, Ausblenden, Fahrtwechsel oder Abbau werden ignoriert.</li><li>Sichtbarkeit auch beim ersten Start prüfen. GPS endet mit der Phase „beendet“.</li><li>Die Genauigkeit wird nicht gesenkt.</li></ul> |
| `messung.ts` (neu) | Zähler für App-Renderings und Fahrzeugstatus, nur mit `?messung` aktiv, sonst `null`. |

## Messung (Chromium, echte Fahrplandaten auf dev, gleiche Zeitfenster vorher/nachher)

Werte je Szenario: setData Fahrzeuge · setData Halte+Steige · Fahrzeugabrufe · Statusmeldungen · App-Renderings.

| Szenario | vorher | nachher |
|---|---|---|
| Fahrzeuge aus, 30 s Ruhe | 30 · 12 · 0 · 0 · 6 | **0 · 0** · 0 · 0 · 6 |
| Fahrzeuge an, 0 Treffer, 30 s | 30 · 72 · 0 · 30 · 36 | **0 · 0** · 0 · **0 · 6** |
| Fahrzeuge an, Leipzig, 30 s (≈ 43 Fahrzeuge sichtbar) | 30 · 72 · 0 · 30 · 36 | 30 · **0** · 0 · **0 · 6** |
| Reiter „Fahrten“, 15 s | 15 · 38 · 0 · 15 · 19 | 15 · **0** · 0 · **0 · 4** |
| App verborgen, 20 s | 20 · 48 · 0 · 20 · 24 | **0 · 0** · 0 · **0** · 4 |
| zurück, erste 3 s | 3 · 8 · 0 · 3 · 4 | 4 · 0 · 0 · 0 · 1 (Fahrzeuge sofort sichtbar) |
| 3× aus/an/aus, danach 10 s | 10 · 4 · 0 · 0 · 2 | **0 · 0** · 0 · 0 · 2 |
| Standortfolgen, 15 kleine Schritte (≈ 60 s) | 65 · 4 · **16** · 65 · 80 | 61 · 4 · **2** · 2 · 20 |
| schneller Gebietswechsel Dresden→Leipzig→Dresden | 15 · 0 · 3 · 15 · 17 | 14 · 0 · 3 · 3 · 6 (Zielgebiet aktuell) |

**Grenzfälle mit abgefangenen Antworten (Browser):**
- **Später beginnender Abschnitt:** Vor Beginn wird nichts geschrieben, das Fahrzeug erscheint ohne Interaktion. Nach dem Ende kommt genau ein leerer Schreibvorgang.
- **Späte Antwort nach dem Ausschalten:** bleibt unsichtbar.
- **Ältere Antwort zuletzt:** Die aktuellen Daten bleiben.
- **Fehler:** Der Hinweis wird angezeigt und verschwindet nach der Erholung.

**GPS-Sitzung** (`gpsSitzung.test.ts`, 7 Fälle):
- sofort brauchbar: 1 Beobachtung, 0 Einzelmessungen
- verspätet: Rückfall nach 3 s, genau 1 Einzelmessung
- ungenau oder alt: Rückfall bleibt aktiv
- verweigert: kein Rückfall
- Pause bzw. Fahrtende bei ausstehendem Rückfall: Timer weg, späte Werte ignoriert
- 6× Aus-/Einblenden: höchstens 1 offene Beobachtung

**Tests:** Integration und Unit 344/344, Worker-Tests ok, Typprüfung ok.

## Nicht im Browser prüfbar, offen

- **Echte Akkumessung auf iOS/Android:** z. B. dieselbe S-Bahn-Strecke vorher/nachher mit gleicher Helligkeit. Eine Prozentangabe gibt es erst danach.
- **Echter Sperrbildschirm:** Im Browser wurden Sichtbarkeitswechsel nur simuliert (`visibilitychange`).
- **Reaktionszeit nach dem Entsperren:** Die Beobachtung liefert so schnell wie bisher. Der Rückfall startet nur, wenn nach 3 s nichts Brauchbares da ist. Ob das auf dem Gerät spürbar ist, muss ein Feldtest zeigen.
- **Weitere bekannte Verbraucher bei sichtbarer App**, nicht Teil dieses Pakets:
  - Bildschirm und GPS selbst
  - dauerhafte CSS-Animationen der Figur
  - Neuzeichnen der Karte durch die Fahrzeugbewegung jede Sekunde
  - Begleitungstakt alle 5 s

  Bei eingeschaltetem Bildschirm ist das Ziel von 1 % je halbe Stunde mit einer Web-App kaum erreichbar, weil allein das Display typischerweise deutlich mehr verbraucht. Realistisch ist es für die Zeit mit gesperrtem Bildschirm, in der GPS und Karte jetzt ruhen.
