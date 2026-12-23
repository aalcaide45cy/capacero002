# Newsletter y envío de emails

- **Buzón**: SMTP de IONOS (`api/_lib/mail.js`). Variables en Vercel: `SMTP_USER` (dirección del buzón) y `SMTP_PASS`. Opcionales:
  `SMTP_HOST` (por defecto `smtp.ionos.es`), `SMTP_PORT` (465), `SMTP_FROM_NAME` y `COLLAB_TO`. Tras cambiarlas hay que volver a desplegar.
  Sin `SMTP_USER`/`SMTP_PASS` el formulario no se muestra y no se envía nada. Cambiar de proveedor es cambiar estas variables.
- **Alta**: formulario del pie (`NewsletterForm.jsx`, enlace directo `/#newsletter`) → `/newsletter/alta` → email de confirmación → `/newsletter/confirmar`.
  Solo al confirmar se crea o actualiza la fila de `subscribers` con consentimiento.
- **Baja**: enlace firmado en cada email (`/newsletter/baja`) y botón de baja de Gmail/Outlook (`List-Unsubscribe`).
- **Envío**: `/admin/emails` (borrador, vista previa, prueba y envío). Solo a suscriptores activos con consentimiento.
  Máximo 400 emails por hora (IONOS admite 500 por buzón); lo que queda lo continúa `api/cron-sync.js`.
- **Envío automático** (`auto.js`, apagado por defecto; se activa y ajusta en `/admin/emails`). Lo llama `api/cron-sync.js`, que Vercel ejecuta
  cada hora de 7 a 20 UTC. Como mucho un email automático al día, en este orden:
  1. `video1`: vídeo publicado después de activarlo (y hace menos de 3 días). Sale en cuanto se detecta, entre las 9 y las 22 h de Madrid.
  2. `video2`: segundo aviso, al día siguiente, a la hora elegida.
  3. `cola`: siguiente plantilla aprobada, cada N días (3). Con «ocupan el turno», los días se cuentan también desde los emails de vídeo.
- **Plantillas** (`email_templates`, `/admin/emails/templates`): sin aprobar no se envían. Nuevas tandas: una migración con más filas `cola`, siguiendo `position`.
  Marcas: `{nombre}`, `{video}` y, en las de vídeo, `{titulo}`, `{resumen}` y `{puntos}`, que `videoText.js` saca de la descripción de YouTube.
  Si falta un dato se quita su párrafo. Los vídeos con colaboración pagada llevan el aviso de publicidad.
- **Estadísticas** (`email_events`, `/admin/emails/stats`): píxel `/newsletter/a` y enlaces firmados `/newsletter/c`. No se guarda la IP. Se puede apagar en el panel.
- **Importar contactos**: se pegan desde Excel en `/admin/emails`. Las listas de personas nunca se guardan en el repositorio.
- **Colaboraciones**: el formulario manda copia a `colaboraciones@`; si el SMTP falla se usa `COLLAB_LEGACY_WEBHOOK`.
- **Pruebas**: `npm test` y `TEST_DATABASE_URL=<postgres de PRUEBA> npm run test:integration` (borra esa base).
