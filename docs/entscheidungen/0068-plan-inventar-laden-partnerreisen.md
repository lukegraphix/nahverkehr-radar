# 0068 – Plan: Ko-fi-Grafiken, Testwege, Partnerreisen, Inventar und Laden

Datum: 2026-12-12 · Kennung: 0068 · Status: umgesetzt am 12.12.2026 (Pakete 2, 5, 6); Abschnitt 5 offen

## 1. Ko-fi-Grafiken (Paket 2)

- **Weichenjacke:** neue Ebene „Oberteil-Extra“ über dem Rumpf. Die Ärmel liegen in den bewegten Armgruppen. Gezeichnet für vier Ansichten, Gehen und Sitzen. Wählbar im Inventar unter „Kleidung“.
- **Linienumhang, Vorderseite:** Die vordere Stoffbahn liegt vor Jacke und Armen, unter dem Kopf. Nur bei diesem Umhang werden die Arme in der Ruhepose ausgeblendet; beim Winken oder Sitzen gibt es eine Stoffpose.
- **Kanallichter:** Kiez-Kulisse für Tag und Nacht (`nacht` aus der Szene), auswählbar wie eine Ortschaft. Die Tram fährt in etwa 32 s einmal durch das Bild. Bei „Bewegung reduzieren“ steht sie.

### Umsetzung (12.12.2026)

| Teil | Umsetzung |
|---|---|
| Weichenjacke | `Aussehen.kleidung` (Server prüft `oberteil.*` in Outfits). Vorne: Rumpf und Ärmel aus der Vorlage, Ärmel in den Armgruppen, Hand zuletzt. Hinten: gleiche Ärmel, Rücken mit Naht. Seite: eigene Rumpfform mit Kragen und Tasche, Ärmel als Stoffbahn mit Bündchen. Liegt über Hüfte, Rock und Kleid, unter Rucksackgurten und Anstecker. |
| Linienumhang | `capeTeile()` trennt hintere und vordere Bahn. Vorne: hintere Bahn vor dem Körper, vordere Bahn nach Armen und Schal, vor dem Kopf. Klasse `f-cape-zu`: Arme in Ruhe verdeckt; bei Gesten (`fa-*`) und Ankunft sichtbar, der Arm kommt unter dem Stoff hervor. Der Herzballon-Arm bleibt sichtbar. Seite und Rücken unverändert. Inventarkachel: hinten, Rumpf, vorne, Kopf. |
| Kanallichter | Ortschaft `kanallichter` mit `extra: "kulisse.kanallichter"`. Ersetzt den ganzen Hintergrund einschließlich der alten Bodenrechtecke. Tag- oder Nachtfassung über `nacht`, IDs je Szene eindeutig, vordere Schicht ohne zweiten Hintergrund. Der Auswahlknopf erscheint nur, wenn die Kulisse im Konto ist (im Testmodus immer). |

Geprüft mit Unit-Tests (`kofi-grafiken.test.ts`) und Browser-Vorschau (drei Ansichten, Winken, Sitzen, Fahrzeug; Kulisse Tag/Nacht).

## 2. Testwege ohne Geld

| Was | Wie |
|---|---|
| Ko-fi-Stufen an ein Testkonto | Betrieb → „Ko-fi-Extras vergeben“: ganze Stufe an Freund oder E-Mail (gibt es schon). |
| Ko-fi-Webhook selbst | In Ko-fi unter Settings → API → Webhooks schickt „Send test“ eine Beispielnachricht. Ko-fi kennzeichnet sie in der Regel als Spende ohne Stufe, deshalb schaltet sie nichts frei, belegt aber Erreichbarkeit und Token. Ob das so ist, wird mit dem echten Test geprüft. Dazu gibt es den Admin-Knopf „Mitgliedschaft simulieren“ (Betrieb → „Ko-fi testen“, `POST /api/admin/kofi/simulieren`): Er schickt eine signierte Testnachricht mit gewählter Stufe und Adresse durch denselben Server-Weg wie Ko-fi. |
| Alles ansehen | Admin-Testmodus → „Freischalten“ (schaltet im Test-Spielstand alles frei, auch die Ko-fi-Teile). |
| Partnerfahrten | Geplant: Testmodus „Testpartner“. Ein simulierter Freund fährt in der Begleit-Simulation dieselbe Fahrt. Damit lassen sich +10 ✦, Herzen, Nebeneinander-Darstellung und der Zug zu zweit ohne zweites Handy prüfen. |

