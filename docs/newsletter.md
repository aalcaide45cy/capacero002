# Newsletter y envío de emails

- **Buzón**: SMTP de IONOS (`api/_lib/mail.js`). Variables en Vercel: `SMTP_USER` (dirección del buzón) y `SMTP_PASS`. Opcionales:
  `SMTP_HOST` (por defecto `smtp.ionos.es`), `SMTP_PORT` (465), `SMTP_FROM_NAME` y `COLLAB_TO`. Tras cambiarlas hay que volver a desplegar.
  Sin `SMTP_USER`/`SMTP_PASS` el formulario no se muestra y no se envía nada. Cambiar de proveedor es cambiar estas variables.
- **Alta**: formulario del pie (`NewsletterForm.jsx`, enlace directo `/#newsletter`) → `/newsletter/alta` → email de confirmación → `/newsletter/confirmar`.
  Solo al confirmar se crea o actualiza la fila de `subscribers` con consentimiento.
- **Baja**: enlace firmado en cada email (`/newsletter/baja`) y botón de baja de Gmail/Outlook (`List-Unsubscribe`).
- **Envío**: `/admin/emails` (borrador, vista previa, prueba y envío). Solo a suscriptores activos con consentimiento.
  Máximo 400 emails por hora (IONOS admite 500 por buzón); lo que queda lo continúa `api/cron-sync.js`.
- **Colaboraciones**: el formulario manda copia a `colaboraciones@`; si el SMTP falla se usa `COLLAB_LEGACY_WEBHOOK`.
- **Pruebas**: `npm test` y `TEST_DATABASE_URL=<postgres de PRUEBA> npm run test:integration` (borra esa base).
