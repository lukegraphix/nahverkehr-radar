# 0026 – Kiez-Besuche, Rucksack und Handel (Markthalle)

- **Datum:** 05.12.2026
- **Auslöser:** Rückmeldung: Andere Fahrgäste, die an der Station waren oder vorbeigefahren sind, besuchen deinen Kiez und kaufen etwas (anonym, mit Spitzname). Frage: Kann man Gekauftes aus anderen Kiezen im eigenen Stand weiterverkaufen?

## Entscheidungen
- **Markthalle** = Stand-Stufe 3 (Stand → Theke → Markthalle).
- **Opt-in „Kiez für Besuche öffnen“** (Mein Kiez → Besuche): erst dann gehen Heimathalt (Haltestellenname + Koordinate, auf ~10 m gerundet), Spitzname, Figur, Kiez-Teile und Sortiment an den Server (`kiez_oeffentlich`). Nach außen nur eine zufällige `oeffentlich_id` – nie E-Mail oder Konto-ID. Schließen löscht den Eintrag; Kontolöschung ebenso (CASCADE). Änderungen werden gebündelt nachgereicht. Heimathalte bleiben sonst weiterhin nur auf dem Gerät.
- **Finden:** In einer Begleitung fragt die App einmal die Halte der Reise ab (nur Koordinaten der Halte, angemeldet). Kieze im Umkreis von ~400 m (große Stationen: Bahnhof ≠ Tram-Halt; mit 150 m wurde der Kiez am Leipzig Hbf vom Tram-Halt nicht gefunden). Beim Vorbeifahren (≤ 400 m, GPS) erscheint „Kiez von … – Besuchen“; danach 24 h unter „Unterwegs vorbeigefahren“ besuchbar.
- **Kaufen:** Server führt das Kassenbuch (`kiez_verkauf`) – Grenzen: Käufer 10 Käufe/24 h, 2 je Kiez/24 h; Verkäufer höchstens 40 ✦ Einnahmen/24 h („für heute ausverkauft“); Preise 1–10 ✦, höchstens 5 Produkte. Eigener Kiez nicht kaufbar. Der Käufer zahlt aus seinem Kontostand (neues Feld `ausgaben`), die Ware landet im **Rucksack** (14 Tage haltbar).
- **Einnahmen abholen:** einmalig und atomar (`UPDATE … RETURNING`), werden zu Funken; verkaufte Handelsware verlässt den Rucksack.
- **Handel:** Ab Markthalle bis zu 2 Waren aus dem Rucksack im eigenen Stand anbieten – nur, wenn sie ≥ 50 km vom eigenen Heimathalt gekauft wurden (echter Import), Preis × 1,5 (höchstens 10 ✦).
- **Moderation:** Spitzname wird wie Meldungstexte geprüft (keine E-Mails, Links, Telefonnummern, Kennzeichen, @Namen) und ist auf 2–20 Zeichen begrenzt; Feld `gesperrt` für Moderation vorbereitet (Oberfläche folgt).

## Messwerte
- Tests 273/273 (Integration: Prüfung Spitzname/Sortiment, Finden nur in der Nähe und nicht den eigenen, keine Konto-Daten in der Antwort, Kauf-Grenzen, Abholen nur einmal, Schließen).
- Browser mit zwei Testkonten: A öffnet Kiez am Leipzig Hbf (Stand + Theke: Lebkuchen & Kinderpunsch, Leipziger Lerchen); B startet Begleitung ab Hbf → Hinweis „Kiez von Tram-Fan 11“ → Besuch → Kauf 3 ✦ → Rucksack; A holt ab: 120 → 123 ✦. Testkonten gelöscht, keine Kieze übrig. Geräteprüfung 12/12.

## Offen
- OSM-Umgebungsdaten (Kino, Stadion …) für Stufe 3.
- Moderationsansicht für Spitznamen/Kieze, Dailys, Umhänge/Begleiter, Spezialgebäude je Platz.
