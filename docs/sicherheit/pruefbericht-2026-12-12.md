# Sicherheitsprüfbericht Nahverkehr-Radar

Prüfzeitraum: 9.–12. Dezember 2026 · Geprüfter Commit: `bc06fef` (Branch `feature/daten-import`, identisch mit `origin/main`, Arbeitsbaum zu Beginn sauber) · Öffentliche Instanz: `https://<live-domain>/` hinter dem Coolify-Proxy

Belegarten: **Q** Quellcode · **T** lokaler Test · **L** Live-Beobachtung · **O** noch offen

## Kurzantwort

**Was ist bestätigt?**

1. **Superuser-Rolle für alle Dienste (L):** In Produktion hat die gemeinsame Datenbankrolle `radar` die Attribute `rolsuper = t`, `rolcreaterole = t`, `rolcreatedb = t` und `rolbypassrls = t`. API, Worker, Migration und Backup melden sich mit dieser einen Rolle und demselben Passwort an (Q).
2. **Ohne WebGL2 fällt die ganze Oberfläche aus (L, T):** Ein Browser ohne WebGL2 sieht nur eine Fehlerseite mit „Neu laden“. Einstellungen und „Fehler melden“ sind nicht erreichbar.
3. **Gemeinsam genutzte Geräte (T):** Nach Abmelden von Konto A und Anmelden von Konto B auf demselben Gerät lud die Gerätesicherung A's Spielstand und Figur in B's Konto. Fahrten werden auf demselben Weg übertragen (Q). Getestet mit zwei synthetischen Konten.
4. **Anmeldecode (T):**
   - 20 gleichzeitige Fehlversuche wurden 10-mal statt höchstens 5-mal geprüft.
   - Die Begrenzung im Speicher ließ sich durch eine Flut neuer Schlüssel komplett zurücksetzen.
5. **HSTS fehlt (L):** Die Instanz sendet keinen `Strict-Transport-Security`-Header.

**Was bedeutet das für Nutzer und Betrieb?**

- **Zu 1:** Bisher wurde kein Zugriff durch Dritte festgestellt, und es wurde keine SQL-Injection gefunden: Alle Abfragen sind parametrisiert (Q). Gelingt aber je ein Einbruch in API oder Worker, etwa über eine künftige Lücke oder eine kompromittierte Abhängigkeit, hat der Angreifer volle Kontrolle über die Datenbank, einschließlich Programmausführung im Datenbank-Container (`COPY … TO PROGRAM`).
- **Zu 2:** Betroffen sind ältere Geräte und Browser mit abgeschalteter Grafikbeschleunigung. Für sie ist die App unbenutzbar und sie können den Fehler nicht melden.
- **Zu 3:** Auf geteilten Geräten (Familie, Leihgerät) können private Fahrten, Figur und Heimathalte in ein fremdes Konto gelangen.
- **Zu 4:** Das Risiko ist gering. Das Raten eines Codes wird durch die Grenze je Code und das Mailaufkommen beim Opfer eingeschränkt. Der Schutz war aber schwächer als vorgesehen.

**Was zuerst tun?**

1. Datenbankrollen trennen (Ablauf in Abschnitt 1). Zuerst den lokal vorbereiteten Code aus diesem Bericht ausrollen, denn der Worker braucht sonst DDL-Rechte. Danach das Rollenskript, dann die Dienste umstellen, zuletzt das alte Passwort rotieren und `radar` für Netzwerk-Anmeldungen sperren.
2. Die übrigen lokal vorbereiteten Korrekturen ausrollen: WebGL2-Rückfall, Kontobindung der Gerätesicherung, Anmeldecode und HSTS. Sie liegen ungecommittet im Arbeitsbaum, alle Tests sind grün. Commit und Deployment erfordern deinen gesonderten Auftrag.

## Befundtabelle

