-- Una fila por cada vez que se abre /guia (el enlace de los vídeos de YouTube) y hasta dónde llega. Anónimo: ni IP ni nada que permita reconocer a la persona.
-- El id lo inventa la página cada vez que se abre y no se guarda en el dispositivo.
CREATE TABLE IF NOT EXISTS guide_visits (
  id text PRIMARY KEY CHECK (id ~ '^[a-f0-9]{32}$'),
  at timestamptz NOT NULL DEFAULT now(),
  video text NOT NULL DEFAULT '',
  country text NOT NULL DEFAULT '',
  region text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  lang text NOT NULL DEFAULT '',
  device text NOT NULL DEFAULT '',
  os text NOT NULL DEFAULT '',
  browser text NOT NULL DEFAULT '',
  origin text NOT NULL DEFAULT '',
  filled_at timestamptz,
  sent_at timestamptz,
  confirmed_at timestamptz,
  opened_at timestamptz,
  downloaded_at timestamptz,
  levels_at timestamptz
);
CREATE INDEX IF NOT EXISTS guide_visits_at ON guide_visits (at DESC);
-- Une el alta con su visita, para apuntar en ella lo que pasa después. La fila entera se borra a los 30 días; la visita se queda, ya sin nada que la una a la persona.
ALTER TABLE newsletter_requests ADD COLUMN IF NOT EXISTS visit text;
