-- Newsletter automática: plantillas en cola, emails por vídeo nuevo y estadísticas. Solo añade; no cambia datos existentes.
CREATE TABLE IF NOT EXISTS email_templates (
  id bigserial PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('cola','video1','video2')), -- video1: día de publicación; video2: día siguiente
  position int NOT NULL DEFAULT 0,
  subject text NOT NULL,
  preheader text NOT NULL DEFAULT '',
  body text NOT NULL,
  youtube_id text,
  audience text NOT NULL DEFAULT 'all' CHECK (audience IN ('all','curso')),
  approved boolean NOT NULL DEFAULT false, -- sin aprobar en el panel no se envía
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, position)
);

ALTER TABLE email_campaigns ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'manual' CHECK (kind IN ('manual','cola','video1','video2'));
ALTER TABLE email_campaigns ADD COLUMN IF NOT EXISTS template_id bigint REFERENCES email_templates(id) ON DELETE SET NULL;
ALTER TABLE email_campaigns ADD COLUMN IF NOT EXISTS auto_day date; -- día (hora de Madrid) del envío automático
-- Ni dos automáticos el mismo día, ni la misma plantilla de la cola dos veces, ni el mismo aviso de un vídeo repetido.
CREATE UNIQUE INDEX IF NOT EXISTS email_campaigns_auto_day ON email_campaigns (auto_day);
CREATE UNIQUE INDEX IF NOT EXISTS email_campaigns_cola ON email_campaigns (template_id) WHERE kind = 'cola';
CREATE UNIQUE INDEX IF NOT EXISTS email_campaigns_video ON email_campaigns (youtube_id, kind) WHERE kind IN ('video1','video2');

CREATE TABLE IF NOT EXISTS email_events (
  id bigserial PRIMARY KEY,
  delivery_id bigint NOT NULL REFERENCES email_deliveries(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('open','click','unsub')),
  url text,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_events_delivery ON email_events (delivery_id, type);

INSERT INTO email_templates (kind, position, audience, youtube_id, subject, preheader, body) VALUES
('cola', 1, 'curso', 'hVCS-uyGflk', 'El curso de Bambu Studio ya está, y es gratis', 'Te apuntaste a la lista de espera. Aquí lo tienes.',
$t$Hola, {nombre}:

Hace unos meses te apuntaste en capacero3d.com a la lista de espera del curso de Bambu Studio.

Te debía un aviso, y es este: el curso ya está.

Iba a ser de pago, con un descuento para la lista. Al final lo he subido a YouTube y es gratis.

Empieza por instalar el programa y sigue con las placas, los perfiles, los cortes y la pintura. No hace falta verlo en orden. Pero si estás empezando, ve al primero:

{video}

A partir de ahora te escribiré con trucos cortos y con cada vídeo nuevo. Si no te interesa, abajo tienes el enlace de baja. Es un clic y sin rencores.

Alfonso

PD: si te has atascado con algo de Bambu Studio, responde a este email y cuéntamelo. De ahí salen muchos vídeos.$t$),
('cola', 2, 'all', 'bDHWPCaP4EA', 'Mides 20 mm, imprimes 20 mm y no encaja', 'No es la impresora. O no solo.',
$t$Hola, {nombre}:

Diseñas un agujero de 20 mm y un eje de 20 mm.

Los imprimes.

No entran.

Es normal. Entre dos piezas que encajan tiene que haber un hueco. Para conectores tipo pin, prueba con 0,15 a 0,20 mm.

¿Y cómo sabes cuánto se desvía tu impresora? Midiendo una pieza ya impresa y comparándola con la medida de tu diseño.

Lo hago paso a paso con un pie de rey en este vídeo. Ponerlo a cero, medir por fuera, por dentro y en profundidad. Menos de cinco minutos.

{video}

Alfonso

PD: haz la prueba con la última pieza que tiraste. Igual fallaba solo por dos décimas.

PD2: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1). Así ves el siguiente antes de imprimir.$t$),
('video1', 1, 'all', NULL, 'Vídeo nuevo: {titulo}', 'Recién publicado en el canal.',
$t$Hola, {nombre}:

Acabo de publicar un vídeo nuevo en YouTube.

{resumen}

Esto es lo que vas a ver:

{puntos}

{video}

Si te surge una duda, déjala en los comentarios del vídeo. Ahí la contesto y le sirve a más gente.

Alfonso

PD: ¿todavía no estás en el canal? [Suscríbete aquí](https://www.youtube.com/@CapaCero0?sub_confirmation=1). Es gratis y un clic.$t$),
('video2', 1, 'all', NULL, '¿Te dio tiempo a verlo?', 'Por si ayer te pilló liado.',
$t$Hola, {nombre}:

Ayer publiqué este vídeo:

**{titulo}**

Si ya lo viste, gracias. Puedes cerrar este email.

Si no, guárdalo para la próxima vez que tengas la impresora en marcha:

{video}

Alfonso

PD: un favor. Si te ayuda, dale a «me gusta» y [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1). A ti te cuesta un segundo y a mí me ayuda a que YouTube se lo enseñe a más gente.$t$)
ON CONFLICT (kind, position) DO NOTHING;
