# 0040 – Echter Fußweg zum Einstieg, nur eine Gehlinie, besserer Einstieg, weniger laufen

Datum: 2026-12-06 · Kennung: 0040

## Rückmeldung (iPhone, Test- und Live-Modus)

1. Zwei Gehlinien: die geplante gepunktete und die neue Luftlinie aus 0039.
2. Der Weg zur Station war nur Luftlinie statt echter Weg zum Gleis/Steig.
3. Von Breisgaustr. 25 zum Allee-Center erschien kein Laufweg.
4. Es fehlte ein Vorschlag für eine nähere Station, wenn der Weg zur geplanten länger ist.

## Maßnahmen

- **Neuer Endpunkt `POST /api/gehweg`**
  - liefert einen reinen Fußweg aus MOTIS (`directModes=WALK`, `transitModes=WALK`) mit Verlauf bis zur Steig-Koordinate des Einstiegs
  - liefert optional Gehzeiten zu bis zu 8 Alternativ-Halten (one-to-many)
  - Grenzen: höchstens 3,5 km, 40 Anfragen pro Minute und IP, `no-store`
  - Messung: etwa 0,4 s je Fußweg
- **Nur eine Linie**
  - Liegt die Position höchstens 35 m neben dem geplanten Fußweg, bleibt dieser die einzige Linie.
  - Weicht man ab (oder steht laut Plan „in der Bahn“, ist aber weit weg), zeigt die Karte den echten Weg ab der Position und blendet den ersetzten geplanten Fußweg aus.
  - Die Luftlinie gibt es nicht mehr.
  - Neu geholt wird nach 30 m Bewegung oder 90 s.
- **Besserer Einstieg in derselben Fahrt**
  - Halte der Fahrt tragen jetzt `haltId` und `abfahrt` (Vertrag: optionale Felder, ältere Reisen bleiben gültig).
  - Ist ein späterer Halt mit mindestens 1 min Puffer erreichbar und der Weg mindestens 2 min kürzer (oder der geplante Einstieg nicht mehr zu schaffen), erscheint oben in der Begleitung: „🚏 Kürzer zu Fuß: in … zusteigen – x min statt y min · fährt dort um … ab“.
  - „Dort einsteigen“ plant über `/api/reisen/mit-fahrt` und `/api/gehweg` neu: Fußweg und Fahrt werden ersetzt, die Reise behält ihre ID (Meine Fahrten, Begleitung). Danach wird nichts doppelt vorgeschlagen.
- **Planung**
  - Jede Verbindung zeigt „🚶 x min bis <Einstieg>“.
  - Gibt es eine Verbindung mit mindestens 4 min kürzerem Weg zur Haltestelle, die höchstens 10 min später ankommt, trägt sie den Hinweis „Weniger laufen: … statt … min, x min später da“.
  - Beispiel Breisgaustr. 25 → Hbf: S1 ab Allee-Center mit 6 min, statt Tram 15 ab Am Kirschberg mit 14 min.

## Tests

- Integrationstests 303/303, neu: `/api/gehweg` (Verlauf, Vergleich, 3,5-km-Grenze, höchstens 8 Alternativen, Router-Ausfall 503).
- Ende-zu-Ende, iPhone 15 im dunklen Design, live:
  - Start Breisgaustr. 25: auf dem geplanten Weg keine zweite Linie.
  - 450 m abseits: echter Weg mit 178–311 Punkten, geplanter Fußweg ausgeblendet.
  - Bei Lindenau: Vorschlag „in Leipzig-Lindenau zusteigen, 2 min statt 45 min“, nach „Dort einsteigen“ Reise „2 min → S1 ab Lindenau → 3 min → Hbf“, kein doppelter Vorschlag.
- Lebenszyklus-Abläufe 0037/0038 erneut grün, Geräte-QA 12/12.
- Danach `ACCESS_MODE=invite` wiederhergestellt, Testkonten gelöscht.

## Offen

- Bei einem Einstiegswechsel wird eine bereits aktive Losgeh-Erinnerung (Push) noch nicht automatisch auf den neuen Halt umgestellt. Man muss sie neu aktivieren.
- Gerätetest unterwegs mit echtem GPS.
