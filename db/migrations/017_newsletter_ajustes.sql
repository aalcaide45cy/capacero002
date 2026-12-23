-- Varios vídeos en un mismo email, y textos corregidos. Solo se tocan plantillas que nadie ha aprobado ni cambiado en el panel.
ALTER TABLE email_campaigns ADD COLUMN IF NOT EXISTS extra_videos text[] NOT NULL DEFAULT '{}';

UPDATE email_templates SET subject = 'El curso de Bambu Studio ya está en YouTube, y es gratis', body = $t$Hola, {nombre}:

Hace unos meses te apuntaste en capacero3d.com a la lista de espera del curso de Bambu Studio.

Te debía un aviso, y es este: ya lo tienes en YouTube, y es gratis.

Iba a ser de pago, con un descuento para la lista. Al final lo he abierto para todos. Está casi entero, y los capítulos que faltan ya están programados.

No hace falta verlo en orden. Pero si estás empezando, ve al primero:

{video}

En el canal hay más que el curso. Diseño en Fusion 360, trucos de laminado y vídeos para arreglar esas piezas que salen mal.

A partir de ahora te escribiré con trucos cortos y con los vídeos nuevos. Si no te interesa, abajo tienes el enlace de baja. Es un clic y sin rencores.

Alfonso

PD: ¿qué se te resiste ahora mismo, el laminado o el diseño? Responde a este email y cuéntamelo. De ahí salen muchos vídeos.$t$
WHERE kind = 'cola' AND position = 1 AND NOT approved AND body LIKE '%Al final lo he subido a YouTube y es gratis.%';

UPDATE email_templates SET body = replace(body, 'Acabo de publicar un vídeo nuevo en YouTube.', 'Tienes vídeo nuevo en el canal.')
WHERE kind = 'video1' AND position = 1 AND NOT approved;
UPDATE email_templates SET body = replace(body, 'Ayer publiqué este vídeo:', 'Ayer te hablé de este vídeo:')
WHERE kind = 'video2' AND position = 1 AND NOT approved;

INSERT INTO email_templates (kind, position, audience, youtube_id, subject, preheader, body) VALUES
('cola', 3, 'all', 'PCbMinEbUd4', 'Esa línea vertical en tus piezas', 'Tiene nombre, y se puede disimular.',
$t$Hola, {nombre}:

Coges la pieza recién impresa. Está perfecta.

La giras un poco y ahí está. Una línea de arriba abajo.

Es la costura. El punto donde la boquilla empieza y termina cada capa. No es un fallo de tu impresora, y no se quita con la lija.

Se arregla antes de imprimir. En Bambu Studio hay un tipo de costura que se llama «cicatriz», y casi nadie la activa.

En este vídeo te enseño dónde está y qué más tocar para que la marca casi desaparezca. Dura menos de cuatro minutos:

{video}

Alfonso

PD: al final comparo el material que gasta la pieza. Míralo antes de activarlo en todo.

PD2: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1).$t$),
('cola', 4, 'all', 'utIYIcUG0tM', 'Deja de buscar la caja perfecta', 'Diséñala una vez y cámbiale las medidas en un clic.',
$t$Hola, {nombre}:

Necesitas una caja para guardar algo.

Buscas un modelo. Uno es grande. Otro es pequeño. El que te gusta no tiene tapa.

Hay otra forma: diseñarla tú una vez, con las medidas en una tabla. ¿La quieres dos centímetros más larga? Cambias un número y se ajusta sola.

Lo hago desde cero en Fusion 360, con la tapa incluida. Y con la holgura que uso para que encaje a la primera: 0,25 mm.

{video}

Alfonso

PD: son 19 minutos. Si nunca has abierto Fusion 360, ve parando el vídeo y hazlo a la vez.

PD2: ¿qué te gustaría aprender a diseñar? Responde y lo apunto para el canal.$t$)
ON CONFLICT (kind, position) DO NOTHING;
