-- 0050: Fehler melden (Einstellungen → Hilfe). IP nur als gesalzener Hash. Sperren für Konten und IP-Hashes.
CREATE TABLE IF NOT EXISTS fehlerbericht (
  id        uuid PRIMARY KEY,
  konto_id  uuid REFERENCES konto(id) ON DELETE SET NULL,
  ip_hash   text NOT NULL,
  text      text NOT NULL CHECK (char_length(text) BETWEEN 10 AND 2000),
  kontext   jsonb,
  erstellt_um timestamptz NOT NULL DEFAULT now(),
  status    text NOT NULL DEFAULT 'offen' CHECK (status IN ('offen', 'erledigt'))
);
CREATE INDEX IF NOT EXISTS fehlerbericht_zeit ON fehlerbericht (erstellt_um);
CREATE TABLE IF NOT EXISTS sperre (
  art     text NOT NULL CHECK (art IN ('konto', 'ip')),
  wert    text NOT NULL,
  bis     timestamptz NOT NULL,
  grund   text,
  um      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (art, wert)
);
-- Serverseitiges Geheimnis (für signierte Sperr-Links und IP-Hashes), einmal zufällig erzeugt
CREATE TABLE IF NOT EXISTS app_geheimnis (name text PRIMARY KEY, wert text NOT NULL);
