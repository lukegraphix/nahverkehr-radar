# 0066 – Ko-fi-Mitgliedschaft: einmalige Willkommenspakete (Extras)

Datum: 2026-12-12 · Kennung: 0066

## Entscheidung

Ko-fi-Mitglieder erhalten je Stufe einmalig rein optische Extras. Sie gibt es nie im Laden und nie für Funken, und sie bringen keine Spielvorteile. Das ist eine bewusste Ausnahme von „kein Echtgeld im Spiel“, weil nur Dankeschöns vergeben werden.

| Stufe | Extras |
|---|---|
| Frühschicht | Linienmütze, Weichenjacke |
| Liniencrew | zusätzlich Linienumhang, Fiete (Bahnsteigfuchs) |
| Kiezatelier | zusätzlich Frisur Kupfersträhne, Kulisse Kanallichter |

## Umsetzung

- **Webhook** `POST /api/kofi/webhook`:
  - Formularfeld `data` (JSON) mit Verification Token (`KOFI_VERIFICATION_TOKEN`), zeitkonstant geprüft.
  - Nur `Subscription` mit bekannter Stufe zählt.
  - Doppelte Nachrichten (`message_id`) werden ignoriert.
- **Zuordnung über die E-Mail-Adresse des Kontos:**
  - Gibt es noch kein Konto, wartet der Eingang und wird beim ersten Abruf nach der Anmeldung zugeordnet.
  - Danach wird er gelöscht. Unzugeordnete Eingänge werden spätestens nach 1 Jahr gelöscht.
- **Einmalig und dauerhaft:** Ein Upgrade gibt nur fehlende Teile, ein erneuter Beitritt gibt nichts doppelt.
- **Verwaltung:** In „Betrieb“ lässt sich eine ganze Stufe oder ein einzelnes Teil an einen Freund oder per E-Mail-Adresse vergeben (`POST /api/admin/extras`).
- **App:**
  - `GET /api/extras`, auf dem Gerät gemerkt.
  - Das Inventar zeigt gesperrte Extras mit „Ko-fi-Dankeschön ab …“.
  - Die Kupfersträhne erscheint beim Friseur.
- **Datenbank:** Migration `024_extras.sql`.

## Stand der Grafiken

- **Tragbar:** alle sechs Teile (Stand 12.12.2026, abends, siehe 0068 Abschnitt 1):
  - Linienmütze (mit V4-Seitenprofil), Fiete, Kupfersträhne
  - Weichenjacke: neue Ebene „Kleidung“ (`kleidung: "oberteil.weichenjacke"`), Inventar-Reiter „Kleidung“
  - Linienumhang mit hinterer und vorderer Bahn
  - Kulisse Kanallichter als Ortschaft im Kiez (Tag/Nacht)

## Tests

Integrationstest „Extras (0066)“:
- falsches Token
- sofortige und späte Zuordnung
- Doppelte und Spende ohne Stufe
- Upgrade
- Vergabe nur durch Admin, unbekannte Adresse

Integration und Unit 345/345.