## 3. Partnerreisen (Paket 5)

- **Nebeneinander statt übereinander:** Liegen zwei Figuren näher als etwa 18 px am Bildschirm, rücken sie seitlich auseinander. Die eigene Figur bleibt genau auf dem GPS-Punkt (Regel aus 0057), nur die Figur des Freundes weicht aus.
- **Gemeinsame Fahrt:** Sind beide in derselben Fahrt (Abgleich wie bei „Gemeinsam gefahren“), zeigt die Karte ein breiteres Fahrzeug mit beiden Köpfen im Fenster, die sich zueinander neigen.
- **Freundesliste:** Ein Klick auf einen Freund öffnet sein Profil mit Figur (drehbar) und „Kiez ansehen“. Der Kiez wird nur lesend angezeigt; Einkaufen gibt es weiter nur vor Ort.

### Umsetzung (12.12.2026)

| Teil | Umsetzung |
|---|---|
| Nebeneinander | `Karte.figurenAbgleichen`: Die eigene Figur bleibt auf dem GPS-Punkt. Freunde weichen um 34, −34, 68 … px aus, bis 18 px Abstand zu jeder stehenden Figur frei sind. Das wird nach jeder Kamerabewegung neu gerechnet. |
| Wagen zu zweit | Sitzt ein Freund laut „Gemeinsam gefahren“ in derselben Fahrt, zeigt die eigene Figur einen breiteren Wagen (72 statt 48 Einheiten, Mitte auf dem GPS-Punkt). Beide Köpfe sind um ±7° zueinander geneigt; Partner bekommen ein Herz. Die eigene Figur des Freundes ist solange ausgeblendet. Steigt der Freund später ein, sieht die App bis zu 8× im Abstand von 90 s nach (nur bei sichtbarer App). Beim Umstieg oder Fahrtende fährt jeder wieder allein. |
| Freundesliste | Ein Klick auf Kopf oder Namen öffnet das Profil: Figur mit Drehknöpfen (vorne, rechts, hinten, links) und „Kiez ansehen“. `GET /api/freunde/:id/kiez` antwortet nur bei bestehender Freundschaft und geöffnetem, nicht gesperrtem Kiez, ohne Koordinaten. |
| Testpartner | Testmodus → „Testpartner“: steht auf der eigenen Position (Nebeneinander) und fährt in der simulierten Begleitung mit. Dazu gehören der Wagen zu zweit, Herzen und +10 ✦ im Test-Spielstand. |

**Browserprüfung (Chromium, Messinstanz mit dev-Daten):**
- Nebeneinander: Freund 34 px seitlich, die eigene Figur unverändert auf dem Punkt.
- Simulation 5× mit Testpartner: Beim GPS-bestätigten Einstieg erscheint der Wagen zu zweit, die Figur des Partners ist ausgeblendet, Herzen und „gemeinsam“ werden gezählt.
- Profil: Drehen und Kiez lesend (Kanallichter des Freundes, Tram sichtbar), ohne Fehler.

Integrationstest: Kiez eines Freundes nur für Freunde, 404 ohne geöffneten Kiez, 400 bei ungültiger Kennung.

## 4. Inventar und Laden (Paket 6)

**Ziel:** ein Ort für alles, was man hat, und ein Ort für alles, was man bekommen kann.

