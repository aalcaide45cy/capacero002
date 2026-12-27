-- Plantillas «unica»: cada persona las recibe una sola vez. Las envía el administrador a mano y no entran en la cola ni en el calendario.
ALTER TABLE email_templates DROP CONSTRAINT IF EXISTS email_templates_kind_check;
ALTER TABLE email_templates ADD CONSTRAINT email_templates_kind_check CHECK (kind IN ('cola','video1','video2','guia1','guia2','unica'));

-- {suscriptores}: los del canal, a la centena de abajo. Si no se conoce la cifra, se quita su frase.
INSERT INTO email_templates (kind, position, topic, image, subject, preheader, body) VALUES
('unica', 1, 'Canal de YouTube', '/email/canal-youtube.jpg', '¿Sabías que también lo explico en vídeo?', 'Mi canal de YouTube es gratis y lo ves paso a paso.',
$t$Hola, {nombre}:

Además de estos emails, tengo un canal de YouTube. Ahí te enseño a imprimir mejor, paso a paso y con la impresora delante.

Ya somos más de {suscriptores}. Suscríbete gratis y no te pierdas el próximo truco.

[[Suscribirme al canal]](https://www.youtube.com/@CapaCero0?sub_confirmation=1)

Alfonso

PD: si ya te habías suscrito, gracias por estar ahí.$t$)
ON CONFLICT (kind, position) DO NOTHING;

-- Además sale sola, a los días indicados, a quien se apunte en la web desde este momento. Se enciende y se apaga con «approved».
ALTER TABLE email_templates ADD COLUMN IF NOT EXISTS auto_days int;
ALTER TABLE email_templates ADD COLUMN IF NOT EXISTS auto_since timestamptz;
UPDATE email_templates SET auto_days = 5, auto_since = now(), approved = true WHERE kind = 'unica' AND position = 1 AND auto_since IS NULL;

-- Cada una tiene un solo envío, al que se va sumando la gente: con (campaign_id, subscriber_id) único, nadie puede estar dos veces.
ALTER TABLE email_campaigns DROP CONSTRAINT IF EXISTS email_campaigns_kind_check;
ALTER TABLE email_campaigns ADD CONSTRAINT email_campaigns_kind_check CHECK (kind IN ('manual','cola','video1','video2','guia1','guia2','unica'));
CREATE UNIQUE INDEX IF NOT EXISTS email_campaigns_unica ON email_campaigns (template_id) WHERE kind = 'unica';
