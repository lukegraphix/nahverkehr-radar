# Changelog

Alle wesentlichen Änderungen an Nahverkehr-Radar. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [Semantic Versioning](https://semver.org/lang/de/). Vor `1.0.0` können sich auch kleinere Versionen auf Konfiguration oder Bedienung auswirken; Hinweise stehen dann unter „Aktualisierung“.

## [Unveröffentlicht]

## [0.4.2] – 2026-12-27

### Behoben
- Fahrtbegleitung: Die Prüfung auf gefälschte Standorte ist entfernt. Nach dem Öffnen liefert das Smartphone oft zuerst eine alte oder grobe Position; das galt als „unmöglicher Sprung“ und sperrte die Funken der ganzen Fahrt. Bereits gesperrte Reisen können innerhalb von 24 Stunden am Ziel noch gewertet werden.
- Mitfahrt wird nach dem Öffnen schneller erkannt: Bei belegtem Einstieg genügt eine Position auf der Strecke, sonst zwei in Fahrtempo. Ist ein Abschnitt bestätigt und das Ziel erreicht, zählen auch die Abschnitte mit gesperrtem Display.
- „Alles gut?“ erscheint direkt beim Öffnen der App während der Fahrt, gut sichtbar über der Leiste. Die Frage verfällt nicht mehr bei gesperrtem Display. „Verspätet“ fragt nach den Minuten.
- Die Restzeit im Banner zählt bis zur Ab- oder Ankunft statt bis zwei Minuten davor; „Gleich umsteigen“ erscheint erst kurz vorher.
- Tab-Leiste: „Einstellungen“ ragt bei laufender Begleitung nicht mehr über den Rand.

## [0.4.1] – 2026-12-21

### Behoben
- Fahrtbegleitung mit gesperrtem Display: Fahrten brachten keine Funken, zählten nicht für Tages- und Wochenziele (z. B. „neue Linie“) und nicht für Kollektionen, weil unterwegs keine GPS-Messung möglich ist. Jetzt genügt ein Beleg an beiden Enden: Die App war zur Abfahrt am Einstiegshalt geöffnet und wird nach der Ankunftszeit am Ziel wieder geöffnet. Dann werden alle Abschnitte einmalig nachgebucht. Zeit allein zählt weiterhin nicht; zu frühe Ankunft, falsche Orte und GPS-Verdacht bleiben ausgeschlossen.

## [0.4.0] – 2026-12-19

### Neu
- Spitzname: eindeutig und mit Konto für dich reserviert. Festlegen im Figureneditor mit Rückfrage, ändern über das Namensschild bzw. Einstellungen → Konto & Sicherung. Dreimal ohne Wartezeit, danach höchstens einmal im Monat.
- Gleichnamige Favoriten (z. B. Hauptbahnhof und S-Bahn-Tunnel) zeigen ihre Verkehrsmittel.
- Favoriten als Vorschläge für Von und Nach in der Routensuche, abschaltbar unter Einstellungen → Reise & Begleitung (mit dem Konto gesichert).
- Kollektionen: Meldung beim Erreichen einer Etappe, auch beim nächsten Öffnen. Auf Wunsch zusätzlich per E-Mail (Einstellungen → Benachrichtigungen, Standard aus). Erledigte Etappen zeigen ihre erfüllten Aufgaben.
- Einstellungen neu geordnet: kurze Startliste mit Konto und Unterstützen oben, Unterseiten für Benachrichtigungen, Darstellung, Karte, Reise & Begleitung, Konto & Sicherung, Datenschutz, Hilfe & Feedback, Über die App und (nur für Berechtigte) Verwaltung.
- Haltestellenfavoriten: Stern neben dem Haltnamen (Abfahrtsliste und Bahnhofsansicht), Liste „★ Favoriten“ unter „In der Nähe“. Ein Tipp öffnet die Abfahrtstafel, auch ohne Standort. Favoriten bleiben privat, sind unabhängig von den Heimathalten und werden mit „Mein Radar mit Konto sichern“ auf andere Geräte übernommen.
- Kiezkollektionen 2027: sieben kostenlos erspielbare Sets (Frühschicht, Regenlinie, Nachtzug, Osterfahrt, Seebrise, Geisterbahn, Winterdorf) mit je drei Etappen über mindestens 14 Tage und drei aktive Tage. Mehrere Wege je Etappe, auch ohne Standort. Saisonale Sets laufen 45 Tage ab deinem Start. Neuer Reiter „Kollektionen“ im Laden mit Geschichten und Zwischenständen. Details: [Kiezkollektionen](docs/kollektionen.md).
- Neue Kleidung in sieben Schnitten mit frei wählbaren Farben für Stoff und Besatz, neue Kopfbedeckungen mit Blütenband sowie Tag- und Nachtkulissen für den Kiez.
- Schalter `KOLLEKTIONEN_AKTIV` (Standard an) und `KOFI_TIERS_AKTIV` (Standard aus), siehe [Ko-fi-Mitgliedschaften](docs/kofi-mitgliedschaften.md).

### Behoben
- Dunkelmodus: Verkehrsmittel-Symbole (z. B. das „S“ der S-Bahn, Fenster und Räder) waren nur als weiße Fläche zu sehen – auch beim Knopf „Fahrzeug folgen“ und bei gewählten Filtern. Die Innenzeichnung ist jetzt überall sichtbar.
- Figur: Unter Hüten und Mützen fehlten vorne die Haare. Frisuren bleiben jetzt sichtbar, passend zu Profil und Rücken. Schirmmützen ohne Spalt und hinten ohne Schirm, Kürbis sitzt auf der Frisur, Hexenhut-Schnalle und Zipfelmütze stimmen in jeder Richtung.
- Hut und Editor-Mütze bzw. Schnitt und Kleid schließen sich aus, das zuletzt Gewählte gilt. Das Kopftuch bleibt mit jedem Hut kombinierbar.

### Aktualisierung
- Datenbank: neue Migrationen `028_kollektionen.sql` und `029_spitzname_benachrichtigung.sql` (additiv; laufen beim Start des Workers). 029 legt einen eindeutigen Index für Spitznamen nur an, wenn keine doppelten vorhanden sind; Daten werden nicht verändert.
- Ko-fi-Mitgliedsstufen sind jetzt standardmäßig aus. Wer die automatische Zuordnung weiter nutzen möchte, setzt `KOFI_TIERS_AKTIV=true`. Bereits vergebene Gegenstände bleiben in jedem Fall erhalten.

## [0.3.3] – 2026-12-19

### Behoben
- Fahrtbegleitung: Ein erkannter oder bestätigter Einstieg bleibt nach Neuladen, Neustart oder App-Update erhalten. Die Figur steht danach weiter im Fahrzeug statt wieder auf dem Weg zum Einstieg.
- Abgelaufene Begleitungen werden erst nach dem tatsächlichen Ende inklusive Verspätung beendet.

## [0.3.2] – 2026-12-18

### Behoben
- App-Aktualisierung: Während einer laufenden Begleitung lädt die App weder automatisch noch per Knopf neu, sie zeigt dezent „Update nach deiner Fahrt“. Nach dem Ende der Begleitung, wenn die Ankunft verbucht ist, wird automatisch aktualisiert.
- Eine verspätete Begleitung wird nach Neustart oder Update vollständig wiederhergestellt (Ende inkl. Verspätung).
- Service Worker: Die Dateien der laufenden Version werden erst entfernt, wenn die neue Version geladen ist. Die neue Version wird beim Installieren vollständig vorgeladen.

## [0.3.1] – 2026-12-18

### Behoben
- Fahrtbegleitung: Die Ankunft wird zusätzlich per GPS-Zielnähe erkannt (300 m, Genauigkeit berücksichtigt), auch nach Umstiegen, Verspätungen und beim Wiederöffnen bis 24 h später. Bestätigte Abschnitte überstehen Hintergrund und Neustart.
- Jede begleitete Reise mit bestätigter Mitfahrt bringt einmalig Abschlussfunken, auch an bekannten Stationen. Jubel und Belohnung werden beim nächsten Öffnen nachgeholt. Das Autoende nach 2 Minuten zählt nur, solange die App sichtbar ist.

## [0.3.0] – 2026-12-17

### Neu

- „Mein Radar mit Konto sichern“ nimmt jetzt auch die Einstellungen mit (Darstellung, große Ziele, Fahrzeuge, Verhalten beim Tipp auf ein Fahrzeug, Umstiegs-, Zugangs- und Reservezeiten, Live-Standard). Auf einem neuen Gerät kommen sie beim Übernehmen mit; die neuere Änderung gewinnt. „Fahrten mit Konto sichern“ geht mit, „Mein Radar mit Konto sichern“ selbst gilt je Gerät.

### Behoben

- Die erste Verbindungssuche nach längerer Ruhe brach mit „Verbindungssuche derzeit nicht verfügbar“ ab, weil der Router dafür länger als 4 Sekunden brauchte. Die Verbindungssuche wartet jetzt bis zu 12 Sekunden; Abfahrten bleiben bei 4 Sekunden.
- Smartphone hochkant: Beim ersten Tipp auf „Mein Standort“ nach dem Öffnen lag der eigene Standort samt Figur unter der Abfahrtsliste, weil das Panel nach dem Zentrieren noch wuchs. Die Karte holt den Standort jetzt kurz nach dem Zentrieren wieder ins freie Kartenfeld, solange man die Karte nicht selbst bewegt.

### Aktualisierung
- Keine Datenbankmigration, keine neuen Umgebungsvariablen. Betreiber eigener Instanzen: Die Datenschutzvorlage nennt jetzt auch gesicherte App-Einstellungen (Abschnitt 7) – eigene Datenschutzerklärung entsprechend ergänzen.

## [0.2.1] – 2026-12-16

### Behoben

- „Mein Standort“ hängt nicht mehr bei „Standort wird bestimmt …“, wenn der Browser auf die Freigabe wartet: Nach 5 Sekunden ohne Rückmeldung weist das Radar neutral auf Haltestellensuche und Kartenauswahl hin, die Anfrage läuft weiter. Eine späte Position überschreibt keine inzwischen gewählte Haltestelle, keinen Kartenpunkt und keine Suche.
- Die Standorthilfe bietet „Neu laden“ an, falls die Freigabe gerade geändert wurde, und nennt für die installierte App auf iPhone und iPad die Safari-Einstellung „Standort: Erlauben“ – bei „Fragen“ zeigt iOS dort oft keinen Dialog.

### Aktualisierung
- Keine Datenbankmigration, keine neuen Umgebungsvariablen.

## [0.2.0] – 2026-12-15

### Neu
- Die öffentliche Roadmap ist jetzt als eigene Seite `/roadmap/` direkt über Einstellungen → Über / Selbst hosten erreichbar, mit PDF zum Herunterladen.

### Aktualisierung
- Keine Datenbankmigration, keine neuen Umgebungsvariablen. Spätere Fassungen der Roadmap ändern nur die Dateien unter `apps/web/public/roadmap/` (siehe docs/release.md).

## [0.1.3] – 2026-12-15

### Behoben

- Fahrzeuge fielen in dichten Gebieten (großer Kartenausschnitt in Berlin) oder nach dem Aufruf von Bahnhofstafeln mit stark verspäteten Zügen mit „Fahrzeuge derzeit nicht verfügbar“ aus, weil der Router zu viele Fahrten auf einmal ablehnte. Die API fragt jetzt in festen Kacheln und schmalen Zeitfenstern ab, teilt Abrufe zwischen allen Nutzern und teilt bei Ablehnung weiter auf.
- Nach einem fehlgeschlagenen Abruf erschienen alle Fahrzeuge als „+n“-Stapel an Halten. Abgelaufene Fahrzeugdaten werden jetzt nicht mehr angezeigt.
- Bahnhofsansicht: Lange Gleis- und Steigbezeichnungen („3 E-F“, „1 (U2)“, „Pos. 1“) ragten aus dem blauen Feld. Das Feld wächst jetzt mit, längere Bezeichnungen sind kleiner gesetzt.

### Aktualisierung

- Keine Datenbankmigration, keine neuen Umgebungsvariablen.

## [0.1.2] – 2026-12-15

### Behoben

- Betriebsberichte per E-Mail nennen die Instanz (Hostname aus `APP_ORIGIN`) in Betreff und Kopfzeile, damit Berichte mehrerer Server unterscheidbar sind.
- Jeder Serverfehler (5xx) wird mit Route und Status protokolliert, auch bei Routen mit reduziertem Anfrage-Log (Anmeldung, Sicherungen).

### Aktualisierung

- Keine Datenbankmigration, keine neuen Umgebungsvariablen.

## [0.1.1] – 2026-12-14

### Neu
- **Einstellung „Tipp auf ein Fahrzeug“** (Einstellungen → Karte): kein Zoom, Fahrzeug folgen oder ganze Linie (Standard, wie bisher). Aus Listen geöffnete Fahrten zeigen weiterhin die ganze Linie.
- **Bahnhofsansicht folgt der Karte:** Ist sie offen, wechselt sie beim Tipp auf einen anderen Halt oder Bahnhof auf der Karte direkt zu dessen Tafel.

### Behoben
- **Bahnhofsansicht:** zeigt nur noch Abfahrten der gewählten Station. Liegen mehrere Stationen dicht beieinander (z. B. Fernbahnhof, S-Bahn-Tiefbahnhof und Tram-Haltestelle), lieferte der Router für jede dieselbe gemischte Liste; Trams standen dann auch auf der Tafel des Bahnhofs.
- **Bahnhofstafel-Status:** Ein mehrdeutiger oder unbekannter Stationsname bei der db-infoscreen-Instanz gilt nur für diese Station (Planzeiten). Als ausgefallen gilt die Bahnhofstafel erst nach zwei Fehlschlägen in Folge; vorher reichte ein einzelner, und die Meldung erschien oft kurz nach dem Start.
- **Karte:** Tipp auf einen Halt, der Standort-Knopf und ein Tipp auf die Karte schwenken zur neuen Stelle und behalten den Zoom (zwischen 15 und 17,5), statt auf den ganzen Umkreis herauszuzoomen. Namen und Symbole bleiben lesbar, benachbarte Halte sind schnell erreichbar.

### Geändert
- `scripts/repo-pruefen.sh` läuft auch ohne lokal installiertes Node (Linktest dann im Container); der Linktest lässt versteckte Ordner außer `.github` aus.

### Aktualisierung
- Sicherung anlegen, neuen Stand holen, `docker compose up -d --build` (docs/betrieb.md).
- Datenbankmigrationen: keine. Umgebungsvariablen: keine Änderung.

## [0.1.0] – erste öffentliche Version

### Funktionen
- **In der Nähe:** Abfahrten der nächsten 30 Minuten im Umkreis von 1 km mit Filter nach Verkehrsmittel, Bahnhofsansicht und Steigen.
- **Route:** deutschlandweite Verbindungen mit Fußwegen, Umstiegsreserve und Bewertung der Umstiege; Alternativen bei gefährdetem Anschluss.
- **Fahrzeuge auf der Karte:** Linien folgen Straßen und Gleisen, Fahrzeuge bewegen sich flüssig; Kamera folgt einem Fahrzeug oder der eigenen Figur; Haltestellen bleiben antippbar.
- **Verspätungen:** erwartete Zeiten und Ausfälle an Bahnhöfen aus einer optionalen eigenen db-infoscreen-Instanz, auch in Fahrtverlauf, Fahrzeugsimulation und Begleitung; sonst gekennzeichnete Planzeiten.
- **Fahrtbegleitung:** Losgeh-Erinnerung, Umstiegshilfe, Ersatzverbindungen bei Ausfall, Push-Mitteilungen mit neutralen Texten.
- **Konten:** Anmeldung per E-Mail-Code ohne Passwort, Einladungsmodus, optionale Sicherung von Fahrten, Spielstand und Figur im Konto.
- **Fahrgastmeldungen:** Beobachtungen zu Halt oder Fahrt mit Moderation und Antworten von Verkehrsunternehmen.
- **Freunde:** Freundschaften per Code, Fahrten teilen, gemeinsame Fahrten, Einladungen zu einer Fahrt (auch per Push).
- **Spiel:** Funken, eigener Kiez, Figur mit Editor, Laden, Geschenke, Erfolge – ohne Echtgeld-Käufe.
- **App:** installierbare PWA mit Installationsseite `/installieren/`, automatischer Aktualisierung und Versionsanzeige unter Einstellungen → Über / Selbst hosten.
- **Betrieb:** Docker Compose (auch Coolify), tägliche Datenbanksicherung, automatisches Fahrplan-Update mit Rücksprung, Verwaltung in der App.

### Aktualisierung
- Erste öffentliche Version. Bestehende Installationen aus dem früheren Entwicklungsstand behalten Datenbank und Volumes; der Dienst `migrate` spielt nur fehlende Migrationen ein (bis `027`).
