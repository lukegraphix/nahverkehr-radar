# Bedienkonzept v2 (04.12.2026)

Anlass: Test auf dem iPhone. Das ziehbare Blatt ist unpräzise. Die Fahrtliste sprang ständig zum aktuellen Halt zurück, und aktive Funktionen (Fahrzeuge, Erinnerung, Begleitung) waren nicht auf einen Blick sichtbar.
Vorbild sind bewährte Muster großer Verbund-Apps (z. B. HVV, goMV): prominente Suche, klare Abfahrtskarten, wenige und eindeutige Gesten. Übernommen werden die Prinzipien, nicht deren Gestaltung.

## Grundsätze
1. **Tippen statt Ziehen.** Jede Größenänderung hat einen sichtbaren Knopf. Keine Geste ist Pflicht.
2. **Status immer sichtbar.** Aktive Funktionen stehen als Status-Chips oben auf der Karte. Ein Tipp schaltet um oder öffnet die Funktion.
3. **Ein Ziel pro Bildschirm.** Radar zeigt, was in der Nähe fährt, Route plant, Begleitung führt durch die Fahrt.
4. **Die Liste gehört dem Nutzer.** Automatisches Scrollen gibt es nur einmal beim Öffnen, nie während der Nutzer liest.
5. **Ehrliche Quellen.** Plan, Prognose und Fahrplanposition sind sichtbar unterschieden (Chip „Planzeiten“).

## Aufbau Smartphone
```
┌──────────────────────────────┐
│ [🔍 Wohin?            ] [≡]  │  Suchfeld: öffnet Route mit Fokus auf „Nach“
│ (Planzeiten)(🚌 Fahrz.)(🔔 08:02)│  Status-Chips (antippbar)
│ ┌ LIVE ────────────────────┐ │  Live-Leiste nur bei aktiver Begleitung:
│ │ S1 → Leipzig Hbf  in 4 min│ │  nächste Aktion + Countdown, Tipp öffnet die Begleitung
│ └──────────────────────────┘ │
│            KARTE             │
│                              │
├──────────────────────────────┤
│ 21 Halte · 30 min    [▴ Liste]│  Panelkopf: Titel, Zusammenfassung, ein Knopf
│ … Inhalt (aufgeklappt) …     │  zwei Zustände: zu (nur Kopf) / auf (60 % Höhe)
├──────────────────────────────┤
│  Radar   Route   Info        │  Tab-Leiste
└──────────────────────────────┘
```
- **Panel:** Zustand „zu“ zeigt nur den Kopf mit Titel und Kurzinfo. „Auf“ nimmt 60 % der Höhe ein, „Groß“ (Knopf ⤢) 88 %. Der Knopf wechselt zwischen zu und auf, der Pfeil zeigt die Richtung.
- Tippt man auf einen Halt oder ein Fahrzeug in der Karte, öffnet sich das Panel automatisch.
- **Zurück:** Jede Unteransicht (Fahrt, Tafel) hat oben einen Zurück-Knopf. Der Panelkopf zeigt, wo man ist.

## Tablet und PC
Linke Navigationsleiste (ein- und ausklappbar) und Seitenpanel (ein- und ausklappbar) wie bisher. Suchfeld und Status-Chips liegen oben über der Karte, die Live-Leiste ebenfalls.

## Status-Chips
| Chip | Zustand | Tipp |
|---|---|---|
| Planzeiten / Echtzeit | Datenart, Ausfall rot | öffnet Info |
| 🚌 Fahrzeuge | an/aus | schaltet um |
| 📍 Standort | aktiv, ungenau, aus | holt den Standort neu |
| 🔔 hh:mm | Erinnerung geplant/versendet | öffnet die Begleitung |
| ▶ Begleitung | läuft | öffnet die Begleitung |

## Live-Vorschau
- **In der App:** Die Live-Leiste zeigt bei aktiver Begleitung die nächste Aktion mit Countdown, etwa „Losgehen in 3 min“, „S1 ab Gl. 2 in 5 min“, „Aussteigen in 2 min: Leipzig Hbf“, „Umstieg: Tram 15 ab 08:21“.
- **Auf dem Sperrbildschirm (optional, eigener Schalter):** Live-Updates als Mitteilungen, die sich gegenseitig ersetzen (gleiches `tag`). Gesendet wird zu festen Zeitpunkten: Losgehen, 2 min vor Abfahrt, 2 min vor Ausstieg, beim Umstieg, Ziel erreicht.
  - Ausdrückliches Opt-in mit Hinweis: „Zeigt Linie und Halt auf dem Sperrbildschirm.“ Standard bleibt der neutrale Text.
  - Echte iOS-„Live-Aktivitäten“ (Dynamic Island) gibt es nur für native Apps. Das ist laut PLAN.md ein eigenes natives Paket. Die PWA kommt dem mit ersetzenden Mitteilungen so nahe wie möglich.

## Bewusst anders und besser
- Fahrzeuge auf Fahrplanposition sind sichtbar, aber klar als „nach Fahrplan“ gekennzeichnet.
- Gleisnummern auf der Karte, Umstiegsbewertung mit Puffer in Minuten.
- Losgehzeit aus dem echten Fußweg ab dem eigenen Standort.
- Datenschutz: Position nur gerundet, Sperrbildschirm neutral, Live-Inhalt nur mit Opt-in.
