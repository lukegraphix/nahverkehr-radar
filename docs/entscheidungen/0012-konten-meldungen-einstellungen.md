# 0012 – Paket 5: Konten, Einladung, Fahrgastmeldungen, Moderation; Einstellungsseite, Aktionsleiste, App-Icons

- **Datum:** 05.12.2026, 00:30–01:30 MEZ
- **Auslöser (Rückmeldung aus dem Test):** Paket 5 bauen. Hell/Dunkel als eigene Einstellungsseite. Nach der Auswahl einer Route fehlte ein fest sichtbarer Knopf. Das neue Logo wurde auf dem iPhone nicht angezeigt. SMTP später über radar@example.org.

## Entscheidungen
- **Anmeldung ohne Passwort, per E-Mail-Link** (MODELL.md):
  - Der Link gilt 15 Minuten und nur einmal; das Einlösen ist atomar (`UPDATE … WHERE verbraucht_um IS NULL`).
  - Gespeichert werden nur SHA-256-Hashes von Link, Sitzung und Einladungscode.
  - `/api/auth/link` antwortet immer gleich (202), egal ob die Adresse bekannt ist.
  - Begrenzung: 3 Links pro Adresse in 15 min, 10 pro IP und Stunde.
  - Sitzungs-Cookie `radar_sitzung`: HttpOnly, SameSite=Lax, Secure (bei https), 30 Tage.
  - Schreibende Anfragen nur vom eigenen Ursprung (Origin-Prüfung gegen CSRF).
  - Link-Token und Einladungscode werden nach dem Öffnen sofort aus der Adresszeile entfernt (`history.replaceState`), damit sie nicht in Verlauf oder Screenshots landen.
- **Einladung:**
  - Code optional an eine Adresse gebunden, mit Rolle (nutzer/moderator/admin), Anzahl Nutzungen und Ablauf (Standard 14 Tage, 1 Nutzung).
  - Erstellen per CLI (`radar-worker einladung --email … --rolle admin`) oder in der App (Moderation/Verwaltung, Rolle immer „nutzer“).
- **Zugangsmodus `ACCESS_MODE`:**
  - `invite` (Standard im Code): alle Daten-APIs nur mit Sitzung (401 `anmeldung_noetig`); offen bleiben nur Status, Anmeldung und VAPID-Schlüssel. Die App zeigt dann eine Anmeldeseite.
  - `offen`: Lesen ohne Konto. Schreiben (Meldungen, Stimmen) braucht immer ein Konto.
  - **Entwicklungsinstanz bleibt vorerst `offen`**, bis echtes SMTP eingetragen ist – sonst wäre der Betreiber ausgesperrt. Vor jeder Veröffentlichung auf der Live-Domain: `invite`.
- **Fahrgastmeldungen** (getrennt von offiziellen Störungen, CLAUDE.md):
  - 6 Kategorien statt Freitext (kommt nicht/Wartezeit, verspätet, Ausfall laut Anzeige, Halt entfällt, Umleitung, sehr voll). Optional ein Grund bis 140 Zeichen mit Hinweis „keine Namen, Kennzeichen, Personenbeschreibungen“.
  - Wiederholungen desselben Kontos zählen einmal (gleiche Fahrt/Halt/Kategorie wird aktualisiert). Idempotenzschlüssel gegen Doppelsenden.
  - Anzeige je Kategorie: Personenanzahl, Median der Minuten, Bewertung „unbestätigt“ (1 Person), „mehrfach gemeldet“ (≥ 2 Personen oder Zustimmung), „umstritten“ (Widerspruch überwiegt). Immer mit Etikett „Fahrgastmeldung“ und dem Hinweis „nicht vom Verkehrsunternehmen geprüft“.
  - Eine Stimme pro Konto und Meldung („Stimmt“/„Stimmt nicht“), nicht für eigene Meldungen.
  - Autor-IDs werden nie ausgegeben; die Moderation sieht nur ein Kürzel (md5-Präfix).
  - Ablauf: 30 min (Umleitung/Überfüllung 60 min). Rohdaten 7 Tage, Moderationsprotokoll 30 Tage. Aufräumen im Worker alle ~4 h.
  - Antwort `/api/meldungen` mit `Cache-Control: private, no-store` – mit `max-age=15` zeigte der Browser nach dem Senden die alte, leere Liste (im Playwright-Test gefunden).
