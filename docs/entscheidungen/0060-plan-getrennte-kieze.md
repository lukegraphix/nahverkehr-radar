# 0060 – Plan: getrennte Kieze statt einem gemeinsamen (noch nicht umgesetzt)

Datum: 2026-12-08 · Kennung: 0060 · Status: Plan, wartet auf Freigabe

## Ausgangslage

Es gibt drei Heimathalte: Heimat 1, Heimat 2 und Urlaub (0041). Der Kiez ist aber **einer**: `gekauft`, `platziert`, `ort` und `kasse` im Spielstand gelten für alle drei. Deshalb stehen an jedem Heimathalt dieselben Häuser.

## Vorschlag (Rückmeldung 08.12.)

1. Jede Person beginnt mit **einem** Kiez.
2. Ist er **voll**, also alle Bauplätze bebaut (`KIEZ_PLAETZE`: Gebäude-, Stand-, Sport-, Tier- und Dekoplätze), wird ein **zweiter Kiez** an einem beliebigen Heimathalt freigeschaltet. Er startet leer.
3. Ist auch der zweite voll, kommt der **Urlaubskiez** am Urlaubshalt dazu. Eigene Urlaubshintergründe und neue Häuser werden später gestaltet und sind hier nur vorgemerkt.

## Datenmodell

- `Spielstand.kieze: Record<"k1" | "k2" | "urlaub", { halt, ort, platziert, kiezKaeufe, kasse }>`.
- Gemeinsam bleiben Funken, Stempel, Auszeichnungen, Hüte, Rucksack und Sammelbuch.
- **Umzug:** Der bisherige Kiez wird `k1`, gekaufte `kiez.*`-Teile wandern dorthin. Niemand verliert etwas.
- **Öffentlicher Kiez (Besuche):** `kiez_oeffentlich` bekommt den Schlüssel `(konto_id, kiez)` statt `konto_id`, also höchstens 3 Zeilen je Konto. Besucher sehen den Kiez des Halts, an dem sie stehen.
- **Einkommen:** je Kiez getrennt (Kasse, Verkehrsfaktor des eigenen Halts). Der Wohlfühl-Deckel gilt weiter je Kiez, die Tagesgrenze für Funken (≤ 400/Tag, 0041) bleibt gemeinsam. Damit bringen mehr Kieze nicht unbegrenzt Funken.

## Ressourcen (gemessen bzw. abgeschätzt)

| Was | Heute | Mit 3 Kiezen |
|---|---|---|
| Spielstand je Konto (Konto-Sicherung) | Ø 1,5 KB (gemessen, Grenze 200 KB) | + ca. 1–3 KB je weiterem Kiez |
| `kiez_oeffentlich` | 1 Zeile je Konto, ca. 2 KB | höchstens 3 Zeilen |
| 10.000 Konten | ca. 35 MB | höchstens ca. 100 MB |
| Rechenzeit | Kiez-Szene als SVG im Gerät | gleich, es wird immer nur ein Kiez gezeichnet |
| Server-CPU, Router | – | keine Änderung |

Für Server und Gerät fällt das praktisch nicht ins Gewicht. Der Aufwand liegt in der Entwicklung, geschätzt 1–2 Arbeitstage plus Tests:

- Umzug des Spielstands
- Zusammenführen beim Sync
- Besuche und Markthalle je Kiez
- Freischalt-Logik „voll“
- Kiez-Wechsel in „Mein Radar“
- Anpassung der Auszeichnungen

## Offene Entscheidungen

- **Was zählt als „voll“?** Alle Gebäude- und Standplätze, oder alle Plätze inklusive Deko, Sport und Tier?
- **Ort des zweiten Kiezes:** Darf er am selben Halt wie Kiez 1 liegen, oder nur an Heimat 2?
- **Urlaubskiez:** Was passiert, wenn der Urlaubshalt abläuft (Urlaub höchstens n Tage)? Ruht der Kiez bis zum nächsten Urlaub, oder zieht er mit?
