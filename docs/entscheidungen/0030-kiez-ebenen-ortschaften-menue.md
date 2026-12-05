# 0030 – Kiez-Ebenen und Szenen, Ortschaften, Menü „Mein Radar“, Fehlerbehebungen

- **Datum:** 06.12.2026
- **Auslöser:** iPad-Rückmeldung: Besucher abgeschnitten/verschwunden; mehr Hintergrund-Ebenen (Radfahrer hinten/vorne); Figur hinter dem Stand verkaufen, beim Friseur frisiert werden, in die Bahn steigen und winken, auf der Bank sitzen; Türen gehen auf; mehr Effekte (Lichthupe, Laterne, größere Funkwellen, Friseurmeister winkt); Dackel auf den Hinterpfoten und nur manchmal jonglieren, Halsband; Hüte drehen nicht mit; Simulation mit kompletter Planfahrt inkl. Umstieg; Profil als eigenes Menü mit Figur-Bild, Einstellungen nur noch das Wesentliche; Ortschaften (Berge, Ostsee, Nordsee, Land, Stadt) über Errungenschaften.

## Entscheidungen
- **Besucher abgeschnitten (iPad):** Figuren werden nicht mehr per `transform: scale` vergrößert, sondern über echte Breite/Höhe; kein CSS-Filter mehr auf Besuchern (Safari schnitt skalierte, gefilterte Ebenen ab). Größen folgen der Bühne per ResizeObserver (auch beim Vergrößern des Panels).
- **Ebenen:** Szene in Hintergrundbild (Gebäude, Baum, Häuschen …) und Vordergrundbild (Stand, Fahrrad, Brunnen, Sportgeräte, Saison-Deko vorne, Tiere); dazwischen drei Laufbahnen: hinten (Passanten/Radfahrer, kleiner), Mitte (eigene Figur, Besucher), vorne (Rad fahren vorne, Kundschaft am Stand).
- **Szenen:** hinter dem Stand verkaufen (hintere Bahn → schaut zwischen Markise und Theke heraus, Kundschaft vorne); Friseur (Tür öffnet, Figur geht hinein, Kopf im Friseurstuhl am Fenster, Meister winkt, „✨ Frisch geschnitten!“); Café (Tür, ☕); Kiosk; Bahn im Depot (einsteigen, Kopf im Fenster mit 👋, Lichthupe); Bank (Sitzhaltung); Rad fahren hinten oder vorne; Passanten/Radfahrer alle 9–23 s hinten.
- **Effekte:** Lichthupe alle ~9 s und beim Einsteigen, Laterne flackert ab und zu, Funkwellen wachsen mit der Turm-Stufe, Friseurmeister winkt, Windrad dreht (Land), Meereswellen, Leuchtfeuer nachts (Nordsee).
- **Ortschaften:** Stadt (Start), Auf dem Land (25 Stationen), In den Bergen (Fahrt südlich 47,8° N), An der Ostsee (Station nördlich 53,85° N, östlich 10,6° E), An der Nordsee (nördlich 53,3° N, westlich 9,2° E) – ermittelt aus den Koordinaten der Stationsstempel; Wahl im Kiez, wird mit dem offenen Kiez veröffentlicht (Pseudo-Teil `kiez.ort.*`).
- **Hüte:** seitlich schmaler und zum Gesicht versetzt; hinten gespiegelt, Vorderseiten-Details (Abzeichen, Eulenaugen, Kürbisgesicht) ausgeblendet (`class="hv"`).
- **Dackel:** normale Pose auf vier Pfoten; alle 9 s Kunststück als eigene aufrechte Pose auf den Hinterpfoten mit Jonglierbällen; Halsband als Band zwischen Kopf und Körper mit Marke.
- **Simulation:** Umstiege ohne eigenen Fußweg werden zum anderen Steig gelaufen; „⏩ Warten überspringen“ stellt die Testuhr 15 s vor den nächsten Abschnitt.
- **Menü:** neuer Hauptpunkt „Mein Radar“ (Figurenkopf als Symbol) mit Figur, Kiez, Zielen, Sammelbuch; Einstellungen ohne Profilkarte, Legende/Hilfe/Über einklappbar; Admin-Testmodus bleibt unter Konto. Navigationsknöpfe haben jetzt immer einen zugänglichen Namen (auf dem iPad war der Text ausgeblendet).

## Messwerte
- Tests 287/287 (neu: Regionen aus Stempeln, Ebenen-Aufteilung, Umstieg laufen + nächster Start, Hut seitlich/hinten).
- Browser (iPad quer): 10 Aufnahmen im Abstand von 2,3 s zeigen Nordsee-Kulisse, Friseurmeister, „Frisch geschnitten!“, Passant hinten, Verkauf am Stand; Dackel-Kunststück über die Animationszeit geprüft. Geräteprüfung 12/12, Einladungsmodus aktiv.
