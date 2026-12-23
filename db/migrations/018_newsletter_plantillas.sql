-- La newsletter no es una línea de soporte: fuera las invitaciones a responder. Quien quiere ayuda con su caso va a la membresía del canal.
-- Se cambia solo la frase exacta, así que respeta lo que Alfonso haya editado en el panel.
UPDATE email_templates SET body = replace(body, $o$PD: ¿qué se te resiste ahora mismo, el laminado o el diseño? Responde a este email y cuéntamelo. De ahí salen muchos vídeos.$o$, $n$PD: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1). Así no te pierdes los capítulos que faltan.$n$), updated_at = now()
WHERE kind = 'cola' AND position = 1;

UPDATE email_templates SET body = replace(body, $o$PD2: ¿qué te gustaría aprender a diseñar? Responde y lo apunto para el canal.$o$, $n$PD2: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1).$n$), updated_at = now()
WHERE kind = 'cola' AND position = 4;

UPDATE email_templates SET body = replace(body, $o$Si te surge una duda, déjala en los comentarios del vídeo. Ahí la contesto y le sirve a más gente.$o$, $n$¿Quieres que mire tu caso concreto? Eso lo hago con los miembros. Si te interesa, [hazte miembro del canal](https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join).$n$), updated_at = now()
WHERE kind = 'video1';

