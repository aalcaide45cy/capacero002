# La web en Cloudflare Workers

Estado: preparada, con el dominio todavía en Vercel. Las dos plataformas compilan el mismo repositorio, así que volver atrás es volver a apuntar el DNS.

## Cómo encaja

| Pieza | Qué hace |
| :--- | :--- |
| `wrangler.jsonc` | Configuración del Worker `capacero3d` |
| `cloudflare/worker.js` | Entrada: redirecciones, páginas de la SPA, 404, API y tareas programadas |
| `cloudflare/router.js` | Aplica las reglas de `vercel.json`, que sigue siendo la única lista de rutas |
| `cloudflare/node-adapter.js` | Da a las funciones de `api/` el mismo `(req, res)` que Vercel |
| `public/_headers` | Caché de `/assets/*` y `/sw.js`, y `noindex` en la dirección `workers.dev` |

Los ficheros de `dist/` los sirve Cloudflare sin ejecutar código. La API corre en un Durable Object (`ApiServer`), que reutiliza las conexiones con Neon.

Dos normas al escribir en `api/`: nada de valores aleatorios ni conexiones al cargar el módulo (solo dentro de funciones), y la IP del visitante se lee de `x-real-ip`.

## Publicar

En Cloudflare, Workers Builds conectado a este repositorio:

- Compilar: `npm run build`
- Publicar: `npx wrangler@4 deploy`

Para probar en local: `npm run build` y `npx wrangler@4 dev`, con las variables en `.dev.vars` (no se sube al repo).

## Variables

En el Worker, como secretos, las mismas de la tabla del README. Cambian o se añaden:

- `DEPLOY_HOOK_URL`: enlace de despliegue de Workers Builds (sustituye a `VERCEL_DEPLOY_HOOK_URL`).
- `STAGING_ORIGIN`: solo durante las pruebas, la dirección `https://capacero3d.<cuenta>.workers.dev`. Se quita al terminar.
- `ADMIN_ENC_KEY` tiene que ser la misma que en Vercel. Con otra dejan de valer el código de acceso al panel y los enlaces de baja de los emails.

En la compilación hacen falta `DATABASE_URL`, `DATABASE_URL_MIGRATIONS`, `YOUTUBE_API_KEY`, `SMTP_USER` y `SMTP_PASS`. `SKIP_MIGRATIONS=1` evita que las dos plataformas apliquen migraciones a la vez: se quita el día del cambio. La API de Workers Builds solo acepta tokens personales (My Profile > API Tokens): uno de la cuenta da 401.

## Cambio de dominio

1. Crear la zona en Cloudflare y copiar todos los registros de IONOS. Los de correo (MX, SPF, DKIM, DMARC) y los de verificación van sin proxy.
2. Comparar registro a registro antes de cambiar los servidores de nombres.
3. Quitar los `crons` de `vercel.json` y poner los de `wrangler.jsonc`: `0 7-20 * * *` y `30,35,40,45,50,55 16-17 * * *` (UTC). Nunca los dos a la vez.
4. Añadir `www.capacero3d.com` y `capacero3d.com` como dominios del Worker (la raíz redirige a www).
5. Cambiar los servidores de nombres en IONOS y adaptar `scripts/vigilante.py` (NS, IP de la raíz y CNAME de www).
