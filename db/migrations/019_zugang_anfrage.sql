-- 0049: Zugang anfragen (Demo nur mit Einladung). Wer keine Einladung hat, schickt E-Mail, Zweck und optional einen Satz;
-- die Verwaltung nimmt an (Einladung per Mail) oder lehnt mit Grund ab. Entschiedene Anfragen werden nach 30 Tagen gelöscht,
-- offene nach 90 Tagen.
CREATE TABLE IF NOT EXISTS zugang_anfrage (
  id          uuid PRIMARY KEY,
  email       text NOT NULL CHECK (char_length(email) <= 254),
  name        text CHECK (char_length(name) <= 40),
  zweck       text NOT NULL CHECK (zweck IN ('ausprobieren', 'pendeln', 'selbst_hosten', 'entwicklung', 'presse', 'sonstiges')),
  text        text CHECK (char_length(text) <= 300),
  erstellt_um timestamptz NOT NULL DEFAULT now(),
  status      text NOT NULL DEFAULT 'offen' CHECK (status IN ('offen', 'angenommen', 'abgelehnt')),
  entschieden_um  timestamptz,
  entschieden_von uuid REFERENCES konto(id) ON DELETE SET NULL,
  grund       text CHECK (char_length(grund) <= 300)
);
CREATE UNIQUE INDEX IF NOT EXISTS zugang_anfrage_offen ON zugang_anfrage (lower(email)) WHERE status = 'offen';
