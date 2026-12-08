# 0061 – Freunde belohnen, Funken-Geschenke, kürzere Listen, kompakter Figur-Editor

Datum: 2026-12-08 · Kennung: 0061

## Anlass

Rückmeldung aus dem Einladungstest:

- Freundschaft und Partnerschaft bringen im Spiel bisher nichts.
- Die Verwaltung möchte Testern als Dank Funken schenken können.
- Lange Listen wie Bauen, Auszeichnungen und Sammelbuch machen die Seiten unübersichtlich.
- Der Figur-Editor hat pro Teil eine eigene Farbzeile, insgesamt bis zu sieben.

## Entscheidungen

### 1. Gemeinsam gefahren (+10 ✦ für beide)

- **Bedingung:** Zählt nur, wenn die Begleitung den Einstieg per GPS bestätigt (dieselbe Bedingung wie für Fahrt-Funken). Die App meldet dann die Fahrt-Kennung (`fahrtId` aus der Reise) an `POST /api/freunde/gemeinsam`.
- **Abgleich:** Der Server antwortet mit den Freunden, die dieselbe Fahrt in den letzten 12 Stunden gemeldet haben. Wer später meldet, wird beim Nachsehen gefunden. Nachgesehen wird nach Fahrtende, beim App-Start und wenn die App wieder sichtbar wird; dann wird `fahrtId: null` gesendet.
- **Grenzen (App, wie alle Funkenregeln):**
  - je Freund einmal am Tag
  - höchstens 2 Belohnungen am Tag
  - weitere gemeinsame Fahrten zählen für die Auszeichnung, bringen aber keine Funken
- **Partner:** Bei Partnern läuft zusätzlich ein kleiner Herz-Effekt. Er entfällt bei „Bewegung reduzieren“.
- **Datenschutz:**
  - Gespeichert werden nur Konto und Fahrt-Kennung, ohne Ort, höchstens 2 Tage.
  - Fremde auf derselben Fahrt erfahren nichts. Der Abgleich läuft über `freundschaft`.

### 2. Auszeichnungen ohne Funken

| Meilenstein | Bedingung | Schaltet frei |
|---|---|---|
| Reisebuddys | 10 gemeinsame Fahrten mit **demselben** Freund | Reisebuddy-Hut (episch) |
| Ein Herz und eine Linie | 30 Tage als Partner verbunden | Begleiter „Herzballon“ (episch) |

Für die Partnertage gibt es die neue Spalte `freundschaft.partner_seit`:

- Sie wird beim Bestätigen gesetzt und beim Beenden gelöscht.
- Bestehende Partnerschaften zählen ab der Migration.
- Die Tage kommen aus der Freundesliste (`partnerSeit`).
- Die Statistik speichert das Maximum (`partnerTage`). Eine spätere Trennung nimmt die erreichte Auszeichnung nicht weg.

### 3. Freundes-Kiez: erster Kauf +5 ✦, einmal je Freund

- `POST /api/kiez/am-halt` liefert für Kieze von Freunden `freundId`. Das ist die Konto-ID, die der Besucher aus seiner Freundesliste ohnehin kennt.
- Andere Besucher bekommen weiterhin keine Konto-Kennung, wie bisher (0026).
- Der Kiez-Kopf zeigt 🤝.

### 4. Funken-Geschenke der Verwaltung

- **Schenken (nur Rolle `admin`):** in „Betrieb“ → „Funken schenken“, an einen eigenen Freund oder an ein **bestehendes** Konto per E-Mail-Adresse.
  - Für „kein Konto“ und „kein Freund“ kommt dieselbe Antwort, damit fremde Adressen nicht bestätigt werden.
  - Optional mit Benachrichtigungs-Mail.
- **Grenzen:**
  - 1–500 ✦ je Geschenk
  - höchstens 2000 ✦ je Admin und 24 Stunden
  - Anlass bis 120 Zeichen, mit Wortfilter
- **Einlösen:**
  - Die App holt offene Geschenke beim Start bzw. beim Sichtbarwerden und löst sie einzeln ein (`UPDATE … WHERE eingeloest_um IS NULL`, also genau einmal).
  - Gebucht wird unter einem eigenen Schlüssel `verdient["geschenk:<id>"]`. So zählt ein Geschenk auch nach dem Zusammenführen mehrerer Geräte nur einmal.
  - Im Admin-Testmodus wird nichts eingelöst, weil der Teststand nie gesichert wird.
- **Plausibilität der Konto-Sicherung:** Eingelöste Geschenke seit der letzten Sicherung erlauben zusätzlich zur Tagesgrenze (400 ✦/Tag) entsprechend mehr Zuwachs: `funkenPlausibel(…, geschenkt)`.
- **Weitere Wege** (bewusst nicht gebaut):
  - Schenk-Codes zum Weitergeben: missbrauchsanfällig, weil weitergebbar.
  - Schenken an alle: dafür gibt es die Wochenziele.

