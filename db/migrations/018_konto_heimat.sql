-- 0041: Heimatorte grob auf dem Server (auf ~5 km gerundet) – für die Änderungsregel (1× im Monat) und
-- die Entfernungsregel (Anfragen > 100 km von allen Heimatorten). Keine Haltestellen-Namen, keine genaue Lage.
CREATE TABLE IF NOT EXISTS konto_heimat (
  konto_id  uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  platz     text NOT NULL CHECK (platz IN ('fest1', 'fest2', 'temp')),
  lat       double precision,          -- NULL = entfernt (der Platz gilt als benutzt)
  lon       double precision,
  bis       date,                      -- nur „unterwegs“
  gesetzt_um timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (konto_id, platz)
);
CREATE TABLE IF NOT EXISTS konto_heimat_aenderung (
  konto_id uuid PRIMARY KEY REFERENCES konto(id) ON DELETE CASCADE,
  letzte   timestamptz NOT NULL
);
