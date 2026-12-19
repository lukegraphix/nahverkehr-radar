-- Benachrichtigung per E-Mail bei erreichten Kollektionsetappen: nur auf Wunsch (Standard aus).
ALTER TABLE konto ADD COLUMN IF NOT EXISTS mail_kollektion boolean NOT NULL DEFAULT false;

-- Spitzname: eindeutig (ohne Groß-/Kleinschreibung), drei Änderungen frei, danach höchstens eine je 30 Tage.
ALTER TABLE konto_profil ADD COLUMN IF NOT EXISTS spitzname_aenderungen integer NOT NULL DEFAULT 0;
ALTER TABLE konto_profil ADD COLUMN IF NOT EXISTS spitzname_seit timestamptz;
-- Eindeutigkeit in der Datenbank nur, wenn keine Altlasten doppelt sind (sonst prüft die API allein; keine Daten werden geändert)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM konto_profil GROUP BY lower(spitzname) HAVING count(*) > 1) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS konto_profil_spitzname_eindeutig ON konto_profil (lower(spitzname));
  ELSE
    CREATE INDEX IF NOT EXISTS konto_profil_spitzname_suche ON konto_profil (lower(spitzname));
  END IF;
END $$;
