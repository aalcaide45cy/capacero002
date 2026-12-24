-- Mensajes privados para copiar y pegar en Instagram, Facebook, TikTok o YouTube (/admin/messages). El panel no envía nada.
-- Marcas: {nombre}, {frase} (opcionales, se quitan si van vacías) y {enlace} (enlace corto /unirme de la red elegida).
CREATE TABLE IF NOT EXISTS dm_messages (
  id bigserial PRIMARY KEY,
  position integer NOT NULL DEFAULT 0,
  title text NOT NULL,
  hint text NOT NULL DEFAULT '',
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

INSERT INTO dm_messages (position, title, hint, body) VALUES
(10, 'Mensaje general', 'Para cualquiera que te escriba sin pedir algo concreto.',
$t$¡Hola, {nombre}! Gracias por escribirme.

{frase}

Si estás con la impresión 3D, en el canal tienes los vídeos y el curso gratis. Y si quieres que mire contigo tus impresiones, eso lo hago con los miembros del canal, en nuestro Discord.

Al abrir el enlace, elige «Taller Pro-Oferta inicial»: es el primer nivel con soporte.
{enlace}$t$),
(20, 'Pide ayuda con una impresión', 'En la frase personal, dale una pista concreta: es lo que más confianza da.',
$t$¡Hola, {nombre}! Gracias por contármelo.

{frase}

Para afinar de verdad necesito ver fotos de la pieza y tus ajustes, y probar por pasos. Eso por mensaje se pierde, así que lo hago en el Discord de los miembros: abres un hilo con tu caso y te digo lo que yo probaría.

Al abrir el enlace, elige «Taller Pro-Oferta inicial»: es el primer nivel con soporte.
{enlace}

Cuando estés dentro, abre tu hilo y lo miramos.$t$),
(30, 'Te cuenta su historia y pide ayuda', 'Primero la persona, luego la oferta. Usa la frase personal para algo que te haya contado.',
$t$Hola, {nombre}. Gracias por la confianza de contármelo, lo he leído entero.

{frase}

Te soy sincero: por mensaje no puedo llevar cada caso como se merece. La ayuda uno a uno la doy a los miembros del canal, en Discord, con fotos y ajustes delante.

Si te encaja, elige «Taller Pro-Oferta inicial» al abrir el enlace: es el primer nivel con soporte.
{enlace}

Y si ahora no es el momento, no pasa nada. Los vídeos y el curso siguen abiertos para ti.$t$),
(40, 'Te da las gracias por los vídeos', 'Sin vender fuerte: solo que sepa que existe.',
$t$¡Muchas gracias, {nombre}! Mensajes como el tuyo animan a seguir.

{frase}

Si algún día quieres ir un paso más allá, los miembros del canal tienen un Discord conmigo. Y con su apoyo se hacen los vídeos.

Aquí lo tienes, por si te apetece:
{enlace}$t$),
(50, 'Pregunta por el curso', 'El curso es gratis y abierto. La membresía es para la ayuda.',
$t$¡Hola, {nombre}! El curso es gratis y está abierto en el canal de YouTube:
https://www.youtube.com/@CapaCero0

{frase}

Ve a tu ritmo, en orden y con el programa abierto. Si te atascas y quieres que mire lo tuyo, eso lo hago con los miembros en Discord. Elige «Taller Pro-Oferta inicial», que es el primer nivel con soporte:
{enlace}$t$),
(60, 'Te pide un modelo o un diseño', 'Si vas a aceptar el encargo, no uses este.',
$t$¡Hola, {nombre}! Qué buena idea.

{frase}

Por mensaje no preparo modelos a medida. Lo que sí hago es ayudarte a que lo diseñes tú: empiezas con el curso, que es gratis, y si te atascas lo vemos en el Discord de los miembros.

Al abrir el enlace, elige «Taller Pro-Oferta inicial»: es el primer nivel con soporte.
{enlace}$t$),
(70, 'Pregunta qué incluye ser miembro', 'Revisa los precios si los cambias en YouTube.',
$t$¡Hola, {nombre}! Te lo resumo:

• Primera Capa (1,99 €/mes): apoyas el canal y entras en Discord, sin soporte.
• Taller Pro-Oferta inicial (3,99 €/mes): lo anterior y además te ayudo con tus impresiones en Discord.

{frase}

Si lo que quieres es ayuda, elige Taller Pro-Oferta inicial. Se paga cada mes y lo cancelas desde YouTube cuando quieras:
{enlace}$t$),
(80, 'Insiste en que le ayudes gratis', 'Amable y firme. Con una vez basta.',
$t$Te entiendo, {nombre}, y me encantaría llegar a todos. Pero si contesto cada caso por privado, no me queda tiempo para hacer los vídeos.

{frase}

Tienes dos caminos: los vídeos y el curso, que son gratis, o el Discord de los miembros, donde sí miro cada caso desde el nivel «Taller Pro-Oferta inicial»:
{enlace}

Elige el que mejor te venga.$t$),
(90, 'Ahora no puede pagarlo', 'Sin presión y sin enlace: así vuelve.',
$t$No te preocupes, {nombre}, no hace falta que pagues nada para aprender.

{frase}

Los vídeos y el curso están abiertos en el canal. Empieza por ahí. Y si más adelante quieres que lo miremos juntos, el Discord de los miembros seguirá estando.

¡Mucho ánimo con esas impresiones!$t$),
(100, 'Se interesó y no ha contestado', 'Mándalo una sola vez, a los 3 o 4 días.',
$t$¡Hola, {nombre}! ¿Cómo va esa impresión? ¿Pudiste arreglarla?

{frase}

Si sigue igual y quieres que la miremos en Discord, te dejo otra vez el enlace. El nivel con soporte es «Taller Pro-Oferta inicial»:
{enlace}

Y si ya salió bien, me alegro un montón.$t$),
(110, 'Ya se ha hecho miembro', 'Para que entre en Discord y no se quede fuera.',
$t$¡Ya eres del taller, {nombre}! Gracias por el apoyo.

{frase}

Para entrar en Discord:
1. Abre Discord y ve a Ajustes de usuario > Conexiones.
2. Conecta YouTube con la misma cuenta de Google con la que pagas la membresía.
3. En esa conexión te saldrá el servidor «Taller Capa Cero 3D». Pulsa Unirse.

Si te atascas, dime en qué paso estás.$t$);

-- Pulsaciones del enlace corto /unirme por día y red. Solo recuentos: ni IP, ni navegador, ni cookies.
CREATE TABLE IF NOT EXISTS join_clicks (
  day date NOT NULL,
  network text NOT NULL,
  clicks integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, network)
);
