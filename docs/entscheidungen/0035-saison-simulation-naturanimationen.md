# 0035 – Saison simulieren (Admin-Test), natürlichere Möwen, Böen und Wellen

- **Datum:** 06.12.2026
- **Auslöser:** Rückmeldung: Im Admin-Testmodus Feste und Jahreszeiten simulieren, um Deko vorab zu sehen; Meereswellen, Böen und Vögel realistischer – Vögel wirkten zusammengequetscht statt mit Flügelschlag; Böen sollen am rechten Ende gegenläufig eindrehen und ausblenden.

## Entscheidungen
- **Saison simulieren:** Einstellungen → Konto → Testmodus → „Saison simulieren“ (Echt, Weihnachten, Halloween, Ostern, Sommer, Frühling, Herbst, Winter ohne Fest). Wirkt auf alles, was nach der Saison fragt (Laden, Saison-Deko, Stand-Sortiment, Szene). Nur mit Testmodus-Flag; wird beim Ausschalten des Testmodus entfernt. Banner zeigt die simulierte Saison.
- **Möwen:** Körper mit Schnabel, zwei Flügel, die sich um den Körper heben und senken (Rotation um die Flügelwurzel), Wechsel aus Schlagen und Gleiten; drei Möwen mit eigenem Takt, Flug mit leichtem Auf und Ab. Ostsee und Nordsee.
- **Böen (alle Ortschaften):** Linie zeichnet sich (Strichlänge animiert) und wandert; Begleitlinie darunter; am rechten Ende dreht sich ein Wirbel gegenläufig ein (Rotation um den Wirbelmittelpunkt) und blendet aus. Takt 11 s, zeitgleich mit dem Wiegen der Bäume.
- **Wellen:** mehrere Linien, die sich weich heben/senken (Form-Morphing zwischen zwei Höhen) und nahtlos weiterlaufen, unterschiedlich schnell; Schaumkronen tauchen auf und vergehen; an der Ostsee Brandungslinie am Strand. Nordsee höher und schneller.
- SVG-Animationen (SMIL) statt CSS für Drehungen/Formen (verlässliche Drehpunkte); bei „Bewegung reduzieren“ werden sie angehalten.

## Messwerte
- Tests 296 passed (neu: Saison-Simulation überschreibt/stellt zurück; Szene enthält Wellen-Morphing, Flügelschlag, Böen-Strich). Bildfolge Nordsee: Böe mit Wirbel bei ~7,4 s, Möwen in verschiedenen Flügelphasen, Schaumkronen. Geräteprüfung 12/12, Einladungsmodus aktiv.

## Nachtrag 06.12.2026 – Böen nahtlos (0036)
- Rückmeldung: Windeffekte noch nicht realistisch, besonders der Kreis am Ende soll sich besser zusammenfügen.
- Jetzt eine einzige durchgehende Linie, die tangential in eine sich verengende Spirale übergeht (kein Bruch). Ablauf: zeichnet sich von links nach rechts und rollt sich ein, dann wird sie vom Schweif her ausgelöscht – die Spirale verschwindet zuletzt. Schweif blendet per Verlauf (transparent → weiß) aus, feine Begleitlinie darunter. Geprüft als Einzelbild und Bildfolge (6,8 / 7,8 / 8,5 / 9,4 s). Tests 296 passed, Geräteprüfung 12/12.
