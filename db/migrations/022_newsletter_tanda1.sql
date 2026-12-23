-- Primera tanda grande de la cola: 99 plantillas nuevas (problema, pista útil y membresía como solución). Todas sin aprobar.
-- Las que ya había se reparten entre las nuevas y dejan de pedir la suscripción en la posdata, para que cada email pida una sola cosa.
DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM email_templates WHERE kind = 'cola' AND position > 21) THEN RETURN; END IF;

  UPDATE email_templates SET position = position + 1000 WHERE kind = 'cola';
  UPDATE email_templates t SET position = m.nueva FROM (VALUES (1, 1), (2, 7), (3, 13), (4, 19), (5, 25), (6, 31), (7, 37), (8, 43), (9, 49), (10, 55), (11, 61), (12, 67), (13, 73), (14, 79), (15, 85), (16, 91), (17, 97), (18, 103), (19, 109), (20, 115), (21, 120)) AS m(antes, nueva) WHERE t.kind = 'cola' AND t.position = m.antes + 1000;

  UPDATE email_templates SET updated_at = now(), body = regexp_replace(body, E'\n\nPD2: si te (sirve|ahorra una bobina), \\[suscríbete al canal\\]\\([^)]*\\)[^\n]*$', '')
  WHERE kind = 'cola' AND position > 1;

  INSERT INTO email_templates (kind, position, topic, subject, preheader, body) VALUES
