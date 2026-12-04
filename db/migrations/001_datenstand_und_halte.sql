-- 001: Datenstände und Haltestellenindex (MODELL.md: snapshot, stop). Paket 2.
-- Ereignisse (stop_event) liefert vorerst der Router aus demselben Datenstand (Entscheidung 0005).
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS schema_migration (
  version    text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS snapshot (
  name          text PRIMARY KEY,               -- = Router-Stand, z. B. 20261204-gtfsde
  feed_quelle   text NOT NULL,                  -- z. B. gtfs.de de_full
  feed_lizenz   text NOT NULL,
  feed_hash     text NOT NULL,
  gueltig_von   date NOT NULL,
  gueltig_bis   date NOT NULL,
  router_prefix text NOT NULL DEFAULT 'de_',    -- MOTIS-Datensatz-Tag als ID-Präfix
  status        text NOT NULL CHECK (status IN ('importiert', 'aktiv', 'vorher', 'verworfen')),
  importiert_um timestamptz NOT NULL DEFAULT now(),
  aktiviert_um  timestamptz
);
-- Höchstens ein aktiver Stand.
CREATE UNIQUE INDEX IF NOT EXISTS snapshot_ein_aktiver ON snapshot ((true)) WHERE status = 'aktiv';

CREATE TABLE IF NOT EXISTS stop (
  snapshot      text NOT NULL REFERENCES snapshot(name) ON DELETE CASCADE,
  stop_id       text NOT NULL,                  -- Feed-ID ohne Router-Präfix
  parent_id     text,
  location_type smallint NOT NULL DEFAULT 0,
  name          text NOT NULL,
  steig         text,
  geom          geography(Point, 4326) NOT NULL,
  -- Verkehrsmittel, die laut Fahrplan an diesem Halt (inkl. Kindhalten) verkehren
  modi          text[] NOT NULL DEFAULT '{}',
  PRIMARY KEY (snapshot, stop_id)
);
CREATE INDEX IF NOT EXISTS stop_geom ON stop USING gist (geom);
CREATE INDEX IF NOT EXISTS stop_name_trgm ON stop USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS stop_parent ON stop (snapshot, parent_id);

INSERT INTO schema_migration (version) VALUES ('001') ON CONFLICT DO NOTHING;
