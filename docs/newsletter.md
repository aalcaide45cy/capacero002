# Newsletter y envío de emails

- **Buzón**: SMTP de IONOS (`api/_lib/mail.js`). Secretos del Worker en Cloudflare: `SMTP_USER` (dirección del buzón) y `SMTP_PASS`. Opcionales:
  `SMTP_HOST` (por defecto `smtp.ionos.es`), `SMTP_PORT` (465), `SMTP_FROM_NAME` y `COLLAB_TO`. Al guardarlas se aplican solas.
  Sin ellas no se envía nada. El formulario se muestra con la variable de compilación `NEWSLETTER_FORM=1` (sin ella, no aparece). Cambiar de proveedor es cambiar estas variables.
- **Alta**: línea bajo el buscador de la portada (`NewsletterLine.jsx`, enlace directo `/#newsletter`) o ventana (`NewsletterPopup.jsx`; cuándo sale, en `src/utils/newsletterPopup.js`; textos de los dos, en `src/utils/newsletterCopy.js`) → `/newsletter/alta` → email de confirmación → `/newsletter/confirmar`.
  Solo al confirmar se crea o actualiza la fila de `subscribers` con consentimiento. La página se confirma sola al abrirse en el navegador; una simple visita al enlace (filtros de correo) no confirma, y sin JavaScript queda el botón. Contra robots, sin molestar: campo trampa, tiempo mínimo de 2 s y topes por IP, por dirección y en total. La suma está desactivada (`ASK_SUM` en `NewsletterFields.jsx`).
- **Baja**: enlace firmado en cada email (`/newsletter/baja`) y botón de baja de Gmail/Outlook (`List-Unsubscribe`, al momento y sin página). La página pide un motivo opcional, que se guarda en `newsletter_bajas` y se ve en `/admin/emails/stats`. En las pruebas y vistas previas el enlace hace la baja sobre un suscriptor inventado y la deshace: sirve para comprobar que funciona sin dar de baja a nadie.
- **Envío**: `/admin/emails` (borrador, vista previa, prueba y envío). Solo a suscriptores activos con consentimiento.
  Máximo 400 emails por hora (IONOS admite 500 por buzón); lo que queda lo continúa `api/cron-sync.js`.
- **Envío automático** (`auto.js`, apagado por defecto; se activa y ajusta en `/admin/emails`). Lo llama `api/cron-sync.js`, que Vercel ejecuta
  cada hora de 7 a 20 UTC y más a menudo a partir de las 18:30 de Madrid (en Hobby cada cron salta en cualquier minuto de su hora).
  Como mucho un email automático al día y 3 en 7 días (ajustable, cuenta los manuales), desde las 18:30 y en este orden:
  1. `video1`: vídeos publicados después de activarlo. Si hay varios sin avisar van en un solo email, con el más reciente como principal; esperan hasta 8 días si el tope está lleno.
  2. `video2`: segundo aviso, solo al día siguiente. Se descarta si ese día hay otro vídeo o el tope está lleno.
  3. `cola`: siguiente plantilla aprobada, cada N días (3). Con «ocupan el turno», los días se cuentan también desde los emails de vídeo.
- **Plantillas** (`email_templates`, `/admin/emails/templates`): sin aprobar no se envían. Nuevas tandas: una migración con más filas `cola`, siguiendo `position`. El panel busca, filtra por estado y tema (`topic`) y aprueba o descarta en lote (`emails/template-bulk`); una descartada (`discarded`) se puede recuperar y no se envía nunca. Las filas nuevas deben llevar `topic`. La migración 022 dejó la cola en 120 posiciones: las siguientes empiezan en la 121.
  Marcas: `{nombre}`, `{video}` y, en las de vídeo, `{titulo}`, `{resumen}` y `{puntos}`, que `videoText.js` saca de la descripción de YouTube.
  Si falta un dato se quita su párrafo. Los vídeos con colaboración pagada llevan el aviso de publicidad.
- **Estadísticas** (`email_events`, `/admin/emails/stats`): píxel `/newsletter/a` y enlaces firmados `/newsletter/c`. Se mide a todos los que tengan `subscribers.tracking_ok`: quien lo aceptó en el formulario (con fecha y texto aceptado) y, por decisión del administrador (migración 027), los importados y añadidos a mano. Los del curso llevan `COURSE_TRACKING` en `tracking_note` (aceptaron al apuntarse, según Alfonso; migración 028) y el resto `ADMIN_TRACKING`; en ambos `tracking_at` va vacío, porque no aceptaron en la web. Quien lo retiró o se dio de baja no se mide, tampoco si se le vuelve a importar. Se retira en `/newsletter/medicion`. Referencias: art. 22.2 LSSI, informe AEPD 0011/2014 y Directrices 2/2023 del CEPD (píxeles y enlaces). No se guarda la IP. Se puede apagar en el panel.
- **Rebotes** (`bounces.js`, `email_deliveries.bounce`): el cron lee por IMAP los avisos de «mailer-daemon» del mismo buzón (solo lectura, `EXAMINE` y `BODY.PEEK`), si se ha enviado algo en los últimos 7 días, y marca el envío como no llegado con su motivo. Usa `SMTP_USER` y `SMTP_PASS`; el servidor sale de `SMTP_HOST` cambiando `smtp.` por `imap.` (se puede fijar con `IMAP_HOST` e `IMAP_PORT`). Dos seguidos por dirección o buzón retiran a la persona; un rechazo por spam, no. Se fuerza en Estadísticas con «Leer ahora». La ficha de cada persona está en `/admin/emails/stats?persona=ID`. Ningún servicio informa de borrados ni de marcas de spam persona a persona.
- **Importar contactos**: se pegan desde Excel en `/admin/emails`. Las listas de personas nunca se guardan en el repositorio.
- **Colaboraciones**: el formulario manda copia a `colaboraciones@`; si el SMTP falla se usa `COLLAB_LEGACY_WEBHOOK`.
- **Pruebas**: `npm test` y `TEST_DATABASE_URL=<postgres de PRUEBA> npm run test:integration` (borra esa base).

## Membresía y vídeos «primero para miembros»

- El vídeo que explica la membresía está en `MEMBERS_VIDEO` (`core.js`). Dos plantillas tratan de él y los demás emails automáticos llevan un recuadro final «Hazte miembro», que se quita en Envíos.
- Las plantillas sin vídeo llevan una ilustración propia (`image`, ruta de `public/email/`), que se copia al email al crearlo. No borres ni cambies de nombre esos archivos: los emails ya enviados los siguen cargando.
- Los vídeos que solo ven los miembros (lista `UUMO…` de YouTube) no entran en la web ni en los emails. Se recuerdan en `settings.members_only_ids`; cuando pasan a público entran como nuevos, con esa fecha.