- **Kontolöschung** entfernt Adresse, Sitzungen, Meldungen, Stimmen und offene Links sofort (ON DELETE CASCADE).
- **E-Mail:** nodemailer mit `SMTP_URL` und `MAIL_FROM`. Ohne diese Werte ist die Anmeldung aus (`mailBereit: false`, die App zeigt „noch nicht eingerichtet“). Für die Entwicklung gibt es Mailpit (`compose.dev.yaml`, Oberfläche http://127.0.0.1:8026, nur lokal). Die Mail ist reiner Text, ohne Tracking und ohne externe Bilder.
- **Vertrag:** Fehlercode `anmeldung_noetig` ergänzt (`packages/contracts`).

## Oberfläche
- **Einstellungen (neuer Reiter):** Darstellung System/Hell/Dunkel (auch die Karte wird umgefärbt), große Bedienelemente, Fahrzeuge, Reise-Standards (Umstiegsreserve, Zugang, persönliche Reserve, Live-Updates), Konto, Daten auf dem Gerät löschen, Legende, Quellen.
- **Konto:** Anmeldeformular (E-Mail, optional Einladungscode); angemeldet: Rolle, Abmelden, Konto löschen (mit Rückfrage); für Moderation/Verwaltung zusätzlich „Freunde einladen“ (Teilen-Menü bzw. Kopieren) und „Meldungen moderieren“ (Ausblenden/Einblenden).
- **Melden:** Knopf „Beobachtung melden“ in der Fahrtansicht und in der Begleitung (auch in der Frage „Fährst du noch mit dieser Verbindung?“). Ablauf in drei Tipps: Kategorie → Minuten mit −/+ → Senden. Keine Gesten.
- **Feste Aktionsleiste:** Nach Auswahl einer Verbindung bzw. Fahrt stehen „Merken/Begleiten“ bzw. „Diese Fahrt nehmen“ fest über der Navigation, ohne Scrollen.
- **App-Icons:** PNG für iOS (apple-touch-icon 180 px), 192/512 px und maskierbar, favicon 32 px. Service Worker `radar-shell-v4` lädt nach Aktualisierung neu. Auf dem iPhone muss die Web-App einmal vom Home-Bildschirm entfernt und neu hinzugefügt werden, weil iOS das Icon beim Hinzufügen speichert.

## Messwerte und Tests ✅
- **Integration (PostGIS):** `apps/api/src/konten.test.ts`, 5 Tests: gleiche Antwort für unbekannte Adressen, Einladung → Link → Einlösen, Link nur einmal, adressgebundene Einladung, Einladungsmodus 401/200, fremder Origin 403, Begrenzung 3/15 min, Meldungen (idempotent, Wiederholung, mehrfach gemeldet, Median, Stimmen, Moderation, keine Adressen in Ausgaben), Kontolöschung.
- **Gesamt:** Typecheck sauber, 157/157 Unit- und Integrationstests.
- **Ende-zu-Ende (Playwright, iPhone 15, echter Stack mit Mailpit):** Link anfordern → Mail in Mailpit → Link öffnen → angemeldet, Token aus URL entfernt → Fahrt öffnen → „Verspätet +7 min, Baustelle am Halt“ melden → Karte „Fahrgastmeldung · unbestätigt“ erscheint → Moderation blendet aus und ein → Einladungslink erstellt. Keine Konsolenfehler.
- **Einladungsmodus:** `ACCESS_MODE=invite` → `/api/nearby` 401, Anmeldeseite auf iPhone SE (hell) und iPhone 15 (dunkel), Einladungscode aus `?einladung=` vorbelegt, kein Überlauf.
- **Geräte-QA:** iPhone SE, 15, 15 Pro Max, iPad mini, iPad Pro quer, Desktop, jeweils hell und dunkel: 12/12 ohne Überlauf, Überlappung oder Fehler, alle Tippflächen ≥ 32 px (Zoom 44 px), Aktionsleiste ohne Scrollen sichtbar.

## Offen
- Echtes SMTP für radar@example.org eintragen (Schritte im Übergabeprotokoll), danach Admin-Einladung erzeugen und auf `ACCESS_MODE=invite` umstellen.
- Begrenzer liegen im Speicher (ein API-Prozess). Bei mehreren Instanzen: in die Datenbank verlegen.
- Meldungen erscheinen noch nicht in Abfahrtslisten und auf der Karte, nur in Fahrtansicht und Begleitung.
- Datenschutzbegutachtung (Agent `privacy-review`) vor der Öffnung (Paket 7).

## Nachtrag 05.12.2026 vormittags – Rückmeldung aus dem Test nach der ersten echten Anmeldung
- **Problem:** Der Link aus der Mail öffnet auf dem iPhone Safari. Die Home-Bildschirm-App hat einen eigenen Speicher (Cookies, localStorage), deshalb war sie danach nicht angemeldet.
- **Entscheidung:** Die Mail enthält zusätzlich einen **6-stelligen Code** (Betreff „123456 ist dein Anmeldecode …“). Die App fragt nach dem Senden direkt danach (`autocomplete=one-time-code`, iOS schlägt den Code über der Tastatur vor) und meldet nach der 6. Ziffer automatisch an. Der Link bleibt für Browser.
  - Es gilt nur der neueste Code je Adresse (eine neue Anforderung entwertet ältere Codes und Links), 15 min, einmalig.
  - Höchstens 5 Fehlversuche je Code, danach ist er verbraucht. Zusätzlich 10 Versuche je Adresse bzw. IP in 15 min. Gespeichert wird nur `sha256(token_hash:code)` (Migration 006).
  - Eine Store-App ist dafür nicht nötig.
- **SMTP:** Einzelwerte `SMTP_HOST/PORT/USER/PASS` (Passwort roh in einfachen Anführungszeichen) statt URL mit Kodierung. Gemessen: `smtps://…:587` scheitert (falsches Schema), ein Leerzeichen im Passwort ergab `535`. Nach der Korrektur ist die Anmeldung beim Mailserver OK. `COMPOSE_FILE` in `.env` auf dem Entwicklungsrechner, damit Port 4300 beim Neustart erhalten bleibt.
- **Start per GPS:** Im Feld „Von“ gibt es fest einen Standort-Knopf. „Mein Standort“ steht auch ohne vorherige Ortung immer in der Vorschlagsliste. Der Standort wird nur auf Knopfdruck geholt, mit klarer Meldung bei fehlender Freigabe.
- **Verlorene „Meine Fahrten“:** Beim Entfernen der Web-App vom Home-Bildschirm (empfohlen für das neue Icon) löscht iOS deren Speicher. Die Fahrten lagen nur auf dem Gerät. Offen als Entscheidung: Fahrten mit dem Konto synchronisieren.
- **Tests:** Integration +1 (Code: richtig, alt, einmalig, 5 Fehlversuche), Unit +3 (SMTP-Optionen), gesamt 161/161. Playwright auf dem iPhone SE gegen Mailpit: Code anfordern → Code aus der Mail → angemeldet; GPS-Knopf füllt „Mein Standort“. Keine Konsolenfehler.

## Nachtrag 05.12.2026 – „Meine Fahrten“ mit dem Konto sichern (Entscheidung des Betreibers: „Ja, baue das so“)
- **Opt-in:** Unter Einstellungen → Konto „Fahrten mit Konto sichern“. Nur aktiv, wenn angemeldet und eingeschaltet. Standard: aus.
- **Gespeichert** (Tabelle `konto_fahrt`, Migration 007): die gemerkte Fahrt wie auf dem Gerät (Reise, Suche mit Start/Ziel, Erinnerungs-Zugang), nur für den Kontoinhaber.
  - **Aufbewahrung:** bis 24 h nach Fahrtende, Aufräumen im Worker. Kontolöschung entfernt alles (CASCADE).
  - **Ausschalten** löscht sofort alle Kopien im Konto, die Fahrten bleiben auf dem Gerät.
  - **Grenzen:** 100 Fahrten je Konto, 300 KB je Fahrt.
- **Abgleich:** Die neuere Änderung gewinnt (Zeitstempel je Fahrt). Löschungen werden als Grabstein gespeichert, damit ein anderes Gerät die Fahrt nicht zurückbringt. Abgleich beim Start, beim Anmelden/Einschalten, beim Öffnen von „Fahrten“ und wenn die App wieder sichtbar wird. Fehlgeschlagene Uploads und Löschungen werden nachgeholt.
- **Tests:** Integration (nur eigene Fahrten, ältere Änderung ignoriert, Grabstein, Ausschalten, Kontolöschung). Playwright mit zwei Geräten am selben Konto (iPhone 15 + iPad mini, Anmeldung per Code über Mailpit): Auf dem iPhone gemerkt → erscheint auf dem iPad. Auf dem iPad gelöscht → nach dem Abgleich auf dem iPhone weg. Ausschalten → „1 Kopie im Konto gelöscht“. Keine Konsolenfehler. Gesamt 162/162.
