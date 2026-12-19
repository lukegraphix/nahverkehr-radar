# Kiezkollektionen

Kostenlos erspielbare Sets für die eigene Figur und den Kiez. Jede Kollektion hat drei Etappen mit Belohnungen. Mitglieds- oder Zahlungswege gibt es dafür nicht.

## Regeln

- **Start D**: die erste passende Aktion aus Etappe 1 nach der Veröffentlichung. Anzeigen, Anmelden oder Zahlen starten nichts.
- **Etappe 1** ab D, **Etappe 2** frühestens ab D+7, **Etappe 3** frühestens ab D+14. Jede Etappe frühestens am Tag nach der vorigen.
- Insgesamt mindestens 1, 2 und 3 verschiedene aktive Tage. Es gibt keine Serien und keinen Verfall an inaktiven Tagen.
- Jede Etappe hat mehrere Wege. Etappe 1 und 2 brauchen zwei verschiedene Aufgaben aus der Auswahl, das Finale eine. Mit Planung, Verlauf, Abfahrtstafel und Favoriten geht alles auch ohne Standort.
- **Saisonale Kollektionen** starten nur im Startfenster. Danach hat jede Person 45 Tage ab dem eigenen Start. Anschließend pausiert die Kollektion. Fortschritt und erhaltene Teile bleiben.
- Alle Tage sind lokale Kalendertage in `Europe/Berlin`.

Die Definitionen stehen versioniert in `packages/contracts/src/kollektionen.ts` (`KOLLEKTIONEN`, Regelstand `regeln`). Gestartete Serien behalten ihren Regelstand. Eine neue Jahresedition bekommt eine neue ID.

## Datenfluss und Datenschutz

- Die App führt ein **Tagebuch** je Kalendertag mit pseudonymen Schlüsseln, etwa für eine Fahrt, eine Linie, eine Strecke oder eine geöffnete Tafel. Es enthält keine Koordinatenverläufe, keine Suchtexte und keine Uhrzeiten. Strecken und Halte werden mit einem Salz gehasht.
- Bestätigte Fahrten zählen nur mit GPS-bestätigtem Einstieg bzw. verbuchter Ankunft, wie bei den Funken.
- Mit „Mein Radar mit Konto sichern“ wird das Tagebuch im Spielstand des Kontos gesichert und zwischen Geräten vereinigt. Doppelte Ereignisse zählen dabei einmal.
- Gäste spielen lokal. Erfüllte Etappen werden nach der Anmeldung mit ihrem ursprünglichen Tag nachgereicht.

## Vergabe auf dem Server

`POST /api/kollektionen/etappe` prüft Veröffentlichung, Reihenfolge, Abstände, Startfenster und persönliches Saisonfenster (`vergabePruefen`). Etappe und Teile werden in **einer Transaktion** eingetragen:

- Tabelle `kollektion_etappe`: eine Zeile je Konto, Kollektion und Etappe.
- Die Teile landen in `extra_freischaltung` mit der Quelle `kollektion`: ein Eintrag je Konto und Gegenstand. Vorhandene Teile, etwa aus einem Ko-fi-Dankeschön, werden nicht doppelt eingetragen.

Wiederholte oder parallele Anfragen ergeben „schon vergeben“. `GET /api/kollektionen` liefert die vergebenen Etappen.

Die Aufgaben selbst wertet die App aus, wie bei Tages- und Wochenzielen. Der Server erzwingt die Zeitregeln, die Einmaligkeit und die Teileliste.

## Betrieb

- `KOLLEKTIONEN_AKTIV=false` beendet neue Vergaben. Der Laden zeigt dann einen leeren Zustand. Erhaltene Teile bleiben nutzbar.
- Migration `028_kollektionen.sql` ist additiv. Ältere App-Versionen ignorieren die neuen Felder.
- Admins können jedes Teil auch von Hand vergeben (Betriebsansicht → „Extras vergeben“).
