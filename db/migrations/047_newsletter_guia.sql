-- Guía en PDF a cambio del email: «guia1» sale al confirmar el alta y «guia2», dos días después. Solo añade; no cambia datos existentes.
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS guide_at timestamptz; -- cuándo empezó su bienvenida con la guía

ALTER TABLE email_templates DROP CONSTRAINT IF EXISTS email_templates_kind_check;
ALTER TABLE email_templates ADD CONSTRAINT email_templates_kind_check CHECK (kind IN ('cola','video1','video2','guia1','guia2'));
ALTER TABLE email_campaigns DROP CONSTRAINT IF EXISTS email_campaigns_kind_check;
ALTER TABLE email_campaigns ADD CONSTRAINT email_campaigns_kind_check CHECK (kind IN ('manual','cola','video1','video2','guia1','guia2'));
-- Un solo envío de cada uno, al que se va sumando la gente según se apunta.
CREATE UNIQUE INDEX IF NOT EXISTS email_campaigns_guia ON email_campaigns (kind) WHERE kind IN ('guia1','guia2');
-- 'sin_guia': quien no la ha pedido en la web. Es para regalársela a los que ya estaban.
ALTER TABLE email_templates DROP CONSTRAINT IF EXISTS email_templates_audience_check;
ALTER TABLE email_templates ADD CONSTRAINT email_templates_audience_check CHECK (audience IN ('all','curso','sin_guia'));
ALTER TABLE email_campaigns DROP CONSTRAINT IF EXISTS email_campaigns_audience_check;
ALTER TABLE email_campaigns ADD CONSTRAINT email_campaigns_audience_check CHECK (audience IN ('all','curso','sel','sin_guia'));

-- Entran aprobadas: Alfonso ve los tres textos antes de publicar esta migración.
INSERT INTO email_templates (kind, position, topic, audience, image, approved, subject, preheader, body) VALUES
('guia1', 1, 'Guía', 'all', '/email/guia-por-que-ha-fallado.jpg', true, 'Aquí tienes tu guía, {nombre}', '10 fallos típicos y qué mirar primero en cada uno.',
$t$Hola, {nombre}:

Aquí tienes la guía. Son 10 fallos típicos de la impresión 3D y lo primero que hay que mirar en cada uno.

[[Descargar la guía]](/newsletter/guia)

Empieza por la página 2. Buscas lo que le pasa a tu pieza, lo tocas y te lleva a su página.

La 13 es para imprimirla y pegarla junto a la impresora.

A partir de ahora también te mandaré trucos cortos y los vídeos nuevos.

Alfonso

PD: guarda este email. Así tienes la guía a mano el día que algo falle.$t$),
('guia2', 1, 'Guía', 'all', '/email/como-pedir-ayuda-y-que-te.jpg', true, '¿Has encontrado tu fallo?', 'Si no estaba en la guía, lo miramos en el Taller.',
$t$Hola, {nombre}:

Hace un par de días te mandé la guía con los 10 fallos.

Si el tuyo estaba ahí, ya sabes por dónde empezar.

¿Y si no? Hay fallos que se parecen mucho en un papel y se distinguen en una foto.

Para eso está el Taller. Te haces miembro, subes la foto al Discord privado y la miramos juntos: tu pieza, tu impresora y tu material.

[[Ver los niveles]](https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join)

El soporte empieza en el nivel **Taller Pro-Oferta inicial**. Hazte miembro desde un ordenador, porque en la app de iPhone sale más caro.

Alfonso

PD: ¿se te perdió la guía? [Descárgala aquí](/newsletter/guia).$t$),
('cola', 518, 'Guía', 'sin_guia', '/email/guia-por-que-ha-fallado.jpg', true, 'Te regalo una guía, {nombre}', '10 fallos típicos y qué mirar primero en cada uno.',
$t$Hola, {nombre}:

He hecho una guía con 10 fallos típicos de la impresión 3D y lo primero que hay que mirar en cada uno.

Se la lleva quien se apunta ahora a estos emails. Tú ya estabas, así que aquí tienes la tuya.

[[Descargar la guía]](/newsletter/guia)

Empieza por la página 2. Buscas lo que le pasa a tu pieza, lo tocas y te lleva a su página.

La 13 es para imprimirla y pegarla junto a la impresora.

Alfonso

PD: guarda este email. Así tienes la guía a mano el día que algo falle.$t$)
ON CONFLICT (kind, position) DO NOTHING;

-- El regalo, el 8 de enero: tres días después de Reyes, para que nadie reciba dos emails el mismo día. Si ese día ya tiene algo puesto a mano, se respeta.
INSERT INTO email_plan (day, template_id) SELECT '2027-01-08', id FROM email_templates WHERE kind = 'cola' AND position = 518 ON CONFLICT (day) DO NOTHING;
