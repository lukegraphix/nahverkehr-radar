-- 011: positive Rückmeldung „läuft pünktlich“ (Gamification „Alles gut?“, 0022)
ALTER TABLE meldung DROP CONSTRAINT IF EXISTS meldung_kategorie_check;
ALTER TABLE meldung ADD CONSTRAINT meldung_kategorie_check
  CHECK (kategorie IN ('wartezeit', 'abweichung', 'ausfall_anzeige', 'halt_entfaellt', 'umleitung', 'ueberfuellung', 'puenktlich'));
