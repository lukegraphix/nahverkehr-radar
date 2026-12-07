# 0049 – Zugang anfragen (Demo nur mit Einladung), Demo-Link in der README

Datum: 2026-12-07 · Kennung: 0049

## Entscheidung

- Die eigene Instanz darf in der README als **Demo** verlinkt werden. Sie bleibt nur mit Einladung nutzbar.
- Wer keine Einladung hat, kann auf der Startseite **Zugang anfragen**:
  - E-Mail für die Einladung
  - optional Name oder Spitzname
  - Zweck: Ausprobieren, tägliche Wege, selbst betreiben, mitentwickeln, Presse, Sonstiges
  - optional ein Satz mit höchstens 300 Zeichen
  - Einverständnis zur Speicherung
- Die Verwaltung (admin/moderator) entscheidet in Einstellungen → Moderation:
  - **Annehmen:** Einladung für genau diese Adresse, 14 Tage gültig, einmal nutzbar, per E-Mail mit Link und Code.
  - **Ablehnen:** optional mit Grund, der mitgeschickt wird.
- Die Verwaltung erhält bei jeder neuen Anfrage eine Mail mit Zweck und Link zur Moderation (`/?moderation=1`). Der Freitext steht nicht im Betreff.

## Schutz

- **Gleiche Antwort für alle:** Neue Anfrage, schon offene Anfrage und vorhandenes Konto werden gleich beantwortet. Niemand kann so prüfen, ob eine Adresse bekannt ist.
- **Begrenzung:** 3 Anfragen je IP und Stunde, 2 je Adresse und Tag. Danach antwortet der Server zwar gleich, speichert aber nichts.
- **Bots:** Ein verstecktes Honigtopf-Feld fängt Bots ab.
- **Wortfilter:** gilt für Name, Text und Ablehnungsgrund.
- **Rechte:** Liste und Entscheidung nur für admin/moderator (403 sonst). Jede Anfrage lässt sich nur einmal entscheiden.
- **Löschen:** entschiedene Anfragen nach 30 Tagen, offene nach 90 Tagen (Migration `019_zugang_anfrage.sql`).
- Die Datenschutz-Vorlage hat den neuen Abschnitt 6a.

## Öffentliches Repo

- Die Prüfung `scripts/oeffentlich-pruefen.sh` kennt jetzt bewusst freigegebene Zeichenketten (`.privat/erlaubt.txt`, nicht im Repo).
- Freigegeben ist nur die Demo-Zeile der README; alles andere aus der Sperrliste wird weiter geprüft.

## Tests

- Integration 316/316, neu ist der Ablauf Anfrage → gleiche Antwort → Mail an den Admin → Annehmen → Einladung → Anmeldung, dazu Ablehnen mit Grund, Rechte und Filter.
- Ende-zu-Ende im Einladungsmodus (iPhone anfragend, iPad als Admin):
  - Formular ohne Haken gesperrt
  - Anfrage angekommen
  - Liste zeigt Name, Zweck und Text
  - „Annehmen“ verschickt die Einladung
  - Anmeldung mit dem Einladungslink klappt
- Geräte-QA 12/12.
- Danach Testdaten gelöscht und `ACCESS_MODE=invite` mit echtem SMTP wiederhergestellt.
