-- Freunde schenken einander Laden-Teile (Figur, Kiez, Funkturm). Der Schenker zahlt mit eigenen Funken.
-- Gleiche Tabelle wie Funken-Geschenke: anzahl = Warenwert. Beim Einlösen wählt die App „Teil“ oder – wenn schon
-- vorhanden – „als Funken“; nur Letzteres erhöht den erlaubten Funkenzuwachs der Konto-Sicherung.
ALTER TABLE funken_geschenk ADD COLUMN IF NOT EXISTS teil text CHECK (char_length(teil) <= 60);
ALTER TABLE funken_geschenk ADD COLUMN IF NOT EXISTS als_funken boolean;
CREATE INDEX IF NOT EXISTS funken_geschenk_von_teil ON funken_geschenk (von, erstellt_um) WHERE teil IS NOT NULL;
