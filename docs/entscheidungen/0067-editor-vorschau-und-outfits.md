# 0067 – Figur-Editor: kompakte Vorschau, Farbzeile, Rückfrage beim Wechsel, 10 Outfits

Datum: 2026-12-12 · Kennung: 0067

## Rückmeldung

1. Die Vorschau war zu groß, darunter war in der Standardansicht nichts mehr zu sehen.
2. Die Farbzeile war zu breit. Der Farbwähler war nur per Wischen erreichbar, mit Maus und Tastatur gar nicht.
3. Ein Vorschlag oder „Zufall“ überschrieb das Aussehen ohne Rückfrage.
4. Es soll höchstens 10 Outfits geben.

## Umsetzung

- **Vorschau** (`ProfilAnsicht.tsx`, `styles.css`):
  - Dreh-Pfeile als runde Knöpfe links (zurück) und rechts (weiter) neben der Figur. Darunter „360° · Ansicht“.
  - „Laufprobe“ und „Outfits“ als kleine Knöpfe oben rechts.
  - Beim Scrollen wird die Vorschau kompakt: eine Zeile mit kleiner Figur, Pfeilen und Knöpfen.
  - Ab 620 px Breite des Editors (Container-Abfrage) ist der Editor geteilt: links die Figur, mitlaufend, rechts die Auswahl.
- **Farbzeile:** bricht um. Standardfarben und Farbwähler sind ohne Wischen erreichbar.
- **Rückfrage vor Vorschlag oder Zufall** (nur mit Konto, nicht im Testmodus):
  - Optionen: „Ja, speichern“, „Ohne Speichern“, „Abbrechen“.
  - „Ja“ öffnet „Aktuelles Aussehen speichern“ mit Namen. Erst danach wird der Vorschlag angewendet.
- **Outfits:**
  - Höchstens 10 je Konto (`OUTFIT_LIMIT`).
  - Sind alle Plätze belegt, wählt man beim Speichern, welches Outfit überschrieben wird. Der Server überschreibt bei gleicher Kennung, nur im eigenen Konto.
  - Beim Anziehen bleiben Ko-fi-Extras erhalten.

## Tests

- **Integration:** „Outfits (0067)“ prüft die Grenze 10, das Überschreiben bei voller Liste und die Trennung der Konten.
- **WebKit** (iPhone 15, iPhone SE, Desktop):
  - Vorschau 156 px hoch, beim Scrollen kompakt.
  - Farbwähler sichtbar, kein seitliches Scrollen.
  - Ablauf: Vorschlag → Rückfrage → speichern → angewendet.
  - Mit 10 Outfits: Auswahl zum Überschreiben, Ergebnis 10 Einträge mit dem neuen Namen.
