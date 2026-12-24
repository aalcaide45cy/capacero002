-- Felicitaciones de cada año: una plantilla con yearly ('MM-DD') sale sola ese día, todos los años, y no entra en la cola.
-- En sus textos, {año} es el año del envío y {año_nuevo} el siguiente. Entran sin aprobar, como todas.
ALTER TABLE email_templates ADD COLUMN IF NOT EXISTS yearly text CHECK (yearly ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$');
CREATE UNIQUE INDEX IF NOT EXISTS email_templates_yearly ON email_templates (yearly) WHERE NOT discarded;
INSERT INTO email_templates (kind, position, topic, image, yearly, subject, preheader, body) VALUES
('cola', 9001, 'Fiestas', '/email/fiestas-navidad.jpg', '12-24', 'Feliz Navidad', 'Hoy no hay trucos. Solo un abrazo.',
$t$Hola, {nombre}:

Hoy no toca hablar de ajustes ni de fallos.

Solo quiero desearte una feliz Nochebuena y una feliz Navidad de {año}.

Que haya buena mesa y buena compañía. Y si la impresora trabaja esta noche, que la primera capa se pegue a la primera.

Gracias por estar al otro lado.

Un abrazo,

Alfonso

PD: si debajo del árbol aparece una bobina, ábrela la última. Si no, los demás regalos se quedan sin abrir.$t$),
('cola', 9002, 'Fiestas', '/email/fiestas-fin-de-ano.jpg', '12-31', 'Feliz {año_nuevo}', 'Las uvas, como las capas: de una en una.',
$t$Hola, {nombre}:

Quedan unas horas para cambiar de año.

Los atascos, los hilos y las piezas que se despegaron a mitad se quedan en {año}. Allí están bien.

Para {año_nuevo} te deseo salud, tiempo para lo que te gusta y muchas piezas que salgan a la primera.

Esta noche, las uvas de una en una. Como las capas.

¡Feliz año nuevo!

Alfonso

PD: antes de brindar, un vistazo a la impresora. Ella también se merece una noche libre.$t$),
('cola', 9003, 'Fiestas', '/email/fiestas-reyes.jpg', '01-05', 'Esta noche vienen los Reyes', 'Zapatos a la vista y la impresora en silencio.',
$t$Hola, {nombre}:

Esta noche pasan los Reyes Magos.

Zapatos a la vista, algo de beber para ellos y agua para los camellos. La impresora, en silencio, que no los asuste.

Ojalá acierten con lo que has pedido. Y que {año} venga cargado de piezas bien hechas.

Y si te traen tu primera impresora, tranquilidad: todos hemos empezado con una primera capa torcida.

¡Feliz noche de Reyes!

Alfonso

PD: el carbón también se puede imprimir. Filamento negro y poco relleno.$t$)
ON CONFLICT (kind, position) DO NOTHING;