| Nr. | Priorität | Status | Komponente | Beleg | Maßnahme |
|---|---|---|---|---|---|
| 1 | **hoch** | bestätigt (L) | DB-Rollen | `compose.yaml:14, 30, 42, 84, 125–127` (Q). Live-Abfrage `pg_roles`: `radar \| t \| t \| t \| t` (L). Einzige Login-Rolle, Eigentümer von DB und Erweiterungen (L). | Rollen trennen (Abschnitt 1). Getestet auf Testkopie. |
| 1a | hoch | bestätigt (T), lokal behoben | Worker/Migration | `apps/worker/src/db.ts:20` führt bei jedem Start DDL aus. `cli.ts:127` ruft das im Dauer-Worker auf. Mit getrennter Rolle: `permission denied for schema public` (T). | Behoben im Arbeitsbaum: DDL nur, wenn `schema_migration` fehlt. Worker läuft danach als `radar_worker` (T). |
| 2 | **hoch** (Verfügbarkeit) | bestätigt (L+T), lokal behoben | Web/Karte | `apps/web/src/Karte.tsx:153` erzeugt die Karte ungeschützt. Der Fehler läuft bis zur einzigen Fehlergrenze `main.tsx:27–42`. Live ohne WebGL2: nur „Neu laden“ (L). | Behoben im Arbeitsbaum: WebGL2-Prüfung und `try/catch`, Hinweis in der Kartenfläche. Ohne WebGL2 erreichbar: Navigation, Einstellungen, „Fehler melden“, Suche, Route, „In der Nähe“ (T). |
| 3 | **hoch** | bestätigt (T), lokal behoben | Web/Sicherung | `fahrtenSync.ts:27` und `spielSync.ts:18` hängen nur am Geräteschalter. `KontoBereich.tsx:386` löscht beim Abmelden nur die Sitzung. Test: A's Spitzname landete in B's Konto (T). | Behoben im Arbeitsbaum: neue Datei `kontoBindung.ts`, siehe Abschnitt 6. Nachher: B bekommt nichts, A's Daten bleiben in A's Konto (T, zwei Varianten). |
| 4 | mittel | bestätigt (T), lokal behoben | API/Anmeldung | `konten.ts:103`: Zählung erst nach dem Vergleich, ergibt 10 Prüfungen bei 20 parallelen Versuchen (T). `konten.ts:34`: `clear()` hebt Sperren auf (T). `konto-routen.ts:93, 117`: Die Adresse wird vor der IP gezählt, so legt eine gesperrte IP weiter Einträge an (T). | Behoben im Arbeitsbaum: Versuch atomar vor dem Vergleich verbuchen (max. 5). Überlauf entfernt nur Abgelaufenes bzw. ungesperrte Einträge. IP vor Adresse prüfen. Zusätzlich je Adresse höchstens 3 Codes je 15 min in der DB. Regressionstest ergänzt. |
| 5 | mittel | bestätigt (L), lokal behoben | API-Header | Live-Abruf: CSP, `nosniff`, `no-referrer` und `permissions-policy` vorhanden, **kein HSTS** (L). Gesetzt in `app.ts:147–155` (Anwendung). Der Proxy setzt nur `-Server` (L). | Behoben im Arbeitsbaum: HSTS `max-age=15552000`, nur bei HTTPS, ohne `includeSubDomains` (andere Dienste unter der Hauptdomain). Test ergänzt. |
| 6 | niedrig | offen (O) | Client-IP über IPv6 | IPv4: Der Proxy sieht die echte öffentliche Adresse (L, eigene Testverbindung). IPv6: AAAA-Eintrag vorhanden, Docker 29 mit IPv6-Netz (L). Von der DEV-VM nicht prüfbar, sie hat kein IPv6. | Prüfschritt in der Coolify-Checkliste. Sähen alle IPv6-Nutzer eine gemeinsame Adresse, würden sie sich die IP-Grenzen teilen. |
| 7 | niedrig | Hinweis (L) | Proxy | `coolify-proxy` veröffentlicht `0.0.0.0:8080`, aber ohne Einstiegspunkt (`api.insecure=false`). Von außen: Verbindung abgelehnt (L). | Kein Handlungsbedarf. Optional die Portfreigabe in Coolify entfernen. |
| 8 | – | in Ordnung | Berechtigungen | Siehe Abschnitt 4 (Q+T). | – |
| 9 | – | in Ordnung | Sitzung/Cookie | Siehe Abschnitt 7 (Q+T). | – |
| 10 | – | in Ordnung | PWA-Cache | `sw.js:4, 15`: nur App-Shell, `/assets`, `/glyphs`, nie `/api` (Q). | Lokale Daten: siehe Befund 3. |
| 11 | – | in Ordnung | Deployment | Abschnitt 3 (L). | – |

## 1. Gemeinsame Datenbankrolle

**Konfiguration (Q):** `compose.yaml` setzt beim Dienst `db` `POSTGRES_USER: radar` (Z. 14). Dieselbe Kombination aus Benutzer und Passwort nutzen:

