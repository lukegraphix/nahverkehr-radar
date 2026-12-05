# 0025 – Hüte (Punkt 7), Inventar, Admin-Testmodus, Sortiment, Wartende, Wohlfühlen

- **Datum:** 05.12.2026
- **Auslöser:** Antworten zu 0024: Hut = reine Optik + Aura (bestätigt); Funkenfunde je Person und Begleitung zufällig; Kiez-Besuche anonym mit Spitzname; mehr Verkaufsprodukte, Sortiment je Haltestelle; Wartehäuschen verdient mit Wartenden; Deko als Wohlfühl-Faktor („alles ist ein Faktor, aber begrenzt“); jeder Kiez-Platz mit eigenem Typ und Faktor; Inventar für Hüte/Outfits/Umhang und später Gebäude; Admin schaltet zwischen Live- und Testmodus (Funken cheaten, Fahrt simulieren).

## Entscheidungen
- **Funkenfunde je Begleitung:** Saat = Begleitung + Gerät → für jede Person und jede Fahrt anders, aber reproduzierbar (später servergeprüft).
- **Kiez-Plätze** (`KIEZ_PLAETZE`): Typ (gebaeude, klein, stand, deko, sport, tier, saison, start) + Wirtschaftsfaktor (z. B. Am Halt 1,2, Depot-Grundstück 1,15, Eckhaus 1,1). Jede Ware hat ihren Platz; später mehrere Gebäude je Platz zur Auswahl (Kiez-Inventar).
- **Wartehäuschen:** 2 Funken/Tag × Platzfaktor × Verkehrsfaktor (Abfahrten am Heimathalt; später echte Zahl wartender Radar-Nutzer).
- **Wohlfühlen:** Deko gibt +1–4 % auf alle Einnahmen, gesamt höchstens +20 %; Saison-Deko nur in ihrer Saison.
- **Stand-Sortiment:** Stufe 1 Verkaufsstand (Saisonprodukt), Stufe 2 Theke (+ Spezialität der Haltestelle: regional – Leipziger Lerchen, Eierschecke, Franzbrötchen, Brezn, Maultaschen … – sonst fest je Haltestellenname), Stufe 3 Markthalle (+ Umgebungsprodukt: Popcorn/Kinokarten am Kino, Brezeln/Fanschals am Stadion, Kaffee an Hochschulen, Tiereis am Zoo … sobald OSM-Umgebungsdaten importiert sind, sonst zweites Saisonprodukt). Jedes Produkt hat einen Preis (für spätere Käufe durch Besucher).
- **Einnahmen sichtbar:** Kasse zeigt Gebäude, Wartende, Stand, Wohlfühlen und das Sortiment. Deckel bleibt 30/Tag – „es soll schwer bleiben, aber Erfolge sichtbar“.
- **Hüte (Punkt 7):** 21 Hüte im Kiez-Stil, Seltenheit Normal/Selten/Episch/Legendär. Laden 80–300 Funken (besondere teurer), Saison-Hüte nur in der Saison (Weihnachtsmütze, Rentiergeweih, Hexenhut, Kürbishut, Hasenohren, Strohhut). **8 Auszeichnungs-Hüte nie im Laden** (Lokführermütze 50 Fahrten, Goldene Schaffnermütze 100 Linien, Entdeckerhut 100 Stationen, Krone 30 Tage Serie, Lorbeerkranz 10 Wochenziele, Signalkappe 50× „Alles gut?“, Frühaufsteher-Schlafmütze, Nachteulen-Mütze).
- **Aura:** Funken-Sterne um den Hut zeigen die Antennen-Stufe (Farbe/Anzahl je Stufe). Spielvorteil nur über die Stufe.
- **Inventar im Editor:** Reiter Hüte (aufsetzen/abnehmen, kaufen, Fortschritt zur Auszeichnung), Umhänge und Begleiter als Platzhalter. Auszeichnungen mit Fortschritt im Profil.
- **Spitzname** im Editor (2–20 Zeichen, geprüft); sichtbar für andere, sobald Kiez-Besuche kommen.
- **Admin-Testmodus:** Schalter nur für Rolle admin (Einstellungen → Konto). Eigener Spielstand `radar.spiel.test`, keine Konto-Sicherung, violettes Banner. +100/+1000 Funken nur dort. „Fahrt simulieren“ in der Begleitung: GPS folgt dem Fahrplan in Echtzeit (±5 m Rauschen), echte Ortung wird währenddessen ignoriert. Ohne Admin-Rolle (z. B. nach Abmelden) automatisch zurück in den Livemodus.

## Messwerte
- Tests 270/270 (neu: Hüte/Meilensteine, Spitzname, Test-Funken-Sperre, Plan-Position, Sortiment-Stufen, Spezialität, Wartende/Wohlfühlen, Funde je Begleitung).
- Browser mit temporärem Admin-Konto: Testmodus an → Banner, +1000 Funken, Antenne 1+2, Stand + Theke, Wartehäuschen gekauft (Kasse 9/Tag: Wartende 2,4, Stand 6,4, Wohlfühlen +2 %), Schaffnermütze gekauft und aufgesetzt mit Aura. Begleitung Tram 51 ab Leipzig Hbf: Simulation setzte die Position auf den Hbf, obwohl das echte GPS auf Frankfurt stand. Testmodus aus → Live-Spielstand unverändert. Testkonto gelöscht. Geräteprüfung 12/12.

## Offen
- Kiez-Besuche anderer Fahrgäste (Server, anonym mit Spitzname, Opt-in) inkl. Käufe am Stand.
- OSM-Umgebungsdaten (Kino, Stadion, Hochschule, Zoo, Sehenswürdigkeit, Badestelle) am Heimathalt.
- Dailys, Umhänge/Begleiter, besondere Gebäude je Platz und Kiez-Inventar.