('cola', 2, 'Fallos y medidas', 'Lleva once horas imprimiendo', 'Y se ha soltado en la número diez.',
$t$Hola, {nombre}:

Te acuestas con la impresora en marcha.

Por la mañana hay una maraña de plástico donde debería estar la pieza.

No has perdido solo filamento. Has perdido la noche, y ahora toca repetir sin saber qué pasó.

Antes de volver a lanzarla, busca el trozo que se quedó pegado a la placa. Si está entero, la pieza se rompió más arriba. Si no queda nada, se despegó desde abajo. Son dos fallos distintos y se arreglan en sitios distintos.

Esa es la parte difícil: leer los restos.

Con los miembros Taller Pro lo hago así. Me mandas las fotos en el Discord privado y te digo qué veo.

[[Ver cómo funciona]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: no tires la maraña hasta haberla mirado bien. Es la única prueba que tienes.$t$),
('cola', 3, 'Materiales', 'Tu filamento hace palomitas', 'Acerca el oído a la boquilla.',
$t$Hola, {nombre}:

Pon a imprimir algo y escucha.

Si oyes pequeños chasquidos, tu filamento tiene agua.

El agua hierve al pasar por la boquilla y deja burbujas. Por eso salen hilos, la superficie queda áspera y la pieza se parte antes.

Puedes pasarte la tarde bajando temperaturas. No va a servir. Hay que secar la bobina.

Lo complicado viene cuando la secas y los hilos siguen ahí. Entonces ya hay que mirar tu caso, con tu material y tus ajustes.

Para eso está el taller de los miembros Taller Pro.

[[Te lo cuento en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: una bobina recién abierta también puede venir húmeda. Que sea nueva no la libra.$t$),
('cola', 4, 'Fallos y medidas', 'La esquina que se levanta', 'Siempre es la misma, ¿verdad?',
$t$Hola, {nombre}:

Empieza bien.

A la media hora, una esquina se ha separado un milímetro.

A las dos horas, la pieza parece un plátano.

El plástico encoge al enfriarse y tira de los bordes hacia dentro. Cuanto más grande y más cuadrada es la base, más tira.

Prueba esto: añade un borde de adherencia solo en las esquinas. En Bambu Studio puedes ponerlo a mano donde quieras, y se quita con los dedos.

Si aun así se levanta, el motivo puede estar en la placa, en el material o en una corriente de aire. Decirte cuál sin ver la pieza sería adivinar.

A los miembros Taller Pro no les adivino. Les miro la foto.

[[Así es Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: si siempre se levanta la esquina que da a la ventana, ya tienes una pista.$t$),
('cola', 5, 'Laminado', 'Cambiaste cinco ajustes y ahora va peor', 'Le pasa a todo el mundo.',
$t$Hola, {nombre}:

Una pieza sale mal.

Lees un foro. Cambias la temperatura.

Ves un comentario. Cambias la velocidad, el flujo y la retracción.

Imprimes. Sale peor. Y ya no recuerdas cómo estaba al principio.

Haz esto hoy mismo: vuelve al perfil de fábrica y guárdalo con otro nombre. A partir de ahí, un cambio por impresión y una nota de lo que has tocado.

Es lento, pero al menos sabes dónde estás.

¿Quieres ir más rápido? Entonces hace falta alguien que te diga qué ajuste tocar primero. Eso es lo que hago con los miembros Taller Pro del canal.

[[Ver qué incluye]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: el perfil que te recomiendan en un foro está hecho para otra impresora, otra bobina y otra habitación.$t$),
('cola', 6, 'Diseño', 'El gancho que siempre se rompe por el mismo sitio', 'Más relleno no lo va a arreglar.',
$t$Hola, {nombre}:

Imprimes un gancho. Cuelgas algo. Crac.

Subes el relleno al 100 %. Cuelgas algo. Crac.

Fíjate en la rotura. Si es limpia y recta, se han separado las capas.

Una pieza impresa es como un taco de folios. Tira de las hojas a lo largo y no pasa nada. Sepáralas y se abren.

Tumba el gancho en la placa, para que las capas recorran la curva. La misma pieza, con el mismo plástico, aguanta mucho más.

A veces no se puede tumbar y hay que rediseñarla. Si eres miembro Taller Pro, me la enseñas y vemos por dónde.

[[Cómo te ayudo si eres miembro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: antes de laminar, pregúntate por dónde va a tirar el peso. Ahí está la orientación.$t$),
('cola', 8, 'Mantenimiento', 'La impresora no está rota', 'Antes de abrirla, haz una prueba de dos minutos.',
$t$Hola, {nombre}:

Las paredes salen con huecos.

El sonido es raro.

Y ya estás buscando el precio de un cabezal nuevo.

Espera. Calienta la boquilla, empuja un poco de filamento y mira cómo cae. Si baja recto, el paso está libre. Si se enrosca hacia un lado o sale a tirones, hay algo atascado a medias.

Un atasco parcial se suele limpiar. No hay que comprar nada.

El problema es saber si es eso o es otra cosa que se le parece. Ahí es donde se va el dinero en piezas que no hacían falta.

Pregunta antes de comprar. Los miembros Taller Pro pueden enseñarme el fallo.

[[Ver el vídeo del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: haz esta prueba también cuando todo vaya bien. Así sabrás qué aspecto tiene lo normal.$t$),
('cola', 9, 'Fallos y medidas', 'Encajaba perfecto. Lo escalaste al 90 %', 'Y ahora no entra ni a martillazos.',
$t$Hola, {nombre}:

Descargas una caja con tapa.

Es un poco grande, así que la reduces al 90 %.

La imprimes. La tapa no entra.

Al reducir el modelo también has reducido el hueco entre las dos piezas. Si había 0,2 mm de holgura, ahora hay 0,18. Y a veces ese pelo es la diferencia.

No reduzcas las dos partes igual. Deja la tapa un poquito más pequeña, o mejor, cambia el diseño original si lo tienes.

¿No sabes cuánto quitar? Depende de tu impresora, y eso se ve con una prueba. Con los miembros Taller Pro vemos cómo hacerla y cómo leerla.

[[Qué hay dentro del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: con las piezas articuladas pasa lo mismo, y ahí ni siquiera puedes lijar.$t$),
('cola', 10, 'Materiales', 'Dejaste la pieza en el coche', 'En julio.',
$t$Hola, {nombre}:

Un soporte para el móvil. Impreso en PLA. Quedó precioso.

Lo dejas en el salpicadero un día de sol.

Vuelves y está doblado como un reloj de Dalí.

El PLA empieza a ablandarse cerca de los 60 grados. Un coche cerrado al sol llega ahí sin esfuerzo.

Para eso necesitas otro material. El PETG aguanta algo más. El ASA, bastante más, y además soporta el sol.

Cada uno trae sus problemas. El PETG hace hilos y el ASA se levanta de la placa. Si es tu primera vez, vas a tropezar.

Los miembros Taller Pro tropiezan acompañados.

[[Conoce Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: antes de elegir material, piensa dónde va a vivir la pieza. No cómo queda en la foto.$t$),
('cola', 11, 'Laminado', 'Tres horas por un detalle que no se ve', '¿De verdad necesitas 0,08?',
$t$Hola, {nombre}:

Eliges la capa más fina porque «queda mejor».

La impresión pasa de cuatro horas a once.

Y luego la pieza va detrás de un mueble.

La altura de capa se nota en las curvas suaves y en las pendientes. En una pared recta, casi nada.

Prueba la altura variable de Bambu Studio. Usa capas finas solo donde hay curva y gruesas en el resto. Ganas tiempo sin perder el detalle que importa.

Elegir bien los ajustes para cada pieza es media impresión. La otra media es que alguien te lo explique con tu propio modelo.

Eso lo hacemos en el taller de miembros, en los niveles Taller Pro.

[[Verlo en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: mira la vista previa por altura de capa. Los colores te enseñan dónde estás gastando el tiempo.$t$),
('cola', 12, 'Fallos y medidas', 'Has lavado la placa con alcohol y sigue sin pegar', 'Puede que solo hayas movido la grasa de sitio.',
$t$Hola, {nombre}:

Pasas el papel con alcohol.

La placa brilla.

Y la primera capa se despega igual.

El alcohol va bien para un repaso. Pero si hay grasa de los dedos, a veces solo la reparte.

Agua caliente, un poco de jabón de fregar, aclarar bien y secar con papel limpio. Y después, coger la placa por los bordes.

Es lo primero que yo miraría, porque es gratis.

Si después de eso sigue sin pegar, ya no es la limpieza. Puede ser la temperatura, la altura o el propio modelo. Mándame la foto si eres miembro Taller Pro y vamos descartando.

[[Quiero saber más]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: la zona donde siempre falla suele coincidir con la zona por donde coges la placa. Míralo.$t$),
('cola', 14, 'Miembros', 'Catorce respuestas y ninguna igual', 'Preguntar en internet es gratis. Hasta que cuentas las horas.',
$t$Hola, {nombre}:

Subes la foto de tu fallo a un grupo.

Uno dice que es humedad.

Otro, que es la temperatura.

El tercero te pregunta por qué no compraste otra impresora.

Al final tienes catorce opiniones y la misma pieza mal hecha.

No es mala gente. Es que cada uno responde con lo que le pasó a él.

En el Discord de los miembros Taller Pro la foto la miro yo, y te explico el porqué además del qué. Así la próxima vez lo reconoces tú.

[[Ver cómo funciona]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: en el grupo gratis también hay respuestas buenas. El trabajo es saber cuál de las catorce lo es.$t$),
('cola', 15, 'Laminado', 'El blanco te sale rosa', 'Después del rojo, claro.',
$t$Hola, {nombre}:

Una figura en rojo y blanco.

El rojo, perfecto.

El blanco, con cara de haber pillado frío.

Queda rojo dentro de la boquilla cuando empieza el blanco. La impresora purga, pero no lo suficiente para ese salto de color.

En Bambu Studio puedes subir el volumen de purga solo en ese cambio, de rojo a blanco. No hace falta subirlo en todos y llenar la papelera.

¿Cuánto? Lo justo, y eso se prueba. Si quieres que miremos tu modelo antes de gastar otra bobina, lo hacemos en el taller de miembros Taller Pro.

[[Te lo cuento en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: de claro a oscuro casi no hace falta purgar. El problema es siempre al revés.$t$),
('cola', 16, 'Diseño', 'Has borrado un boceto y se ha roto todo', 'Fusion 360 te lo pinta de amarillo y rojo.',
$t$Hola, {nombre}:

Llevas dos horas con una pieza.

Vuelves al principio, borras una línea que sobraba y la mitad del historial se llena de avisos.

Lo que hiciste después se apoyaba en esa línea.

No sigas borrando. Deshaz, edita el boceto en lugar de eliminarlo y cambia la medida que necesitabas. Lo que cuelga de él se actualizará solo.

Y si vas a tocar algo del principio, guarda antes una versión.

Diseñar bien es saber qué depende de qué. En un vídeo se puede explicar en general. Sobre tu archivo, lo vemos en el taller de los miembros Taller Pro.

[[Así es Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: pon nombre a los bocetos. «Boceto27» no le dice nada a nadie, y menos a ti dentro de un mes.$t$),
('cola', 17, 'Materiales', 'El PETG se ha llevado un trozo de placa', 'Pegar demasiado también es un fallo.',
$t$Hola, {nombre}:

Siempre luchas para que la pieza se pegue.

Hoy ha pegado de más.

Tiras. Haces palanca. Y sale con un trocito del recubrimiento de la placa.

El PETG se agarra muchísimo a las placas lisas. Ahí la barra de pegamento sirve para lo contrario de lo que crees: hace de capa intermedia y deja que se suelte.

Otra opción es usar la placa con textura y esperar a que se enfríe del todo.

Cada material tiene una de estas sorpresas, y suelen salir caras la primera vez. Los miembros Taller Pro pueden preguntar antes.

[[Ver qué incluye]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: si no sale, no hagas más fuerza. Déjala enfriar y vuelve luego.$t$),
('cola', 18, 'Fallos y medidas', 'A mitad de pieza, todo se ha corrido a un lado', 'Como si alguien le hubiera dado un golpe.',
$t$Hola, {nombre}:

La parte de abajo está bien.

La de arriba también.

Solo que no están una encima de la otra.

Es un salto de capa. El cabezal perdió la posición y siguió imprimiendo tan tranquilo.

Mira el borde donde cambió. Si hay una zona levantada o aplastada, la boquilla chocó con la propia pieza. Si está limpio, piensa en las correas o en algo que rozaba la impresora.

Son dos caminos muy distintos, y por eso conviene no empezar a apretar tornillos a ciegas.

Si estás en Taller Pro, me pasas la foto de ese borde y lo vemos.

[[Cómo te ayudo si eres miembro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: comprueba que el cable y el tubo de atrás no tropiecen con la pared.$t$),
('cola', 20, 'Mantenimiento', 'La boquilla también se gasta', 'Y no avisa.',
$t$Hola, {nombre}:

Las piezas ya no salen como antes.

No has cambiado nada. Mismo perfil, misma bobina.

¿Has impreso con fibra, con madera o con filamento que brilla en la oscuridad?

Esos materiales son como papel de lija. Van agrandando el agujero de la boquilla poco a poco. El laminador sigue creyendo que mide 0,4 y la realidad ya es otra.

Para abrasivos, boquilla de acero endurecido. Para lo demás, una de repuesto en el cajón y así comparas.

¿Es la boquilla o es otra cosa? Esa es la pregunta que me puedes hacer si eres miembro Taller Pro.

[[Ver el vídeo del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: imprime la misma pieza pequeña cada cierto tiempo y guárdala. En fila, el desgaste se ve solo.$t$),
('cola', 21, 'Laminado', 'Al 15 % o al 40 %, se rompe igual', 'El relleno no hace lo que crees.',
$t$Hola, {nombre}:

Quieres una pieza fuerte.

Subes el relleno.

Tarda el doble, pesa el doble y se rompe por la pared.

En muchas piezas la fuerza está fuera. Dos paredes más suelen aportar más que otro montón de relleno, y gastan menos.

Prueba con cuatro paredes y el relleno de siempre. Compara el peso y el tiempo en el laminador antes de imprimir.

Claro que depende de la pieza. Un soporte, un engranaje y una caja no sufren igual. ¿La tuya por dónde sufre? En el taller de Taller Pro lo miramos con ella delante.

[[Qué hay dentro del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: esta comparación es gratis. Solo tienes que laminar dos veces.$t$),
('cola', 22, 'Miembros', 'No es un curso', 'Y tampoco te voy a examinar.',
$t$Hola, {nombre}:

Un curso va de la lección 1 a la 30.

Tu problema está en la 17 y es viernes por la tarde.

Lo de los miembros funciona al revés. Empezamos por lo que te ha fallado hoy.

Una pieza que se despega. Un diseño que no cierra. Un ajuste que no entiendes. Me lo enseñas en el Discord privado y vamos a eso.

Para aprender en orden ya tienes los vídeos abiertos del canal. Son gratis y seguirán ahí.

Esto es para cuando el vídeo no habla de tu pieza. Está en los niveles Taller Pro.

[[Conoce Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: si nunca te atascas, no lo necesitas. Lo digo en serio.$t$),
('cola', 23, 'Diseño', 'Dibujas una caja y te sale una pared invisible', 'Mira cuánto mide de grosor.',
$t$Hola, {nombre}:

En pantalla hay una pared.

En la pieza, no.

El laminador la ha borrado sin decirte nada. Con una boquilla de 0,4 mm, una pared de 0,3 puede ser demasiado fina para dibujarla.

Diseña pensando en pasadas de boquilla. Una pared de 0,8 o de 1,2 mm sale limpia, porque caben dos o tres líneas justas.

Y revisa siempre la vista previa del laminador. El diseño te enseña lo que quieres. La vista previa, lo que vas a tener.

¿Diseñas tus propias piezas y se te atragantan? En el taller de miembros Taller Pro lo vemos sobre tu modelo.

[[Verlo en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: si no puedes engrosarla, busca en el laminador la opción de detectar paredes finas.$t$),
('cola', 24, 'Fallos y medidas', 'El tornillo no entra. El agujero mide lo que toca', 'Los agujeros impresos mienten.',
$t$Hola, {nombre}:

Pones un agujero de 4 mm para un tornillo de 4 mm.

No pasa.

Los agujeros pequeños salen más cerrados que en el diseño. El plástico tira hacia dentro en la curva y el círculo se queda corto.

Dale unas décimas de más. Para un paso libre, prueba con 0,3 o 0,4 mm y ajusta desde ahí con tu impresora.

Y si el tornillo tiene que agarrar en el plástico, entonces es al revés: un poco más pequeño que la rosca.

Cuando la pieza lleva seis agujeros, dos encajes y una tapa, las décimas se juntan. Esos son los diseños que da gusto repasar con otra persona. Lo hacemos en Taller Pro.

[[Quiero saber más]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: imprime solo la zona del agujero. Dos minutos y sales de dudas.$t$),
('cola', 26, 'Materiales', 'Se ha partido dentro del tubo', 'Y ahora hay que sacarlo.',
$t$Hola, {nombre}:

Vas a cambiar de bobina.

Oyes un clic.

El filamento se ha partido dentro y no lo alcanzas con nada.

El PLA húmedo o viejo se vuelve quebradizo. Coge un trozo de la bobina y dóblalo con los dedos. Si se parte en seco sin doblarse, no lo metas en la máquina.

Es una comprobación de tres segundos que te ahorra desmontar tubos.

Y si ya está atascado, no lo empujes con otro filamento a lo loco. Mira primero en qué tramo está. Si te pierdes ahí, en Taller Pro me lo enseñas y te digo por dónde seguir.

[[Ver cómo funciona]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: desecha los primeros metros. Muchas veces la bobina está bien por dentro.$t$),
('cola', 27, 'Laminado', 'Los soportes tardan más que la pieza', 'Gírala.',
$t$Hola, {nombre}:

Laminas y miras el desglose.

La figura, tres horas.

Los soportes, cuatro.

Antes de tocar ningún ajuste, prueba a girar el modelo. Túmbalo. Ponlo boca abajo. Inclínalo.

Cada vez que lo gires, mira qué partes quedan en el aire. A menudo hay una postura en la que casi todo se sostiene solo.

Y si no la hay, se corta en dos y se pega. Parece más trabajo y suele ser menos.

Encontrar la postura es ojo, y el ojo se entrena viendo muchas piezas. En el Discord de los miembros Taller Pro puedes enseñar la tuya.

[[Te lo cuento en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: la cara que toca el soporte es siempre la más fea. Que sea la que no se ve.$t$),
('cola', 28, 'Miembros', '«Es que yo soy muy novato»', 'Mejor. Menos manías que quitar.',
$t$Hola, {nombre}:

A lo mejor no preguntas por vergüenza.

Porque crees que es una tontería, o porque en los foros contestan mal.

Mira, casi todos los fallos de los primeros meses son los mismos. Una placa sucia, una bobina húmeda, un perfil que no toca. No son tonterías. Son cosas que nadie te ha contado.

En el Discord de los miembros Taller Pro puedes preguntar eso. También cómo se quita una pieza de la placa o qué significa una palabra.

No hace falta saber los nombres. Con una foto y «me pasa esto» vamos sobrados.

[[Así es Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: el que lleva años imprimiendo también pregunta. Solo que pregunta cosas más raras.$t$),
('cola', 29, 'Diseño', 'Has puesto el imán al revés', 'Y ya está dentro de la pieza.',
$t$Hola, {nombre}:

Una caja con cierre magnético.

Pausas la impresión, metes los imanes y sigues.

Al terminar, la tapa no se cierra. Sale volando.

Los polos estaban cambiados.

Marca con rotulador la cara que mira hacia arriba en cada imán, antes de empezar. Y comprueba las dos mitades fuera de la pieza, acercándolas con la mano.

En el diseño, deja un hueco algo mayor que el imán y ponle techo encima. Si sobresale, la boquilla se lo lleva por delante.

Los proyectos con piezas metidas dentro tienen varias trampas así. En los niveles Taller Pro puedes enseñarme el diseño antes de imprimirlo.

[[Ver qué incluye]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: el calor debilita los imanes. Con materiales de alta temperatura, pégalos después.$t$),
('cola', 30, 'Laminado', 'Esa vibración junto a las esquinas', 'Como ondas en el agua.',
$t$Hola, {nombre}:

Pasa el dedo por la pared, justo después de una esquina.

¿Notas unas ondas suaves que se van apagando?

El cabezal frena, gira y todo tiembla un poco. Ese temblor queda dibujado en la pieza.

Primero, lo tonto: ¿la mesa se mueve? Pon la mano encima mientras imprime. Muchas ondas vienen de ahí.

Después, baja la velocidad solo en la pared exterior. El resto puede seguir rápido, que no se ve.

Con eso suele mejorar. Cuando no mejora, hay que mirar la máquina, y ahí ayuda enseñársela a alguien. En Taller Pro puedes hacerlo.

[[Cómo te ayudo si eres miembro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: una baldosa pesada debajo de la impresora hace más de lo que parece.$t$),
('cola', 32, 'Fallos y medidas', 'La pieza que imprime en el aire', 'Tu impresora no sabe que ha fallado.',
$t$Hola, {nombre}:

Se ha terminado el trabajo. Eso dice la pantalla.

Abres la puerta y hay media pieza.

La boquilla siguió moviéndose, capa a capa, sin soltar plástico. Puede ser un nudo en la bobina, un atasco o un filamento comido por el engranaje.

Tira del filamento con la mano. Si la bobina no gira suelta, ya lo tienes: era un nudo.

Si gira bien, saca el filamento y mira la punta. Un mordisco en forma de media luna te dice que el engranaje patinó. Y la siguiente pregunta es por qué.

Las siguientes preguntas son las que cuestan. Los miembros Taller Pro me las pueden hacer a mí.

[[Ver el vídeo del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: no sueltes nunca la punta de una bobina. Ahí nacen todos los nudos.$t$),
('cola', 33, 'Miembros', 'YouTube ya tiene un vídeo sobre eso', 'Seguro. ¿Cuál de los doscientos?',
$t$Hola, {nombre}:

Buscas tu fallo.

Salen doscientos vídeos.

Ves tres. Uno usa otra impresora. Otro, una versión antigua del laminador. El tercero va de algo que se parece, pero no es.

Cuarenta minutos después sigues con la pieza en la mano.

Un vídeo se graba para todos. El mío también. No puede saber qué bobina tienes puesta.

Por eso existe la otra parte: tú enseñas tu pieza y yo te contesto a ti. Está en los niveles Taller Pro de la membresía.

[[Qué hay dentro del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: sigue viendo vídeos, claro. Los míos, a ser posible.$t$),
('cola', 34, 'Materiales', 'El TPU no quiere salir', 'Se dobla antes de llegar.',
$t$Hola, {nombre}:

Quieres una funda blanda.

Cargas el TPU y se hace un acordeón dentro del engranaje.

Es blando. Empujarlo es como empujar un cordón por un tubo: si vas rápido o hay rozamiento, se arruga.

Imprime despacio, sécalo antes y usa el soporte de bobina externo. El TPU corriente no es para el AMS.

Y no pongas mucha retracción, que cada tirón es una ocasión para que se atasque.

Con el primer TPU casi todos terminamos con un nudo. Con el segundo ya sale. Si quieres saltarte el primero, entra en Taller Pro y me cuentas qué vas a hacer.

[[Conoce Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: el número de dureza importa. Cuanto más bajo, más blando y más difícil.$t$),
('cola', 35, 'Laminado', 'La tapa sale con agujeros', 'Le falta techo.',
$t$Hola, {nombre}:

Los laterales, perfectos.

Y arriba, una superficie con huecos, como si se hubiera quedado sin plástico al final.

Lo que ves es el relleno asomando. Encima de los huecos del relleno, las primeras capas de techo cuelgan. Si hay pocas, no llegan a cerrar.

Sube las capas superiores. Con capa de 0,2 mm, cinco es un buen punto de partida.

Si ya tienes cinco y sigue igual, prueba con un poco más de relleno para que el techo tenga donde apoyarse.

¿Y si tampoco? Entonces el fallo es otro que se disfraza de este. Pasa a menudo, y por eso en Taller Pro miramos la foto antes de tocar nada.

[[Verlo en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: el planchado no tapa agujeros. Alisa lo que ya está cerrado.$t$),
('cola', 36, 'Diseño', 'Se ha roto la pestaña del cierre', 'A la tercera vez de abrirla.',
$t$Hola, {nombre}:

Una caja con pestaña. Clic. Qué gusto.

La abres. Clic.

La abres otra vez. Crac.

Las pestañas trabajan doblándose. Si las capas quedan cruzadas en la zona que dobla, se separan.

Imprime esa parte tumbada. Hazla más larga y más fina en la punta, y redondea la base, que es donde se concentra el esfuerzo.

El PLA además aguanta mal que lo doblen muchas veces. El PETG lleva mejor ese trabajo.

Material, postura y forma. Las tres cosas a la vez. Diseñar cierres es de lo más bonito y de lo más frustrante, y en Taller Pro se hace en compañía.

[[Quiero saber más]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: imprime solo la pestaña y su hueco. No hace falta toda la caja para saber si funciona.$t$),
('cola', 38, 'Fallos y medidas', 'La peor parte es la que mira hacia abajo', 'Voladizos con barba.',
$t$Hola, {nombre}:

Por arriba, una pieza de catálogo.

Le das la vuelta y tiene barba.

Cada capa necesita apoyarse en la anterior. Cuando el saliente pasa de unos 45 grados, la línea nueva queda medio en el aire y se descuelga.

Más ventilación y menos velocidad en los voladizos ayudan. Si diseñas tú, cambia la curva de abajo por un chaflán recto. Se imprime limpio y sin soportes.

Es de esos detalles que separan una pieza que se puede enseñar de una que se queda en el cajón.

¿Tienes alguna en el cajón? En Taller Pro la rescatamos.

[[Ver cómo funciona]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: imprime una prueba de voladizos una vez. Sabrás hasta dónde llega tu impresora sin ayuda.$t$),
('cola', 39, 'Mantenimiento', 'La máquina suena distinta', 'Hazle caso.',
$t$Hola, {nombre}:

Un quejido al subir.

Un crujido en una esquina.

Todavía imprime bien, así que lo dejas pasar.

Las impresoras avisan por el oído antes que por la pieza. Casi siempre es suciedad o falta de grasa en los husillos y las guías.

Limpia el polvo viejo antes de engrasar. Si pones grasa nueva sobre la sucia, haces una pasta que raspa.

Y mira en la guía del fabricante qué va en cada sitio, porque no todo lleva lo mismo.

Si después sigue sonando, graba diez segundos con el móvil. En el Discord de Taller Pro ese vídeo dice mucho más que «hace un ruido raro».

[[Te lo cuento en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: apunta la fecha del último engrase con cinta en la propia impresora.$t$),
('cola', 40, 'Laminado', 'El modelo descargado mide como una hormiga', 'No está roto. Está en pulgadas.',
$t$Hola, {nombre}:

Abres el archivo.

La placa parece vacía.

Haces zoom y ahí está, un punto diminuto en el centro.

El STL no guarda la unidad de medida. Si el autor trabajó en pulgadas, tu laminador lee esos números como milímetros.

Escálalo al 2540 % y tendrá su tamaño.

Hay más sorpresas en los modelos descargados. Agujeros en la malla, caras del revés, piezas que flotan. Algunas se arreglan con un clic y otras te comen la tarde.

En Taller Pro me puedes pasar el modelo rebelde y vemos si merece la pena arreglarlo.

[[Así es Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: si sale gigante en vez de diminuto, es lo mismo al revés.$t$),
('cola', 41, 'Miembros', 'Lo que cuesta una pieza que falla', 'No es el filamento.',
$t$Hola, {nombre}:

Haz la cuenta de la última que tiraste.

El plástico, poca cosa.

Luego están las horas de máquina. El rato que estuviste buscando qué pasaba. La segunda prueba. La tercera.

Y las ganas, que también se gastan.

La membresía no evita que falles. Lo que hace es acortar el tramo entre «ha salido mal» y «ya sé por qué».

Me mandas la foto, la miramos y vuelves a imprimir sabiendo qué cambias. Eso va en los niveles Taller Pro.

[[Ver qué incluye]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: el precio lo ves al pulsar «Unirme». Compáralo con lo que te cuesta tu próximo fallo.$t$),
('cola', 42, 'Diseño', 'Has diseñado media hora para mover una pared', 'Con un número habría bastado.',
$t$Hola, {nombre}:

«Lo quiero un poco más ancho.»

Y te toca rehacer el dibujo entero.

Eso pasa cuando las medidas están escritas a mano en cada sitio.

En Fusion 360 puedes crear un parámetro, llamarlo «ancho» y usarlo en todas partes. Cambias un número y la pieza se ajusta.

Empieza con tres: ancho, alto y grosor. No necesitas más para notar la diferencia.

Lo difícil es decidir qué depende de qué cuando la pieza se complica. Ese rato delante del diseño lo compartimos en Taller Pro.

[[Cómo te ayudo si eres miembro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: el grosor de la pared, siempre como parámetro. Es lo que más vas a cambiar.$t$),
('cola', 44, 'Materiales', 'Pesa la bobina antes de empezar', 'Antes de que se acabe a las tres de la mañana.',
$t$Hola, {nombre}:

Queda poco filamento.

«Llega seguro», piensas.

No llega.

El laminador te dice los gramos que necesita la pieza. Pesa la bobina en la báscula de la cocina y resta lo que pesa el carrete vacío.

Ya no hay que adivinar.

Y no apures. Deja margen para la purga y para los últimos metros, que a veces van enganchados.

Estas costumbres pequeñas ahorran más dinero que cualquier oferta de filamento. En Taller Pro hablamos de los ajustes, y también de esto.

[[Ver el vídeo del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: cuando termines una bobina, pesa el carrete vacío y apúntalo. La próxima de esa marca ya la tienes hecha.$t$),
('cola', 45, 'Laminado', '¿Por qué se ve el relleno desde fuera?', 'Hay un dibujo en tu pared.',
$t$Hola, {nombre}:

Luz de lado.

Y aparece una rejilla en una pared que debería ser lisa.

El relleno empuja desde dentro. Si la pared es fina, se marca.

Tienes tres salidas. Una pared más. Un relleno que no golpee tanto el borde. O imprimir antes las paredes que el relleno.

Empieza por la pared extra. Es la que menos efectos raros trae.

Cambiar una cosa arregla otra y a veces estropea una tercera. Es la gracia y la desgracia de los laminadores. Con un miembro Taller Pro lo miro sobre su archivo y no sobre la teoría.

[[Qué hay dentro del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: en colores oscuros y brillantes se nota el doble. En mate, casi nada.$t$),
('cola', 46, 'Fallos y medidas', 'Las piezas articuladas salen soldadas', 'Un dragón de una sola pieza. Literalmente.',
$t$Hola, {nombre}:

Tenía que moverse.

Lo coges, lo doblas y no pasa nada.

Aprietas un poco más y se parte por el cuello.

Las articulaciones se imprimen con un hueco muy justo. Si la primera capa se aplasta, ese hueco se cierra justo en la base y todo queda pegado.

Activa la compensación de pie de elefante en el laminador y no reduzcas el modelo.

Si ya está impreso, caliéntalo un poco con las manos y mueve cada unión despacio. A veces cede.

Si se te resiste siempre el mismo dragón, tráelo. En el taller de miembros Taller Pro los casos difíciles son bienvenidos.

[[Conoce Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: prueba primero con dos eslabones. Un dragón entero es una prueba muy cara.$t$),
('cola', 47, 'Miembros', '¿Y si me apunto y no me convence?', 'Pues te vas.',
$t$Hola, {nombre}:

Es una pregunta justa.

La membresía es de YouTube. Se paga cada mes y la cancelas tú, desde tu cuenta, cuando quieras.

No tienes que escribirme ni darme explicaciones.

Prueba un mes. Trae ese fallo que llevas arrastrando desde hace semanas y mira si te sirve.

Si te sirve, te quedas. Y si no, seguimos igual que ahora: tú viendo los vídeos y yo haciéndolos.

Elige uno de los niveles Taller Pro si lo que buscas es ayuda con tus piezas. El básico es para apoyar al canal.

[[Verlo en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: no te apuntes por si acaso. Apúntate el día que tengas algo que resolver.$t$),
('cola', 48, 'Laminado', 'Nadie mira la vista previa', 'Y ahí estaba el fallo, en grande.',
$t$Hola, {nombre}:

Laminar. Enviar. Marcharse.

Tres horas después descubres una zona imprimiéndose en el aire.

Estaba en la pantalla desde el principio.

Antes de enviar, mueve la barra lateral de abajo arriba, sin prisa. Busca tres cosas: islas que aparecen de la nada, paredes que desaparecen y zonas pintadas como voladizo.

Es medio minuto.

Con el tiempo aprendes a verlo de un vistazo. Hasta entonces, si algo te da mala espina y eres Taller Pro, haz una captura y me la enseñas antes de gastar material.

[[Quiero saber más]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: para la primera capa, haz zoom de verdad. Ahí se decide casi todo.$t$),
('cola', 50, 'Diseño', 'Un logo precioso que no se puede leer', 'A tamaño real, medio milímetro.',
$t$Hola, {nombre}:

En la pantalla ocupa medio monitor.

En la pieza, mide lo mismo que una lenteja.

Diseñamos con zoom y se nos olvida. Pon la vista a tamaño real, o recorta un papel con la medida, y mira si lo leerías en la mano.

Letras gruesas, sin adornos y con espacio entre ellas. Si el trazo mide menos que la boquilla, desaparecerá.

Y si el tamaño no se puede cambiar, prueba a hundirlas en vez de levantarlas. A veces aguantan mejor.

¿Tienes un logo complicado para un regalo o un encargo? En Taller Pro lo adaptamos juntos.

[[Ver cómo funciona]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: imprime solo el logo sobre una plaquita. Cinco minutos y sabes si vale.$t$),
('cola', 51, 'Miembros', 'Dentro del taller hay tres cosas', 'Sin letra pequeña.',
$t$Hola, {nombre}:

Te lo resumo.

- Un Discord privado donde mandas la foto de tu fallo.
- Explicaciones paso a paso, y en vídeo cuando hace falta.
- Directos solo para miembros.

Eso está en los niveles Taller Pro.

¿Para quién es? Para el que ya tiene la impresora, imprime a menudo y está cansado de resolverlo todo a base de tirar plástico.

¿Para quién no? Para quien imprime un llavero al año. Con los vídeos gratis va de sobra.

[[Te lo cuento en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: el nivel Primera Capa es otra cosa. Sirve para apoyar el canal, con insignia y emojis.$t$),
('cola', 52, 'Materiales', 'Has cambiado de marca y ya nada encaja', 'Mismo PLA. O eso ponía.',
$t$Hola, {nombre}:

Se acaba la bobina de siempre.

Compras otra, más barata.

Mismos ajustes, misma pieza. Y sale con grumos.

Dos PLA de marcas distintas no fluyen igual. Incluso dos colores de la misma marca pueden cambiar.

Dedícale una calibración de flujo a cada filamento nuevo. Guarda el resultado como un perfil con su nombre y no tendrás que volver a pensarlo.

Pero hay que saber leer esa prueba. ¿Cuál de los cuadraditos es el bueno? Si dudas y estás en Taller Pro, le haces una foto y lo decidimos.

[[Así es Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: escribe la fecha en la bobina cuando la abras. Luego lo agradeces.$t$),
('cola', 53, 'Fallos y medidas', 'La torre se ha derretido', 'Una pieza finita y alta.',
$t$Hola, {nombre}:

Abajo va bien.

Arriba, donde se hace estrecha, parece una vela gastada.

La boquilla vuelve a la misma zona antes de que la capa anterior se haya enfriado. Plástico blando sobre plástico blando.

Hay un truco sencillo: imprime dos a la vez, separadas. Mientras hace una, la otra descansa.

También puedes subir el tiempo mínimo por capa. El laminador frenará solo donde haga falta.

Es un fallo fácil cuando lo reconoces. El trabajo está en reconocerlo, y eso es lo que te llevas de Taller Pro: la próxima vez ya no preguntas.

[[Ver qué incluye]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: si no necesitas dos piezas, pon al lado un cilindro cualquiera de la misma altura.$t$),
('cola', 54, 'Laminado', 'Cuelga hilos como una araña', 'No todos los hilos son iguales.',
$t$Hola, {nombre}:

Dos columnas y una telaraña en medio.

Antes de tocar nada, míralos de cerca.

Si son finísimos, como pelo, suelen ser de humedad o de un poco de exceso de temperatura. Si son gordos o con bolitas, la boquilla está goteando en los viajes.

Los primeros se van secando la bobina y bajando cinco grados. Los segundos piden mirar la retracción y el recorrido.

¿Ves? El mismo nombre para dos problemas. Con «me salen hilos» no se puede acertar. Con una foto de cerca, bastante más. Las fotos, en el taller de Taller Pro.

[[Cómo te ayudo si eres miembro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: un golpe de aire caliente quita los más finos. Con cuidado y sin quedarte parado.$t$),
('cola', 56, 'Diseño', 'Dos colores sin torre de purga', 'Pon el texto boca abajo.',
$t$Hola, {nombre}:

Un cartel blanco con letras negras.

Si las letras están arriba, cada capa con dos colores es un cambio más.

Dale la vuelta al diseño. Letras en la cara que toca la placa, a ras, y de solo dos o tres capas de alto.

La impresora cambia de color unas pocas veces y sigue con un único filamento hasta el final. Y la cara queda con la textura de la placa, que es la más bonita.

El color se decide diseñando. En el laminador ya llegas tarde.

¿Tienes un encargo con colores? Enséñamelo en Taller Pro antes de preparar el archivo.

[[Ver el vídeo del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: en el laminador, mira la pieza desde abajo. Si desde ahí se lee bien, está bien puesta.$t$),
('cola', 57, 'Miembros', 'El precio de lanzamiento', 'Sin cuenta atrás ni relojes en rojo.',
$t$Hola, {nombre}:

Hay cuatro niveles en la membresía.

Uno se llama Taller Pro-Oferta inicial. Es el precio de lanzamiento de Taller Pro.

¿Por qué existe? Porque el taller está empezando, y los primeros entran por menos.

No te voy a poner un reloj. Si hoy no te viene bien, no pasa nada.

Pero si llevas tiempo pensándolo y tienes una pieza que se te resiste, este nivel es el más sensato para probar.

[[Qué hay dentro del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: los precios de cada nivel salen al pulsar «Unirme», debajo del vídeo.$t$),
('cola', 58, 'Laminado', 'Una pieza grande, dos horas de menos', 'Cambia la boquilla.',
$t$Hola, {nombre}:

Un macetero enorme.

Diecinueve horas.

Subes la velocidad y ganas poco, porque el plástico no da más de sí.

Con una boquilla de 0,6 mm cada pasada es más ancha y puedes usar capas más altas. En piezas grandes y sin detalle, el tiempo baja mucho.

A cambio pierdes finura en letras y esquinas. En un macetero nadie lo va a echar en falta.

Recuerda cambiarla también en el laminador, o saldrá un desastre.

¿Cuándo compensa? Depende de lo que imprimas. Cuéntamelo en el Discord de los miembros Taller Pro.

[[Conoce Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: la 0,6 además se atasca menos con filamentos que llevan partículas.$t$),
('cola', 59, 'Fallos y medidas', 'Los bordes salen hinchados', 'Tus esquinas tienen mofletes.',
$t$Hola, {nombre}:

Un cubo tendría que tener esquinas.

El tuyo tiene bultitos.

Cuando el cabezal frena en la esquina, el plástico que viene con presión sigue saliendo. Y se acumula ahí.

Las impresoras modernas lo compensan solas si están calibradas para ese filamento. En Bambu Studio es la calibración de dinámica de flujo.

Hazla al estrenar una bobina o al cambiar de boquilla.

Si la has hecho y siguen los mofletes, hay que mirar el flujo y la velocidad. En ese orden, y con la pieza delante. Eso lo hacemos en Taller Pro.

[[Verlo en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: mira la esquina con la uña antes que con los ojos. Se nota antes.$t$),
('cola', 60, 'Mantenimiento', 'El AMS no recoge el filamento', 'Lo intenta, lo intenta y se rinde.',
$t$Hola, {nombre}:

La pantalla pide que retires el filamento a mano.

Otra vez.

Antes de desmontar el AMS, mira la punta. ¿Está cortada limpia o estirada como un chicle?

Si está estirada, la cuchilla del cabezal puede estar gastada. Es una pieza pequeña y barata que casi nadie sabe que existe.

Si la punta está bien, revisa los tubos. Con el uso se rayan por dentro y el filamento roza más.

Primero lo barato y luego lo demás. Ese orden vale dinero, y en Taller Pro te ayudo a seguirlo con tu caso.

[[Quiero saber más]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: las bobinas de cartón sueltan polvo y a veces patinan. Comprueba que giran bien.$t$),
('cola', 62, 'Materiales', 'Pegaste las dos mitades y se nota', 'Hay una línea que lo cruza todo.',
$t$Hola, {nombre}:

Una figura demasiado grande. La cortas en dos.

La pegas con cuidado.

Y queda la cicatriz.

El truco está en cortar por donde ya hay una línea. Un cinturón, el borde de una manga, el cambio de color. El ojo no la busca ahí.

Usa los conectores de la herramienta de corte de Bambu Studio para que las mitades no bailen. Lija un poco las caras, pega con poco adhesivo y aprieta.

Elegir el corte es lo que cambia el resultado. Si tienes un modelo grande entre manos, en Taller Pro buscamos por dónde partirlo.

[[Ver cómo funciona]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: prueba el encaje sin pegamento. Con pegamento ya es tarde.$t$),
('cola', 63, 'Laminado', 'Le has dicho que tenía otra placa', 'Y te ha creído.',
$t$Hola, {nombre}:

Todo limpio, todo nivelado, buen filamento.

No pega.

Mira arriba, en el laminador, qué tipo de placa has elegido. Cada una lleva su temperatura. Si tienes puesta la de textura y le dices que es la fría, la cama no calentará lo que debe.

Es un desplegable pequeño. Se cambia sin querer y nadie vuelve a mirarlo.

Me gusta este fallo porque enseña algo: muchas averías son una casilla.

Encontrar la casilla es otra historia. Hay cientos. En Taller Pro te ayudo a buscar la tuya.

[[Te lo cuento en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: guarda el proyecto con la placa correcta y no tendrás que acordarte.$t$),
('cola', 64, 'Diseño', 'La rosca no gira', 'Entra media vuelta y se clava.',
$t$Hola, {nombre}:

Un bote con tapa de rosca.

En el programa, perfecto.

En la mano, se atasca a la media vuelta.

Las roscas necesitan aire por los lados. Si el diseño no lleva holgura, dos superficies rugosas se frotan y se bloquean.

Imprímela de pie, con el eje hacia arriba. Da unas décimas de margen y haz el paso ancho, que los hilos finos salen mal.

Y achaflana la entrada. La rosca entrará recta sola.

La holgura exacta sale probando. En Taller Pro te ayudo a que las pruebas sean dos y no doce.

[[Así es Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: si chirría pero gira, dale unas vueltas de ida y vuelta. Se asienta.$t$),
('cola', 65, 'Miembros', 'Se lo preguntaste a la inteligencia artificial', 'Y te contestó muy segura.',
$t$Hola, {nombre}:

Le describes el fallo.

En dos segundos tienes una lista de nueve causas posibles.

Todas razonables. Ninguna descartada.

La lista ya la tenías. Lo que te falta es saber cuál es la tuya.

Eso se ve en la pieza. En cómo brilla la capa, en dónde empieza la marca, en si se repite a la misma altura. Y para saber qué mirar hace falta haber tenido piezas en la mano.

Los miembros Taller Pro me enseñan la foto y hablamos de esa pieza, no de nueve.

[[Ver qué incluye]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: usa la IA para aprender palabras. Te vendrá bien para buscar y para preguntar.$t$),
('cola', 66, 'Fallos y medidas', 'El puente se ha caído', 'Entre dos columnas no había nada.',
$t$Hola, {nombre}:

Dos torres y un techo entre ellas.

El techo cuelga como una hamaca.

Un puente se imprime en el aire. La línea va de un lado al otro y tiene que enfriarse antes de caerse.

Todo el ventilador, poca velocidad y un poco menos de flujo en los puentes. En distancias cortas suele bastar.

Si diseñas tú, acorta la distancia. Un chaflán a cada lado y el hueco se queda en la mitad.

Cuando no basta, hay que elegir entre soporte y rediseño. Ese tipo de decisión es la que vemos en Taller Pro, con el modelo abierto.

[[Cómo te ayudo si eres miembro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: gira la pieza 90 grados en la vista previa. A veces el puente deja de existir.$t$),
('cola', 68, 'Laminado', 'Arriba parece un campo arado', 'Hay una plancha escondida en el laminador.',
$t$Hola, {nombre}:

La superficie de arriba se ve a rayas.

Es normal. Son las pasadas de la boquilla.

Si la pieza es plana por arriba, activa el planchado. La boquilla vuelve a pasar, caliente y casi sin plástico, y alisa.

Úsalo en tapas, carteles y placas con nombre. En superficies curvas no sirve y solo alarga la impresión.

A veces, en lugar de alisar, deja arañazos o grumos. Entonces toca ajustar el flujo del planchado, y son cambios muy pequeños.

Esos cambios pequeños, con tu pieza en la foto, son lo que vemos en Taller Pro.

[[Ver el vídeo del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: también puedes imprimirla boca abajo y que la placa haga el trabajo.$t$),
('cola', 69, 'Miembros', '¿Vas a vender ese modelo? Mira esto antes', 'Que sea gratis no significa que sea tuyo.',
$t$Hola, {nombre}:

Descargas un modelo chulo.

Lo imprimes. A la gente le gusta. Te piden tres.

Antes de cobrar, abre la página del modelo y busca la licencia. Muchas permiten imprimirlo para ti y prohíben venderlo. Otras lo permiten si pagas al autor.

La salida más limpia es diseñar lo tuyo. Al principio cuesta. Luego nadie te puede decir nada, y además no lo tiene otro.

Si quieres dar ese paso y pasar de descargar a diseñar, en Taller Pro puedes traer tu primera pieza y la vamos sacando.

[[Qué hay dentro del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: los personajes de películas y juegos tienen dueño, aunque el modelo lo haya hecho un aficionado.$t$),
('cola', 70, 'Diseño', 'El tornillo se ha pasado de rosca', 'El plástico no perdona la segunda vez.',
$t$Hola, {nombre}:

Atornillas. Bien.

Desatornillas para cambiar una pila.

Vuelves a atornillar y gira en vacío.

El hilo que el tornillo hizo en el plástico se ha roto. Si la pieza se va a abrir más de dos o tres veces, pon insertos de latón. Se calientan con un soldador y quedan clavados.

En el diseño, el agujero tiene que ser algo más pequeño que el inserto, según la medida que da el fabricante, y con pared alrededor.

Es barato y la pieza pasa a parecer de tienda.

¿Primera vez con insertos? Enséñame el diseño en Taller Pro y te ahorras agujerear dos veces.

[[Conoce Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: empuja despacio y recto. El último milímetro, mejor con algo plano y frío.$t$),
('cola', 71, 'Materiales', 'El PLA se atasca solo en verano', 'Abre la puerta.',
$t$Hola, {nombre}:

En invierno, sin problemas.

Llega el calor y la impresora se atasca a mitad de pieza.

El PLA se ablanda pronto. Si el interior está cerrado y caliente, se reblandece antes de llegar a la boquilla y hace tapón.

Con PLA, abre la puerta o quita la tapa. Así de simple.

Con ABS o ASA es justo lo contrario: cerrado, para que no se agriete.

Un mismo gesto arregla un material y estropea otro. Por eso los consejos sueltos fallan tanto, y por eso en Taller Pro pregunto primero qué tienes cargado.

[[Verlo en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: si se atasca siempre a partir de la segunda hora, sospecha del calor.$t$),
('cola', 72, 'Laminado', 'Falla una pieza y se lleva a las otras nueve', 'Hay un botón para eso.',
$t$Hola, {nombre}:

Diez llaveros en la placa.

El número cuatro se despega.

La boquilla lo arrastra, se enreda con el cinco, y adiós a todos.

En las Bambu Lab puedes saltar un objeto durante la impresión, desde la pantalla o el móvil. Quitas el malo y los demás siguen.

Pero tienen que estar en la placa como objetos separados. Si los importaste como uno solo, no podrás.

Es un detalle de preparación que te puede salvar una tarde. Hay muchos así, y nadie los pone todos juntos. En Taller Pro van saliendo con los casos de cada uno.

[[Quiero saber más]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: mira la cámara a los diez minutos. Casi todo lo que se va a soltar ya da señales.$t$),
('cola', 74, 'Fallos y medidas', 'Líneas sueltas en la primera capa', 'Como espaguetis mal puestos en fila.',
$t$Hola, {nombre}:

Paras la impresión a los dos minutos y miras.

Las líneas están una al lado de otra, pero no se tocan.

La boquilla va demasiado alta. Tienen que juntarse y quedar un poco aplastadas.

El caso contrario también existe. Si ves surcos y bordes levantados, va demasiado baja.

Aprende a distinguir esas dos imágenes y habrás resuelto media vida con la impresora.

¿Dudas entre una y otra? Es lógico, al principio se parecen. Haz la foto con luz de lado y súbela al Discord de Taller Pro.

[[Ver cómo funciona]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: imprime un cuadrado de una sola capa. No hace falta arriesgar una pieza entera para mirar esto.$t$),
('cola', 75, 'Miembros', 'No tengo tiempo para esto', 'Justo por eso.',
$t$Hola, {nombre}:

Trabajas. Tienes mil cosas.

Te quedan dos ratos a la semana para la impresora.

Y uno se te va en averiguar por qué ha fallado el anterior.

Si tuvieras todo el tiempo del mundo, no me necesitarías. Probarías veinte cosas y una funcionaría.

Cuando el tiempo es poco, lo que interesa es probar primero lo que más probabilidades tiene. Eso es lo que hago con tu foto delante: ordenar la lista.

No hay clases a una hora ni deberes. Dejas tu duda en el Discord y vuelves cuando puedas. Está en los niveles Taller Pro.

[[Te lo cuento en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: los vídeos del canal también están pensados para ratos cortos. Empieza por ahí si quieres.$t$),
('cola', 76, 'Diseño', 'El agujero de la pared sale ovalado', 'Haz una gota.',
$t$Hola, {nombre}:

Un agujero en una pared vertical.

Debería ser redondo. Por arriba se descuelga y queda como un huevo.

La parte de arriba del círculo se imprime en el aire.

Hay un remedio muy viejo: diseña el agujero en forma de gota, con la punta hacia arriba. Se sostiene solo y el tornillo pasa igual.

Si queda a la vista y no te gusta la punta, córtala plana.

No es bonito de dibujar, pero es de lo primero que hace quien diseña para imprimir. Hay unos cuantos trucos así, y en Taller Pro salen cuando enseñas tu pieza.

[[Así es Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: por debajo de unos 6 mm no suele hacer falta. Prueba antes de complicarte.$t$),
('cola', 77, 'Laminado', 'Esconde la purga dentro de la pieza', 'Nadie lo va a saber.',
$t$Hola, {nombre}:

Cambio de color. Purga. Otro cambio. Otra purga.

Y un montón de churros en el suelo.

Parte de ese plástico se puede aprovechar. En Bambu Studio puedes pedir que purgue en el relleno, donde no se ve.

Funciona bien si la pieza tiene relleno suficiente y paredes que no transparenten. Con blanco y paredes finas, el color de dentro se nota.

También puedes purgar en otro objeto que te dé igual de qué color salga.

¿En tu modelo compensa? Hay que mirarlo antes de laminar, y en los niveles Taller Pro lo miramos.

[[Ver qué incluye]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: compara los gramos con la opción puesta y quitada. El número te convence solo.$t$),
('cola', 78, 'Materiales', 'El estante se ha ido doblando', 'Aguantaba. Hasta que dejó de aguantar.',
$t$Hola, {nombre}:

El primer día sostenía los libros.

Al mes, está torcido.

No se ha roto. El PLA cede poco a poco cuando soporta peso de forma constante. Se va estirando sin que lo veas.

Para cargas fijas, diseña con más grosor del que parece necesario, añade una escuadra por debajo y elige un material que aguante mejor.

Y si alguien puede hacerse daño cuando falle, no lo hagas de plástico. Un tornillo y un soporte de metal cuestan poco.

Saber cuándo no imprimir algo también es parte del oficio. Esas dudas también caben en Taller Pro.

[[Cómo te ayudo si eres miembro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: mira tus soportes de pared de vez en cuando. Avisan antes de caer.$t$),
('cola', 80, 'Fallos y medidas', 'Una grieta que cruza la pared', 'Nadie la ha tocado.',
$t$Hola, {nombre}:

Sacas la pieza de ABS.

Tiene una raja horizontal de lado a lado.

No es un golpe. Se ha enfriado demasiado rápido y las capas se han separado solas.

Impresora cerrada, ventilador al mínimo y paciencia antes de abrir la puerta. Déjala bajar de temperatura con la pieza dentro.

Y ventila la habitación después, que el ABS y el ASA sueltan vapores que no conviene respirar.

Si la pieza es grande, puede agrietarse igual. Ahí toca decidir si cambiar de material o de diseño. Lo hablamos en el taller de Taller Pro, con la pieza y su uso delante.

[[Ver el vídeo del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: pregúntate si de verdad necesitas ABS. Muchas veces el PETG te sobra.$t$),
('cola', 81, 'Mantenimiento', 'Un ventilador lleno de pelusa', 'No hace ruido. Hace piezas feas.',
$t$Hola, {nombre}:

Voladizos caídos. Puentes que cuelgan.

Has revisado todos los ajustes y están bien.

Mira el ventilador que enfría la pieza. Con el tiempo coge polvo y pelos de filamento. Sigue girando, pero ya no sopla igual.

Apaga la impresora, espera a que se enfríe y límpialo con un pincel suave. Sujeta las aspas para que no giren.

Un minuto, cada par de meses.

Cuando los ajustes no explican el fallo, toca mirar la máquina. Qué mirar y en qué orden es algo que te puedo decir en Taller Pro.

[[Qué hay dentro del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: mira también el filtro, si tu impresora lleva. Se nos olvida a todos.$t$),
('cola', 82, 'Laminado', 'Soportes que se sueltan solos', 'Usa el material que no pega.',
$t$Hola, {nombre}:

Pinzas. Cúter. Lija.

Y la cara de abajo sigue fea.

Hay un truco bonito si tienes AMS: el PLA y el PETG casi no se pegan entre sí. Usa uno para la pieza y el otro solo en la capa de contacto del soporte.

Puedes ponerlos muy juntos, sin hueco, y se separan casi sin esfuerzo. La superficie queda mucho más lisa.

La pega es que cada cambio pide purga, así que resérvalo para caras que se vean.

Hay cuatro o cinco ajustes que tocar a la vez para que salga bien. En Taller Pro los vemos sobre tu pieza.

[[Conoce Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: no mezcles los dos materiales en las paredes. Se separarían también ahí.$t$),
('cola', 83, 'Miembros', 'Cómo pedir ayuda y que te sirva', 'Vale para mi taller y para cualquier sitio.',
$t$Hola, {nombre}:

«No me sale bien, ¿qué hago?»

A eso no hay quien conteste.

Manda esto:

- Una foto de cerca y otra de la pieza entera.
- Qué impresora y qué material.
- Qué has cambiado antes de que fallara.
- Si falla siempre en el mismo punto o cada vez en uno.

Con esos cuatro datos, media solución ya está hecha. A veces la encuentras tú mismo al escribirlos.

Y cuando no, tráelos al Discord de los miembros Taller Pro y seguimos desde ahí.

[[Verlo en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: la foto, con luz de lado. De frente y con flash no se ve nada.$t$),
('cola', 84, 'Diseño', 'Se parte por la esquina de dentro', 'El plástico odia los ángulos rectos.',
$t$Hola, {nombre}:

Una escuadra en forma de L.

Se rompe por el codo. Siempre.

En una esquina interior viva, todo el esfuerzo se junta en una línea. Es como la muesca que haces en un sobre para rasgarlo.

Redondéala. Con un radio de tres o cuatro milímetros, la fuerza se reparte y la misma pieza aguanta mucho más.

En Fusion 360 es un empalme. Dos clics.

Es un cambio que no se nota mirando y sí usando. Si diseñas piezas que trabajan, en los niveles Taller Pro las revisamos buscando justo estos puntos.

[[Quiero saber más]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: las esquinas de fuera puedes dejarlas como quieras. Las de dentro son las que rompen.$t$),
('cola', 86, 'Laminado', 'Los soportes parecen un árbol', 'Y no siempre es buena idea.',
$t$Hola, {nombre}:

Una figura con los brazos abiertos.

Soporte normal: un andamio que lo llena todo.

Soporte de árbol: unas ramas que suben y tocan solo donde hace falta. Menos material y menos marcas.

Para figuras y formas orgánicas, el árbol suele ganar.

Para un techo plano y grande, no. Las ramas lo sostienen por puntos y entre punto y punto se descuelga. Ahí va mejor el normal.

¿Y si tu pieza tiene de los dos? Entonces se pinta por zonas. Es un buen rato de trabajo la primera vez, y en Taller Pro puedes hacerlo acompañado.

[[Ver cómo funciona]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: las ramas muy finas y altas se caen. Mira que tengan una buena base.$t$),
('cola', 87, 'Miembros', 'Acabas de comprar la impresora', 'Los primeros tres meses deciden.',
$t$Hola, {nombre}:

El primer día imprimes el barquito.

El segundo, algo para casa.

La tercera semana falla algo, no sabes qué, y la impresora empieza a coger polvo.

Pasa mucho. Y casi nunca es culpa de la máquina.

Si estás en ese punto, no te hacen falta más accesorios. Te hace falta entender los cuatro fallos que se repiten: que no pegue, que haga hilos, que el soporte marque y que no encaje.

En el canal los tienes explicados gratis. Y si prefieres que te los explique con tus propias piezas, ahí está Taller Pro.

[[Te lo cuento en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: si conoces a alguien con una impresora parada en un armario, reenvíale este email.$t$),
('cola', 88, 'Materiales', '¿A cuánto lo cobro?', 'No multipliques los gramos por dos.',
$t$Hola, {nombre}:

Te piden una pieza.

Miras el filamento: un euro y medio.

Pides cinco y te sientes un ladrón.

Haz la cuenta entera. El plástico, sí. También las horas de máquina, el desgaste, las que salen mal, el rato de preparar el archivo y el de quitar soportes.

Tu tiempo es lo más caro de la lista y lo primero que se olvida.

Y hay otra forma de ganar más con la misma pieza: que falle menos y tarde menos. Ahí es donde te puedo ayudar yo, en los niveles Taller Pro.

[[Así es Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: apunta los fallos de un mes. Súmalos y repártelos entre las piezas buenas. Ese es tu precio real.$t$),
('cola', 89, 'Fallos y medidas', 'Imprime solo el trozo que importa', 'El resto puede esperar.',
$t$Hola, {nombre}:

Una carcasa de siete horas.

Lo único que te preocupa es un encaje de dos centímetros.

No imprimas la carcasa.

Corta el modelo en el laminador, quédate con ese encaje e imprímelo solo. Quince minutos. Si no entra, corriges y repites.

Cuando encaje, lanzas la grande con tranquilidad.

Es la costumbre que más plástico ahorra y la que menos apetece, porque uno quiere ver la pieza ya.

A los miembros Taller Pro les ayudo también con eso: decidir qué hay que probar antes y qué no hace falta.

[[Ver qué incluye]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: guarda esos trocitos en una bolsa. Son tu catálogo de holguras.$t$),
('cola', 90, 'Diseño', 'Mueves una pieza y se mueven todas', 'Tenías un cuerpo donde querías un componente.',
$t$Hola, {nombre}:

Diseñas una caja y su tapa en el mismo archivo.

Quieres separar la tapa para verla y se descoloca medio proyecto.

En Fusion 360, un cuerpo es un trozo de material. Un componente es una pieza con su propio origen, sus bocetos y sus uniones.

Regla sencilla: si en la vida real son dos objetos, haz dos componentes. Y créalos antes de dibujar, no después.

Cuesta un clic y evita rehacer.

Si ya tienes el lío montado, casi siempre se puede ordenar. En Taller Pro me lo enseñas y miramos por dónde empezar.

[[Cómo te ayudo si eres miembro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: mira cuál está activo antes de abrir un boceto. Es el fallo más tonto y el más repetido.$t$),
('cola', 92, 'Laminado', 'Quieres un jarrón y te sale un colador', 'Hay un modo hecho para esto.',
$t$Hola, {nombre}:

Le echas agua.

Sale por la costura.

Un jarrón normal tiene una costura en cada capa, y por ahí pierde.

Prueba el modo espiral, o modo jarrón. La boquilla sube sin parar, en una sola línea continua. No hay costura y tarda mucho menos.

Solo sirve para formas abiertas por arriba y sin huecos. Y la pared es de una pasada, así que ponle una línea ancha.

¿Totalmente estanco? No te lo aseguro, ni yo ni nadie sin probarlo. Mételes un vaso dentro y duermes tranquilo.

Y si tu diseño no se deja convertir en jarrón, en Taller Pro vemos por qué.

[[Ver el vídeo del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: con PETG es más fácil que no gotee que con PLA.$t$),
('cola', 93, 'Miembros', 'Aprender del fallo de otro', 'Sale mucho más barato.',
$t$Hola, {nombre}:

Alguien sube una foto.

Una pieza con la base levantada.

A ti no te ha pasado nunca. Lees la respuesta, la entiendes y sigues a lo tuyo.

Dos semanas después abres la impresora, ves una esquina levantada y sabes qué hacer.

Esa es la parte de un taller que no se ve desde fuera. No solo cuenta lo que preguntas tú. También lo que preguntan los demás.

Cuantos más casos pasan por delante, mejor ojo se te queda. El Discord privado va incluido en los niveles Taller Pro.

[[Qué hay dentro del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: no hace falta que escribas. Se puede mirar en silencio.$t$),
('cola', 94, 'Fallos y medidas', 'Tenías prisa por sacarla', 'Y ahora está curvada.',
$t$Hola, {nombre}:

Pita la impresora.

Corres, tiras de la pieza y la sacas caliente.

La dejas en la mesa. Al rato, la base ya no es plana.

Todavía estaba blanda. Al tirar la has doblado, y se ha enfriado así.

Espera a que baje la cama. Con las placas de textura, muchas veces la pieza se suelta sola y la coges con dos dedos.

Es el ajuste más difícil de todos: no hacer nada durante diez minutos.

Para los demás, los que sí están en el laminador, tienes el taller de los miembros Taller Pro.

[[Conoce Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: si ya se ha curvado, vuelve a ponerla en la cama caliente con algo plano y pesado encima. A veces se recupera.$t$),
('cola', 95, 'Laminado', 'Hay un ajuste que lo estropea a propósito', 'Y queda genial.',
$t$Hola, {nombre}:

Llevas meses peleando para que no se vean las capas.

Hoy, al revés. Ensúciala.

Se llama piel difusa. La boquilla tiembla un poco en la pared exterior y deja una textura como de tela o de piedra.

Tapa las líneas, disimula la costura y da agarre. Va muy bien en mangos, macetas y cajas.

Aplícala solo por fuera y nunca en zonas que encajen, porque cambia la medida.

Hay ajustes que no arreglan nada y te cambian el resultado. Me gusta enseñarlos con casos concretos, y para eso está Taller Pro.

[[Verlo en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: en Bambu Studio puedes pintarla solo en la zona que quieras.$t$),
('cola', 96, 'Diseño', 'Fusion no te deja extruir', 'El dibujo parece cerrado. Parece.',
$t$Hola, {nombre}:

Terminas el contorno.

Vas a darle volumen y no selecciona nada.

Hay un hueco. Puede medir una centésima y no se ve ni con zoom.

Fíjate en el relleno: un perfil cerrado aparece sombreado. Si el tuyo no lo está, arrastra los extremos de las líneas uno a uno. El que se mueva solo es el culpable.

Únelos con una restricción de coincidencia y listo.

Cuando llevas diez minutos buscando ese hueco, una segunda mirada vale oro. En el Discord de Taller Pro la tienes.

[[Quiero saber más]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: dibuja con menos líneas y más restricciones. Los huecos aparecen donde se improvisa.$t$),
('cola', 98, 'Materiales', 'El PLA seda es guapo y flojo', 'Todo no se puede.',
$t$Hola, {nombre}:

Brilla como una medalla.

Lo dejas caer y se parte en dos.

El acabado seda lleva aditivos que le dan brillo y le quitan unión entre capas. Para un jarrón o un trofeo, estupendo. Para una pinza, no.

Imprímelo más despacio y un poco más caliente que el PLA normal. Brillará más y pegará mejor.

Y si la pieza tiene que trabajar, usa otro y píntala.

Elegir material es saber a qué renuncias. Con dos o tres preguntas se suele ver claro. Esas preguntas me las puedes hacer en Taller Pro.

[[Ver cómo funciona]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: la velocidad cambia el brillo. Si varía de una zona a otra, verás franjas.$t$),
('cola', 99, 'Miembros', 'Lo que no te voy a prometer', 'Prefiero decírtelo antes.',
$t$Hola, {nombre}:

No te prometo que no vuelvas a fallar.

No te prometo que toda pieza tenga arreglo.

Y no soy el servicio técnico de tu impresora. Si se ha quemado una placa, habla con el fabricante.

Lo que hay es esto: enseñas tu pieza, la miro, te explico qué creo que pasa y qué probaría primero. Si hace falta verlo en movimiento, lo grabo.

Es una ayuda de taller. De las de asomarse, mirar y decir «prueba por aquí».

Si es lo que buscabas, está en los niveles Taller Pro.

[[Te lo cuento en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: y si no lo es, sin problema. Me quedo tranquilo sabiendo que lo has leído antes de pagar.$t$),
('cola', 100, 'Laminado', 'Le pediste velocidad y te ha dado aire', 'Todo tiene un tope.',
$t$Hola, {nombre}:

Subes la velocidad en el laminador.

Al principio, bien.

Luego las paredes empiezan a salir débiles y mates.

La boquilla solo puede fundir cierta cantidad de plástico por segundo. Si pides más, sale menos del que toca y mal pegado.

Ese tope se llama velocidad volumétrica máxima y va en el perfil del filamento. Si alguien lo ha subido, o lo has copiado de otro material, ahí está el fallo.

Vuelve al valor del fabricante y compara.

¿Quieres ir más rápido sin perder calidad? Se puede en algunas piezas. En cuáles, lo vemos en Taller Pro.

[[Así es Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: las primeras que lo notan son las paredes de los objetos grandes. Tócalas.$t$),
('cola', 101, 'Fallos y medidas', 'La has pintado y ahora se ve todo', 'La pintura no tapa. Señala.',
$t$Hola, {nombre}:

Una figura en gris.

Le das color, ilusionado.

Y cada línea que antes no veías aparece subrayada.

Antes del color va la preparación. Lija con grano medio, una capa fina de imprimación, vuelve a lijar suave y otra capa más. Capas finas, que las gordas se comen los detalles.

Luego sí, pinta.

La otra mitad se gana antes, al imprimir: orienta la figura para que las líneas malas caigan en la espalda.

¿Tienes una figura en la cabeza? En Taller Pro vemos cómo colocarla para que después pintes menos y lijes menos.

[[Ver qué incluye]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: lija con agua. El PLA se calienta con el roce y hace bolitas.$t$),
('cola', 102, 'Mantenimiento', 'Antes de tocar un tornillo', 'Lee esto. Te lleva un minuto.',
$t$Hola, {nombre}:

Algo va mal.

Coges la llave Allen y empiezas a apretar.

Para.

Una impresora que ayer funcionaba no suele necesitar tornillos hoy. Empieza por lo que se mueve o se ensucia: placa, boquilla, bobina, tubo. Después, el archivo. La mecánica, al final.

Y si vas a desmontar, haz una foto antes de cada paso. Volver atrás es lo que siempre falla.

Muchas averías graves empezaron siendo una pequeña que alguien quiso arreglar deprisa.

Si dudas, no aprietes. Pregunta. Con una foto en el Discord de Taller Pro podemos ver si de verdad hay que abrirla.

[[Cómo te ayudo si eres miembro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: apaga y desenchufa siempre antes de meter las manos.$t$),
('cola', 104, 'Diseño', 'La pieza de repuesto que ya no fabrican', 'Tienes la rota. Es suficiente.',
$t$Hola, {nombre}:

Se parte una patilla del lavavajillas.

La pieza suelta no existe. Te venden el conjunto entero.

Coge la rota y un papel. Dibújala por tres lados y apunta las medidas en este orden: primero las que encajan con algo, después el grosor y al final la forma.

Lo que no toca nada puedes simplificarlo.

Imprime una prueba rápida, corrige y elige un material que aguante el sitio donde va. Cerca del calor o del agua, el PLA no.

Es de las cosas que más satisfacción dan con una impresora. Si te atascas, tráela a Taller Pro con sus medidas.

[[Ver el vídeo del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: fotografía la pieza junto a una regla. Te salvará cuando se te olvide una medida.$t$),
('cola', 105, 'Laminado', 'No cabe en la placa', 'Todavía no la cortes.',
$t$Hola, {nombre}:

La pieza mide unos centímetros más que tu impresora.

Vas directo a partirla en dos.

Espera. Gírala 45 grados. La diagonal de la placa es bastante más larga que el lado, y mucha pieza estrecha entra así.

Si no entra, prueba a ponerla de pie o inclinada.

Y si tampoco, entonces sí: córtala por una zona plana y con conectores.

Tres pasos en ese orden. A veces el corte que ibas a hacer no era necesario.

Si llegas al tercero y la pieza es importante, enséñame en Taller Pro por dónde la cortarías.

[[Qué hay dentro del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: cuidado con la zona que la impresora reserva para limpiar la boquilla. El laminador la marca.$t$),
('cola', 106, 'Miembros', 'Si solo quieres echar una mano', 'También hay sitio.',
$t$Hola, {nombre}:

Este email no va de fallos.

Hay gente que no necesita ayuda con sus piezas. Los vídeos le bastan, le han servido y le gustaría que siguieran saliendo.

Para esa gente está Primera Capa, el nivel más sencillo.

Tienes insignia junto a tu nombre, emojis del canal y prioridad en los comentarios. No incluye el Discord ni la ayuda con fotos. Eso va en los niveles Taller Pro.

Y si no quieres ser miembro, verlos y compartirlos con alguien que imprime ya ayuda un montón.

[[Conoce Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: gracias por leer hasta aquí. Eso también cuenta.$t$),
('cola', 107, 'Materiales', '¿Se te ven las capas? Cambia de bobina', 'No de impresora.',
$t$Hola, {nombre}:

La misma pieza en negro brillante y en gris mate.

Parecen de dos máquinas distintas.

El brillo marca cada línea. El mate las borra, porque reparte la luz.

Si imprimes figuras o decoración, prueba un PLA mate antes de bajar la altura de capa. Ganas aspecto sin sumar una hora.

A cambio suele ser algo más frágil, y en piezas finas se nota.

Muchas mejoras son así: baratas y fáciles, si alguien te las dice a tiempo. En Taller Pro te digo cuál iría bien con lo que imprimes tú.

[[Verlo en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: haz la foto con luz de lado y luego de frente. La misma pieza también cambia ahí.$t$),
('cola', 108, 'Fallos y medidas', 'Ayer salió bien. Hoy no', 'Mismo archivo, misma bobina.',
$t$Hola, {nombre}:

No has tocado nada.

Y aun así, hoy falla.

Algo ha cambiado, aunque no lo hayas cambiado tú. La bobina pasó la noche al aire. Alguien abrió una ventana. La placa tiene los dedos de ayer.

Haz la lista de lo que rodea a la impresora, no de lo que hay en el laminador.

Y vuelve a imprimir ayer: la misma pieza que salió bien. Si ahora también falla, no es el archivo.

Este tipo de fallo desespera porque parece cosa de magia. Con método se acaba encontrando. En Taller Pro el método lo ponemos juntos.

[[Quiero saber más]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: un termómetro con humedad cuesta poco y resuelve varias de estas brujerías.$t$),
('cola', 110, 'Laminado', 'El modelo está roto y no lo parece', 'El laminador te ha avisado con un triángulo.',
$t$Hola, {nombre}:

Importas un STL.

Sale un aviso y lo cierras sin leer.

Después aparecen capas rellenas donde había un hueco, o huecos donde había pared.

La malla tiene agujeros o caras que miran hacia dentro. El laminador no sabe qué es pieza y qué es aire, así que se lo inventa.

Prueba la reparación automática y mira otra vez la vista previa. Si el modelo mejora, sigue. Si se come partes, hay que arreglarlo en otro programa.

Antes de dedicarle una tarde, pregunta. En Taller Pro te digo si tiene arreglo o si conviene buscar otro.

[[Ver cómo funciona]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: los modelos hechos por IA traen este problema muy a menudo.$t$),
('cola', 111, 'Diseño', 'Has dibujado veinte agujeros a mano', 'Uno por uno.',
$t$Hola, {nombre}:

Una rejilla de ventilación.

Copias, pegas, mides. Copias, pegas, mides.

Terminas y te piden que los agujeros sean un poco más grandes.

Dibuja uno. Solo uno. Después usa un patrón rectangular o circular y dile cuántos quieres y a qué distancia.

Cambias el primero y cambian todos.

Vale para rejillas, tornillos, dientes, ranuras y casi cualquier cosa que se repita.

Mirar cómo diseña otro es la forma más rápida de descubrir que lo tuyo tenía un atajo. En Taller Pro me enseñas el diseño y te digo los que vea.

[[Te lo cuento en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: haz el patrón de la operación, no del boceto. Fusion irá más ligero.$t$),
('cola', 112, 'Miembros', 'Míralo hacer en vez de leerlo', 'Hay cosas que por escrito no se entienden.',
$t$Hola, {nombre}:

«Gira un poco la rueda hasta notar resistencia.»

¿Cuánto es un poco?

«Baja el flujo hasta que quede uniforme.»

¿Uniforme como qué?

Algunas explicaciones no caben en un texto. Hay que ver dónde se hace clic, cuánto se mueve y qué cara tiene cuando está bien.

Por eso a los miembros Taller Pro, cuando la respuesta lo pide, se la grabo. Tú ves mis manos o mi pantalla resolviendo tu duda.

Y puedes parar, volver atrás y repetirlo mientras lo haces.

[[Así es Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: para lo que se explica en una frase, te escribo una frase. No hace falta una película.$t$),
('cola', 113, 'Laminado', 'Miniaturas con cara de patata', 'Le faltan décimas, no paciencia.',
$t$Hola, {nombre}:

Una figura de cuatro centímetros.

La cara es un bulto con dos hoyos.

Bajas la altura de capa. Mejora por los lados y la cara sigue igual.

El detalle de una cara depende del ancho de la línea, y ese lo pone la boquilla. Con una de 0,2 mm caben rasgos que con la 0,4 no se pueden dibujar.

Tarda más y se atasca con más facilidad. Usa filamento limpio y seco, y nunca con partículas.

¿Merece la pena cambiar para lo que haces tú? A veces basta con agrandar la figura un poco. Lo pensamos en Taller Pro.

[[Ver qué incluye]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: si imprimes muchas miniaturas, quizá lo tuyo sea la resina. También te lo diría.$t$),
('cola', 114, 'Materiales', 'Guardas las bobinas en la estantería', 'Quedan bonitas. Y beben.',
$t$Hola, {nombre}:

Ordenadas por colores, a la vista.

Cada día cogen un poco de humedad del aire.

El PLA aguanta un tiempo. El PETG, menos. El TPU y el nailon se cargan de agua enseguida.

Una caja con cierre hermético y unas bolsas de gel de sílice resuelven la mayoría de los casos. Las de colores te avisan cuando ya no absorben.

Y si una bobina ya ha bebido, se seca. No la tires.

Gastar poco en guardar bien ahorra mucho en diagnosticar mal. Para lo que no arregle la caja, tienes a los miembros Taller Pro y me tienes a mí.

[[Cómo te ayudo si eres miembro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: deja fuera solo la que estés usando esta semana.$t$),
('cola', 116, 'Fallos y medidas', 'Alta, delgada y a punto de caerse', 'Va bien hasta que se tambalea.',
$t$Hola, {nombre}:

Una columna de 20 centímetros sobre una base como una moneda.

La mitad de abajo, perfecta.

A partir de ahí, cada pasada de la boquilla la empuja un poco.

Dale base. Un borde de adherencia ancho, que luego se corta. Y baja la velocidad en la parte alta, que es donde hace palanca.

Otra opción es imprimirla tumbada, partida por la mitad, y pegar las dos caras.

¿Cuál elegir? Depende de si va a la vista, de si aguanta peso y de cuánto te importe la costura. Se decide en cinco minutos hablando. Hablemos en Taller Pro.

[[Ver el vídeo del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: si ves que empieza a moverse en la cámara, baja la velocidad desde el móvil. A veces llega.$t$),
('cola', 117, 'Diseño', 'Una foto que solo se ve a contraluz', 'El regalo más barato que puedes hacer.',
$t$Hola, {nombre}:

De frente parece una placa blanca con bultos.

La pones delante de una ventana y aparece la cara de alguien a quien quieres.

Es una litofanía. Las zonas gruesas tapan la luz y las finas la dejan pasar.

Tres claves: PLA blanco, imprimirla de pie y relleno al 100 %. Tumbada pierde casi todo el detalle.

Elige una foto con contraste. Las de noche no funcionan.

Tarda horas y no perdona las vibraciones, así que conviene tenerlo todo fino. Si quieres llegar a una fecha con el regalo hecho, trae la prueba a Taller Pro y la ajustamos.

[[Qué hay dentro del taller]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: imprime antes un recorte pequeño, solo un ojo. Si el ojo sale, sale todo.$t$),
('cola', 118, 'Miembros', 'La pieza del cajón', 'Todos tenemos una.',
$t$Hola, {nombre}:

Abre el cajón.

Ahí está. La que casi salió.

Le faltaba un encaje, una esquina o una segunda versión que nunca hiciste. La guardaste porque tirarla daba pena.

Te propongo una cosa. Sácala y míratela otra vez, ahora que sabes más que entonces.

Igual ves el fallo tú solo. Pasa más de lo que crees.

Y si no, hazle una foto. Esa pieza es la mejor excusa para estrenar Taller Pro: ya la tienes hecha, ya sabes qué querías y solo falta terminarla.

[[Conoce Taller Pro]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: si tienes el cajón lleno, empieza por la más pequeña.$t$),
('cola', 119, 'Laminado', 'Cuatro colores, trescientos cambios', 'Y solo se ven dos.',
$t$Hola, {nombre}:

Una seta de colores de diez centímetros.

Doce horas.

Miras el desglose y la mitad del tiempo se va en cambiar de filamento.

Cada capa que mezcla colores paga un cambio, aunque sea por un puntito. Mira cuáles puedes quitar: un ojo que se pinta con rotulador, una base que podría ser del mismo tono que el cuerpo.

De cuatro colores a dos, y la pieza sale casi igual.

El laminador te dice cuántos cambios hay. Acostúmbrate a mirar ese número antes que el tiempo.

Reducir colores sin que se note tiene su arte. Si tienes un modelo así, en Taller Pro vemos qué sobra.

[[Verlo en 51 segundos]](https://www.youtube.com/watch?v=skuAHe8m0oQ)

Alfonso

PD: los rotuladores de pintura acrílica hacen maravillas en detalles pequeños.$t$)
  ON CONFLICT (kind, position) DO NOTHING;
END $mig$;
