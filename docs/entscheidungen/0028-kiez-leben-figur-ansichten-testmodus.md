# 0028 – Kiez-Leben, Figur in drei Ansichten, Funkturm, Testmodus-Ausbau

- **Datum:** 05.12.2026
- **Auslöser:** Rückmeldung (iPad-Screenshots) mit 12 Punkten: Haus verdeckt Station, ICE-Legende läuft über, Heimathalte nicht wechselbar, Simulation „hält nur“, Testmodus soll alles testbar machen ohne Spuren im Livemodus, Kiez öffnen ohne Stand?, Besucher sichtbar im Kiez, Funkturm, Grafiken (Fahrrad, Schneemann, Markise, Lichterkette), Antipp-Effekte, Saison-Sichtbarkeit, Figur drehen/laufen/Abläufe, Geräte während Übung ausblenden, coolere Umhänge, Rucksack mit Antenne.

## Plan (Abschnitte)
- **A – Fehler + Testmodus** (fertig): Haus oben rechts neben dem Stationssymbol (kleiner, antippbar → öffnet den Kiez dieses Heimathalts); Legende bricht um; Auswahl des Heimathalts im Kiez; Testmodus mit Zeitraffer (1×/5×/15×), „Alles freischalten“, eigener Figur-Speicher (`radar.figur.test`), NPC-Besuch; Öffnen nur mit Stand; außerhalb der Saison nur Besessenes sichtbar (Testmodus: alles).
- **B – Kiez-Grafik** (fertig): Funkturm (wächst je Stufe, blinkt, Sendewellen; Antennen-Stufen = „Funkturm Stufe n“, brauchen den Turm – wer schon Stufen hatte, bekommt den Turm geschenkt); Fahrrad mit Sattel, Lenker, Ständer und Bügel; Schneehaufen; Markisen mit Streifen und Bogenkante; Lichterkette vom Häuschen (sonst eigener Stange) bis zum Halteschild; Antipp-Effekte (Ball springt, Laterne flackert, Licht/Gesicht im Fenster, Wackeln, Katze huscht vorbei).
- **C – Figur** (fertig): Vorder-, Seiten- (links gespiegelt) und Rückansicht; Rucksack mit Antenne ab Funkturm-Stufe 1, Funken an der Antennenspitze (statt Kranz um den Hut); Umhänge: Regenbogen durchscheinend mit Glanzlauf, Sternenhimmel funkelt, **Obsidian** (schwarz-violett, Schwarzes-Loch-Strudel, dreht beim Laufen schneller, 480 ✦, legendär); Umhang weht beim Laufen.
- **D – Leben im Kiez** (fertig): `KiezBuehne` mit Abläufen: Sport an der Stelle des Geräts (Gerät blendet aus und wieder ein), Rad fahren quer durch den Kiez (Seitenansicht, Fahrrad blendet aus), spazieren/umdrehen (Rücken zeigen), am Stand verkaufen, wenn Besuch da ist (Besucher kommt heran, „Hallo! 👋“, Produkt, „Danke! ✦“). Besucher in der vorderen Reihe, eigener Platz reserviert; Plätze = 1 + Wohlfühlen/6 + (Theke) – höchstens 4. Echte Besucher kommen aus dem Kassenbuch (48 h; Spitzname + Figur nur, wenn der Käufer einen Spitznamen hat – Hinweis im Besuchsdialog; Migration 016).
- **E – Spezialgebäude je Platz + Friseur** (nächster Schritt): Auswahl je Platz im Kiez-Inventar; Friseur mit Stadt-Frisuren (Grund- und Spitzenfarbe).

## Kiez öffnen ohne Stand?
Ohne Stand gäbe es für Besucher nichts zu tun – Öffnen setzt jetzt mindestens den Verkaufsstand voraus.

## Messwerte
- Zeitraffer-Simulation (15×, Admin-Testkonto): Tram 11 Leipzig Hbf → Connewitzer Kreuz in ~70 s: Warten → Unterwegs → Angekommen; +47 Funken im Test-Spielstand (Fahrt, 2 neue Stationen, neue Linie, Tagesaufgabe, 2 Funkenfunde); Live-Spielstand unverändert (`radar.spiel` leer).
- Bühne: 6 Aufnahmen im Abstand von 2,6 s zeigen Rückansicht mit Obsidian-Umhang + Rucksack, Radfahrt in Seitenansicht, Verkauf am Stand, zwei NPC-Besucher mit Namen.
- Tests 278/278, Geräteprüfung 12/12, Einladungsmodus aktiv, Testkonten gelöscht.
