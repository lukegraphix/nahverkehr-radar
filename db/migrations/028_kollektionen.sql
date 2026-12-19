-- Kiezkollektionen: je Konto, Kollektion und Etappe genau eine Vergabe (additiv, rückwärtsverträglich).
-- Der Fortschritt selbst liegt im Spielstand der App; hier nur Start, Vergabetag und Zeitpunkt.
CREATE TABLE IF NOT EXISTS kollektion_etappe (
  konto_id   uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  kollektion text NOT NULL CHECK (char_length(kollektion) <= 40),
  etappe     smallint NOT NULL CHECK (etappe BETWEEN 0 AND 2),
  start      date NOT NULL,
  tag        date NOT NULL,
  regeln     smallint NOT NULL DEFAULT 1,
  um         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (konto_id, kollektion, etappe)
);
-- Freischaltungen aus Kollektionen landen bei den Extras (ein Gegenstand je Konto, egal aus welcher Quelle).
ALTER TABLE extra_freischaltung DROP CONSTRAINT IF EXISTS extra_freischaltung_quelle_check;
ALTER TABLE extra_freischaltung ADD CONSTRAINT extra_freischaltung_quelle_check CHECK (quelle IN ('kofi', 'verwaltung', 'kollektion'));
-- Benachrichtigung per E-Mail bei erreichten Kollektionsetappen: nur auf Wunsch (Standard aus).
ALTER TABLE konto ADD COLUMN IF NOT EXISTS mail_kollektion boolean NOT NULL DEFAULT false;
