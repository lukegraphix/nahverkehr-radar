-- 0051: Betrieb aus der App steuern und beobachten.
-- Zugangsschalter (überschreiben ACCESS_MODE), tägliche Nutzungszahlen ohne IPs, Leistungsmessungen (30 Tage), Alarme.
CREATE TABLE IF NOT EXISTS betrieb_einstellung (
  name   text PRIMARY KEY,
  wert   jsonb NOT NULL,
  geaendert_um timestamptz NOT NULL DEFAULT now(),
  geaendert_von uuid REFERENCES konto(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS nutzung_tag (
  tag        date PRIMARY KEY,
  besucher   int NOT NULL DEFAULT 0,   -- verschiedene Geräte/IPs (nur gezählt, nie gespeichert)
  angemeldet int NOT NULL DEFAULT 0,   -- verschiedene angemeldete Konten
  anfragen   int NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS leistung_messung (
  um    timestamptz PRIMARY KEY,
  werte jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS leistung_alarm (
  art   text PRIMARY KEY,
  um    timestamptz NOT NULL
);
