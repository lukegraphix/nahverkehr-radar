# 0063 – Start absichern, Service Worker nur offline

Datum: 2026-12-12 · Kennung: 0063

## Fehler

In Firefox (und gemeldet für DuckDuckGo) blieb die App beim Platzhalter „Nahverkehr-Radar lädt …“ aus `index.html` stehen. Das App-Skript startete nie, und auch der Startwächter erschien nicht.

## Ursache

Die Ursache war ein veraltetes `index.html` aus dem Service Worker:

- Der bisherige Service Worker beantwortete jede Navigation mit einem eigenen `fetch` und fiel bei einem Fehler auf die gespeicherte Seite zurück.
- Werden Abrufe aus dem Service Worker blockiert (Datenschutzfunktionen, Erweiterungen) oder schlagen sie fehl, bleibt die alte Seite mit nicht mehr vorhandenen Bundles stehen.
- Der neue Service Worker konnte sich dann ebenfalls nicht installieren, weil `cache.addAll` bei einem Fehler komplett scheitert.

Zusätzlich liefen Startschritte in `main.tsx` ungeschützt vor dem ersten Zeichnen. Ein Fehler darin hätte ebenfalls beim Platzhalter geendet.

## Änderungen

- **`sw.js` (v10):**
  - Greift online nicht mehr ein, der Browser lädt alles selbst.
  - Offline liefert er die gespeicherte Shell.
  - Die Installation ist fehlertolerant (`allSettled`).
  - Die Seite meldet nach dem Laden die aktuellen Bundles, und der Service Worker legt sie für offline ab.
- **`public/startwaechter.js`:** altes JavaScript, läuft vor der App. Startet sie nicht, erscheint nach 12 s eine Hilfe mit Fehlertext, Browserversion, „Neu laden“ und „App zurücksetzen“.
- **`main.tsx`:** jeder Startschritt einzeln mit `try/catch`.
- **`GET /zuruecksetzen`:** `Clear-Site-Data: "cache", "storage"` als Notausgang für Browser mit festsitzendem altem Service Worker.

## Tests

- Chromium, Firefox, WebKit, Pixel-7- und iPhone-15-Emulation, angemeldet und abgemeldet, über die Tailscale-Adresse: Die App lädt.
- Blockiertes Bundle: Der Startwächter erscheint in allen drei Engines.
- Simulierter alter Service Worker mit blockierten Abrufen aus dem Service Worker (Chromium): Nach der Auslieferung von v10 läuft die App, v10 ist aktiv.
- Offline nach dem Füllen: Die Shell erscheint mit 10 Einträgen im Speicher.
