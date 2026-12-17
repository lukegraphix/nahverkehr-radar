# Vorlage: Datenschutzerklärung für eine Nahverkehr-Radar-Instanz

> **Keine Rechtsberatung.** Diese Vorlage beschreibt, was die Software in der Standardkonfiguration verarbeitet (Stand des Codes, siehe Verweise). Wer eine Instanz betreibt, ist Verantwortlicher (Art. 4 Nr. 7 DSGVO) und muss die Erklärung an die eigene Umgebung anpassen und prüfen lassen. Platzhalter: `<…>`. Abschnitte zu Funktionen, die in der eigenen Instanz abgeschaltet sind, streichen.
>
> Veröffentlichen auf einer eigenen Seite und in der Instanz als `DATENSCHUTZ_URL` eintragen (ebenso `IMPRESSUM_URL`, Impressum nach § 5 DDG). Die App verlinkt beides auf der Anmeldeseite und unter Einstellungen → Über.

---

## Datenschutzerklärung für <Name der App> (<https://domain>)

### 1. Verantwortlicher
<Name/Firma>, <Anschrift>, <E-Mail>. <Falls vorhanden: Datenschutzbeauftragte/r>.

### 2. Grundsätze
Die App zeigt Abfahrten, Routen und Fahrzeuge des öffentlichen Nahverkehrs. Karten, Kacheln und Schriften kommen vom eigenen Server; es werden keine Analyse-, Werbe- oder Tracking-Dienste eingebunden. Vieles bleibt nur auf deinem Gerät (Browser-Speicher) und wird nur übertragen, wenn du eine Funktion ausdrücklich einschaltest.

### 3. Aufruf der App (Server-Protokolle)
- **Was:** Bei jedem Aufruf verarbeitet der Server technisch notwendig deine IP-Adresse, Zeitpunkt, angefragte Adresse und Browserkennung. Die App selbst protokolliert nur Methode, Route und Statuscode, **keine** Suchbegriffe, Koordinaten oder Haltestellen (`apps/api/src/app.ts`). <Angaben zum Reverse-Proxy/Hoster ergänzen: Werden dort Zugriffe mit IP protokolliert? Wie lange?>
- **Zweck/Rechtsgrundlage:** Bereitstellung und Sicherheit der App, Art. 6 Abs. 1 lit. f DSGVO.

### 3a. Nutzungszahlen und Leistungsmessung
- **Was:** Um die Auslastung einschätzen zu können (z. B. ob die Anmeldung wieder auf Einladung beschränkt werden muss), zählt die App verschiedene Besucher. Dafür wird die IP-Adresse **nur im Arbeitsspeicher** mit einem täglich neu erzeugten, nirgends gespeicherten Schlüssel umgerechnet (HMAC) und nach spätestens einem Tag verworfen. Gespeichert werden nur Tageszahlen (Anzahl Besucher, angemeldete Konten, Anfragen) sowie technische Messwerte des Servers (Last, Speicher, Antwortzeiten) ohne Personenbezug, die Messwerte 30 Tage. Bei angemeldeten Konten wird „zuletzt aktiv“ höchstens stündlich aktualisiert (`apps/api/src/betrieb.ts`).
- **Zweck/Rechtsgrundlage:** stabiler Betrieb und Schutz vor Überlastung, Art. 6 Abs. 1 lit. f DSGVO. Es gibt keine Profile, kein Tracking über Tage hinweg und keine Weitergabe.

### 4. Speicher auf deinem Gerät
Einstellungen, „Meine Fahrten“, Spielstand, Heimathalte und Anmeldestatus liegen im Speicher deines Browsers (localStorage, Service Worker für die Offline-Fähigkeit). Das Anmelde-Cookie `radar_sitzung` (HttpOnly, Secure, 30 Tage) hält dich angemeldet. Diese Speicherungen sind für die von dir gewünschten Funktionen unbedingt erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG). Du kannst sie über die Browser-Einstellungen löschen.

### 5. Standort
Die App fragt deinen Standort nur, wenn du „In der Nähe“, Routen ab Standort oder die Fahrtbegleitung nutzt (Erlaubnis deines Geräts). Die Koordinaten gehen für die jeweilige Anfrage an den Server, werden dort **nicht gespeichert und nicht protokolliert**. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO (gewünschte Funktion) und deine Freigabe im Gerät; widerrufbar in den Geräteeinstellungen.

