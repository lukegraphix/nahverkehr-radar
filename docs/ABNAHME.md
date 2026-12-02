# Abnahmeprotokoll
Je Test Revision, Snapshot, Gerät/OS, Datum, Erwartung und tatsächliches Ergebnis dokumentieren. Die folgenden Ziele sind Startwerte für Messungen.

| Fall | Erwartung |
|---|---|
| Weißenfels Bahnhof, lokaler PVG-Bus, Leipzig Tram | richtiger Steig, Richtung, getrennte Ankunft/Abfahrt; aktuelle Quellantwort bei Testzeit vermerken |
| Berlin Stadtverkehr, München U-Bahn, ländlicher Bus außerhalb Mitteldeutschlands, überregionale ICE-Fahrt | Halte, passende Betriebstage und Route durch realen Deutschlandimport; Bericht je Bundesland stichprobenartig ergänzen |
| Synthetischer Halt 23:59, Folgehalt 24:12; Zeitumstellung; wiederholter Halt | richtiger Betriebstag, chronologische Ereignisse, richtige Haltefolge |
| Bahnsteig jenseits der Gleise | Fußweg nutzt Übergang; tatsächliche Gehzeit kann Radius-Ergebnis als unerreichbar ausweisen |
| Linie mit Umleitung, übersprungener Halt, ausgefallene Fahrt | betroffene Fahrten/Abschnitte exakt markiert und Alternativen wählbar |
| Feed liefert leere/stale Position, Feed antwortet 429, Snapshot wechselt | keine fingierte Position bzw. Absage; Backoff, datierter Fallback, konsistenter Abruf |
| Wartebericht +8, gegensätzliche Berichte, manipulierte Doppelstimme | kein offiziell wirkendes +8; eine Stimme pro Konto, Ausblenden und Ablauf funktionieren |
| iPhone sichtbar, Display gesperrt, App im Hintergrund, GPS aus; iPad nur WLAN | Richtung nur bei brauchbaren Punkten; nach Rückkehr neu lokalisieren, manuelle Wahl jederzeit |
| Eingeladener Nutzer installiert PWA, erlaubt Push, schaltet später ab | einmaliger Losgeh-Alarm auch bei gesperrtem Bildschirm im Gerätetest; Versandfehler und Berechtigungsentzug sichtbar; ausstehende Jobs abbrechen |
| 08:15 Abfahrt, 8 min Gehweg, 2 min Zugang, 3 min Reserve | 08:02 Losgehzeit; bei späterem unbestätigtem +5 bleibt der frühere Alarm erhalten |
| Routerausfall, Offline und App-Neustart | gespeicherten Stand datieren, Suche erklärt Ausfall, neuer Onlineabruf nach Rückkehr |
| Standort-/Zielsuche und Kontolöschung | keine Koordinaten, Suchbegriffe, Tokens oder Push-URLs in App-, Proxy-, Fehlerlogs; Datenlöschung und Backup-Rotation nachweisbar |

Performance-Test auf dokumentierter Hardware, z. B. 20 parallele Clients über fünf Minuten mit urbanen/ländlichen Halten und kurzen/fernen Routen. Planungsziele bei warmem System: p95 Radar-API unter 500 ms, p95 Reiseplanung unter 3 s. Kaltstart separat messen. Datenlücken je Region/Verkehrsmittel, Alter und Ursache veröffentlichen. Bei Überschreitung Engpass messen und optimieren, nationale Datenabdeckung beibehalten. Lasttests mit Fixtures oder eigenem Stack, keine Last an fremde Betreiber weiterreichen.
