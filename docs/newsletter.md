# Newsletter y envío de emails

- **Buzón**: SMTP de IONOS (`api/_lib/mail.js`). Secretos del Worker en Cloudflare: `SMTP_USER` (dirección del buzón) y `SMTP_PASS`. Opcionales:
  `SMTP_HOST` (por defecto `smtp.ionos.es`), `SMTP_PORT` (465), `SMTP_FROM_NAME` y `COLLAB_TO`. Al guardarlas se aplican solas.
  Sin ellas no se envía nada. El formulario se muestra con la variable de compilación `NEWSLETTER_FORM=1`. Cambiar de proveedor es cambiar estas variables.
- **Alta**: línea bajo el buscador de la portada (`NewsletterLine.jsx`, enlace directo `/#newsletter`) o ventana (`NewsletterPopup.jsx`; cuándo sale, en `src/utils/newsletterPopup.js`; textos de los dos, en `src/utils/newsletterCopy.js`) → `/newsletter/alta` → email de confirmación → `/newsletter/confirmar`.
  Solo al confirmar se crea o actualiza la fila de `subscribers` con consentimiento. La página se confirma sola al abrirse en el navegador; una simple visita al enlace (filtros de correo) no confirma, y sin JavaScript queda el botón. Contra robots, sin molestar: campo trampa, tiempo mínimo de 2 s y topes por IP, por dirección y en total. La suma está desactivada (`ASK_SUM` en `NewsletterFields.jsx`).
- **Baja**: enlace firmado en cada email (`/newsletter/baja`) y botón de baja de Gmail/Outlook (`List-Unsubscribe`, al momento y sin página). La página pide un motivo opcional, que se guarda en `newsletter_bajas` y se ve en `/admin/emails/stats`. En las pruebas y vistas previas el enlace hace la baja sobre un suscriptor inventado y la deshace: sirve para comprobar que funciona sin dar de baja a nadie.
- **Envío**: `/admin/emails` (borrador, vista previa, prueba y envío). Solo a suscriptores activos con consentimiento.
  Todos los envíos a personas (manuales, elegidos y automáticos) salen de uno en uno, con 5 segundos entre uno y otro y un máximo de 30 por hora, 40 para la guía (`PACE` en `campaigns.js`). IONOS admite 50 por hora con 0 a 7 días de contrato, 100 hasta el día 14, 400 hasta el 30 y 500 después: subir los topes entonces.
  Los mueve la alarma del Durable Object (`alarm()` en `cloudflare/worker.js`): cada una envía un email con `sendNext` y se cita para el siguiente, aunque nadie tenga el panel abierto. El turno (`settings.newsletter_turn`) es común, así que dos procesos nunca envían a la vez. Si algo se corta, `api/cron-sync.js` vuelve a ponerlo en marcha; un email a medias no se repite. En Envíos se ve la cuenta y se puede parar, seguir o cancelar el resto. Las confirmaciones de alta y las pruebas salen al momento, fuera de este ritmo.
- **Envío automático** (`auto.js`, apagado por defecto; se activa y ajusta en `/admin/emails`). Lo llama `api/cron-sync.js`, que Cloudflare ejecuta
  cada media hora y más a menudo a partir de las 18:30 de Madrid (`wrangler.jsonc`).
  Como mucho un email automático al día y 3 en 7 días (ajustable, cuenta los manuales), desde las 18:30 y en este orden:
  0. La felicitación de ese día, si la hay.
  0. Lo fijado a mano para ese día en el calendario (`email_plan`): sale aunque el tope esté lleno o el día desmarcado; un vídeo nuevo espera al día siguiente.
  1. `video1`: vídeos publicados después de activarlo. Si hay varios sin avisar van en un solo email, con el más reciente como principal; esperan hasta 8 días si el tope está lleno.
  2. `video2`: segundo aviso, solo al día siguiente. Se descarta si ese día hay otro vídeo o el tope está lleno.
  3. `cola`: siguiente plantilla aprobada, cada N días (3). Con «ocupan el turno», los días se cuentan también desde los emails de vídeo.
