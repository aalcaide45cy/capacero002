# Campañas de la web

Avisos con diseño propio que salen al entrar en la web. Se crean en `/admin/campaigns`; al pulsarlos se abre el formulario de la guía (o una dirección).

- **Diseño y reglas** (`src/campaign/model.js`): valores permitidos, limpieza (`cleanDesign`, `cleanRules`) y qué campaña toca (`chooseCampaign`). El servidor limpia al guardar y al servir: nada de lo guardado llega sin pasar por ahí. Cada elemento tiene su sitio y su tamaño en el ordenador (`d`) y en el móvil (`m`, menos de 640 px).
- **Dibujo** (`src/campaign/render.js`): el compositor y la web usan el mismo código, dentro de un shadow root. Animaciones propias en `scenes.js`; plantillas en `templates.js`. Con «reducir movimiento» en el dispositivo no hay animaciones.
- **Compositor** (`src/campaign/editor.js`): se compila aparte a `dist/panel/campanas.js` (`scripts/build-campaigns.js`, en `postbuild`) y también pinta las miniaturas de la lista. Estilos en `api/_lib/campaigns/composerCss.js`.
- **En la web** (`src/components/V4/SiteCampaign.jsx`): con alguna campaña activa no sale la ventana de la guía (`NewsletterPopup`) en ninguna página ni dispositivo, aunque a esa visita no le toque la campaña. Espera a que se conteste al aviso de cookies, no tapa un vídeo a la vista y no sale a quien ya se apuntó, salvo que se marque o que en ese navegador se haya abierto `/admin/campaigns` (`capacero_panel`): así quien lleva la web ve siempre sus campañas. Si hay varias activas, manda la activada más tarde.
- **Rutas públicas** (`api/_lib/campaigns/store.js`): `/avisos/activos` (un minuto en la caché de Cloudflare: es lo que tarda en notarse un cambio), `/avisos/m/<archivo>` y `/avisos/cuenta`.
- **Archivos**: en Postgres (`web_campaign_media`), hasta 4,4 MB. Se reconocen por su contenido; SVG no se admite. Las fotos se reducen en el navegador antes de subir. Para los vídeos, `cloudflare/worker.js` guarda el archivo entero en la caché y sirve los trozos desde ahí.
- **Vista previa**: `/?aviso=prueba` (lo que hay en el compositor, por `sessionStorage`) y `/?aviso=<id>` (guardada, pide la sesión del panel). No cuentan.
- **Resultados** (`web_campaign_stats`): sumas por día y dispositivo, sin identificadores y solo de quien acepta las cookies; `total` son todas las altas confirmadas. Las altas llevan el origen `web: campaña`.
- **Pruebas**: `tests/campaigns.test.js` y `tests/campaigns.integration.test.js`.
- **Interruptores**: cada campaña, y la ventana de la guía (`settings.guide_popup`), se encienden por separado en móvil y ordenador desde `/admin/campaigns`. Llegan a la web en `/avisos/activos`; si no responde, no sale nada.