### 6. Konto (Anmeldung per E-Mail-Code)
- **Was:** E-Mail-Adresse, Rolle, Zeitpunkt der Erstellung und letzten Anmeldung; für die Anmeldung ein einmaliger Code bzw. Link (nur als Hash gespeichert, 15 Minuten gültig, nach einem Tag gelöscht); Sitzungen (Hash, 30 Tage); ggf. Einladungscodes (nach Ablauf + 30 Tagen gelöscht).
- **Zweck/Rechtsgrundlage:** Nutzung der Konto-Funktionen, Art. 6 Abs. 1 lit. b DSGVO.
- **E-Mail-Versand:** über <Mail-Anbieter, Sitz>; Auftragsverarbeitung nach Art. 28 DSGVO.
- **Löschen:** „Konto löschen“ in den Einstellungen entfernt das Konto mit allen zugehörigen Daten sofort (Sicherungen siehe Abschnitt 12).

### 6a. Zugang anfragen (nur bei Instanzen mit Einladung)
Wer keine Einladung hat, kann auf der Startseite um Zugang bitten. Dafür speichern wir deine E-Mail-Adresse, den gewählten Zweck und – falls du sie angibst – einen Namen/Spitznamen und einen kurzen Text. Zweck: Entscheidung über die Einladung und Benachrichtigung per E-Mail. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO (Anbahnung der Nutzung) bzw. deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO), die du beim Absenden erteilst und jederzeit per E-Mail an uns widerrufen kannst. Die Verwaltung der Instanz wird per E-Mail über neue Anfragen informiert (ohne deinen Text im Betreff). Entschiedene Anfragen löschen wir nach 30 Tagen, unbeantwortete nach 90 Tagen. Wird die Anfrage angenommen, schicken wir dir eine Einladung; bei Ablehnung eine kurze Nachricht, ggf. mit Begründung.

### 6b. Fehler melden
Über „Fehler melden“ in den Einstellungen kannst du einen Fehler beschreiben. Gespeichert werden dein Text, Gerät, Browser, Fenstergröße und App-Version, bei Anmeldung dein Konto sowie eine gesalzene Prüfsumme deiner IP-Adresse (nicht die Adresse selbst) – nur zum Schutz vor Missbrauch (höchstens eine Meldung pro Stunde, Sperre bei Missbrauch). Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO (Fehlerbehebung, Schutz vor Missbrauch). Die Verwaltung wird per E-Mail benachrichtigt. Berichte werden nach 90 Tagen gelöscht, Sperren enden nach 30 Tagen.

### 7. Freiwillige Sicherung im Konto („Meine Fahrten“, „Mein Radar“)
Nur wenn du es auf dem Gerät einschaltest: deine Fahrten (bis 24 Stunden nach Fahrtende) bzw. Spielstand, Figur, **Heimathalte** (Haltestelle mit Lage, nie eine Adresse) und App-Einstellungen (z. B. Darstellung, Verhalten beim Tipp auf ein Fahrzeug, Umstiegszeiten) werden im Konto gespeichert, damit sie auf deinen anderen Geräten erscheinen. Ausschalten löscht die Kopie im Konto. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO.

Für die Regel „Heimathalt höchstens einmal im Monat ändern“ speichert der Server zu jedem Platz eine **grob gerundete** Lage (ca. 5 km) und den Zeitpunkt der Änderung.

### 8. Push-Erinnerungen und Fahrtbegleitung
Nur mit deiner Zustimmung (Browser-Abfrage): Der Server speichert die Push-Adresse deines Browsers, die begleitete Fahrt und die Erinnerungszeit. Die Push-Adresse wird 30 Minuten nach Fahrtende gelöscht, der Eintrag bald danach. Die Nachricht läuft verschlüsselt über den Push-Dienst deines Browser-Herstellers (z. B. Apple, Google, Mozilla); dabei kann eine Übermittlung in Drittländer stattfinden. Rechtsgrundlage: Art. 6 Abs. 1 lit. a DSGVO, § 25 Abs. 1 TDDDG; Widerruf jederzeit in der App oder in den Browser-Einstellungen.