- **Felicitaciones** (`yearly` en `email_templates`, 'MM-DD'): salen solas ese día todos los años y mandan sobre pausas, lo fijado, vídeos y cola. Solo se quitan descartándolas, quitándoles la aprobación o con «No enviar nada este día». `{año}` es el año del envío y `{año_nuevo}`, el siguiente. Lo escrito entre `{solo 2026}` y `{/solo}` sale solo si se envía ese año: así va la oferta de los 100 primeros miembros. Imagen en `public/email/fiestas-*.jpg`, sin año dibujado y sin enlace.
- **Calendario** (`calendarUi.js`, `/admin/emails/calendar`): enseña qué plantilla sale cada día y permite moverla, cambiarla, fijarla o dejar un día sin envío (`email_plan`: una fila por día; sin plantilla, no sale nada). Las reglas están solo en `schedule.js`, que usan el calendario y el envío real. Debajo están los ajustes: cada cuántos días, hora, días de la semana, tope, pausas entre fechas y avisos de vídeo. Fijar una plantilla la aprueba.
- **Plantillas** (`email_templates`, `/admin/emails/templates`): sin aprobar no se envían. Nuevas tandas: una migración con más filas `cola`, siguiendo `position`. El panel busca, filtra por estado y tema (`topic`) y aprueba o descarta en lote (`emails/template-bulk`); una descartada (`discarded`) se puede recuperar y no se envía nunca. Las filas nuevas deben llevar `topic`. Las tandas nuevas van en `0NN_newsletter_tandaN.sql` (la última es la 043, hasta la posición 517; la 518 es el regalo de la guía, así que la siguiente empieza en la 519); la prueba de integración las aplica sola y comprueba que no se repiten posición, asunto, texto ni imagen.
  Marcas: `{nombre}`, `{video}` y, en las de vídeo, `{titulo}`, `{resumen}` y `{puntos}`, que `videoText.js` saca de la descripción de YouTube.
  Si falta un dato se quita su párrafo. Los vídeos con colaboración pagada llevan el aviso de publicidad.
- **Estadísticas** (`email_events`, `/admin/emails/stats`): píxel `/newsletter/a` y enlaces firmados `/newsletter/c`. Se mide a todos los que tengan `subscribers.tracking_ok`: quien lo aceptó en el formulario (con fecha y texto aceptado) y, por decisión del administrador (migración 027), los importados y añadidos a mano. Los del curso llevan `COURSE_TRACKING` en `tracking_note` (aceptaron al apuntarse, según Alfonso; migración 028) y el resto `ADMIN_TRACKING`; en ambos `tracking_at` va vacío, porque no aceptaron en la web. Quien lo retiró o se dio de baja no se mide, tampoco si se le vuelve a importar. El pie de los emails solo lleva «Darme de baja» y «Privacidad» (decidido por Alfonso); la medición termina con la baja. Referencias: art. 22.2 LSSI, informe AEPD 0011/2014 y Directrices 2/2023 del CEPD (píxeles y enlaces). No se guarda la IP. Se puede apagar en el panel.
- **Rebotes** (`bounces.js`, `email_deliveries.bounce`): el cron lee por IMAP los avisos de «mailer-daemon» del mismo buzón (solo lectura, `EXAMINE` y `BODY.PEEK`), si se ha enviado algo en los últimos 7 días, y marca el envío como no llegado con su motivo. Usa `SMTP_USER` y `SMTP_PASS`; el servidor sale de `SMTP_HOST` cambiando `smtp.` por `imap.` (se puede fijar con `IMAP_HOST` e `IMAP_PORT`). Dos seguidos por dirección o buzón retiran a la persona; un rechazo por spam, no. Se fuerza en Estadísticas con «Leer ahora». La ficha de cada persona está en `/admin/emails/stats?persona=ID`. Ningún servicio informa de borrados ni de marcas de spam persona a persona.
- **Quién recibe** (`subscribersUi.js`, `/admin/subscribers`): `CAN_RECEIVE` (core.js) es la única regla: activo, con permiso (`consent_marketing`) y con el interruptor `subscribers.receives` encendido. Se cambia por persona o en lote. Desactivar no es una baja. Activar a alguien de la lista del curso le anota el permiso; el cambio en lote nunca toca a quien se dio de baja. Eso se deshace de uno en uno con «Volver a dar de alta» en su ficha: sin email de confirmación, conserva la baja y su motivo y apunta cuándo la reactivó el administrador (`newsletter_bajas.reactivated_at`).
- **Reutilizar plantillas**: «Enviar a quien elija» crea un envío `audience = 'sel'` solo para las personas marcadas; no gasta la cola ni cuenta para el tope semanal. «Volver a la cola» pone `requeued_at`: cuenta como sin usar y sale detrás de las que nunca se han enviado.
- **Importar contactos**: se pegan desde Excel en `/admin/emails`. Las listas de personas nunca se guardan en el repositorio.
- **Colaboraciones**: el formulario manda copia a `colaboraciones@`; si el SMTP falla se usa `COLLAB_LEGACY_WEBHOOK`.
- **Pruebas**: `npm test` y `TEST_DATABASE_URL=<postgres de PRUEBA> npm run test:integration` (borra esa base).

## Emails mal escritos

