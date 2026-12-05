-- G2 (0023): Spielstand (Funken, Stempel, Kiez) und Figur optional mit dem Konto sichern.
-- Ein Dokument je Konto; das Gerät führt zusammen und lädt das Ergebnis hoch. Heimathalte werden nicht gespeichert.
-- Kontolöschung entfernt alles (CASCADE); Ausschalten der Sicherung löscht die Zeile.
CREATE TABLE IF NOT EXISTS konto_spiel (
  konto_id   uuid PRIMARY KEY REFERENCES konto(id) ON DELETE CASCADE,
  daten      jsonb NOT NULL,
  geaendert  bigint NOT NULL,
  aktualisiert timestamptz NOT NULL DEFAULT now()
);