### 9. Fahrgastmeldungen
Meldungen (z. B. Verspätung, Ausfall) zu einem Halt oder einer Fahrt werden mit deinem Konto gespeichert; andere sehen sie **ohne** Bezug zu deiner Person. Meldungen werden nach 7 Tagen gelöscht, Moderationsvermerke nach 30 Tagen. Rechtsgrundlage: Art. 6 Abs. 1 lit. b und f DSGVO (Hinweise für andere Fahrgäste, Missbrauchsschutz).

### 10. Freunde, Kiez und Besuche (Spiel)
- **Freunde:** Spitzname und Figur sind für bestätigte Freunde sichtbar. Dein **Live-Standort** ist nur sichtbar, wenn ihr ihn **beide** teilt, für die gewählte Dauer, danach wird er gelöscht. Geteilte Verbindungen werden einen Tag nach Fahrtende gelöscht. Freundescodes verfallen.
- **Gemeinsam gefahren:** Erkennt die Begleitung deinen Einstieg per GPS, speichert der Server die Kennung dieser Fahrt (z. B. „Tram 11, 8:14 Uhr“) mit deinem Konto – ohne Ort – höchstens 2 Tage, um sie mit Fahrten deiner Freunde abzugleichen. Andere als bestätigte Freunde erfahren davon nichts.
- **Funken-Geschenke:** Schenkt dir die Verwaltung Funken, speichern wir Anzahl, Anlass und Zeitpunkt der Einlösung bis zur Löschung des Kontos; auf Wunsch kommt eine Benachrichtigung an deine E-Mail-Adresse.
- **Öffentlicher Kiez** (nur wenn du ihn freigibst): Spitzname, Figur, Kiez-Gestaltung, Sortiment und die gewählte Haltestelle sind für andere sichtbar, nie E-Mail oder Konto-Kennung. Verkäufe zwischen Spielern werden nach Abholung 30 Tage gespeichert.
- **Schutz vor Missbrauch:** Plausibilitätsprüfungen (z. B. sehr viele weit entfernte Anfragen) laufen im Arbeitsspeicher und führen zu einer kurzen Pause, ohne dauerhafte Speicherung.
- Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO; Freigaben widerrufbar in der App.

### 11. Fahrplan- und Kartendaten
Fahrplan, Haltestellen und Karten stammen aus offenen Quellen (siehe „Quellen und Lizenzen“ in der App) und werden vom eigenen Server ausgeliefert. Dabei werden keine personenbezogenen Daten an diese Quellen übertragen. <Falls `DBF_BASE_URL` gesetzt: Bahnhofstafeln über eine eigene db-infoscreen-Instanz; Anfragen enthalten nur Bahnhof und Zeit.>

### 12. Hosting und Sicherungen
Server bei <Hoster, Sitz, Rechenzentrumsstandort>; Auftragsverarbeitung nach Art. 28 DSGVO. Die Datenbank wird täglich gesichert und die Sicherungen werden nach <14> Tagen gelöscht <ggf. Kopie an zweitem Ort: Anbieter, Standort>. Gelöschte Daten verschwinden damit spätestens nach Ablauf dieser Frist auch aus den Sicherungen.

### 13. Empfänger
Hoster und Mail-Anbieter (Auftragsverarbeiter), Push-Dienste der Browser-Hersteller (nur bei Push). Keine Weitergabe zu Werbezwecken.

### 14. Deine Rechte
Auskunft (Art. 15), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung (Art. 18), Datenübertragbarkeit (Art. 20), Widerspruch gegen Verarbeitungen nach Art. 6 Abs. 1 lit. f (Art. 21), Widerruf erteilter Einwilligungen mit Wirkung für die Zukunft (Art. 7 Abs. 3) und Beschwerde bei einer Aufsichtsbehörde (Art. 77), z. B. <zuständige Landesbehörde des Verantwortlichen>. Kontakt: <E-Mail>.

### 15. Stand
<Datum>. Software: Nahverkehr-Radar, Quellcode unter <QUELLCODE_URL>.

---

## Quellen für Betreiber
- DSGVO (EU 2016/679): https://eur-lex.europa.eu/eli/reg/2016/679/oj
- TDDDG § 25 (Speichern/Auslesen auf Endgeräten): https://www.gesetze-im-internet.de/ttdsg/__25.html
- DDG § 5 (Impressum): https://www.gesetze-im-internet.de/ddg/__5.html
- Datenschutzkonferenz, Orientierungshilfe für Anbieter von Telemedien: https://www.datenschutzkonferenz-online.de/orientierungshilfen.html