`src/utils/emailCheck.js` detecta errores como «.con» o «gmial.com» en todos los formularios de la web (`useEmailHint` en `EmailHint.jsx`), en el servidor y en el panel. Lo que seguro está mal no se envía y se ofrece la corrección; lo dudoso («gmail.co») solo avisa. El servidor comprueba además que el dominio exista (`api/_lib/emailDomain.js`, DNS público de Cloudflare; solo se consulta el dominio). Si esa consulta falla, el email se acepta.

## Guía gratis («¿Por qué ha fallado?»)

Es el gancho de la ventana (`POPUP_COPY`; sale a los 8 segundos en cada visita y cada vez que se actualiza, decidido por Alfonso, hasta que la persona se apunta) y de la página `/guia` (`GuidePage.jsx`), el enlace corto para YouTube: https://www.capacero3d.com/guia. La línea del buscador no la ofrece, pero quien se apunta ahí también la recibe. Código en `api/_lib/newsletter/guide.js`, migración 047.

1. Quien se apunta desde la ventana o desde `/guia` recibe la confirmación en su versión con guía. Al confirmar se le envía `guia1` enseguida, por delante de otros envíos, y se apunta `subscribers.guide_at`.
2. Dos días después, a la hora de los envíos, recibe `guia2`, que invita a hacerse miembro. Solo con el envío automático encendido. No se retrasa por las pausas del calendario; si pasan más de 7 días, ya no sale.
3. Mientras dura esa bienvenida (`WELCOME_DAYS`) no recibe los emails automáticos, para no juntar dos.
4. Quien ya estaba en la lista la recibe con la plantilla 518 (`audience = 'sin_guia'`), fijada el 8-1-2027 en el calendario.

El PDF está en `public/guia/` (sin indexar) y no va adjunto: el botón apunta a `/newsletter/guia?k=…`, que cuenta la descarga y lleva al PDF. Sin esa clave (`guideLink` y `guideKeyOk` en `core.js`), tanto el enlace como el PDF llevan al formulario de `/guia`; lo comprueba `cloudflare/worker.js`. Quien reenvíe su email sí comparte la guía. El recuento está en `/admin/emails/stats`, «La guía». Son aperturas del enlace, no personas distintas.

### Quién pulsa el enlace

En YouTube se pone `https://www.capacero3d.com/guia?v=ID_DEL_VIDEO`. Cada apertura es una fila de `guide_visits` (migración 048): día, hora, país, región y localidad aproximadas (`request.cf`, que pasa `cloudflare/worker.js`), idioma, dispositivo, sistema, navegador, origen, vídeo y la fecha de cada paso (escribe, envía, confirma, abre un email, descarga, va a «Hazte miembro»). No se borra. Cuenta a todos, acepten o no las cookies: el id nace en la página, no se guarda en el dispositivo, y no hay IP. Para apuntar lo que pasa después del alta, `subscribers.visit` (migración 049) une la persona con su visita mientras siga suscrita; al darse de baja se vacía y la visita queda suelta. Antes de confirmar va en `newsletter_requests.visit`, que se borra a los 30 días. Lo dice la política de privacidad, apartado 5: no alargar el plazo sin cambiarla. «Qué hace cada persona» sale del alta y de sus emails (`guidePeople`). Se ve en `/admin/emails/guide` (`guideVisits.js`) y se descarga en CSV. Los robots conocidos no cuentan.

## Membresía y vídeos «primero para miembros»

- El vídeo que explica la membresía está en `MEMBERS_VIDEO` (`core.js`). Dos plantillas tratan de él y los demás emails automáticos llevan un recuadro final «Hazte miembro», que se quita en Envíos.
- Las plantillas sin vídeo llevan una ilustración propia (`image`, ruta de `public/email/`), que se copia al email al crearlo. No borres ni cambies de nombre esos archivos: los emails ya enviados los siguen cargando.
- Los vídeos que solo ven los miembros (lista `UUMO…` de YouTube) no entran en la web ni en los emails. Se recuerdan en `settings.members_only_ids`; cuando pasan a público entran como nuevos, con esa fecha.

## Frases de la línea del buscador

La parte en negrita cambia en cada visita. Las 150 frases están en `LINE_HOOKS` (`src/utils/newsletterCopy.js`) y `src/utils/newsletterHooks.js` elige una sin repetir hasta agotarlas en ese navegador. El servidor solo acepta frases de esa lista. La frase no se guarda en la ficha de la persona.

## Recuentos de captación

`newsletter_stats` guarda, por día, sitio (línea, ventana o enlace de la guía) y frase, cuántas veces se ve, se abre, se empieza a escribir, se envía, se confirma y se cierra. El navegador lo junta en memoria (`src/utils/signupStats.js`) y viaja dentro del envío de la sesión a `/api/track`, así que no añade peticiones y solo cuenta con permiso de cookies. `confirm` usa la misma población que los demás pasos; `total` son todas las altas confirmadas. Se ve en `/admin/emails/stats`.
