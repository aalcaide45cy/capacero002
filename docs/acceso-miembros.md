# Acceso por membresía de YouTube

Cada herramienta tiene un modo que decide el administrador en `/admin/tools`: **Solo yo** (por defecto, todas), **Miembros e invitados** (según nivel de membresía) o **Pública**. Nada se asigna a miembros hasta que el administrador lo elige.

## Piezas
- `api/_lib/access/google.js`: OAuth 2.0 con PKCE (state + nonce en cookie firmada de 10 min, `__Host-cc_oauth`).
- `api/_lib/access/handler.js`: rutas `/api/auth/{me,login,callback,logout,connect,discord,discord-callback}` (se sirven desde `api/admin.js`, límite de 12 funciones).
- `api/_lib/access/core.js`: sesiones (`site_sessions`, cookie `__Host-cc_site`, 30 días, solo se guarda el hash), `toolsFor()` (permisos), `checkTool()` (para APIs), `revokeLostAccess()`.
- `api/_lib/access/members.js`: `members.list` / `membershipsLevels.list` con el token del propietario (cifrado AES-GCM con `ADMIN_ENC_KEY` en `access_oauth`), sincronización y comprobación en directo al entrar.
- `api/_lib/access/adminUi.js`: páginas `/admin/members` y `/admin/tools`.
- `src/components/Access/ToolGate.jsx`: puerta del frontend; `ToolsHub.jsx`: portada `/herramientas`.
- Migración `011_member_access.sql`: `access_tools`, `access_levels`, `access_level_tools`, `yt_members`, `access_guests`, `site_users`, `site_sessions`, `access_oauth`.

## Quién tiene acceso
1. **Propietario**: cuenta de Google con el mismo email que el administrador de `/admin` (la primera cuenta que entra queda fijada por su identificador `sub`). Todas las herramientas; con `next=/admin` entra también al panel (la contraseña+TOTP sigue como vía de reserva). «He olvidado la contraseña» (`/admin/recuperar`) usa esta misma entrada y lleva a `/admin/password`, donde se elige otra confirmando un código TOTP; no depende del correo.
2. **Invitado**: email de Google dado de alta en `/admin/members`, con herramientas elegidas y caducidad opcional.
3. **Miembro**: canal con membresía activa en `yt_members`. Herramientas = las de «Cualquier miembro» + las de cada nivel al que accede (`/admin/tools`).
Una herramienta desactivada no se concede a nadie; una en modo «Solo yo» solo la usa el propietario; una «Pública» no pide entrar. Los invitados y los niveles solo pueden recibir herramientas en modo «Miembros e invitados».

## Cómo sabe la web quién es miembro
La API no da emails, solo canales. Un miembro entra con Google (scopes básicos); si no es invitado y aún no se conoce su canal, se le pide
`youtube.readonly` una sola vez para leer su canal (el token no se guarda). Al entrar se comprueba en directo con `members.list`
(`filterByMemberChannelId`); si la API falla se usa lo sincronizado.

## Entrar con Discord
YouTube sincroniza sus niveles como roles del servidor de Discord; la web lee esos roles. Cubre solo a los miembros que estén en el servidor.
- `api/_lib/access/discord.js` y rutas `/api/auth/discord` y `/api/auth/discord-callback`. Tablas `access_discord` y `discord_members` (migración 047); `site_users.discord_id`.
- La persona autoriza solo `identify`. Los roles los lee un bot sin permisos (no necesita intents). El código se canjea con PKCE, sin secreto de cliente.
- Solo cuentan los roles creados por una integración, no los hechos a mano. El nivel se deduce del nombre del rol y se puede corregir en `/admin/members`. El rol general da «Cualquier miembro».
- A quien no tiene rol no se le abre sesión ni se le guarda la cuenta. `cron-sync` repasa cada 20 h a quien entró (15 por pasada) y retira el acceso al que perdió el rol. **Si Discord falla no se quita nada**.
- Puesta en marcha: en discord.com/developers crear la aplicación, añadir en OAuth2 la vuelta `https://www.capacero3d.com/api/auth/discord-callback`, desmarcar «Public Bot» y pegar el token del bot en `/admin/members`; después, añadir el bot al servidor con el enlace que sale ahí.
- El botón está oculto (`SHOW_DISCORD_LOGIN` en `src/utils/discordLogin.js`); con `?discord=1` en la dirección se ve para probarlo.