| Dienst | Stelle |
|---|---|
| `migrate` | `DATABASE_URL`, Z. 30 |
| `api` | Z. 42 |
| `worker` | Z. 84 |
| `backup` | `PGUSER`/`PGPASSWORD`, Z. 125–127 |

Die Betriebsskripte auf dem Host (`infra/router/*.sh`) arbeiten per `docker compose exec db psql -U radar`, also über den lokalen Socket.

**Rollentrennung (Q):** Es gibt in Migrationen, Init-Skripten und Dokumentation keine Schritte, die Rollen trennen oder Rechte entziehen. Migration `001` legt `postgis` und `pg_trgm` an.

**Produktion (L, lesende Abfrage mit deiner Freigabe):**

| Prüfpunkt | Ergebnis |
|---|---|
| Attribute `rolsuper`, `rolcreaterole`, `rolcreatedb`, `rolbypassrls` | alle `t` |
| Login-Rollen | nur `radar` |
| Rollenmitgliedschaften von `radar` | keine zusätzlichen |
| Eigentümer | Datenbank und alle Erweiterungen |
| `pg_hba` | Netzwerk `scram-sha-256`, lokal `trust` (Image-Standard) |

**Deutung:** `rolsuper = t` bestätigt direkte Superuser-Rechte. `radar` ist hier zudem der **Bootstrap-Superuser** des Clusters. Dessen Superuser-Attribut lässt sich nicht entfernen, und eine bloße Änderung von `POSTGRES_USER` in Coolify ändert an bestehenden Rollen nichts.

Der unveränderte Prüfschritt für dich, im Coolify-Terminal des PostgreSQL-Containers:

```
psql -U radar -d radar -c "SELECT rolname, rolsuper, rolcreaterole, rolcreatedb, rolbypassrls FROM pg_roles WHERE rolname = 'radar';"
```

Erwartetes Ergebnis heute: `radar | t | t | t | t`.

**Benötigte Rechte (aus den Codepfaden, Q):**

| Dienst | Tatsächliche Aufgaben | Minimale Rechte |
|---|---|---|
| API | nur DML, parametrisiert, `pg_advisory_lock`, `pg_database_size` | `CONNECT`, `USAGE` auf `public`, `SELECT/INSERT/UPDATE/DELETE` auf alle Tabellen, Sequenzen |
| Worker (Wecker, Importe) | DML. `COPY … FROM STDIN` in `stop`. `TEMP`-Tabellen `*_roh`. `TRUNCATE ueberweg, umgebung`. `ANALYZE stop, bahnsteig, ueberweg, umgebung`. **Bisher auch DDL durch `migrieren` (1a).** | wie API, zusätzlich `TRUNCATE` auf 2 Tabellen und `MAINTAIN` (PG 17) auf 4 Tabellen. `TEMPORARY` ist Standard. |
| Migration | DDL, Eigentum der Tabellen. `CREATE EXTENSION postgis` nur bei Neuinstallation bzw. Erweiterungs-Update | Eigentümer aller Anwendungsobjekte, `CREATE` auf `public`. Erweiterungs-Updates manuell als Superuser |
| Backup | `pg_dump` | `pg_read_all_data` |

### Umstellungsentwurf (auf Testkopie geprüft)

**Testaufbau:** Ein eigener Wegwerf-Container mit Image `postgis/postgis:17-3.5`, ohne Host-Port. Inhalt: Kopie des Testschemas mit 40 Tabellen. Der Ausgangszustand entsprach Produktion: `radar` Superuser.

Das Rollenskript liegt **privat** unter `.privat/pruefung/rollen-trennen.sql`. Passwörter werden nur als psql-Variablen übergeben.

