-- Mitteilungen für Einladungen zu gemeinsamen Fahrten (eigene Einwilligung je Gerät).
-- Push-Ziel und Schlüssel sind geschützt: keine API gibt sie zurück; Abmelden oder Kontolöschung entfernt sie.
CREATE TABLE IF NOT EXISTS konto_push (
  endpoint  text PRIMARY KEY,
  konto_id  uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  p256dh    text NOT NULL,
  auth      text NOT NULL,
  erstellt  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS konto_push_konto ON konto_push (konto_id);
-- Versandstatus der Einladung: NULL = keine Mitteilung vorgesehen, 'offen' = zu senden, sonst Ergebnis
ALTER TABLE fahrt_geteilt ADD COLUMN IF NOT EXISTS push_status text;
CREATE INDEX IF NOT EXISTS fahrt_geteilt_push ON fahrt_geteilt (erstellt) WHERE push_status = 'offen';
