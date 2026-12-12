# 0071 – Umhänge V5: eine geschlossene Stofffläche

Datum: 2026-12-12 · Kennung: 0071 · Ersetzt die Umhang-Regeln aus V4 und die Ko-fi-Vorderbahn aus 0068 (Abschnitt 1)

## Entscheidung

- **Eine Fläche:** Jedes Umhang-Modell zeichnet je Figur genau eine geschlossene Stofffläche (`.f-cape-geschlossen`, `figur-umhang.ts`). Sie reicht von beiden Schultern über Brust, Arme und Hände bis zum Saum, der Kragen schließt unter dem Kinn.
- **Blickrichtungen:** vorne, hinten und Profil. Links ist das gespiegelte Profil; die Spiegelung geschieht nur einmal, über die Blickrichtung.
- **Reihenfolge innen → außen:** Körper, Kleidung (auch Weichenjacke), Schal mit Enden, Stofffläche mit Kragen und Saum, Kopf. Der Rucksack ist im Profil hinter der Schulter sichtbar und liegt hinten auf dem Stoff; die Antenne bleibt mit ihrer Halterung zusammen.
- **Verdeckt in jeder Pose** (auch Sitzen und Winken): Arme, Hände und die Ärmel der Weichenjacke.
- **Bleibt ausgerüstet:** Schal, Fanschal, Jacke, Anstecker und Kleidung bleiben unter dem Stoff angezogen und erscheinen beim Ablegen wieder.
- **Herzballon:** Der Griff bleibt am ursprünglichen Handpunkt unter dem Stoff, die sichtbare Schnur kommt am Stoffrand heraus. Im Profil läuft die Schnur weiter nach vorn (Abstand 16,5 statt 12,6), damit das Herz nicht vor dem Gesicht hängt.
- **Bewegung:** Beim Gruß hebt sich die Stoffseite, beim Gehen und Springen schwingt der Stoff. Bei „Bewegung reduzieren“ steht er still.
- **IDs:** Der Ko-fi-Umhang behält seine Katalog-ID `umhang.linienumhang` (Besitzstände bleiben) und nutzt den Stil `umhang.regenlinie`: dunkelblau, orangefarbener Linienverlauf, vier helle Stationen. `umhang.regenlinie` ist als Alias hinterlegt.
- **Abgelöst:** die geteilte Profilzeichnung (`.f-umhang-profil-vorne/-hinten`), `capeTeile`, `f-cape-zu` (Arme verstecken) und die Vorderbahn aus 0068. Inventar und Editor zeigen dieselbe geschlossene Zeichnung.

## Nebenbefund behoben

Herzballon ohne Umhang im Profil: Das Herz überdeckte das Kinn. Der Abstand ist jetzt 15 statt 12,6.

## Prüfung

| Prüfung | Ergebnis |
|---|---|
| Unit (`kofi-grafiken.test.ts`) | Eine Fläche je Modell, Blickrichtung und mit/ohne Jacke: nach dem Schal, vor dem Kopf, ohne Arme/Hände/Ärmel. Rucksack-Lage, Linienverlauf mit 4 Stationen, Ballongriff unter dem Stoff bzw. in der Hand, Ablegen. |
| Mitgelieferte Renderer-Prüfung (`pruefen.mjs`, Modulliste um `kupferstraehne`, `kofi-extras` ergänzt) | 1.728 Kombinationen (8 Modelle × 4 Blickrichtungen × Rucksack 0/1/6 × Schal aus/uni/Fan × Hose/Rock/Kleid × Ballon) |
| Mitgelieferte Chromium-Prüfung (nach Node portiert) | 49 Figuren × 7 Zeitpunkte × 2 Bewegungseinstellungen: Stoff deckt Schultern, Hände, Brust; Reihenfolge; Spiegelung; Stillstand bei reduzierter Bewegung |
| E2E im echten Editor (laufender Build, Testkonto mit allen Ko-fi-Stücken) | 30 Zustände über die Oberfläche: Anziehen, 4 Blickrichtungen mit und ohne Weichenjacke, Schal aus/uni/Fan, Rock, Kleid, lange Haare, Kupfersträhne, Herzballon, Laufprobe, Outfit speichern (Server nimmt `kleidung` an), Neuladen, Kartenfigur steht/sitzt/winkt/geht/springt/fährt, Ablegen. Keine Seitenfehler. |
| Integration / Typprüfung / Web-Build | 359/359 · ok · ok |

Die Vergleichstafel aus dem laufenden Build liegt außerhalb des Repos bei den Prüfunterlagen.
