-- Campañas de la web: avisos con diseño propio que salen al entrar. Se crean en /admin/campaigns.
CREATE TABLE IF NOT EXISTS web_campaigns (
  id bigserial PRIMARY KEY,
  name text NOT NULL,
  design jsonb NOT NULL,
  rules jsonb NOT NULL,
  active boolean NOT NULL DEFAULT false,
  activated_at timestamptz,
  starts_on date,
  ends_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
-- Fotos y vídeos subidos desde el compositor. Se guardan aquí para no contratar otro servicio; Cloudflare los guarda en su caché al servirlos.
CREATE TABLE IF NOT EXISTS web_campaign_media (
  id text PRIMARY KEY CHECK (id ~ '^[a-f0-9]{24}$'),
  name text NOT NULL DEFAULT '',
  ext text NOT NULL CHECK (ext IN ('jpg','png','webp','gif','mp4','webm')),
  size integer NOT NULL,
  bytes bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Recuento anónimo por día: cuántas veces se ve, se pulsa, se cierra, deja sus datos y confirma, solo de quien acepta las cookies.
-- «total» son todas las altas confirmadas. Ni IP ni identificadores.
CREATE TABLE IF NOT EXISTS web_campaign_stats (
  campaign_id bigint NOT NULL REFERENCES web_campaigns(id) ON DELETE CASCADE,
  day date NOT NULL,
  step text NOT NULL CHECK (step IN ('view','click','close','sent','confirm','total')),
  device text NOT NULL DEFAULT '',
  n integer NOT NULL DEFAULT 0,
  PRIMARY KEY (campaign_id, day, step, device)
);
-- La campaña de la que viene cada alta, para contar su confirmación. Se borra con la petición a los 30 días.
ALTER TABLE newsletter_requests ADD COLUMN IF NOT EXISTS campaign_id bigint;
