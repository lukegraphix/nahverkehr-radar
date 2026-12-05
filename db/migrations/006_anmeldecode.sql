-- Paket 5b: 6-stelliger Anmeldecode zusätzlich zum Link (iOS: Home-Bildschirm-App hat eigenen Speicher, Links öffnen Safari)
ALTER TABLE login_token ADD COLUMN IF NOT EXISTS code_hash text;
ALTER TABLE login_token ADD COLUMN IF NOT EXISTS versuche int NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS login_token_email ON login_token (email) WHERE verbraucht_um IS NULL;
