-- Paket 5c: „Meine Fahrten“ optional mit dem Konto sichern (Opt-in in den Einstellungen).
-- Aufbewahrung: bis 24 h nach Fahrtende; Kontolöschung entfernt alles (CASCADE).
-- geloescht = Grabstein, damit ein auf einem Gerät gelöschter Eintrag nicht von einem anderen zurückkommt.
CREATE TABLE IF NOT EXISTS konto_fahrt (
  konto_id   uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  id         text NOT NULL,
  daten      jsonb,
  ende       timestamptz NOT NULL,
  geaendert  bigint NOT NULL,          -- Zeitstempel des Geräts (ms), neuere Änderung gewinnt
  geloescht  boolean NOT NULL DEFAULT false,
  PRIMARY KEY (konto_id, id)
);
CREATE INDEX IF NOT EXISTS konto_fahrt_ende ON konto_fahrt (ende);
