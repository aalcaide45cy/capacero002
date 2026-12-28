-- Cuatro versiones del email del canal (textos elegidos por Alfonso, 28-12-2026). A quien se apunta le llega sola una, repartidas por igual, para compararlas.
-- `family` une las versiones de un mismo email: el envío automático no le manda dos a la misma persona. A mano se pueden repetir.
ALTER TABLE email_templates ADD COLUMN IF NOT EXISTS family text;
UPDATE email_templates SET family = 'canal' WHERE kind = 'unica' AND family IS NULL;

INSERT INTO email_templates (kind, position, topic, family, image, auto_days, auto_since, approved, subject, body)
SELECT 'unica', v.position, 'Canal de YouTube', 'canal', '/email/canal-youtube.jpg', 5, o.auto_since, true, v.subject,
  E'Hola, {nombre}:\n\n' || v.body || E'\n\n[[Suscribirme al canal]](https://www.youtube.com/@CapaCero0?sub_confirmation=1)'
FROM (SELECT auto_since FROM email_templates WHERE kind = 'unica' AND position = 1) o, (VALUES
(2, 'Hay fallos que es mejor verlos', $t$¿Te ha salido mal una pieza y no sabes por qué? A veces leerlo no basta: hay que verlo.

En mi canal te enseño dónde tocar y qué cambia. Ya somos más de {suscriptores} aprendiendo juntos.$t$),
(3, 'Te quiero enseñar una cosa', $t$Soy Alfonso, el que te escribe estos emails. También hago vídeos en YouTube, donde te explico la impresión 3D sin palabras raras.

Ya somos más de {suscriptores} y me encantaría verte por allí. Es gratis y a mí me ayudas un montón.$t$),
(4, '¿Ya estás en mi canal?', $t$Más de {suscriptores} personas ya aprenden impresión 3D conmigo en YouTube. Solo faltas tú 😉$t$),
(5, 'Tu impresora me ha pedido que te escriba', $t$Dice que está cansada de hacer espaguetis 🍝

En mi canal de YouTube te enseño a que las piezas salgan bien. Ya somos más de {suscriptores}, y tu impresora te lo agradecerá.$t$)
) v(position, subject, body)
ON CONFLICT (kind, position) DO NOTHING;
-- La primera versión se retira. Su historial se conserva.
UPDATE email_templates SET approved = false, discarded = true, updated_at = now() WHERE kind = 'unica' AND position = 1;

-- A quién se le ha asignado sola una versión: una fila por persona y email, así que dos tareas a la vez no pueden mandarle dos.
CREATE TABLE IF NOT EXISTS email_once (
  family text NOT NULL,
  subscriber_id bigint NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
  template_id bigint NOT NULL REFERENCES email_templates(id) ON DELETE CASCADE,
  at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (family, subscriber_id)
);
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_web') THEN GRANT SELECT, INSERT, UPDATE, DELETE ON email_once TO app_web; END IF;
END $$;
INSERT INTO email_once (family, subscriber_id, template_id) SELECT 'canal', d.subscriber_id, min(c.template_id) FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE c.kind = 'unica' GROUP BY 2 ON CONFLICT DO NOTHING;
-- Última cifra conocida del canal, por si YouTube no contesta la primera vez.
INSERT INTO settings (key, value, updated_at) VALUES ('yt_subscribers', '3530', '2026-12-27') ON CONFLICT (key) DO NOTHING;
