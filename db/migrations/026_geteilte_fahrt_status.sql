-- Geteilte Fahrten – wer begleitet gerade (bis Fahrtende oder Stopp), auch ausgehende Einladungen sichtbar.
ALTER TABLE fahrt_geteilt ADD COLUMN IF NOT EXISTS von_aktiv_bis timestamptz;
ALTER TABLE fahrt_geteilt ADD COLUMN IF NOT EXISTS an_aktiv_bis timestamptz;
CREATE INDEX IF NOT EXISTS fahrt_geteilt_von ON fahrt_geteilt (von, ende);