### 5. Lange Listen: „Mehr anzeigen (n)“ / „Weniger anzeigen“

Neue Komponente `MehrListe`. Ein einzelner versteckter Eintrag bekommt keinen Knopf. Es wird nie automatisch gescrollt (UX-Vorgabe).

| Liste | sichtbar | Reihenfolge |
|---|---|---|
| Bauen, Funkturm-Ausbau, Saison-Angebote | 4 | Offenes zuerst, Fertiges danach |
| Auszeichnungen | 5 | erreichte zuerst, dann nach Fortschritt |
| Sammelbuch | 12 | Gesammeltes zuerst |
| Inventar (je Reiter) | 6 | Besitz zuerst (wie bisher) |
| Stempelheft: Linien / Stationen | 20 / 10 | neueste Stationen zuerst. Vorher wurden nur 24 gezeigt, jetzt sind alle erreichbar. |
| Zuletzt verdient | 5 (bis 30) | neueste zuerst |
| Freunde | 6 | Partner zuerst |

### 6. Figur-Editor kompakter

- **Reiter** „Aussehen · Kleidung · Inventar“ statt einer langen Seite. Zweite Variante zur Wahl: „Alles auf einer Seite“. Die Wahl wird auf dem Gerät gemerkt.
- **Ein Farbbereich je Reiter statt bis zu 7 Farbzeilen:**
  - Zuerst das Teil wählen. Aussehen: Haut, Haare, Spitzen. Kleidung: Kopf, Oberteil, Unten, Schal. Jedes Teil zeigt seine aktuelle Farbe als Punkt.
  - Darunter **genau eine Zeile**: die Standardfarben (bleiben wie bisher) und 🎨.
  - Die Kreisgröße passt sich der Breite an. So passen 8 Farben und 🎨 auch auf ein iPhone SE.
- **🎨** öffnet den Farbwähler und die **Lieblingsfarben**:
  - bis 8 je Gerät, neueste zuerst
  - werden beim Schließen des Wählers oder mit „☆ Merken“ übernommen
  - entfernen über den Knopf „Bearbeiten“, keine Gesten

## Messwerte und Tests

- **Integration** (`scripts/test-integration.sh`): **336/336**, 7 neu.
  - Server-Test „Freunde belohnen (0061)“: Abgleich nur unter Freunden, nachträgliches Finden, Partner seit, `freundId` nur für Freunde, Geschenke mit Rollen-, Freund-, Adress- und Betragsprüfung, Mail, genau einmal einlösen, Plausibilität (+600 ✦ an einem Tag nur mit eingelöstem Geschenk), Tagesgrenze.
  - Spielregeln: +10 je Freund und Tag, höchstens 2 am Tag, Reisebuddys nach 10, Freundes-Kiez einmalig, Partner 30 ohne Funken, Geschenk zählt nach dem Zusammenführen einmal.
- **Worker-Tests:** OK.
- **Ende-zu-Ende** auf dev, iPhone 15 und iPhone SE, Chromium und WebKit, hell und dunkel, mit zwei Testkonten (danach gelöscht):
  - Admin schenkt 50 ✦ an den Partner. Dessen App bucht „+50 ✦ 🎁 Geschenk der Verwaltung“.
  - Gemeinsame Fahrt: „+10 ✦ 💞 Gemeinsam gefahren“ mit Herz-Effekt.
  - Herzballon nach 31 Partnertagen freigeschaltet.
  - Auszeichnungen 5 → 16 nach „Mehr anzeigen“.
  - Farbzeile ohne Scrollen (296 px und 369 px breit).
  - Lieblingsfarbe gemerkt und auf ein zweites Teil angewendet.
  - Keine Seitenfehler, keine horizontale Überbreite.
- **PWA:** Cache `radar-shell-v8`.

## Datenschutz

Abschnitt 10 der Vorlage (`docs/betrieb/datenschutz-vorlage.md`) ist ergänzt um „Gemeinsam gefahren“ und „Funken-Geschenke“. Die eigene veröffentlichte Erklärung muss entsprechend aktualisiert werden.

## Offen

- **Einladen durch Nutzer:** Bisher erstellen nur `moderator` und `admin` Einladungen. Vorschlag zur Entscheidung: Konten ab 30 Tagen und mit mindestens 5 begleiteten Fahrten erhalten 2 Einladungen je Monat. Die Einladungen sind an eine Adresse gebunden, gelten 14 Tage und lassen sich in „Betrieb“ global abschalten. Missbrauch fällt auf den Einladenden zurück (Einladungskette sichtbar für die Verwaltung).
- Ein Gerätetest der gemeinsamen Fahrt mit zwei echten Handys in derselben Bahn steht noch aus.
