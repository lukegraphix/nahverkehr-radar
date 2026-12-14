-- 005: Konten (Magic Link, Einladungen), Sitzungen, Fahrgastmeldungen, Stimmen, Moderation (Datenmodell: docs/architektur.md).
CREATE TABLE IF NOT EXISTS konto (
  id           uuid PRIMARY KEY,
  email        text NOT NULL UNIQUE,              -- kleingeschrieben
  rolle        text NOT NULL DEFAULT 'nutzer' CHECK (rolle IN ('nutzer', 'moderator', 'admin')),
  erstellt_um  timestamptz NOT NULL DEFAULT now(),
  zuletzt_um   timestamptz
);

CREATE TABLE IF NOT EXISTS einladung (
  code_hash      text PRIMARY KEY,
  email          text,                             -- optional an eine Adresse gebunden
  rolle          text NOT NULL DEFAULT 'nutzer' CHECK (rolle IN ('nutzer', 'moderator', 'admin')),
  erstellt_von   uuid REFERENCES konto(id) ON DELETE SET NULL,
  max_nutzungen  int NOT NULL DEFAULT 1,
  nutzungen      int NOT NULL DEFAULT 0,
  ablauf         timestamptz NOT NULL,
  erstellt_um    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS login_token (
  token_hash   text PRIMARY KEY,
  email        text NOT NULL,
  einladung    text REFERENCES einladung(code_hash) ON DELETE SET NULL,
  ablauf       timestamptz NOT NULL,                -- 15 min (docs/architektur.md)
  verbraucht_um timestamptz,
  erstellt_um  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_token_ablauf ON login_token (ablauf);

CREATE TABLE IF NOT EXISTS sitzung (
  id_hash      text PRIMARY KEY,
  konto_id     uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  ablauf       timestamptz NOT NULL,
  erstellt_um  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sitzung_konto ON sitzung (konto_id);

CREATE TABLE IF NOT EXISTS meldung (
  id             uuid PRIMARY KEY,
  konto_id       uuid REFERENCES konto(id) ON DELETE CASCADE,   -- nie öffentlich ausgegeben
  idempotenz     text NOT NULL,
  fahrt_id       text NOT NULL,
  halt_id        text NOT NULL,
  halt_name      text NOT NULL,
  linie          text NOT NULL,
  richtung       text,
  kategorie      text NOT NULL CHECK (kategorie IN ('wartezeit', 'abweichung', 'ausfall_anzeige', 'halt_entfaellt', 'umleitung', 'ueberfuellung')),
  minuten        smallint CHECK (minuten BETWEEN -30 AND 180),
  grund          text CHECK (char_length(grund) <= 140),
  beobachtet_um  timestamptz NOT NULL,
  ablauf         timestamptz NOT NULL,
  status         text NOT NULL DEFAULT 'aktiv' CHECK (status IN ('aktiv', 'ausgeblendet')),
  erstellt_um    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (konto_id, idempotenz)
);
CREATE INDEX IF NOT EXISTS meldung_fahrt ON meldung (fahrt_id, halt_id) WHERE status = 'aktiv';
CREATE INDEX IF NOT EXISTS meldung_halt ON meldung (halt_id) WHERE status = 'aktiv';

CREATE TABLE IF NOT EXISTS meldung_stimme (
  meldung_id   uuid NOT NULL REFERENCES meldung(id) ON DELETE CASCADE,
  konto_id     uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  wert         smallint NOT NULL CHECK (wert IN (-1, 1)),
  erstellt_um  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (meldung_id, konto_id)                -- eine Stimme pro Konto und Meldung
);

CREATE TABLE IF NOT EXISTS moderation (
  id           bigserial PRIMARY KEY,
  meldung_id   uuid REFERENCES meldung(id) ON DELETE SET NULL,
  moderator_id uuid REFERENCES konto(id) ON DELETE SET NULL,
  aktion       text NOT NULL CHECK (aktion IN ('ausblenden', 'einblenden')),
  grund        text CHECK (char_length(grund) <= 200),
  erstellt_um  timestamptz NOT NULL DEFAULT now()
);
