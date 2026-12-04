# 0008 – Paket 4: Reisebegleitung, Losgehzeit, Push-Erinnerung

- **Datum:** 04.12.2026, 21:00–22:15 MEZ
- **Branch:** `feature/daten-import`
- **Legende:** ✅ gemessen/getestet · ❓ offen

## Umfang
| Teil | Umsetzung |
|---|---|
| Losgehzeit | `losgehzeit()` = erwartete Einstiegsabfahrt − geroutete Gehzeit − Zugangspuffer − Reserve (`packages/contracts/src/begleitung.ts`) |
| Alarmregel | `alarmAnpassen()`: offizielle Prognose verschiebt in beide Richtungen, eine unbestätigte nie nach hinten |
| Echte Fußwege | `POST /api/fusswege`: genaue Position nur im Body, MOTIS `one-to-many` (Modus WALK, max. 30 min), nicht geloggt |
| Richtungsprüfung | `kursPruefen()` läuft auf dem Gerät: 3 Messungen über ≥ 60 s mit Genauigkeit < 50 m, Korridor ≥ 100 m bzw. 2 × Ungenauigkeit, Abweichung nur bei anhaltender Entfernung oder rückläufigem Fortschritt, Hysterese 0,8 |
| Phasen | Fußweg, Warten (≤ 60 m am Einstieg), Fahrt, Umstieg, beendet |
| Begleitung (Web) | Start aus der Verbindungsdetail-Ansicht. GPS nur bei sichtbarer App: beim Verlassen pausiert, beim Zurückkehren neu lokalisiert. Pausieren ist jederzeit möglich. Eigener Standort nur lokal auf der Karte. Bei Abweichung die private Frage „Fährst du noch mit dieser Verbindung?“ (Weiterfahren, Alternative ab aktuellem Standort, Melden folgt mit Paket 5). Wenn die Zeit erreicht ist, ein Hinweis in der App. Die Begleitung übersteht einen Neustart der App. |
| Erinnerung (API) | `POST/GET/PATCH/DELETE /api/wachen` ohne Konto. Das Gerät erhält ein Token, gespeichert wird nur dessen SHA-256. Erlaubt sind nur bekannte Push-Dienste (Apple, Google FCM, Mozilla, Microsoft), damit der Server keine beliebigen Ziele anspricht. Höchstens 5 aktive Erinnerungen je Gerät. Push-Ziel und Schlüssel liefert keine API je aus. |
| Versand (Worker `wecker`) | Alle 15 s. Genau einmal je Erinnerung (`FOR UPDATE SKIP LOCKED` und eindeutiger Versandschlüssel). Offizielle Router-Prognose wird übernommen. Ist die Abfahrt schon vorbei, gibt es keinen Versand mehr, Status „verpasst“. 404/410 löschen das Push-Ziel. Neutraler Sperrbildschirmtext („Zeit zum Losgehen.“). Löschung spätestens 24 h nach Reiseende. |
| Datenmodell | Migration 003 `wache`: MODELL.md trennt `subscription`, `journey_watch` und `notification_job`. Hier stehen sie in einer Zeile, weil es ohne Konto je Erinnerung genau ein Ziel und einen Job gibt. |
| Betrieb | Compose-Dienst `worker` (Healthcheck aus). Eigenes VAPID-Schlüsselpaar nur in `.env` (`radar-worker vapid-schluessel`). `VAPID_SUBJECT` ist die Produktadresse, keine persönliche E-Mail. |

## Nachweise ✅
- **Abnahmefall ABNAHME.md:** 08:15 Abfahrt, 8 min Gehweg, 2 min Zugang, 3 min Reserve ergibt **08:02**. Ein späteres unbestätigtes +5 lässt 08:02 stehen, eine offizielle Prognose +5 ergibt 08:07. Abgedeckt durch Unit- und Integrationstest.
- **Richtungsprüfung, synthetische Spuren:**
  - sammelt vor 60 s
  - Gehen auf dem Weg ergibt „auf Kurs“
  - Stillstand an der Ampel ergibt „auf Kurs“
  - ein Ausreißer allein ergibt keine Abweichung, anhaltende Entfernung schon
  - rückläufiger Fortschritt ergibt „falsche Richtung?“
  - ungenaue Position ergibt „unsicher“, keine fingierte Abweichung
  - der Korridor wächst mit der Ungenauigkeit
  - Hysterese greift
- **Erinnerungen gegen PostGIS:**
  - zwei gleichzeitige Wecker versenden genau 1 Push
  - der Text ist neutral, ohne Linie und Halt
  - Widerruf verhindert den Versand und löscht das Push-Ziel
  - eine neue Gehzeit verschiebt den Alarm
  - 410 löscht das Push-Ziel
  - eine verpasste Abfahrt wird nicht gesendet
  - Löschung nach 24 h
  - Grenze 5 je Gerät
  - fremde Endpunkte werden abgelehnt
- **Tests gesamt: 138 bestanden** (Unit und Integration, inklusive aller vorherigen Pakete). Abnahme Paket 2 und 3 über Compose bestanden.
- **Playwright (iPhone-15-Emulation, simulierte GPS-Spur über ca. 3 min):**
  - Begleitung startet, Phase und nächste Aktion werden angezeigt, GPS „auf dem Weg“.
  - Nach drei Messungen über 60 s abseits erscheint die Frage.
  - Push ohne installierte App führt korrekt zum Hinweis „Zum Home-Bildschirm“.
  - Keine Seitenfehler.
  - Die genaue Position steht nur im Body von `POST /api/fusswege`. GET-Anfragen enthalten nur gerundete Koordinaten.
- **Push bis zum Dienst:** Eine Erinnerung mit erfundenem, formal gültigem Apple-Abo wurde vom Wecker verschlüsselt und VAPID-signiert an `web.push.apple.com` gesendet. Apple antwortete mit HTTP 400 (unbekanntes Gerät), der Status wurde sauber als „fehlgeschlagen“ verbucht.

## Offen ❓
- **Reale Gerätetests (Abnahme Paket 4)** auf iPhone und iPad: installierte PWA, Push bei gesperrtem Bildschirm, Rücknahme der Berechtigung, GPS-Verlust, Rückkehr in die App. Das braucht echte Geräte, denn Headless-Chromium kann kein echtes Push-Abo anlegen („permission denied“).
- Apple meldet ein ungültiges Gerät mit 400 statt 410. Derzeit bleibt das Push-Ziel dann bis zur Löschfrist gespeichert. Es könnte bei einer `BadDeviceToken`-Antwort sofort gelöscht werden.
- Prognosen: Solange die Echtzeit gesperrt ist, gilt die Planzeit. DBF-Gleise und -Verspätungen für Reiseabschnitte sind noch nicht verknüpft.
- Einladungsschutz (Paket 5) fehlt weiterhin. Der Betrieb bleibt nur im Tailnet.
- Ein natives iOS-Paket für lückenlose Begleitung im Hintergrund ist laut PLAN.md ein eigenes Arbeitspaket.
