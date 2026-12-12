# Figurenprofile und private Outfits

Stand 10. Dezember 2026. Grundlage ist der öffentliche Quellstand `bc06fef`.

Viele Frisuren nutzten im Profil dieselbe Kurzhaarform. Mit Kopfbedeckung fiel die Form oft ganz weg. Der Profil-Zeichenpfad liegt jetzt in derselben bewegten SVG-Gruppe wie Kopf, Hut und Gesicht. Kurze Ansätze, Geometrie im Nacken und lange Partien haben eigene Formen. Geschlossene Mützen komprimieren die Haare unter dem Rand. Offene Kopfbedeckungen lassen die Frisur sichtbar. Beim Kopftuch bleiben Haare und Ohrringe darunter. Alle 22 Inventarhüte besitzen eigene Seitenzeichnungen. Schirme folgen der Blickrichtung, übereinanderliegende Ohren erhalten Tiefe und frontal platzierte Gesichter und Abzeichen sind in der Seitenprojektion verkürzt. Die vorhandenen Inventar-IDs, Preise und Freischaltbedingungen bleiben mit dem Katalog verbunden.

Im Editor dreht ein Knopf die Figur in vier diskreten Ansichten. Die Laufprobe nutzt den vorhandenen Laufzustand und das Profil ergänzt für Zöpfe eine Bewegung am Haaransatz. Bei reduzierter Bewegung steht weiterhin die Drehfunktion zur Verfügung. Sechs freie Frisuren und zusätzliche Farben erweitern die Auswahl. Bestehende Palettenindizes behalten ihre Bedeutung.

Ein Outfit ist eine benannte Kopie der editierbaren Erscheinung. Der Spitzname, Funken, Käufe und Standort gehören nicht dazu. Die API bindet Listen und Schreiboperationen an das angemeldete Konto. PostgreSQL löscht die Einträge bei Kontolöschung. Bis zu 30 Outfits je Konto bleiben unabhängig vom Spielstand-Opt-in gespeichert. Beim Tragen gilt das bestehende Inventar. Exklusive Stücke auf einem zweiten Gerät stehen zur Verfügung, sobald dort auch das Inventar verfügbar ist. Der Admin-Testmodus blendet die Kontofunktion aus.

Die Browserabnahme unter `tests/figur/` nutzt den gebauten Web-Einstieg, die echten Konto- und Outfit-Routen sowie PostgreSQL. Die Render-Matrix verwendet Vite, um die SVG-Funktion und das Stylesheet direkt zu laden. Karten-/Verkehrsdaten und Mail sind lokal gehalten.

Nachtrag zur Vorderansicht des Cowboyhuts. Eine gefüllte Krempenoberseite schließt die Lücke unter der Hutkrone. Die eigenständigen Seitenprofile und die bestehende Rückenzeichnung behalten ihre bisherigen Formen. Der Browser prüft den Ausschnitt bei allen Frisuren und Hauttönen.

Der Schal liegt in jeder Ansicht auf Halshöhe über der Schulter. Im Profil zeigt jedes Cape eine Schulter-/Brustpartie und eine Außenseite, die am Rucksack vorbeifällt. Die Antennenspitze ist mit einer Fassung im sichtbaren Rucksack bzw. vorn am Träger verbunden. Die Schnur des Herzballons beginnt in der Hand. Arm und Anker bewegen sich gemeinsam, eine Gegenrotation hält das Herz aufrecht. Die Profilzeichnung des Herzens ist schmaler als vorne und hat eine Seitenfalte.
