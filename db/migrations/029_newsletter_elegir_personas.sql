-- Interruptor por persona. Apagarlo no es una baja: se puede volver a encender, y nunca pisa una baja de verdad.
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS receives boolean NOT NULL DEFAULT true;
-- Envíos solo a las personas elegidas en el panel ('sel').
ALTER TABLE email_campaigns DROP CONSTRAINT IF EXISTS email_campaigns_audience_check;
ALTER TABLE email_campaigns ADD CONSTRAINT email_campaigns_audience_check CHECK (audience IN ('all','curso','sel'));
-- Una plantilla ya enviada puede volver a la cola: cuenta como sin usar desde esa fecha. El límite de un automático al día sigue evitando repetidos.
ALTER TABLE email_templates ADD COLUMN IF NOT EXISTS requeued_at timestamptz;
DROP INDEX IF EXISTS email_campaigns_cola;
