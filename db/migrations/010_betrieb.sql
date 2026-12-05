-- 010: Betriebszustand für geplante Arbeiten (z. B. automatisches Fahrplan-Update, 0019).
-- Ein Eintrag 'wartung' mit Grund und voraussichtlichem Ende; die API meldet dann „wartung“ statt „ausgefallen“.
CREATE TABLE IF NOT EXISTS betrieb (
  schluessel text PRIMARY KEY,
  wert       jsonb NOT NULL,
  um         timestamptz NOT NULL DEFAULT now()
);
