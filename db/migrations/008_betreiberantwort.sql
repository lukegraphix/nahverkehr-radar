-- Paket 5d: Antwort des Verkehrsunternehmens auf Fahrgastmeldungen (PLAN.md Paket 5 „Betreiberantwort“).
-- Rolle „betreiber“ wird nur per Einladung vergeben (Verwaltung prüft die Identität vorher manuell).
ALTER TABLE konto DROP CONSTRAINT IF EXISTS konto_rolle_check;
ALTER TABLE konto ADD CONSTRAINT konto_rolle_check CHECK (rolle IN ('nutzer', 'moderator', 'admin', 'betreiber'));
ALTER TABLE einladung DROP CONSTRAINT IF EXISTS einladung_rolle_check;
ALTER TABLE einladung ADD CONSTRAINT einladung_rolle_check CHECK (rolle IN ('nutzer', 'moderator', 'admin', 'betreiber'));
ALTER TABLE konto ADD COLUMN IF NOT EXISTS betreiber_name text CHECK (char_length(betreiber_name) <= 80);
ALTER TABLE einladung ADD COLUMN IF NOT EXISTS betreiber_name text CHECK (char_length(betreiber_name) <= 80);

CREATE TABLE IF NOT EXISTS meldung_antwort (
  id          uuid PRIMARY KEY,
  meldung_id  uuid NOT NULL REFERENCES meldung(id) ON DELETE CASCADE,
  konto_id    uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  absender    text NOT NULL CHECK (char_length(absender) <= 80),
  text        text NOT NULL CHECK (char_length(text) BETWEEN 2 AND 280),
  erstellt_um timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS meldung_antwort_meldung ON meldung_antwort (meldung_id);
