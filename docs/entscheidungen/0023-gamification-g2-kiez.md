# 0023 – Gamification G2: Heimathalte, Kiez, Sport zu Hause, Konto-Sicherung

- **Datum:** 05.12.2026
- **Auslöser:** Plan „Mein Radar-Kiez“ (0022), Vorgaben: 2 feste + 1 temporärer Heimatort, höchstens eine Änderung pro Woche, Figur zu Hause mit Sport; Punkt 7 (Hüte, kein Echtgeld) vorbereitet.

## Entscheidungen
- **Heimathalte** (`heimat.ts`): immer eine **Haltestelle, keine Adresse**; bis zu 2 feste + 1 „Unterwegs-Heimat“ mit Enddatum (≤ 60 Tage, läuft automatisch ab).
  - Erstes Belegen eines Platzes frei, danach **höchstens eine Änderung pro Woche** über alle Plätze.
  - **Entfernen geht immer** (eigene Daten löschen darf nie warten); neu Belegen eines benutzten Platzes zählt dann als Änderung.
  - Bleiben **nur auf dem Gerät** (nicht in der Konto-Sicherung). Nutzen: Schnellwahl 🏠/🧳 in Start/Ziel, kleines Haus auf der Karte (nur lokal).
- **Kiez** (`kiez.ts`, `KiezAnsicht.tsx`): 14 Teile in eigener SVG-Grafik mit festen Plätzen (Knöpfe statt Ziehen), Preise 20–300 Funken, Haltestellenschild gratis. Tag/Nacht nach Uhrzeit.
- **Laden-Struktur** allgemein (`Ware` mit `preis: number | null`): `null` = nur als Auszeichnung, nie im Laden – Grundlage für Hüte (Punkt 7). **Funken sind nie für Geld kaufbar.**
- **Sport zu Hause:** Hampelmann, Kniebeuge, Joggen, Strecken immer; Springseil, Ball, Yogamatte schalten Seilspringen, Dribbeln, Yoga frei. Bei „Bewegung reduzieren“ ruhig.
- **Funken-Kontostand** = Summe verdient je Gerät − Summe Gekauftes. Alter G1-Stand wird übernommen.
- **Konto-Sicherung (Opt-in, Einstellungen → Konto):** Tabelle `konto_spiel` (Migration 012), ein Dokument je Konto mit Spielstand + Figur; Gerät führt zusammen (Funken je Gerät als Maximum, Käufe/Stempel als Vereinigung → nichts doppelt, nichts verloren), Figur: neuere Änderung gewinnt. Ausschalten und Kontolöschung entfernen die Kopie. Server prüft Schema/Größe (≤ 200 kB), unbekannte Felder (z. B. Heimat) werden abgelehnt.

## Messwerte / Prüfung
- Tests: 248/248 (neu: Laden, Zusammenführen, Altstand, 3 Heimat-Regeln, Konto-Integration).
- Browser (iPhone 15): 233 Funken → 5 Teile gebaut → 38; Heimathalt gesetzt, einmal geändert, dritte Änderung gesperrt; Gerät B nach Anmeldung: 38 Funken, 6/14 gebaut, Heimathalt **nicht** übertragen; Kauf auf B (Ball 35) → A zeigt 3 Funken.
- Geräteprüfung 12/12 ohne Auffälligkeiten; Einladungsmodus und echter Mailversand wiederhergestellt; Testkonto gelöscht.

## Offen
- Punkt 7: Hüte (Laden + nur-Auszeichnung), später Haustiere/Umhang.
- G3: Halte-Paten mit Fahnen, servergeprüfte Meldungs-Belohnungen.