INSERT INTO email_templates (kind, position, audience, youtube_id, subject, preheader, body) VALUES
('cola', 5, 'all', 'lP0FvQZ6uwk', 'Laminar y darle a imprimir', 'El error que cometemos todos.',
$t$Hola, {nombre}:

Abres el modelo. Laminas. Imprimes.

Y luego te preguntas por qué la parte de arriba sale rugosa, o por qué el soporte no se despega.

Casi todo eso se ve antes de imprimir. El laminador te lo está enseñando, solo hay que saber dónde mirar.

En este vídeo cambio cinco ajustes sobre la misma pieza:

- El acabado de la superficie de arriba
- Soportes que se quitan fácil
- Relleno que gasta menos filamento
- Por qué cambia el color a mitad de pieza
- Un flujo más uniforme

{video}

Alfonso

PD: no los cambies todos a la vez. Prueba uno, imprime y compara.

PD2: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1).$t$),
('cola', 6, 'all', '2HOn4jPzqAY', 'Quitas el soporte y se lleva media pieza', 'Los automáticos ponen de más.',
$t$Hola, {nombre}:

La pieza ha salido bien.

Quitas el soporte.

Y debajo hay una marca que no se va con nada.

Los soportes automáticos cumplen, pero a veces ponen material donde no hace falta. Y cada punto que toca la pieza puede dejar marca.

La solución es pintarlos tú, solo en los voladizos que de verdad lo necesitan. En Bambu Studio hay un control de ángulo que te los señala.

Te lo enseño en menos de cuatro minutos:

{video}

Alfonso

PD: duplica la pieza, pon los soportes automáticos en una y los tuyos en la otra. La diferencia se ve al momento.

PD2: ¿hay una pieza que se te resiste? Para mirar casos concretos están los miembros. Si te interesa, [hazte miembro del canal](https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join).$t$),
('cola', 7, 'all', 'w-DRE8UtD9s', 'Letras que parecen manchas', 'No es tu impresora.',
$t$Hola, {nombre}:

Pones un nombre en una pieza.

En pantalla se lee perfecto.

Impreso, parece una mancha.

Muchas veces la impresora no tiene la culpa. Es el laminador, que no sabe qué hacer con los trazos tan finos.

Hay un ajuste de alta resolución que cambia el resultado, sobre todo en letras pequeñas. Te enseño dónde está y comparo el antes y el después:

{video}

Alfonso

PD: elige una letra gruesa y sin adornos. Ayuda más de lo que parece.

PD2: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1).$t$),
('cola', 8, 'all', 'OHLka3HAwn0', '¿Cuánto filamento tiras en purgas?', 'Mira tu papelera.',
$t$Hola, {nombre}:

Haz una cosa. Mira la papelera que tienes al lado de la impresora.

Todo eso lo has pagado.

Cuando una placa mezcla colores, la impresora purga en cada cambio. Capa tras capa.

Si juntas las piezas por color y las imprimes por objeto, esos cambios desaparecen.

Tiene una trampa: el cabezal puede chocar con una pieza ya terminada. En el vídeo te explico cómo ordenarlas y qué distancia dejar.

{video}

Alfonso

PD: funciona mejor con modelos que vienen en piezas sueltas. Con una figura de un solo bloque no hay truco que valga.

PD2: si te ahorra una bobina, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1) y estamos en paz.$t$),
('cola', 9, 'all', NULL, 'No puedo contestaros a todos', 'Así que he montado otra cosa.',
$t$Hola, {nombre}:

Me escribís mucho por privado.

Una primera capa que se despega. Un atasco que no se sabe de dónde viene. Una pieza que falla siempre en el mismo sitio.

Me encantaría responder a todos. No me da la vida.

Por eso existe la membresía del canal. Es el sitio donde sí puedo pararme a mirar tu caso.

Funciona así: entras en mi Discord privado, me mandas fotos del fallo y te explico paso a paso cómo resolverlo. También hay directos solo para miembros.

Eso está en los niveles **Fundador Capa Cero** y **Taller Pro**. Si solo quieres apoyar el canal, hay un nivel más sencillo, con insignia, emojis y prioridad en los comentarios.

[[Ver los niveles]](https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join)

Y sigo subiendo vídeos abiertos para todos, como siempre.

Alfonso

PD: el nivel Fundador tiene ahora un precio especial de lanzamiento. No va a durar siempre.$t$),
('cola', 10, 'all', 'NIhyKMJS2PE', 'La primera capa no siempre es culpa de la cama', 'Mira esto antes de volver a nivelar.',
$t$Hola, {nombre}:

La pieza se despega.

Limpias la placa. Nivelas. Subes la temperatura.

Se vuelve a despegar.

A veces el problema está en el modelo. Una pata que queda un pelo por encima de la placa, y la impresora empieza a imprimir en el aire.

En pantalla casi no se nota. Pero Bambu Studio te da una pista si sabes verla.

En el vídeo te enseño la pista y cómo corregirlo moviendo el modelo:

{video}

Alfonso

PD: pasa mucho con modelos hechos en Blender o descargados. Mira siempre la primera capa laminada antes de imprimir.

PD2: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1).$t$),
('cola', 11, 'all', '9otbdJPW1WA', 'Deja de descargar y empieza a diseñar', 'Tu primera pieza, en menos de 15 minutos.',
$t$Hola, {nombre}:

Descargar modelos está muy bien.

Hasta que necesitas una pieza que no existe. Un soporte para ese hueco. Una pata para esa mesa.

Ahí tienes dos opciones: seguir buscando o hacerla tú.

Si nunca has abierto Fusion 360, empieza por aquí. Hacemos una mesa sencilla desde cero. Dibujas, das volumen, corriges y redondeas. Con eso ya tienes la base de casi todo lo demás.

{video}

Alfonso

PD: Fusion 360 tiene una licencia personal gratuita. También lo explico en el vídeo.

PD2: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1).$t$),
('cola', 12, 'all', 'oDGtU6Z2VYM', 'De 8 placas a 4', 'La misma figura, menos paseos a la impresora.',
$t$Hola, {nombre}:

Descargas una figura de las que no necesitan AMS.

Ocho placas.

Eso son ocho veces levantarte, quitar, limpiar y volver a lanzar.

En este vídeo cojo tres modelos reales y los reorganizo. Uno pasa de 8 placas a 4. Otro, de 7 a 3.

El truco está en imprimir por objeto y en el orden de la lista. Si te equivocas en el orden, el programa te da un error de colisión. También te enseño a resolverlo.

{video}

Alfonso

PD: empieza por las piezas bajas. Las altas son las que dan problemas.

PD2: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1).$t$),
('cola', 13, 'all', 'EdGZKop2NcE', 'El candado rojo de Fusion 360', 'Si no aparece, tu boceto se va a mover.',
$t$Hola, {nombre}:

Arrastras una línea y se deforma todo el dibujo.

¿Te suena?

Es que el boceto no está bien sujeto. Le falta alguna medida o alguna restricción, y Fusion no te dice cuál.

Bueno, sí te lo dice. Pero con un comando escondido que casi nadie conoce.

En este vídeo te lo enseño, y también cómo dibujar para no llegar a ese punto:

{video}

Alfonso

PD: el fallo más común es dibujar dos líneas una encima de otra. No se ve, y luego nada funciona.

PD2: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1).$t$),
('cola', 14, 'all', 'wADs7VJXfRY', 'Esa línea rara a media altura', 'Está bien calibrada. El fallo es otro.',
$t$Hola, {nombre}:

La pieza tiene una base grande y luego se estrecha.

Justo ahí, donde cambia, aparece una línea.

No es la costura. Tampoco es un salto de capa.

Es el plástico, que se encoge al enfriarse. Al pasar de mucha superficie a poca, se encoge distinto y se marca.

Se puede arreglar desde el diseño, con un pequeño canal por dentro que no se ve. Te enseño cómo hacerlo en Fusion 360:

{video}

Alfonso

PD: antes de tocar los ajustes de la impresora, mira si la línea sale siempre a la misma altura. Si coincide con un cambio de forma, ya sabes qué es.

PD2: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1).$t$),
('cola', 15, 'all', 'xyFLeUqBZMQ', 'De una imagen a un llavero', 'Un PNG y ocho minutos.',
$t$Hola, {nombre}:

Un logo. El dibujo de tu hijo. El escudo de tu equipo.

Si lo tienes en imagen, lo puedes convertir en un llavero.

No hace falta calcarlo a mano. Hay un complemento para Fusion 360 que convierte la imagen en un dibujo que ya puedes levantar en 3D.

En el vídeo lo hago entero, desde que descargo el PNG hasta que lo pinto en Bambu Studio:

{video}

Alfonso

PD: elige una imagen con pocos colores y bordes limpios. Las fotos no valen para esto.

PD2: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1).$t$),
('cola', 16, 'all', NULL, 'Tres tardes con el mismo fallo', 'Hay una forma más corta.',
$t$Hola, {nombre}:

Primera tarde: cambias la temperatura.

Segunda tarde: cambias la velocidad.

Tercera tarde: ya no sabes qué habías cambiado.

Un fallo de impresión se resuelve rápido cuando alguien que ya lo ha visto mira la foto. Lo difícil es tener a ese alguien.

Eso es lo que hago con los miembros del canal. Me mandas la foto y te digo por dónde empezar, y si hace falta te lo grabo en vídeo.

Está en los niveles **Fundador Capa Cero** y **Taller Pro**, dentro del Discord privado.

[[Hazte miembro]](https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join)

Si ahora no te viene bien, no pasa nada. Nos vemos en el próximo vídeo.

Alfonso

PD: se paga mes a mes desde YouTube, y lo cancelas tú cuando quieras.$t$),
('cola', 17, 'all', '6vrTY9sMXrQ', 'La base de tu pieza sale más ancha', 'Se llama pie de elefante.',
$t$Hola, {nombre}:

Mides la pieza por arriba y está perfecta.

La mides por abajo y le sobra un poco.

Se llama pie de elefante. Las primeras capas se aplastan contra la placa y se ensanchan. Y si esa pieza tenía que encajar, ya no encaja.

La solución cabe en un paso del diseño: un pequeño chaflán en el borde de abajo.

Lo verás dentro de un proyecto completo, un marco de fotos con su tapa trasera, hecho desde cero:

{video}

Alfonso

PD: el chaflán lo hago en el minuto 13, por si vas con prisa.

PD2: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1).$t$),
('cola', 18, 'all', 'aMl05b-tsVM', 'Graba un logo sin calcarlo a mano', 'Lo hago con el de Batman.',
$t$Hola, {nombre}:

Hay dos formas de grabar un logo en una pieza.

La lenta es calcarlo línea a línea.

La otra es cargar la imagen, ajustar la medida y dejar que un complemento haga el dibujo por ti.

En este vídeo uso la segunda. Diseño un marco de fotos horizontal y le grabo el logo de Batman:

{video}

Alfonso

PD: expórtalo en STEP en vez de STL. Las curvas salen más suaves.

PD2: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1).$t$),
('cola', 19, 'all', 'kYbpS-vwqJM', 'La IA te hace el modelo. Y luego, ¿qué?', 'Casi nunca viene listo para imprimir.',
$t$Hola, {nombre}:

Le pides una figura a la inteligencia artificial.

En pantalla es una maravilla.

La metes en el laminador y empiezan los problemas. Zonas sucias, detalles que no se entienden, partes imposibles de pintar.

Arreglar eso en Bambu Studio es perder la tarde. Se hace antes, en Blender, y no hace falta ser un experto.

Te enseño lo justo para limpiar el modelo y dejarlo preparado:

{video}

Alfonso

PD: Blender impone la primera vez. En este vídeo solo usas cuatro cosas.

PD2: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1).$t$),
('cola', 20, 'all', 'YGP7mmn7Dg0', '¿Hace falta pagar para diseñar piezas?', 'He hecho la misma pieza en los dos.',
$t$Hola, {nombre}:

Una pieza con medidas que se cambian en un momento.

¿Tienes que pagar un programa para eso?

He hecho la misma pieza en Fusion 360 y en SolidCraft. Los mismos parámetros, el mismo grosor, los mismos redondeos. Luego he exportado las dos y he comparado la calidad.

Mira el resultado y decide tú:

{video}

Alfonso

PD: la comparación de los archivos está al final, a partir del minuto 9:51.

PD2: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1).$t$),
('cola', 21, 'all', 'xf4K9wCJzdU', 'STL o STEP: tus curvas lo notan', 'Por qué salen con escalones.',
$t$Hola, {nombre}:

Diseñas un círculo.

Lo imprimes y tiene caras, como una tuerca.

Muchas veces la culpa es del archivo. El STL convierte las curvas en triángulos, y si son pocos, se ven. El STEP guarda la curva de verdad.

Lo explico en este vídeo, mientras convierto una imagen en un logo en 3D con relieve y peana:

{video}

Alfonso

PD: dura 40 minutos. Si solo te interesa lo del archivo, ve al 33:20.

PD2: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1).$t$)
ON CONFLICT (kind, position) DO NOTHING;
