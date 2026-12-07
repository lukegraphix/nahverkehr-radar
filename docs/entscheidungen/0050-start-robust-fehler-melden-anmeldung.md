# 0050 – Start ohne leere Karte, Fehler melden mit Spamschutz, ehrliche Anmeldemaske

Datum: 2026-12-07 · Kennung: 0050

## 1. Anmeldeseite bleibt „blau“ (DuckDuckGo-Browser)

- **Befund:** Die Live-Seite lädt frisch in WebKit, Chromium und WebKit mit gesperrtem Speicher ohne Fehler.
- **Ursache:** Solange der Kontostatus (`/api/auth/ich`) nicht da war, zeichnete die App schon die volle Karte. Im Einladungsmodus lädt diese nichts; zu sehen war nur die leere, blaue Kartenfläche. Hing oder scheiterte die erste Abfrage (Funkloch, Schutzfilter, abgebrochene Verbindung), blieb es dabei. Wiederholt wurde nicht. Ein gesetztes Fehlerkennzeichen löste kein Neuzeichnen aus, weil React nur den unveränderten Status beobachtete.
- **Maßnahmen:**
  - Statusabfrage mit 8 s Zeitlimit und 3 Versuchen (1 s, 2 s Pause).
  - Bis zur Antwort erscheint „Verbinde mit dem Server …“ statt der Karte. Nach Fehlschlag kommt ein Hinweis (Verbindung, Schutzfunktionen des Browsers) mit „Erneut versuchen“.
  - Status und Fehler werden gemeinsam beobachtet.
  - Ein Einladungslink holt den Status jetzt ebenfalls.
  - Fehlerfänger um die ganze App: Statt einer leeren Fläche erscheint „Neu laden“ mit Fehlertext.
  - Im HTML steht vorab „Nahverkehr-Radar lädt …“.
- **Getestet:** blockierte Statusabfrage (Ladebild → Hinweis → erneut versuchen → Anmeldeseite).

## 2. Datenschutz-Adresse

Die Adresse stand als „info [at] lukegraphix [dot] de“ da (eigene Instanz, nicht im Repo). Jetzt ist sie ein Mail-Link mit @, verschleiert über HTML-Entitäten. Neu sind die Abschnitte 6a (Zugang anfragen) und 6b (Fehler melden); die Vorlage im Repo hat sie ebenfalls.

## 3. Fehler melden

- **Wo:** Einstellungen → „Hilfe und Feedback“ → „🐞 Fehler melden“. Freitext 10–2000 Zeichen. Gerät, Browser, Fenstergröße, App-Version und Seite werden angehängt.
- **Schutz:**
  - 1 Bericht je Stunde je Konto **und** je IP, 30 je Stunde insgesamt
  - Honigtopf-Feld, Mindest-Ausfüllzeit 3 s
  - Wortfilter
  - IP nur als gesalzener Hash (Geheimnis in der Datenbank)
  - Berichte nach 90 Tagen gelöscht
- **Admin:**
  - Mail je Bericht mit signierten Links „Konto sperren“ und „IP sperren“, 7 Tage gültig. Ein Klick öffnet zuerst eine Bestätigungsseite, gesperrt wird erst per Knopf (POST). So lösen Link-Vorschauen von Mailprogrammen nichts aus.
  - Liste in Einstellungen → Moderation mit „Erledigt“ und Sperren bzw. Entsperren.
  - Gesperrte bekommen dieselbe Antwort, gespeichert und gemailt wird nichts.
- Migration `020_fehlerberichte.sql`.

## 4. Anmeldemaske im Einladungsmodus

- **Bisher:** Nach dem Absenden stand „Code an … geschickt“, auch wenn die Adresse gar nicht eingeladen war.
- **Server-Antwort bleibt bewusst gleich:** Sonst könnte jeder testen, welche Adressen ein Konto haben.
- **Die Maske sagt es jetzt ehrlich:**
  - „Diese Demo ist nur mit Einladung nutzbar.“
  - Abschnitt „Schon eingeladen oder registriert?“ (Code nur bei bekannter Adresse)
  - Abschnitt „Noch keine Einladung?“ mit „Zugang anfragen“ und „selbst betreiben – Quellcode und Anleitung“
- **Nach dem Absenden:** „Wenn … eingeladen ist oder ein Konto hat, kommt gleich ein Code“, dazu „Keine Mail bekommen? Zugang anfragen“ mit vorausgefüllter Adresse.

## Tests

- Typcheck Web und API, Integration 317/317 (neu: Fehler melden mit Limits, Bot-Schutz, signiertem Link, Bestätigung, stummer Sperre und Verwaltung).
- Geräte-QA 12/12.
- Ende-zu-Ende:
  - Anmeldeseite (WebKit iPhone): Abschnitte, ehrlicher Text, vorausgefüllte Anfrage
  - Start mit blockiertem Status
  - Fehler melden mit Admin-Mail und Liste
  - Lebenszyklus, Sync, Haus und Menü
- Danach Testdaten gelöscht, `ACCESS_MODE=invite` mit echtem SMTP.
