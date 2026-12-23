-- Medir quién abre y pulsa pide un permiso propio (art. 22.2 LSSI). Sin él, el email va sin píxel ni enlaces de seguimiento.
ALTER TABLE newsletter_requests ADD COLUMN IF NOT EXISTS tracking boolean NOT NULL DEFAULT false;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS tracking_ok boolean NOT NULL DEFAULT false;
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS tracking_at timestamptz; -- cuándo lo dio o lo retiró
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS tracking_note text;      -- el texto que aceptó, o cómo lo retiró
-- Los porcentajes de apertura se calculan solo sobre los envíos medidos.
ALTER TABLE email_deliveries ADD COLUMN IF NOT EXISTS tracked boolean NOT NULL DEFAULT false;
