-- 002: Bahnsteige mit Gleisnummer aus OpenStreetMap (railway=platform, ref/local_ref), ODbL.
-- Der Fahrplan (gtfs.de) enthält für die meisten Bahnhöfe keine Gleise (0006).
CREATE TABLE IF NOT EXISTS bahnsteig (
  snapshot text NOT NULL REFERENCES snapshot(name) ON DELETE CASCADE,
  osm_id   text NOT NULL,          -- z. B. w123456
  ref      text NOT NULL,          -- "3", "3;4", "A"
  name     text,
  geom     geography(Point, 4326) NOT NULL,
  PRIMARY KEY (snapshot, osm_id)
);
CREATE INDEX IF NOT EXISTS bahnsteig_geom ON bahnsteig USING gist (geom);
