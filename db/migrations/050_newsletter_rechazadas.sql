-- Direcciones que rechazaron un email y se eliminaron con «Eliminar las que fallan»: solo su huella (sha256), para que una importación no las vuelva a meter.
CREATE TABLE IF NOT EXISTS newsletter_rechazadas (
  email_hash text PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now()
);
-- Ahora basta un rechazo para dejar de enviar (antes, dos seguidos): se aplica a quien ya lo tuvo en su último email.
UPDATE subscribers s SET status = 'bounced' WHERE s.status = 'active'
  AND (SELECT d.status = 'failed' AND d.bounce IN ('direccion','lleno','otro') FROM email_deliveries d WHERE d.subscriber_id = s.id AND d.status IN ('sent','failed') ORDER BY d.attempted_at DESC LIMIT 1);
