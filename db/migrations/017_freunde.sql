-- 0039: Freunde, Beziehungsstatus, Standort teilen (beidseitig), gemeinsam fahren.
-- Grundsätze: Freundschaft nur per Einmal-Code (keine Suche), Partner nur beidseitig bestätigt,
-- Standort nur sichtbar, wenn BEIDE teilen; gespeichert wird nur die letzte Position (keine Historie, 15 min).

-- Öffentliches Profil für Freunde: Spitzname und Figur (keine E-Mail)
CREATE TABLE IF NOT EXISTS konto_profil (
  konto_id  uuid PRIMARY KEY REFERENCES konto(id) ON DELETE CASCADE,
  spitzname text NOT NULL CHECK (char_length(spitzname) BETWEEN 2 AND 24),
  figur     jsonb,
  geaendert timestamptz NOT NULL DEFAULT now()
);

-- Einmal-Code zum Hinzufügen (gehasht, 24 h)
CREATE TABLE IF NOT EXISTS freund_code (
  code_hash text PRIMARY KEY,
  konto_id  uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  ablauf    timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS freund_code_konto ON freund_code (konto_id);

-- Freundschaft als ein Paar (a < b). Standort-Freigabe je Seite mit Ende (NULL = aus).
CREATE TABLE IF NOT EXISTS freundschaft (
  a           uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  b           uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  seit        timestamptz NOT NULL DEFAULT now(),
  beziehung   text NOT NULL DEFAULT 'freunde' CHECK (beziehung IN ('freunde', 'partner')),
  partner_anfrage uuid,                 -- wer Partner vorgeschlagen hat (wartet auf die andere Seite)
  standort_a_bis timestamptz,           -- a teilt bis … (9999-01-01 = bis auf Widerruf)
  standort_b_bis timestamptz,
  PRIMARY KEY (a, b),
  CHECK (a < b)
);
CREATE INDEX IF NOT EXISTS freundschaft_b ON freundschaft (b);

-- Nur die letzte Position, nur solange mindestens eine beidseitige Freigabe besteht; nach 15 min gelöscht
CREATE TABLE IF NOT EXISTS standort_live (
  konto_id    uuid PRIMARY KEY REFERENCES konto(id) ON DELETE CASCADE,
  lat         double precision NOT NULL,
  lon         double precision NOT NULL,
  genauigkeit real NOT NULL,
  um          timestamptz NOT NULL DEFAULT now()
);

-- Gemeinsam fahren: eine Verbindung an Freunde schicken (bis 1 h nach Ende sichtbar)
CREATE TABLE IF NOT EXISTS fahrt_geteilt (
  id      uuid PRIMARY KEY,
  von     uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  an      uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  reise   jsonb NOT NULL,
  ende    timestamptz NOT NULL,
  erstellt timestamptz NOT NULL DEFAULT now(),
  angenommen boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS fahrt_geteilt_an ON fahrt_geteilt (an, ende);
