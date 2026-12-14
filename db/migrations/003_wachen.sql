-- 003: Losgeh-Erinnerungen (Datenmodell: subscription, journey_watch, notification_job – hier je Erinnerung eine Zeile).
-- Push-Endpunkt und Schlüssel sind geschützt: keine API gibt sie je zurück; Löschung spätestens 24 h nach Reiseende.
CREATE TABLE IF NOT EXISTS wache (
  id               uuid PRIMARY KEY,
  token_hash       text NOT NULL,                 -- sha256 des Geräte-Tokens (Widerruf/Änderung)
  abo_endpoint     text,
  abo_p256dh       text,
  abo_auth         text,
  fahrt_id         text NOT NULL,
  halt_id          text NOT NULL,
  halt_name        text NOT NULL,
  linie            text NOT NULL,
  abfahrt_geplant  timestamptz NOT NULL,
  abfahrt_erwartet timestamptz,
  prognose_quelle  text,                          -- null = Plan; 'echtzeit' = offizielle Prognose
  geh_min          smallint NOT NULL,
  zugang_min       smallint NOT NULL,
  reserve_min      smallint NOT NULL,
  alarm_um         timestamptz NOT NULL,
  status           text NOT NULL CHECK (status IN ('geplant', 'versendet', 'abgebrochen', 'fehlgeschlagen', 'verpasst')),
  versand_schluessel text UNIQUE,
  versendet_um     timestamptz,
  fehler           text,
  reise_ende       timestamptz NOT NULL,
  loeschen_nach    timestamptz NOT NULL,
  erstellt_um      timestamptz NOT NULL DEFAULT now(),
  geaendert_um     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wache_faellig ON wache (alarm_um) WHERE status = 'geplant';
CREATE INDEX IF NOT EXISTS wache_loeschen ON wache (loeschen_nach);
CREATE INDEX IF NOT EXISTS wache_endpoint ON wache (abo_endpoint) WHERE status = 'geplant';
