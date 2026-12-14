# Changelog

Alle wesentlichen Änderungen an Nahverkehr-Radar. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [Semantic Versioning](https://semver.org/lang/de/). Vor `1.0.0` können sich auch kleinere Versionen auf Konfiguration oder Bedienung auswirken; Hinweise stehen dann unter „Aktualisierung“.

## [Unveröffentlicht]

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
