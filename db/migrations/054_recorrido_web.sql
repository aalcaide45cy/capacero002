-- Lo que hace en la web quien se apunta a la newsletter, desde que envía sus datos y solo si aceptó las cookies.
-- El id nace en su navegador al apuntarse. Va unido al alta sin confirmar (se borra con ella a los 30 días) o al suscriptor, y se borra con su baja.
CREATE TABLE IF NOT EXISTS web_trails (
  id text PRIMARY KEY CHECK (id ~ '^[a-f0-9]{32}$'),
  at timestamptz NOT NULL DEFAULT now(),
  request_id bigint REFERENCES newsletter_requests(id) ON DELETE CASCADE,
  subscriber_id bigint REFERENCES subscribers(id) ON DELETE CASCADE,
  device text NOT NULL DEFAULT '',
  os text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS web_trails_request ON web_trails (request_id);
CREATE INDEX IF NOT EXISTS web_trails_subscriber ON web_trails (subscriber_id);
CREATE TABLE IF NOT EXISTS web_steps (
  id bigserial PRIMARY KEY,
  trail text NOT NULL REFERENCES web_trails(id) ON DELETE CASCADE,
  at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL,
  label text NOT NULL DEFAULT '',
  path text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS web_steps_trail ON web_steps (trail, at);