## Sincronización diaria
`api/cron-sync` (Vercel Cron 07:00 UTC y GitHub cada hora) llama a `syncMembersIfDue`: 1 vez cada 20 h, o en cuanto la anterior falló.
Marca bajas, cierra sesiones y elimina vínculos de Llamadas rápidas de quien se queda sin acceso. **Si YouTube falla no se quita nada**
(se guarda el error y se ve en `/admin/members`); si devuelve 0 miembros cuando había ≥3 se ignora.

## Qué se bloquea
- Páginas React `/tp`, `/tp/monitor`, `/editor`, `/estadisticas`: `ToolGate` (el código del cliente es público; los datos del teleprompter y del editor están en el navegador de cada usuario).
- `/tp/monitor-obs` **no** pide login (OBS no puede iniciar sesión con Google): la imagen solo se ve con el identificador de sala, que solo reparte quien abrió la sala.
- `api/tp-rtc`: crear o reservar sala exige sesión con acceso a `teleprompter`.
- `/qpush`: la página, la descarga de la extensión y el emparejamiento del iPhone (`link/claim`) exigen acceso a `llamadas`. El enlace queda asociado a la cuenta y se borra al perder el acceso.
- `/dieta`: sigue con su sesión propia en el servidor; solo el propietario, también con «Entrar con Google».
- Si `GOOGLE_CLIENT_ID/SECRET` no están configurados, **no se exige nada** (para no dejar fuera al propietario durante la puesta en marcha).

## Añadir una herramienta nueva
1. `/admin/tools` → «Añadir herramienta» (identificador, nombre, ruta, modo) y, si es para miembros, marcar en la matriz qué niveles la incluyen.
2. En el código, envolver su página con `<ToolGate slug="identificador">…</ToolGate>` (ver `src/App.jsx`) y, si tiene API propia, llamar a `checkTool(pool, req, 'identificador')` de `api/_lib/access/core.js`.

## Puesta en marcha (una vez)
1. Google Cloud → proyecto del canal → *Pantalla de consentimiento*: tipo Externo, **estado «En producción»** (en «Pruebas» el token del canal caduca a los 7 días), scopes `openid`, `email`, `profile`, `youtube.readonly` y `youtube.channel-memberships.creator`.
2. *Credenciales* → ID de cliente OAuth → *Aplicación web*, URI de redirección: `https://www.capacero3d.com/api/auth/callback`.
3. En Vercel: `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` (sensibles) y redeploy.
4. `/admin` → Miembros → «Conectar canal de YouTube» con la cuenta propietaria del canal.

## Lista de miembros por CSV (cuando YouTube no da `members.list`)

Google solo permite `members.list` a canales a los que un representante de YouTube ha dado acceso; al resto les responde 403 aunque el permiso esté concedido (los niveles, `membershipsLevels.list`, sí funcionan). En ese caso:

- La sincronización diaria actualiza solo los **niveles** y no lo marca como error (`access_oauth.members_api = 'forbidden'`).
- La lista de miembros se sube en `/admin/members` → «Subir lista de miembros», con el CSV de YouTube Studio (Ingresos → Miembros del canal → Ver los miembros de tu canal → descargar). Sustituye a la lista anterior: quien no aparezca pasa a baja y pierde sesiones y vínculos. Se identifica a cada miembro por el ID de canal (`UC…`) del enlace al perfil y el nivel por su nombre.
