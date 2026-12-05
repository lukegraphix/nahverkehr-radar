-- 0026: Kiez-Besuche (Opt-in). Öffentlich nur: Spitzname, Figur, Kiez-Teile, Sortiment und die Haltestelle des Kiez.
-- Keine E-Mail, keine Konto-ID nach außen (oeffentlich_id). Kontolöschung entfernt den Kiez (CASCADE).
CREATE TABLE IF NOT EXISTS kiez_oeffentlich (
  konto_id       uuid PRIMARY KEY REFERENCES konto(id) ON DELETE CASCADE,
  oeffentlich_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  halt_name      text NOT NULL,
  lat            double precision NOT NULL,
  lon            double precision NOT NULL,
  spitzname      text NOT NULL,
  figur          jsonb NOT NULL,
  teile          jsonb NOT NULL,
  sortiment      jsonb NOT NULL,
  gesperrt       boolean NOT NULL DEFAULT false,
  aktualisiert   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS kiez_oeffentlich_ort ON kiez_oeffentlich (lat, lon);

-- Verkäufe am Stand: der Server führt das Kassenbuch der Verkäufer (Einnahmen gedeckelt).
CREATE TABLE IF NOT EXISTS kiez_verkauf (
  id          bigserial PRIMARY KEY,
  verkaeufer  uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  kaeufer     uuid REFERENCES konto(id) ON DELETE SET NULL,
  produkt     text NOT NULL,
  preis       integer NOT NULL,
  handel      boolean NOT NULL DEFAULT false,
  um          timestamptz NOT NULL DEFAULT now(),
  abgeholt    boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS kiez_verkauf_offen ON kiez_verkauf (verkaeufer) WHERE NOT abgeholt;
CREATE INDEX IF NOT EXISTS kiez_verkauf_kaeufer ON kiez_verkauf (kaeufer, um);
