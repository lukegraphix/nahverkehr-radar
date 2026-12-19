# Ko-fi-Mitgliedschaften (optional, für Selbstbetreiber)

Nahverkehr-Radar kennt zwei getrennte Wege der Unterstützung:

| | Freiwilliger Link | Mitgliedsstufen |
|---|---|---|
| Schalter | `SPENDEN_URL` | `KOFI_TIERS_AKTIV=true` und `KOFI_VERIFICATION_TOKEN` |
| In der App | Knopf „☕ Ko-fi“ und „Unterstützen“ im Laden | zusätzlich „Ko-fi-Dankeschön“ mit den Stufen |
| Spielvorteile | keine | rein optische Extras je Stufe (einmalig, unverkäuflich) |
| Standard | leer (kein Hinweis) | aus |

Die Kiezkollektionen (`KOLLEKTIONEN_AKTIV`) sind unabhängig davon immer kostenlos erspielbar.

## Aktivieren

1. Bei Ko-fi unter *Settings → API → Webhooks* die Adresse `https://<domain>/api/kofi/webhook` eintragen und den *Verification Token* kopieren.
2. In der Umgebung der Instanz setzen: `KOFI_TIERS_AKTIV=true`, `KOFI_VERIFICATION_TOKEN=<token>`.
3. Den API-Dienst neu starten (bei Compose: `docker compose up -d api`).
4. Die Stufennamen bei Ko-fi müssen „Frühschicht“, „Liniencrew“ oder „Kiezatelier“ heißen (Groß-/Kleinschreibung egal).
5. Mit einem Testkonto prüfen: In der Betriebsansicht (Rolle Admin) unter „Ko-fi testen“ eine Mitgliedschaft ohne Zahlung simulieren.

Zuordnung: Ko-fi meldet die E-Mail-Adresse der Unterstützerin oder des Unterstützers. Gibt es ein Konto mit dieser Adresse, werden die Teile sofort freigeschaltet; sonst beim ersten Abruf nach der Anmeldung. Wartende Eingänge werden nach 365 Tagen gelöscht. Wurde bei Ko-fi eine andere Adresse verwendet, können Admins die Teile in der Betriebsansicht von Hand vergeben.

## Deaktivieren

`KOFI_TIERS_AKTIV=false` (oder weglassen) und den API-Dienst neu starten. Danach gilt serverseitig, auch für ältere, noch zwischengespeicherte App-Versionen:

- Der Webhook antwortet weiter mit `200`, speichert aber nichts (auch keine Adresse) und ordnet nichts zu.
- Wartende Eingänge werden nicht mehr zugeordnet, die Testsimulation und die Vergabe ganzer Stufen sind gesperrt.
- Bereits freigeschaltete Gegenstände und gespeicherte Outfits bleiben dauerhaft nutzbar.
- Admins können weiterhin einzelne Teile von Hand vergeben.
- Die App zeigt keine Mitgliedschaftshinweise mehr, nur den freiwilligen Link aus `SPENDEN_URL`.

Wichtig: Der Schalter beendet keine bestehenden Abos bei Ko-fi. Neue Abschlüsse verhindert man bei Ko-fi selbst (*Memberships → Membership Mode → Off*); laufende Zahlungen enden erst, wenn sie gekündigt werden.

Dieselbe Belohnung wird nie doppelt vergeben: Freischaltungen sind je Konto und Gegenstand eindeutig, egal ob sie aus Ko-fi, der Verwaltung oder einer Kollektion stammen.
