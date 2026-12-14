-- 004: optionale Live-Updates auf dem Sperrbildschirm (Opt-in je Erinnerung; zeigen Linie und Halt).
CREATE TABLE IF NOT EXISTS wache_live (
  wache_id     uuid NOT NULL REFERENCES wache(id) ON DELETE CASCADE,
  nr           smallint NOT NULL,
  zeit         timestamptz NOT NULL,
  titel        text NOT NULL,
  text         text NOT NULL,
  status       text NOT NULL DEFAULT 'geplant' CHECK (status IN ('geplant', 'versendet', 'fehlgeschlagen', 'entfallen')),
  versendet_um timestamptz,
  PRIMARY KEY (wache_id, nr)
);
CREATE INDEX IF NOT EXISTS wache_live_faellig ON wache_live (zeit) WHERE status = 'geplant';
