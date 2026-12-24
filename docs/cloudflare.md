# La web en Cloudflare Workers

Estado: es la web publicada en www.capacero3d.com. Vercel sigue compilando el mismo repositorio como reserva.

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

En la compilación hacen falta `DATABASE_URL`, `DATABASE_URL_MIGRATIONS`, `YOUTUBE_API_KEY` y `NEWSLETTER_FORM=1` (muestra el formulario de la newsletter). La API de Workers Builds solo acepta tokens personales (My Profile > API Tokens): uno de la cuenta da 401.

## Migraciones

Las de `db/migrations` se aplican solas al fusionar en `main`, al principio de la compilación de Cloudflare. Vercel, las demás ramas y las compilaciones locales no las aplican. Si una falla, se deshace, la compilación se para y la web publicada no cambia. Mientras siga en marcha la versión anterior del código, la base ya tiene la estructura nueva: añadir columnas y tablas, no quitar ni renombrar lo que aún se usa.

## Dominio

- El dominio está registrado en Sered: los servidores de nombres se cambian allí. El DNS lo lleva Cloudflare y el correo sigue en IONOS.
- Los registros de correo (MX, SPF, DKIM, DMARC, autodiscover) y los de verificación van sin proxy.
- `www.capacero3d.com` y `capacero3d.com` son dominios del Worker; la raíz redirige a www.
- Los horarios de `api/cron-sync` están en `wrangler.jsonc`. No ponerlos también en `vercel.json`: se harían dos veces las mismas tareas.
- Para volver a Vercel: quitar esos dos dominios del Worker, crear `A @ 216.198.79.1` y el CNAME de www hacia Vercel sin proxy, pasar los horarios a `vercel.json` y cambiar en `scripts/db/migrate.js` dónde se aplican las migraciones.