| Schritt | Was | Rückfall |
|---|---|---|
| 0 | Neues Backup ziehen, Wiederherstellung prüfen. Code mit Befund 1a ausrollen (Worker ohne DDL). | altes Image |
| 1 | Rollenskript als `radar` im DB-Terminal ausführen. Es legt `radar_migration`, `radar_app`, `radar_worker`, `radar_backup` an, ohne Sonderrechte. Eigentum der 41 Anwendungsobjekte an `radar_migration`, Erweiterungsobjekte bleiben. DML-Rechte und Default-Privileges, Worker-Sonderrechte, `pg_read_all_data` für das Backup. | Skript läuft in einer Transaktion. Die Dienste nutzen noch `radar`. |
| 2 | In Coolify je Dienst eigene Variablen setzen: `DATABASE_URL` für migrate, api, worker; `PGUSER/PGPASSWORD` für backup. **Dafür muss `compose.yaml` getrennte Variablen anbieten**, das ist eine Codeänderung mit gesondertem Auftrag. Danach neu deployen. | Variablen zurück auf `radar` |
| 3 | Abnahme (unten) | wie 2 |
| 4 | Erst jetzt das Passwort von `radar` rotieren. In `pg_hba.conf` vor die Netzwerkzeile `host all radar all reject` setzen, dann `SELECT pg_reload_conf()`. `radar` bleibt Notfall-Admin im Container-Terminal. | Zeile entfernen und neu laden |

**Abnahme auf der Testkopie (T), Ergebnisse:**

- **Migration** als `radar_migration`: „Schema aktuell“, Version 022.
- **Worker:**
  - `wecker` als `radar_worker` vorher: Abbruch mit `permission denied for schema public`.
  - Nach Korrektur 1a: läuft.
  - `TEMP`, `TRUNCATE`, `ANALYZE` für die Importe: ok.
- **API** als `radar_app`, echte HTTP-Abläufe, Mail über lokalen Mail-Sink: Code anfordern 202, Anmeldung 200, Fahrt speichern 200 und lesen (1 Eintrag), Spielstand 200, Freundesprofil 200, Freundescode 200, **Fahrgastmeldung 201**, Abmelden 200. 0 Rechtefehler im API-Log.
- **Backup** als `radar_backup`: Dump lesbar. Wiederherstellung in eine leere DB: 40 Tabellen, Testkonto und Meldung vorhanden, Schema 022. Schreiben als `radar_backup`: verweigert.
- **Verboten** für `radar_app` und `radar_worker` (jeweils verweigert): `CREATE TABLE`, `DROP TABLE konto`, `COPY … TO PROGRAM`.
- **Sperre für `radar`:** Netzwerk-Anmeldung abgelehnt, Anmeldung im Container-Terminal funktioniert.

Danach wurden Testcontainer, Kopie und Testpasswörter gelöscht.

## 2. WebGL2-Ausfall

**Ursache (Q):** `Karte.tsx:153` ruft `new MlMap(...)` in einem `useEffect` auf. MapLibre wirft ohne WebGL2 einen Fehler. Die einzige React-Fehlergrenze umschließt die ganze App (`main.tsx:27–42`) und ersetzt sie durch die Fehlerseite.

**Vorher (L):** Normaler Aufruf der öffentlichen Startseite, Chromium mit `--disable-webgl2`. Es erscheint nur die Fehlerseite mit „Neu laden“ und der MapLibre-Meldung, keine Navigation. Mit WebGL2: Navigation, Einstellungen und „Fehler melden“ erreichbar.

**Korrektur (im Arbeitsbaum):** `webgl2Verfuegbar()` plus `try/catch` um den Kartenaufbau. Bei Fehler zeigt die Kartenfläche einen Hinweis. Alle übrigen Karteneffekte prüfen bereits `karte.current` auf `null`.

**Nachher (T, Prüf-API):**

- Ohne WebGL2 erreichbar: Navigation, Einstellungen, „Fehler melden“, Ortssuche mit Treffer, Routenformular, „In der Nähe“ mit Standort.
- „In der Nähe“ zeigt in der Testdatenbank wegen fehlender Fahrplandaten „nicht abrufbar“. Mit Echtdaten wurde die Liste nicht getestet.
- Mit WebGL2 unverändert, keine Seitenfehler.

**Abnahmekriterium:** Ohne WebGL2 erscheint keine Fehlerseite, und Suche, Abfahrten, Route, Einstellungen und „Fehler melden“ sind bedienbar.

## 3. Schutzmaßnahmen im Deployment

**Produktions-Compose (Q):**
- DB ohne `ports`.
- API mit `expose: ["3000"]` (Z. 70).
- Router `127.0.0.1:8091` (Z. 111).
- `read_only: true` für API, Worker, Router (Z. 39, 81, 103).

**DEV-Overrides (`compose.dev.yaml`, Q):** DB und API nur an `127.0.0.1`, zusätzlich Mailpit. Wird nicht in Produktion verwendet.

