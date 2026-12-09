CREATE TABLE IF NOT EXISTS clients (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS events (
  id        serial PRIMARY KEY,
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  name      text NOT NULL,
  UNIQUE (client_id, name)
);

CREATE TABLE IF NOT EXISTS photos (
  id            uuid PRIMARY KEY,
  client_id     uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  event_id      int  REFERENCES events(id) ON DELETE SET NULL,
  original_name text NOT NULL,
  sha256        char(64) NOT NULL,
  size_bytes    bigint NOT NULL,
  original_file text NOT NULL,
  preview_file  text,
  thumb_file    text,
  status        text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','ready','failed')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, sha256)
);

CREATE INDEX IF NOT EXISTS photos_client_event_idx
  ON photos (client_id, event_id, created_at DESC);