| Bereich | Inhalt |
|---|---|
| **Garderobe** (statt verstreuter Listen) | Reiter Figur (Frisur, Farben), Kleidung, Hüte, Umhänge, Begleiter, Outfits. Zeigt nur Besitz und aktuell Kaufbares. Gesperrte Stücke mit Grund: Auszeichnung, Saison, Ko-fi. |
| **Laden** (ein Einstieg) | Reiter **Neu** (zuletzt hinzugefügte Stücke, mit Hinweis-Punkt), **Figur** (Hüte, Umhänge, Begleiter), **Kiez** (Bauen), **Friseur** (Liste der Stadtfrisuren mit Ort, gekauft wird weiter vor Ort), **Dankeschön** (Ko-fi-Pakete abholen, Status je Stufe, Link zu Ko-fi). |
| **Neue Stücke** | Ein Katalog mit `seit`-Datum; „Neu“ ist 14 Tage markiert. So kannst du laufend Neues ergänzen, ohne dass Listen wachsen („Mehr anzeigen“ bleibt). |

**Empfehlung:**
- Ja, einen gemeinsamen Laden mit Garderobe einführen.
- Den Friseur als Ort im Spiel behalten: Er gibt Frisuren nur vor Ort und gehört zum Reiz des Spiels. Im Laden ist er sichtbar, damit man weiß, wo es was gibt.
- Ko-fi-Pakete nicht kaufbar machen, sondern abholen. Nach dem Ko-fi-Eingang erscheinen sie automatisch, „Abholen“ ist nur die sichtbare Bestätigung.
- Kein Echtgeld im Laden, der Laden bleibt Funken-only.

### Umsetzung (12.12.2026)

| Teil | Umsetzung |
|---|---|
| Laden | „Mein Radar“ → „🛍️ Laden“ (`Laden.tsx`), Reiter: <ul><li>**Neu:** Stücke der letzten 14 Tage</li><li>**Figur:** Hüte, Kleidung, Umhänge, Begleiter für Funken; Saison wie bisher</li><li>**Kiez:** Bauwaren des gezeigten Kiezes mit Stand und Knopf „Zum Kiez“; gebaut wird weiter im Kiez</li><li>**Friseur:** alle Stadtfrisuren mit Ort; gekauft wird vor Ort</li><li>**Dankeschön:** Ko-fi-Stufen mit ✓ je Stück, „Für dich eingetroffen“ → „Abholen“, Link zu Ko-fi</li></ul> |
| Hinweis-Punkt | Am Laden-Knopf und am Reiter, wenn es neue, noch nicht angesehene Stücke oder nicht abgeholte Dankeschöns gibt. Gemerkt auf dem Gerät (`radar.laden.gesehen`). |
| Neue Stücke | `katalog.ts`: `NEU_SEIT[id] = "YYYY-MM-DD"` neben dem Katalogeintrag. „Neu“ läuft nach 14 Tagen von selbst aus, die Listen wachsen nicht. |
| Garderobe | Das bisherige Inventar im Editor heißt jetzt „Garderobe“ und hat neu den Reiter „Kleidung“. Es zeigt Besitz und Kaufbares; gesperrte Stücke mit Grund (Auszeichnung, Saison, Ko-fi). |
| Echtgeld | Keines im Laden. Ko-fi-Stücke kommen über das Konto, „Abholen“ ist nur die Bestätigung. |

**Browserprüfung** mit Testkonto (Frühschicht vergeben, 500 ✦):
- Punkt sichtbar; alle Reiter ohne Fehler.
- „Abholen“ und Ansehen von „Neu“ entfernen den Punkt.
- Kauf „Partyhut“ mit Meldung.

Unit-Tests `katalog.test.ts`: 14-Tage-Regel, Punktzählung, Ko-fi-Stufen passend zum Katalog.

## 5. Weitere Fernverbindungen

Im DELFI-Feed gibt es Fernbusse nur von FlixBus (305 Linien). RegioJet, Leo Express (Bus) oder andere tschechische und polnische Busanbieter fehlen. Die genannte abendliche Verbindung über Naumburg nach Prag ist darin nicht enthalten. Möglich wäre ein zusätzlicher offener Feed des jeweiligen Anbieters, falls verfügbar und lizenzrechtlich passend. Das wäre eine eigene Prüfung je Anbieter und kommt in den Plan.