**Live per `docker inspect` (L):**
- API, Worker, DB, Backup: keine Host-Ports.
- Router: nur `127.0.0.1:8091`.
- API, Worker, Router: schreibgeschütztes Root-Dateisystem.
- Kein Container privilegiert, kein Docker-Socket eingebunden.
- Proxy-Routen nur für die API (Haupt- und `www`-Host). DB, Worker, Router, Backup: 0 Routen-Labels.

**Host-Ports öffentlich (L):** 80, 443, 8080 (Proxy, siehe Befund 7) und der SSH-Port.

Eine Firewall-Regel konnte nicht ausgelesen werden, dafür fehlt `sudo`. Eine Aussage über die Firewall wird daraus nicht abgeleitet.

## 4. Fahrten, Freunde, Push

**Identität:** `onRequest` setzt `req.konto` aus dem Cookie (`konto-routen.ts:61`, Hash-Vergleich in `konten.ts:ausSitzung`). Jede private Route nutzt `brauchtKonto`.

| Funktion | Beabsichtigte Sichtbarkeit | Serverseitige Prüfung (Q) | Testabdeckung |
|---|---|---|---|
| Meine Fahrten | nur Eigentümer | Alle Abfragen mit `konto_id = $1` aus der Sitzung, Primärschlüssel `(konto_id, id)` (`kontofahrten.ts:17, 23, 45`) | `konten.test.ts` „Meine Fahrten im Konto: nur eigene …“ (T) |
| Spielstand | nur Eigentümer | `konto_spiel` je Sitzungskonto | „Mein Radar im Konto: nur eigener Stand“ (T) |
| Freunde: Partner, Entfernen, Freigabe | beide Seiten der Freundschaft | `paar(sitzungskonto, freundId)` bzw. `zeile()` (`freunde.ts:72`), sonst 404 | „Freunde (0039) …“: Fremder bekommt 404 (T) |
| Live-Standort | nur bei **beidseitiger** Freigabe je Freundschaft | `freunde.ts:97`, Annahme nur bei beidseitiger Freigabe | „Standort nur beidseitig“ (T) |
| Geteilte Fahrt | Absender und Empfänger, nur befreundet | `fahrtTeilen` prüft `zeile`, Antwort nur `an = Sitzungskonto` | Freunde-Test (T) |
| Push-Erinnerungen | Gerät mit Token, kein Konto | 24-Byte-Token, gespeichert als Hash, zeitkonstanter Vergleich (`wachen.ts:64, 82`). Lesen/Ändern/Löschen sonst 404 (`app.ts:573–600`). Push-Dienste per Allowlist. | `app.test.ts` „Lesen/Ändern/Löschen nur mit Token und gültiger ID“ (T) |

Ergebnis: Es gibt keinen Weg zu fremden Datensätzen. Alle vorhandenen Tests liefen grün (337/337 nach den Ergänzungen).

## 5. Anmeldung per sechsstelligem Code

**Erzeugung und Speicherung (Q):**
- Code `crypto.randomInt` (`konten.ts:78`).
- Gespeichert wird nur `sha256(tokenHash:code)`.
- 15 Minuten gültig (`LINK_MIN`).
- Ein neuer Code macht ältere ungültig (Z. 80).
- Einmalig: Das Einlösen ist ein atomares `UPDATE … WHERE verbraucht_um IS NULL RETURNING` (Z. 116).

**Zwei gleichzeitige richtige Einlösungen (T):** Status `[200, 400, 400, 400]`, genau eine Sitzung. In Ordnung.

**Fehlversuche (T):** 20 parallele falsche Codes aus 20 IPs ergaben vorher **10** gezählte Prüfungen. Grund: Gezählt wurde erst nach dem Vergleich. Nachher genau 5, danach ist der Code verbraucht (Regressionstest).

**Grenzen vorher (Q+T):**
- Code anfordern: 3 je 15 min je Adresse und 10 je Stunde je IP, nur im Speicher.
- Code eingeben: 10 je 15 min je Adresse und je IP, gemeinsame Tabelle.
- Mehr als 10.000 Einträge löschten alles, auch bestehende Sperren (T).
- Die Adresse wurde vor der IP gezählt, so legte eine gesperrte IP weiter Einträge an (T).
- Geltungsbereich: je API-Prozess, Neustart setzt zurück.

