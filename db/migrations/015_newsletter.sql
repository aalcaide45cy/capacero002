-- Newsletter: altas con doble confirmación, campañas de email y registro de cada envío. Solo añade; no cambia datos existentes.
-- Intereses del suscriptor: 'curso' = lista de espera del curso.
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS interests text[] NOT NULL DEFAULT '{}';

-- Altas pendientes de confirmar. Nadie pasa a subscribers hasta que confirma desde su propio correo.
CREATE TABLE IF NOT EXISTS newsletter_requests (
  id bigserial PRIMARY KEY,
  email text NOT NULL,
  first_name text,
  interests text[] NOT NULL DEFAULT '{}',
  source text NOT NULL DEFAULT 'web',
  token_hash text NOT NULL UNIQUE,
  ip_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz
);
CREATE INDEX IF NOT EXISTS newsletter_requests_email ON newsletter_requests (lower(email), created_at);
CREATE INDEX IF NOT EXISTS newsletter_requests_ip ON newsletter_requests (ip_hash, created_at);

CREATE TABLE IF NOT EXISTS email_campaigns (
  id bigserial PRIMARY KEY,
  subject text NOT NULL,
  preheader text NOT NULL DEFAULT '',
  body text NOT NULL,
  youtube_id text,
  audience text NOT NULL DEFAULT 'all' CHECK (audience IN ('all','curso')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sending','sent')),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz
);

-- Una fila por destinatario: la clave única impide enviar dos veces el mismo email a la misma persona.
CREATE TABLE IF NOT EXISTS email_deliveries (
  id bigserial PRIMARY KEY,
  campaign_id bigint NOT NULL REFERENCES email_campaigns(id) ON DELETE CASCADE,
  subscriber_id bigint NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sending','sent','failed','skipped')),
  attempts int NOT NULL DEFAULT 0,
  attempted_at timestamptz,
  error text,
  UNIQUE (campaign_id, subscriber_id)
);
CREATE INDEX IF NOT EXISTS email_deliveries_status ON email_deliveries (campaign_id, status);
CREATE INDEX IF NOT EXISTS email_deliveries_attempted ON email_deliveries (attempted_at);
