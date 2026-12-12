-- 0066: Extras (Ko-fi-Willkommenspakete und Vergabe durch die Verwaltung). Reine Optik, nie Funken.
-- Ko-fi-Eingänge: nur bis zur Zuordnung zu einem Konto (danach gelöscht), unzugeordnete höchstens 1 Jahr.
CREATE TABLE IF NOT EXISTS kofi_eingang (
  nachricht_id text PRIMARY KEY,
  email        text NOT NULL,
  stufe        text NOT NULL,
  um           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS kofi_eingang_email ON kofi_eingang (email);
CREATE TABLE IF NOT EXISTS extra_freischaltung (
  konto_id   uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  gegenstand text NOT NULL CHECK (char_length(gegenstand) <= 60),
  quelle     text NOT NULL CHECK (quelle IN ('kofi', 'verwaltung')),
  um         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (konto_id, gegenstand)
);