**Nachher:**
- Je Adresse höchstens 3 Codes je 15 min **in der Datenbank**, also auch über Neustarts.
- IP vor Adresse prüfen, getrennte Tabellen.
- Beim Überlauf erst Abgelaufenes, dann ungesperrte Einträge entfernen.

**Client-IP hinter dem Proxy (Q+L):**
- `TRUST_PROXY` wird in `server.ts:40` ausgewertet. Leer bedeutet Standard `loopback, linklocal, uniquelocal` (`app.ts:135`), `aus` schaltet ab.
- Live ist `TRUST_PROXY` leer (L), der Proxy liegt im privaten Docker-Netz und gilt damit als vertrauenswürdig.
- Traefik übernimmt eingehende `X-Forwarded-For` nicht ungeprüft: Es sind keine `forwardedHeaders`-Vertrauensregeln gesetzt (L). Das Fälschen der IP über den Header ist damit nach Konfiguration ausgeschlossen. Ein Test gegen Live entfiel bewusst.
- Erforderliche Proxy-Konfiguration: Der Proxy darf nur aus privaten Netzen kommen, die API darf nicht direkt veröffentlicht sein. Beides ist erfüllt (Abschnitt 3).

**Testumgebung:** Alle Anmeldetests liefen gegen die isolierte `radar_test` und einen lokalen Mail-Sink. Es gab keine Anmeldeversuche gegen echte Nutzer.

## 6. Private Daten im PWA-Cache und Browserspeicher

**Service Worker (Q):** Er cacht nur App-Shell, `/assets` und `/glyphs`, `/api` und `/tiles` nie (`sw.js:4, 15`). IndexedDB wird nicht genutzt.

**`localStorage`:** Hier liegen die privaten Daten: `radar.fahrten`, `radar.spiel`, `radar.figur`, `radar.heimat`, `radar.begleitung`, `radar.wache.*` (Push-Token), `radar.kiez.bekannt`.

**Vorher (T):** Nach dem Abmelden bleiben alle Daten auf dem Gerät. Offline zeigt die App nur „Server nicht erreichbar“, die Daten sind aber im Speicher lesbar. Meldet sich danach Konto B an, lädt die noch eingeschaltete Sicherung A's Daten in B's Konto. In der DB stand bei B A's Spitzname.

**Nachher (T), `kontoBindung.ts`:**
- **Bindung:** Die Sicherung merkt sich eine Prüfsumme des Kontos und läuft nur für dieses Konto.
- **Abmelden:** Bei eingeschalteter Sicherung werden offene Änderungen hochgeladen. Danach werden die gesicherten Daten vom Gerät entfernt (sie liegen im Konto), die Sicherung wird ausgeschaltet. Beim nächsten Anmelden fragt die App wie auf einem neuen Gerät.
- **Kontowechsel ohne Abmelden** (z. B. abgelaufene Sitzung): Die Daten des vorherigen Kontos werden entfernt, nichts wird hochgeladen.
- **Daten ohne Sicherung** gehören dem Gerät. Die App ist ohne Konto nutzbar, diese Daten bleiben bewusst.
- **Tests:**
  - Abmelden per Knopf: Gerät leer, Sicherung aus. B's Konto ohne Spielstand, A's Daten in A's Konto.
  - Kontowechsel ohne Abmelden: gleiches Ergebnis.
- **Nicht entfernt:** Push-Token einer laufenden Begleitung (`radar.wache.*`, `radar.begleitung`). Sie geben keine Kontodaten preis, und das Löschen würde eine laufende Erinnerung zerstören.

**Abnahmekriterium:** erfüllt für alle mit dem Konto gesicherten Daten.

## 7. Version, Header, Sitzung

**Revision (L):** Am Container nicht ablesbar (`SOURCE_COMMIT=HEAD`). Die ausgelieferten Asset-Hashes (`index-DwQcnIpN.js`, `index-DWm0wLdG.css`) sind identisch mit dem lokalen Build von `bc06fef`. Das Frontend entspricht damit dem geprüften Stand.

Empfehlung: Den Commit beim Build als Variable einbetten und in `/api/status` ausgeben.

**Header (L, `/`, `/api/status`, `/sw.js`):** Diese Header setzt die Anwendung (`app.ts:147–155`):
- `content-security-policy` (`default-src 'self'`, `frame-ancestors 'none'`)
- `x-content-type-options: nosniff`
- `referrer-policy: no-referrer`
- `permissions-policy`
- `cache-control` für `/api` `private, no-store`

