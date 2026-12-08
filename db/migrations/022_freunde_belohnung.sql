-- 0061: Gemeinsam fahren mit Freunden (Belohnung) und Funken-Geschenke der Verwaltung.
-- Gemeinsame Fahrten: nur Fahrt-ID und Tag, keine Orte; nach 2 Tagen gelöscht.
CREATE TABLE IF NOT EXISTS gemeinsam_fahrt (
  konto_id uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  fahrt_id text NOT NULL,
  um       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (konto_id, fahrt_id)
);
CREATE INDEX IF NOT EXISTS gemeinsam_fahrt_fahrt ON gemeinsam_fahrt (fahrt_id);
-- Geschenke: einmal einlösbar; eingelöste zählen bei der Plausibilität der Konto-Sicherung mit.
CREATE TABLE IF NOT EXISTS funken_geschenk (
  id          uuid PRIMARY KEY,
  an          uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  von         uuid REFERENCES konto(id) ON DELETE SET NULL,
  anzahl      int NOT NULL CHECK (anzahl BETWEEN 1 AND 1000),
  grund       text CHECK (char_length(grund) <= 120),
  erstellt_um timestamptz NOT NULL DEFAULT now(),
  eingeloest_um timestamptz
);
CREATE INDEX IF NOT EXISTS funken_geschenk_an ON funken_geschenk (an) WHERE eingeloest_um IS NULL;
-- Seit wann zwei Freunde Partner sind (für die Auszeichnung nach 30 Tagen); bestehende Partner ab heute.
ALTER TABLE freundschaft ADD COLUMN IF NOT EXISTS partner_seit timestamptz;
UPDATE freundschaft SET partner_seit = now() WHERE beziehung = 'partner' AND partner_seit IS NULL;
