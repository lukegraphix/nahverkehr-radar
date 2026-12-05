-- 0027: Kieze melden (Spitzname/Inhalt unpassend) und moderieren. Eine Meldung je Person und Kiez.
CREATE TABLE IF NOT EXISTS kiez_meldung (
  kiez_konto uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  melder     uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  um         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kiez_konto, melder)
);
-- Ab 3 Meldungen automatisch ausgeblendet, bis die Moderation entscheidet.
ALTER TABLE kiez_oeffentlich ADD COLUMN IF NOT EXISTS gesperrt_grund text;