Der Proxy entfernt nur `Server`. **HSTS fehlt** (Befund 5).

**Sitzung (Q+T):**
- Cookie `radar_sitzung`: `HttpOnly`, `Secure` (bei HTTPS-Ursprung), `SameSite=Lax`, `Path=/`, `Max-Age` 30 Tage.
- Serverseitig wird nur der Hash gespeichert.
- Beim Abmelden wird der Eintrag gelöscht und das Cookie mit Ablauf 1970 geleert. Der alte Wert ist danach ungültig (T).
- Eine anonyme Startseite liefert kein Cookie, eine Bewertung dort ist nicht möglich.

## Ausgeführte Befehle und Ergebnisse

| Befehl | Ergebnis |
|---|---|
| `git status`, `git log`, `git diff bc06fef` | Branch `feature/daten-import` = `bc06fef`, sauber |
| `scripts/test-integration.sh` (isolierte DB `radar_test`) vor Änderungen | 336/336 bestanden |
| temporäre Zusatztests Anmeldung/Sitzung (danach entfernt) | Cookie-Attribute ok, Abmelden ok, 1 von 4 gleichzeitigen Einlösungen, **10** statt 5 Prüfungen, Begrenzer-Überlauf hebt Sperre auf |
| `scripts/test-integration.sh` nach Korrekturen | 337/337 bestanden (neuer Regressionstest) |
| `npx tsc -p apps/api` und `apps/web --noEmit` | ohne Fehler |
| `python3 -I -m unittest discover -s tests/worker` | OK |
| Playwright gegen Live und Prüf-API, mit und ohne WebGL2 | siehe Abschnitt 2 |
| Playwright gemeinsames Gerät, Prüf-API auf `radar_test` | vorher Datenübertragung A nach B, nachher keine |
| Rollen-Abnahme in Wegwerf-Container | siehe Abschnitt 1 |
| Live: lesende Abfrage `pg_roles` usw., `docker inspect`, HTTPS-Abrufe, 1 Verbindungsversuch Port 8080, TLS-Verbindung zur IP-Klassifizierung | siehe Befunde |

Gegen Live gab es keine Exploits, Lasttests oder Scanner.

## Geänderte Dateien (lokal, nicht committet)

| Datei | Änderung |
|---|---|
| `apps/web/src/Karte.tsx`, `styles.css` | WebGL2-Rückfall |
| `apps/web/src/kontoBindung.ts` (neu), `fahrtenSync.ts`, `spielSync.ts`, `main.tsx`, `KontoBereich.tsx` | Kontobindung der Gerätesicherung |
| `apps/api/src/konten.ts`, `konto-routen.ts` | Anmeldecode und Begrenzer |
| `apps/api/src/app.ts` | HSTS |
| `apps/worker/src/db.ts` | keine DDL bei aktuellem Schema |
| `apps/api/src/konten.test.ts` | Regressionstest |

## Coolify-Checkliste für offene Punkte

| Schritt | Wo | Woran erkennbar | Entscheidung |
|---|---|---|---|
| 1. Rollenattribute erneut prüfen | Coolify → Projekt → Dienst `db` → Terminal, Befehl aus Abschnitt 1 | `radar \| t \| t \| t \| t` | Bei `t`: Umstellung nach Abschnitt 1 einplanen |
| 2. IPv6-Client-Adresse | eigenes Handy im Mobilfunk mit IPv6. Coolify → Server → Proxy → Logs, mit aktivierten Access-Logs | Steht dort eine globale IPv6-Adresse (beginnt meist mit `2`) oder eine Docker-Adresse (`fd…`/`172.…`)? | Docker-Adresse: in den Docker-Einstellungen `userland-proxy` ab- bzw. `ip6tables` einschalten, dann erneut prüfen |
| 3. Portfreigabe 8080 des Proxys | Coolify → Server → Proxy → Konfiguration | Zeile `8080:8080` vorhanden | Optional entfernen, hat derzeit keine Wirkung |
| 4. Firewall | Hoster-Oberfläche bzw. Coolify → Server → Sicherheit | erlaubt sind nur 80, 443 und der SSH-Port | Weitere offene Ports schließen |
| 5. Revision sichtbar machen | Coolify → Anwendung → Build-Variablen | `SOURCE_COMMIT` steht auf einem echten Commit | Nach Codeänderung (Empfehlung Abschnitt 7) in `/api/status` sichtbar |
