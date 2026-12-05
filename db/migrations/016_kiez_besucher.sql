-- 0028: Wer zu Besuch war (für die Szene im eigenen Kiez): Spitzname und Figur nur, wenn der Besucher sie mitschickt
-- (er hat einen Spitznamen gesetzt; Hinweis im Besuchsdialog). Sonst erscheint ein namenloser Fahrgast.
ALTER TABLE kiez_verkauf ADD COLUMN IF NOT EXISTS besucher_name text;
ALTER TABLE kiez_verkauf ADD COLUMN IF NOT EXISTS besucher_figur jsonb;
