-- Benannte Figurenvorlagen bleiben unabhängig von der optionalen Spielstandsicherung.
CREATE TABLE IF NOT EXISTS konto_outfit (
  konto_id uuid NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
  aussehen jsonb NOT NULL,
  erstellt timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (konto_id, id)
);
