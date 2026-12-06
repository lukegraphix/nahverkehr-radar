# 0037 – Begleitung im Hintergrund, saubere Testtrennung, Funkturm-Stufen, Kopftuch/Schal, Böe

Datum: 2026-12-06 · Kennung: 0037 (0036 war der Böen-Nachtrag zu 0035)

## Fehler und Ursachen

| Fehler | Ursache | Maßnahme |
|---|---|---|
| Simulierte ICE-Begleitung (Lutherstadt Wittenberg) taucht nach dem Löschen wieder in „Meine Fahrten“ auf | `Begleitung` hat ihre Fahrt beim Mounten erneut gespeichert, bevor App die Wiederherstellung prüfte. Test und Live teilten außerdem `radar.begleitung` und `radar.fahrten`. | Kein erneutes Speichern beim Mounten. Die Wiederherstellung prüft, ob die Fahrt noch gespeichert und begleitet ist und höchstens 30 min vorbei. Abgelaufene Begleitungen werden beim Start beendet (`abgelaufeneBegleitungenBeenden`). |
| Neue Planung zeigt im Live-Modus keinen Fußweg, stattdessen den alten ICE mit „Ende“ | Die Karte bekam `begleitung ?? reise`, also immer die alte Begleitung. | Die Karte zeigt die Begleitung nur, wenn die Begleitansicht offen ist. Sonst zeigt sie die Planvorschau. |
| Simulation bricht beim Wechsel des Reiters ab | Der Panel-Inhalt hat einen Schlüssel pro Reiter und Titel. Ein Wechsel hat `Begleitung` neu gemountet, das hat Simulation, GPS-Verfolgung und Timer gestoppt. **Im Live-Modus war es genauso**: Die Standortverfolgung endete beim Wechsel in den Kiez. | Die Begleitung liegt jetzt in einem eigenen, nicht geschlüsselten Container und wird nur ausgeblendet. Die Leiste „Begleitung läuft im Hintergrund – antippen zum Öffnen“ öffnet sie wieder. |
| Test-Fahrten vermischen sich mit Live | Gemeinsame Speicherschlüssel, Sync lief auch im Test | Eigene Schlüssel `radar.test.fahrten` und `radar.test.begleitung`. Kein Server-Sync im Test. Beim Ausschalten des Testmodus werden Test-Fahrten samt Weckern gelöscht (`testFahrtenEntfernen`). |
| Zwei GPS-Figuren während der Begleitung | Der Suchpunkt „In der Nähe“ und die eigene Begleit-Figur waren beide eine Personenfigur. | Während der Begleitung gibt es nur eine Figur: Sie sitzt im Fahrzeug, wenn man laut Plan mitfährt, und läuft sonst. Der Suchpunkt ist dann ein kleiner blauer Punkt. Beide Zeichen stehen in der Legende. |
| Kartentipp ohne Wirkung außerhalb von „In der Nähe“ | Kein Hinweis | Ein Hinweis mit dem Knopf „Zu „In der Nähe““ erscheint und verschwindet nach 7 s. |
| Planen und Begleiten sehen gleich aus | – | Das Panel trägt `modus-planen` (blauer Rand, Titel „Route planen“) oder `modus-begleitung` (grüner Rand, Marke „● Begleitung läuft“). Eine beendete Begleitung schließt nach 2 min von selbst und kündigt das vorher an. |

## Funkturm (Antenne) – Funken je Fund

Simulation mit 20 Halten je Fahrt, Trefferquote je Halt nach Umkreis, höchstens 10 Funde am Tag:

| Stufe | Umkreis | Treffer je Halt | Funde je 20 Halte | Funken je Fund | ≈ Funken je 20 Halte |
|---|---|---|---|---|---|
| ohne Turm | 80 m | 9,9 % | ≈ 2 | 2 | ≈ 4 |
| 1 | 160 m | 16,1 % | ≈ 3,2 | 2 | ≈ 6 |
| 2 | 260 m | 22,1 % | ≈ 4,4 | 3 | ≈ 13 |
| 3 | 380 m | 27,5 % | ≈ 5,5 | 3 | ≈ 17 |
| 4 | 520 m | 31,9 % | ≈ 6,4 | 4 | ≈ 26 |
| 5 | 700 m | 35 % | 7 | 5 | ≈ 35 |

Vorher brachte jeder Fund pauschal 2 Funken. Dadurch stieg der Ertrag nur von 4 auf 14, und spätere Stufen waren kaum zu merken. Jetzt steigen Umkreis und Wert je Fund gemeinsam (`ANTENNE.funkenJeStufe = [2,2,3,3,4,5]`), und jede Stufe bringt sichtbar mehr. Die Tabelle steht auch in der Kiez-Ansicht beim Funkturm.

## Darstellung

- Kopftuch:
  - vorn eine dunklere Saumlinie und eine gebundene Schleife unter dem Kinn
  - seitlich ein eigener Umriss über Hinterkopf und Nacken, sodass kein Kopf mehr herausragt
  - hinten ein Knoten mit Zipfeln statt eines Dreiecks
- Schal: vorn mit Band, zwei hängenden Enden mit Streifen, Fransen und Knoten. Der Fan-Schal bleibt unverändert.
- Böe: Eine durchgehende Bahn verbindet Linie, Schleife und auslaufende Welle. Drei Strichfenster mit gleicher Geschwindigkeit laufen hindurch. Die Spirale bleibt nicht mehr stehen, sondern dreht weiter und läuft nach rechts als Welle aus.

## Tests

- `scripts/node.sh npx tsc -p apps/web --noEmit`: ok
- `scripts/test-integration.sh`: 296/296 bestanden
- Geräte-QA (`qa.cjs`): 12/12 Geräte und Themen ohne Probleme
- Ende-zu-Ende-Ablauf (Admin, Planung mit Fußweg in der Vorschau, Kartenhinweis, Begleitung, Reiterwechsel, Löschen und Neuladen, Testmodus mit Simulation und Reiterwechsel, Testmodus aus): alle Prüfungen grün
  - Nach „Testmodus aus“ ist Live leer und Test geleert.
- Danach Testkonten gelöscht und `ACCESS_MODE=invite` mit echtem SMTP wiederhergestellt.

## Offen

- Gerätetest auf echtem iPhone: Begleitung im Hintergrund über längere Zeit mit gesperrtem Bildschirm.
