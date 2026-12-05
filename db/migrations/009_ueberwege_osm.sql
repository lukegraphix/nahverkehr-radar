-- 009: Fußgänger-Überwege aus OpenStreetMap (highway=crossing, railway=crossing als Knoten), ODbL.
-- Unabhängig vom Fahrplanstand; ein neuer OSM-Auszug ersetzt die Tabelle vollständig (0017).
CREATE TABLE IF NOT EXISTS ueberweg (
  osm_id  bigint PRIMARY KEY,
  art     text NOT NULL CHECK (art IN ('ampel', 'zebra', 'markiert', 'ungeregelt', 'bahn')),
  ton     boolean NOT NULL DEFAULT false,   -- Ampel mit Tonsignal (traffic_signals:sound=yes)
  geom    geography(Point, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS ueberweg_geom ON ueberweg USING gist (geom);
