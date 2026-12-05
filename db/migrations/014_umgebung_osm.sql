-- 0027: Umgebungsmerkmale aus OpenStreetMap (ODbL) für Kiez-Produkte: Kino, Stadion, Hochschule, Theater, Markt,
-- Badestelle, Zoo, Freizeitpark, Sehenswürdigkeit (nur mit Wikipedia/Wikidata). Ein neuer Auszug ersetzt die Tabelle.
CREATE TABLE IF NOT EXISTS umgebung (
  osm_id  text PRIMARY KEY,
  art     text NOT NULL,
  name    text,
  geom    geography(Point, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS umgebung_geom ON umgebung USING gist (geom);
