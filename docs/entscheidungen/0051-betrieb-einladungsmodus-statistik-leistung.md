# 0051 – Einladungsmodus aus der App, Nutzungszahlen, Leistungsmessung mit Bericht

Datum: 2026-12-07 · Kennung: 0051

## Anlass

Sobald das Repository öffentlich ist, soll die Demo ohne Einladung nutzbar sein. Wird es zu viel, soll die Verwaltung den Einladungsmodus ohne Neu-Deploy wieder einschalten können. Für die Entscheidung braucht sie Zahlen (Konten, Sicherungen, aktuelle Nutzung) und einen Hinweis, wenn der Server unter Last gerät.

## Einladungsmodus zur Laufzeit

Zwei Schalter in der Tabelle `betrieb_einstellung`. Sie überleben Neustarts. `ACCESS_MODE` ist nur noch der Startwert.

| Schalter | an | aus |
|---|---|---|
| Nur angemeldet nutzbar | alle Daten-APIs 401 ohne Sitzung (wie bisher `invite`) | Lesen ohne Konto (wie `offen`) |
| Konto anlegen ohne Einladung | jede Adresse bekommt Code und Konto (Rolle `nutzer`) | neue Konten nur mit Einladung oder angenommener Anfrage |

- **Einstellungen → Konto (nur Admin):** Ein Schalter „Einladungsmodus“ setzt beide Schalter gemeinsam. *An* bedeutet nur angemeldet und nur mit Einladung, *aus* bedeutet offen und freie Registrierung. Unter Betrieb → „Feiner einstellen“ lassen sich beide Schalter einzeln setzen.
- **Freie Registrierung prüft zweimal:** beim Anfordern des Codes und noch einmal beim Einlösen. Wird sie dazwischen abgeschaltet, entsteht kein Konto (getestet).
- **Gleiche Antwort:** Die Antwort bleibt für alle Adressen gleich. Die bestehenden Begrenzungen gelten weiter: 3 Codes je Adresse in 15 min, 10 je IP und Stunde, 5 Fehlversuche je Code.
- **Bestehende Konten und Sitzungen** bleiben beim Umschalten immer gültig.
- **Oberfläche:** Bei freier Registrierung heißt der Knopf „Anmelden oder registrieren“, und die Anmeldeseite zeigt kein „Zugang anfragen“. Bei geschlossener Registrierung bietet auch der offene Modus unter Einstellungen „Zugang anfragen“ an. Der Code-Hinweis „wenn eingeladen …“ richtet sich nach der Registrierung, nicht mehr nach dem Lesemodus.

## Nutzungszahlen

- **Besucher** sind verschiedene IP-Adressen.
  - Die App rechnet die IP nur im Arbeitsspeicher als HMAC mit einem Tagesschlüssel um. Der Schlüssel wird nie gespeichert und wechselt um Mitternacht.
  - Angezeigt werden: gerade (5 min), letzte Stunde, heute.
  - In der Datenbank (`nutzung_tag`) stehen nur Tageszahlen: Besucher, angemeldete Konten, Anfragen. Aufbewahrung 400 Tage.
  - Nach einem Neustart zählt der Speicher neu. Der gespeicherte Tageswert bleibt die Untergrenze.
- **Konten:**
  - gesamt, neu (24 h / 7 / 30 Tage), aktiv (24 h / 7 / 30 Tage)
  - mit Sicherung (Fahrten / Spiel), Freundschaften
  - offen: Anfragen, Einladungen, Fehlerberichte
  - „Zuletzt aktiv“ wird jetzt bei Nutzung höchstens stündlich geschrieben, vorher nur beim Anmelden.
- **Verlauf:** Balken der letzten 30 Tage für Besucher und neue Konten.

## Echte Client-IP hinter dem Proxy (Fehlerbehebung)

Die API lief ohne `trustProxy`. Hinter Coolify/Traefik war `req.ip` deshalb für alle Besucher die IP des Proxys.

Die IP-Begrenzungen trafen damit alle gemeinsam: Link-Anforderung 10/h, Zugangsanfragen 3/h, Fehlerberichte, Code-Versuche. Auch die Sperren über einen IP-Hash (0050) hätten alle getroffen.

Neu:
- `trustProxy` gilt für Proxys aus privaten Netzen (`loopback,linklocal,uniquelocal`).
- Die API ist in compose nur per `expose` erreichbar, also nicht direkt aus dem Internet.
- Einstellbar über `TRUST_PROXY` (`aus` schaltet ab).
- Geprüft: Drei Anfragen mit verschiedenem `X-Forwarded-For` über den Web-Proxy zählten als drei Besucher.

## Leistungsmessung (alle 5 Minuten, in der API)

