# 0015 – Fahrzeugformen auf der Karte, „Auf der Karte zeigen“

- **Datum:** 05.12.2026, 10:00–10:45 MEZ
- **Auslöser (Rückmeldung aus dem Test):**
  - Fahrzeuge sind auf der Karte nicht als solche erkennbar. Gewünscht sind echte Formen für Zug, Bus, Tram, Schiff usw., unterschieden nach RB, RE, IC, ICE, S, U, Bus und Ersatzbus.
  - Ein Tipp auf eine Haltestelle im Linienverlauf soll die Karte dorthin bewegen, und das überall, wo es sinnvoll ist.

## Fahrzeugformen (`apps/web/src/fahrzeugbilder.ts`)
- **Seitenansichten im eigenen Stil:** keine Betreiberlogos und keine Nachbildung echter Fahrzeugdesigns. Die Typen unterscheiden sich durch Silhouette, Farbe und kurze Aufschrift, mit weißem Rand für helle und dunkle Karten.

| Typ | Form | Erkennung |
|---|---|---|
| ICE | lang, spitze Nase, weiß + rotes Band | Fernzug, Linie beginnt mit „ICE“ |
| IC/EC/sonstiger Fernverkehr | Lok-Front, weiß + rotes Band | übriger Fernzug |
| RE | Doppelstock, zwei Fensterreihen | Regionalzug RE/IRE/MEX/FEX |
| RB | kurzer Triebwagen | übriger Regionalzug (RB, RS, …) |
| S-Bahn | grün, Stromabnehmer, S-Scheibe | Verkehrsmittel S-Bahn |
| U-Bahn | blau, U-Schild | Verkehrsmittel U-Bahn |
| Straßenbahn | orange, drei Glieder, Niederflur | Verkehrsmittel Tram |
| Bus | lila | Bus |
| Ersatzbus (SEV) | Busform gelb-orange, Aufschrift „SEV“ | Bus mit Linie „SEV…“, „EV…“, „Ersatz…“ oder Zuglinie (RE10, S5 …) |
| Fähre, Seilbahn | Schiff mit Wellen, Kabine am Seil | Verkehrsmittel |

- **Karte:** Bild 160×80 px (Pixelverhältnis 2), Größe wächst mit dem Zoom (Zoom 12 → 40×20, Zoom 17 → 76×38). Der Linienname steht darunter.
- **Legende:** In den Einstellungen zeigt „Fahrzeuge auf der Karte“ alle Formen, dieselbe Quelle wie die Karte.
- **Messung (Playwright, 05.12.2026 ~10:40):**
  - Berlin Hbf: ICE, RE (FEX), S-Bahn und Bus gleichzeitig sichtbar.
  - Leipzig: Tram und S-Bahn.
  - Keine Konsolenfehler.

## „Auf der Karte zeigen“ (`apps/web/src/kartenfokus.ts`)
- **Antippbar:**
  - jede Haltestelle im Fahrtverlauf
  - Ein- und Ausstieg in Verbindungen
  - „Weg auf der Karte zeigen“ im aufgeklappten Fußweg (passt den Fußweg ein)
  - nächster Ein- bzw. Ausstieg in der Begleitung
- **Anzeige:** Die Karte fliegt zur Haltestelle (Zoom ≥ 16) und markiert sie mit einem orangen Ring, der Name steht darüber. Der Ring verschwindet bei „Gesamte Strecke“, „Meine Position“ oder einer anderen Fahrt bzw. Reise.
- **Panel:** Ist es groß, geht es auf mittlere Höhe, damit die Karte sichtbar wird. Das passiert nur als Folge des Tipps (Bedienkonzept v2: keine automatischen Sprünge).
- **Messung:**
  - Leipzig, Linie 10: Tipp auf „Annaberger Str.“ bzw. „Ratzelbogen“ → Kartenmitte auf dem Halt, Zoom 16, Ring sichtbar.
  - Berlin entsprechend.

## Tests ✅
- **Unit:** 22 Fälle für Typ-Erkennung und gültiges SVG (keine doppelten Attribute; ein doppeltes `stroke` hatte das Fährenbild leer gemacht).
- **Gesamt:** 217/217 Unit- und Integrationstests.
- **Browser:** Geräte-QA 12/12, Kartenknopf-Test bestanden.