**Messwerte** (Tabelle `leistung_messung`, 30 Tage):
- Last 1/5/15 und Kerne
- RAM des Servers, Platte, RAM des API-Prozesses
- Größe der Datenbank und Verbindungen
- Anfragen je Minute, p50/p95/p99, 5xx, 429
- Event-Loop-Verzögerung p99
- Router-Health mit Antwortzeit
- Besucher
- die 5 langsamsten Endpunkte

Lastwerte und RAM kommen aus `/proc` und gelten im Container für den ganzen Server, also auch für Router und andere Dienste.

**Alarm, wenn:**

| Messwert | Grenze |
|---|---|
| Last (5 min) je Kern | über 1,5 |
| RAM | über 90 % |
| Platte | über 90 % |
| p95 | über 2 s (ab 20 Anfragen) |
| 5xx | über 5 % (ab 50 Anfragen) |
| Event-Loop | über 250 ms |
| Router oder DB | nicht erreichbar |
| Besucher/h | über 300 |
| neue Konten in 24 h | über 100 |

- Dieselbe Alarmart meldet sich höchstens alle 6 h (`leistung_alarm`).
- **Bericht per Mail** (Text und HTML, ohne externe Bilder) an `BERICHT_EMAIL`, mehrere Adressen mit Komma; ohne Angabe an alle Admin-Konten. Inhalt:
  - Alarme mit Grenze
  - Empfehlung (z. B. Einladungsmodus einschalten, mit Weg in der App; Router-Log; Platte aufräumen)
  - Servertabelle, Nutzung und Konten
  - 24-Stunden-Verlauf je Stunde (CPU-Last und Besucher als Balken)
  - langsamste Endpunkte
  - Link zur Ansicht
- **„Bericht jetzt senden“** in der App, höchstens 3 je Stunde.
- **Ansicht Einstellungen → Konto → „Betrieb: Statistik und Serverleistung“** (auch `?betrieb=1`):
  - Kacheln, rot bei Überschreitung
  - Verläufe für 24 h / 7 / 30 Tage (CPU je Kern, RAM, Besucher/h, p95) mit gestrichelter Alarmgrenze; Wert beim Zeigen mit Finger oder Maus
  - Aktualisierung jede Minute, solange sichtbar
- Eine Messung vom Server von außen (Cron, SSH) ist nicht nötig: Die API misst selbst und schickt den Bericht über das vorhandene SMTP.

## Messwerte dieser Entwicklungsumgebung (8 Kerne, 15 GB, geteilt)

| Messwert | Wert |
|---|---|
| Last 5 min | 1,94 (0,24 je Kern) |
| RAM | 39 % belegt |
| Platte | 83 % belegt |
| p50 / p95 / p99 | 12 / 61 / 275 ms |
| Event-Loop p99 | 21 ms |
| Router | 2 ms |
| Datenbank | 0,8 GB |

Eine Messung kostet einen `statfs`, eine SQL-Abfrage und einen Health-Aufruf an den Router. Die Statistik besteht aus zwei Abfragen. Gemessen wird nur alle 5 min oder beim Öffnen der Ansicht.

## Tests

- **Typcheck** Web und API: ok
- **Integrationstests:** 318/318, neu: „Betrieb (0051)“
  - nur Admin; 401/403
  - Ausschalten → offen und freie Registrierung → Konto `nutzer`
  - Registrierung zwischen Code und Einlösen geschlossen → kein Konto
  - wieder an → 401; bestehende Sitzung bleibt
  - Einstellung nach Neustart erhalten
  - Statistik
  - Messung gespeichert; Tageszeile ohne IP-Spalte
  - Alarme aus Grenzwerten
  - Bericht an Admins mit Text und HTML
- **Ende-zu-Ende** (Chromium iPad dunkel, WebKit iPhone, iPhone SE hell), ohne Seitenfehler:
  - Admin meldet sich an, Schalter, Betriebsansicht, Zeigen im Verlauf
  - Bericht senden kommt in Mailpit an (HTML gerendert geprüft)
  - Einladungsmodus aus → neue Person ohne Anmeldeseite, „Anmelden oder registrieren“, Konto ohne Einladung angelegt
  - wieder an → Anmeldeseite mit „Zugang anfragen“
  - iPhone SE ohne waagrechtes Scrollen
- **Danach:**
  - Testkonten, künstlicher Verlauf und Schalterstand gelöscht
  - `ACCESS_MODE=invite` mit echtem SMTP wiederhergestellt

## Datenschutz

- `docs/betrieb/datenschutz-vorlage.md` hat den neuen Abschnitt 3a „Nutzungszahlen und Leistungsmessung“.
- Die eigene Fassung der Instanz muss ihn ebenfalls bekommen, bevor die Version live geht.

## Offen

- **Grenzwerte** stehen fest im Code (`SCHWELLEN`). Bei Bedarf nach den ersten Wochen echter Last anpassen.
- **Andere Container:** RAM und CPU einzelner Container (Router, Datenbank) sieht die API nicht, nur den Server gesamt.
