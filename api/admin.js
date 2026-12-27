// api/admin.js - Panel de administración de Capa Cero 3D (capacero3d.com/admin).
// Una sola función que sirve HTML renderizado en el servidor. Seguridad: contraseña + TOTP, sesión en cookie
// HttpOnly/Secure/SameSite=Strict (solo se guarda su hash en la base), CSRF, comprobación de Origin, límite de intentos
// por IP y email, CSP con nonce, consultas parametrizadas y registro de auditoría.
import crypto from 'crypto';
import QRCode from 'qrcode';
import { getPool } from './_lib/db.js';
import {
  hashPassword, verifyPassword, newTotpSecret, verifyTotp, otpauthUrl, encrypt, decrypt,
  sha256, randomToken, csrfFor, safeEqual, signState, readState, parseCookies
} from './_lib/adminSecurity.js';
import { COOKIE, getSession, sameOrigin } from './_lib/adminSession.js';
import { searchesWithoutResults } from './_lib/searchGaps.js';
import { extractYoutubeId, fetchVideoById, insertVideo, triggerDeploy } from './_lib/youtube.js';
import { runSync } from './_lib/sync.js';
import { getDelayDays, releaseDueVideos, releaseVideo, MAX_DELAY_DAYS } from './_lib/delay.js';
import { sendNotification, processDueNotifications } from './_lib/push.js';
import { accessHandler } from './_lib/access/handler.js';
import { makeAccessAdmin, MEMBERS_JS } from './_lib/access/adminUi.js';
import { googleConfigured } from './_lib/access/google.js';
import { checkTool, loadAccessContext } from './_lib/access/core.js';
import { mailConfigured } from './_lib/mail.js';
import { makeSubscribersAdmin } from './_lib/newsletter/subscribersUi.js';
import { CALENDAR_JS } from './_lib/newsletter/calendarUi.js';
import { getConfig } from './_lib/newsletter/config.js';
import { LIST_JS, READ_JS, SENDING_JS, TEMPLATES_JS, makeNewsletterAdmin } from './_lib/newsletter/adminUi.js';
import { EDITOR_CSS, EDITOR_JS, OLD_WRITE_JS } from './_lib/newsletter/editorUi.js';
import { BACKUP_JS, makeBackupAdmin } from './_lib/backup/adminUi.js';
import { joinRedirect } from './_lib/messages/join.js';
import { MESSAGES_JS, makeMessagesAdmin } from './_lib/messages/adminUi.js';
import { CAMPAIGNS_SCRIPT, LIST_CSS as CAMPAIGNS_CSS, makeCampaignsAdmin } from './_lib/campaigns/adminUi.js';
import { COMPOSER_CSS } from './_lib/campaigns/composerCss.js';
import { ADMIN_TRACKING, CAN_RECEIVE } from './_lib/newsletter/core.js';
import { VIEW, btn, esc, head, icon, kpis, page, sectionOf } from './_lib/panel/layout.js';
import { PINS_KEY, listPins, togglePin } from './_lib/panel/pins.js';
import { makeMemberPathAdmin } from './_lib/panel/memberPath.js';

// Plazo fijo desde que se entra, en cada dispositivo; no hay corte por inactividad.
const SESSION_DAYS = 15;
const fmtDate = (d) => d ? new Date(d).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'short' }) : '—';
const fmtDay = (d) => d ? new Date(d).toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const num = (n) => Number(n || 0).toLocaleString('es-ES');
const asBool = (v) => v === true || v === 'true';
const plural = (c, one, many) => `${num(c)} ${Number(c) === 1 ? one : many}`;
const SYNC_INTERVALS = [[30, 'Cada 30 minutos'], [60, 'Cada hora'], [180, 'Cada 3 horas'], [360, 'Cada 6 horas'], [720, 'Cada 12 horas'], [1440, 'Una vez al día']];

const flashBox = (q) => q.m ? `<div class="flash">${esc(String(q.m).slice(0, 300))}</div>` : q.e ? `<div class="flash err">${esc(String(q.e).slice(0, 300))}</div>` : '';
function redirect(res, to, kind, msg) {
  const sep = to.includes('?') ? '&' : '?';
  res.status(303).setHeader('Location', msg ? `${to}${sep}${kind}=${encodeURIComponent(msg)}` : to).end();
}

// ---------- Utilidades ----------
const clientIp = (req) => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'desconocida';

async function audit(pool, session, action, detail, ip) {
  await pool.query('INSERT INTO audit_log (admin_id, action, detail, ip) VALUES ($1,$2,$3,$4)', [session?.adminId ?? null, action, JSON.stringify(detail || {}), ip]).catch(() => {});
}

async function startSession(pool, req, res, adminId) {
  const token = randomToken(32);
  await pool.query(
    `INSERT INTO admin_sessions (admin_id, token_hash, ip, user_agent, expires_at) VALUES ($1,$2,$3,$4, now() + ($5 || ' days')::interval)`,
    [adminId, sha256(token), clientIp(req), String(req.headers['user-agent'] || '').slice(0, 300), String(SESSION_DAYS)]);
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_DAYS * 86400}`);
}

async function tooManyAttempts(pool, ip, email) {
  const { rows } = await pool.query(
    `SELECT count(*) FILTER (WHERE ip = $1) AS by_ip, count(*) FILTER (WHERE email = $2) AS by_email
     FROM login_attempts WHERE NOT success AND ts > now() - interval '15 minutes'`, [ip, email]);
  return Number(rows[0].by_ip) >= 5 || Number(rows[0].by_email) >= 8;
}

async function getSetting(pool, key, def) {
  const { rows } = await pool.query('SELECT value FROM settings WHERE key = $1', [key]);
  return rows[0] ? rows[0].value : def;
}
async function setSetting(pool, key, value) {
  await pool.query(`INSERT INTO settings (key, value, updated_at) VALUES ($1,$2,now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [key, JSON.stringify(value)]);
}

// ---------- Login y alta ----------
function loginForm(nonce, res, error) {
  return page(res, 'Entrar', `<div class="card"><h1>Bienvenido</h1><p class="sub">Entra con Google o, como vía de reserva, con tu contraseña y el código de tu app de autenticación.</p>${error ? `<div class="flash err">${esc(error)}</div>` : ''}
    <form method="post" action="/admin/login" autocomplete="off">
    <label>Email</label><input name="email" type="email" required autocomplete="username">
    <label>Contraseña</label><input name="password" type="password" required autocomplete="current-password">
    <label>Código de la app de autenticación (6 dígitos)</label><input name="code" inputmode="numeric" pattern="[0-9 ]{6,7}" required autocomplete="one-time-code">
    <p style="margin-top:20px"><button type="submit">Entrar</button></p></form>
    ${googleConfigured() ? '<p class="sub" style="text-align:center;margin:18px 0 8px">o</p><a href="/api/auth/login?next=/admin" style="text-decoration:none"><button type="button" class="sec">Entrar con Google</button></a>' : ''}
    ${googleConfigured() ? '<p style="text-align:center;margin:18px 0 0"><a href="/admin/recuperar">He olvidado la contraseña</a></p>' : ''}</div>`, { nonce, nav: false, status: error ? 401 : 200 });
}

// ---------- Recuperar y cambiar la contraseña ----------
// La cuenta de Google del propietario ya abre el panel: tras entrar con ella se elige otra contraseña confirmando el código TOTP.
function pageRecover(res, nonce) {
  const body = googleConfigured()
    ? `<p class="sub">Entra con tu cuenta de Google y elige una contraseña nueva. Ten a mano tu app de autenticación.</p>
    <p style="margin:20px 0 0"><a href="/api/auth/login?next=/admin/password" style="text-decoration:none"><button type="button">Continuar con Google</button></a></p>`
    : '<p class="sub">La recuperación no está disponible: falta configurar la entrada con Google.</p>';
  return page(res, 'Recuperar contraseña', `<div class="card"><h1>Recuperar la contraseña</h1>${body}
    <p style="text-align:center;margin:18px 0 0"><a href="/admin/login">Volver</a></p></div>`, { nonce, nav: false });
}

function passwordForm(res, nonce, session, error, status = 200) {
  return page(res, 'Nueva contraseña', `<div class="card"><h1>Nueva contraseña</h1><p class="sub">Al guardarla se cierran las demás sesiones abiertas.</p>${error ? `<div class="flash err">${esc(error)}</div>` : ''}
    <form method="post" action="/admin/password" autocomplete="off"><input type="hidden" name="csrf" value="${esc(session.csrf)}">
    <input type="email" name="username" value="${esc(session.email)}" autocomplete="username" readonly hidden>
    <label>Contraseña nueva (mínimo 12 caracteres)</label><input name="password" type="password" minlength="12" maxlength="200" required autocomplete="new-password">
    <label>Repite la contraseña</label><input name="password2" type="password" minlength="12" maxlength="200" required autocomplete="new-password">
    <label>Código de la app de autenticación (6 dígitos)</label><input name="code" inputmode="numeric" pattern="[0-9 ]{6,7}" required autocomplete="one-time-code">
    <p style="margin-top:20px"><button type="submit">Guardar contraseña</button></p></form>
    <p style="text-align:center;margin:18px 0 0"><a href="/admin">Ahora no</a></p></div>`, { nonce, nav: false, status });
}

/** Exige sesión abierta (con CSRF ya comprobado) y un código TOTP sin usar; no pide la contraseña anterior. */
async function handlePassword(pool, req, res, nonce, ctx) {
  const { session, body, ip } = ctx;
  if (req.method === 'GET') return passwordForm(res, nonce, session);
  // Contador propio: los intentos fallidos de quien ha olvidado la contraseña no deben impedirle recuperarla.
  const key = `cambio:${session.email}`;
  if (await tooManyAttempts(pool, '', key)) return passwordForm(res, nonce, session, 'Demasiados intentos. Espera 15 minutos.', 429);
  const pw = String(body.password || '');
  if (pw.length < 12 || pw.length > 200 || pw !== String(body.password2 || '')) {
    return passwordForm(res, nonce, session, 'La contraseña debe tener al menos 12 caracteres y coincidir en los dos campos.', 400);
  }
  const { rows: [user] } = await pool.query('SELECT totp_secret_enc FROM admin_users WHERE id = $1', [session.adminId]);
  const step = verifyTotp(decrypt(user.totp_secret_enc), body.code);
  if (step === null || step <= Number(await getSetting(pool, 'admin_totp_last', 0))) {
    await pool.query('INSERT INTO login_attempts (ip, email, success) VALUES ($1,$2,false)', [ip, key]);
    await audit(pool, session, 'password_change_failed', {}, ip);
    return passwordForm(res, nonce, session, 'Código incorrecto o ya usado. Espera al siguiente e inténtalo de nuevo.', 400);
  }
  await setSetting(pool, 'admin_totp_last', step);
  await pool.query('UPDATE admin_users SET password_hash = $2 WHERE id = $1', [session.adminId, hashPassword(pw)]);
  await pool.query('UPDATE admin_sessions SET revoked_at = now() WHERE admin_id = $1 AND id <> $2 AND revoked_at IS NULL', [session.adminId, session.id]);
  await pool.query('UPDATE diet_sessions SET revoked_at = now() WHERE owner_id = $1 AND revoked_at IS NULL', [session.adminId]);
  await audit(pool, session, 'password_changed', {}, ip);
  return redirect(res, '/admin', 'm', 'Contraseña cambiada.');
}

async function handleLogin(pool, req, res, nonce) {
  if (req.method === 'GET') return loginForm(nonce, res);
  if (!sameOrigin(req)) return res.status(403).send('Origen no permitido');
  const ip = clientIp(req);
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 200);
  if (await tooManyAttempts(pool, ip, email)) return page(res, 'Bloqueado', `<div class="card" style="max-width:420px;margin:40px auto"><h1>Demasiados intentos</h1><p>Espera 15 minutos antes de volver a intentarlo.</p>${googleConfigured() ? '<p><a href="/admin/recuperar">He olvidado la contraseña</a></p>' : ''}</div>`, { nonce, nav: false, status: 429 });

  const { rows } = await pool.query('SELECT id, email, password_hash, totp_secret_enc FROM admin_users WHERE email = $1', [email]);
  const user = rows[0];
  // Se verifica siempre la contraseña (con hash de relleno si el usuario no existe) para no revelar si el email es válido.
  const pwOk = verifyPassword(String(req.body?.password || ''), user?.password_hash);
  let step = null;
  if (user && pwOk) {
    step = verifyTotp(decrypt(user.totp_secret_enc), req.body?.code);
    if (step !== null) {
      const last = Number(await getSetting(pool, 'admin_totp_last', 0));
      if (step <= last) step = null; // un código TOTP solo vale una vez
    }
  }
  const ok = Boolean(user && pwOk && step !== null);
  await pool.query('INSERT INTO login_attempts (ip, email, success) VALUES ($1,$2,$3)', [ip, email, ok]);
  if (!ok) {
    await audit(pool, null, 'login_failed', { email }, ip);
    return loginForm(nonce, res, 'Datos incorrectos.');
  }
  await setSetting(pool, 'admin_totp_last', step);
  await pool.query('UPDATE admin_users SET last_login_at = now() WHERE id = $1', [user.id]);
  await startSession(pool, req, res, user.id);
  await audit(pool, { adminId: user.id }, 'login', {}, ip);
  return redirect(res, '/admin');
}

async function handleSetup(pool, req, res, nonce) {
  const ip = clientIp(req);
  const noSetup = () => page(res, 'Alta', '<div class="card" style="max-width:420px;margin:40px auto"><h1>Enlace no válido</h1><p>El enlace de alta ha caducado o ya se usó.</p></div>', { nonce, nav: false, status: 404 });
  const { rows: existing } = await pool.query('SELECT 1 FROM admin_users LIMIT 1');
  if (existing.length) return noSetup();
  const setup = await getSetting(pool, 'admin_setup', null);
  const token = String(req.query.t || req.body?.t || '');
  if (!setup || new Date(setup.exp) < new Date() || !token || !safeEqual(sha256(token), setup.hash)) return noSetup();

  if (req.method === 'POST' && !sameOrigin(req)) return res.status(403).send('Origen no permitido');
  const hidden = `<input type="hidden" name="t" value="${esc(token)}">`;

  if (req.method === 'POST' && req.body?.step === 'confirm') {
    const st = readState(req.body.state);
    if (!st || st.email !== setup.email) return noSetup();
    const secret = decrypt(st.secret);
    const firstStep = verifyTotp(secret, req.body.code);
    if (firstStep === null) {
      return page(res, 'Alta', setupConfirmHtml(await qr(secret, st.email), secret, req.body.state, hidden, 'Código incorrecto, prueba de nuevo.'), { nonce, nav: false, status: 400 });
    }
    const { rows } = await pool.query('INSERT INTO admin_users (email, password_hash, totp_secret_enc) VALUES ($1,$2,$3) RETURNING id', [st.email, st.ph, st.secret]);
    await pool.query(`DELETE FROM settings WHERE key = 'admin_setup'`);
    await setSetting(pool, 'admin_totp_last', firstStep);
    await startSession(pool, req, res, rows[0].id);
    await audit(pool, { adminId: rows[0].id }, 'admin_created', { email: st.email }, ip);
    return redirect(res, '/admin', 'm', 'Cuenta creada. Ya estás dentro.');
  }
  if (req.method === 'POST' && req.body?.step === 'password') {
    const pw = String(req.body.password || '');
    if (pw.length < 12 || pw !== String(req.body.password2 || '')) {
      return page(res, 'Alta', setupPasswordHtml(hidden, 'La contraseña debe tener al menos 12 caracteres y coincidir en los dos campos.'), { nonce, nav: false, status: 400 });
    }
    const secret = newTotpSecret();
    const state = signState({ email: setup.email, ph: hashPassword(pw), secret: encrypt(secret) }, 15 * 60000);
    return page(res, 'Alta', setupConfirmHtml(await qr(secret, setup.email), secret, state, hidden), { nonce, nav: false });
  }
  return page(res, 'Alta', setupPasswordHtml(hidden), { nonce, nav: false });
}
const qr = async (secret, email) => QRCode.toString(otpauthUrl(secret, email), { type: 'svg', margin: 0 });
const setupPasswordHtml = (hidden, error) => `<div class="card" style="max-width:460px;margin:40px auto"><h1>Crear cuenta de administrador</h1>${error ? `<div class="flash err">${esc(error)}</div>` : ''}
  <form method="post" action="/admin/setup" autocomplete="off">${hidden}<input type="hidden" name="step" value="password">
  <label>Contraseña (mínimo 12 caracteres)</label><input name="password" type="password" minlength="12" required autocomplete="new-password">
  <label>Repite la contraseña</label><input name="password2" type="password" minlength="12" required autocomplete="new-password">
  <p><button>Continuar</button></p></form></div>`;
const setupConfirmHtml = (svg, secret, state, hidden, error) => `<div class="card" style="max-width:460px;margin:40px auto"><h1>Activa el segundo factor</h1>
  <p class="mut">Escanea el código con Google Authenticator, Microsoft Authenticator, 1Password o similar. Si no puedes escanearlo, introduce esta clave: <code>${esc(secret)}</code></p>
  <div class="qr">${svg}</div>${error ? `<div class="flash err">${esc(error)}</div>` : ''}
  <form method="post" action="/admin/setup" autocomplete="off">${hidden}<input type="hidden" name="step" value="confirm"><input type="hidden" name="state" value="${esc(state)}">
  <label>Código de 6 dígitos que muestra la app</label><input name="code" inputmode="numeric" pattern="[0-9 ]{6,7}" required autocomplete="one-time-code">
  <p><button>Crear cuenta</button></p></form></div>`;

// ---------- Páginas ----------
/** Para cifras de apartados que pueden no existir todavía: si la consulta falla, esa cifra no sale y el resto de la pantalla sí. */
const safe = (promise) => promise.then((r) => r, () => null);
const csrfField = (ctx) => `<input type="hidden" name="csrf" value="${esc(ctx.session.csrf)}">`;
const postBtn = (ctx, action, fields, label, cls = '') => `<form method="post" action="/admin/${action}">${csrfField(ctx)}${Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join('')}<button${cls ? ` class="${cls}"` : ''}>${label}</button></form>`;

/** Una chincheta en Inicio: el nombre del bloque en grande, la pantalla a la que pertenece debajo y su botón para quitarla. */
function pinTile(p) {
  const parts = p.label.split(' · '), name = parts.pop(), where = parts.join(' · ');
  const key = p.href.slice('/admin/'.length).split(/[/#]/)[0];
  return `<div class="pinned"><a href="${esc(p.href)}">${icon(key)}<span>${esc(name)}${where ? `<small>${esc(where)}</small>` : ''}</span></a><button type="button" class="pin" aria-pressed="true" data-pin="${esc(p.href)}" data-label="${esc(p.label)}" title="Quitar de Inicio" aria-label="Quitar de Inicio: ${esc(p.label)}">${icon('pin')}</button></div>`;
}

/** Lo que el menú avisa con un número. */
async function navBadges(pool) {
  const r = await safe(pool.query(`SELECT count(*)::int n FROM collaborations WHERE status = 'new'`));
  return { collaborations: r?.rows[0].n || 0 };
}

const configChecks = () => [
  ['Despliegue automático (Deploy Hook)', process.env.DEPLOY_HOOK_URL],
  ['Notificaciones push (claves VAPID)', process.env.VAPID_PRIVATE_KEY && process.env.VAPID_PUBLIC_KEY],
  ['Envío de emails (SMTP_USER y SMTP_PASS)', mailConfigured()],
  ['Clave de la API de YouTube (estadísticas en vivo)', process.env.YOUTUBE_API_KEY]
];

async function pageDashboard(pool, ctx) {
  const pins = ctx.pins || [];
  const [v, s, n, r, d, q, live, col, subs, mem, auto, backup, memList, offer] = await Promise.all([
    pool.query(`SELECT count(*) total, coalesce(sum(views) FILTER (WHERE NOT hidden AND yt_public),0) views, max(published_at) last,
      count(*) FILTER (WHERE NOT hidden AND NOT is_short AND yt_public AND NOT delay_hold) visible,
      count(*) FILTER (WHERE NOT hidden AND yt_public AND delay_hold) held,
      count(*) FILTER (WHERE NOT hidden AND NOT is_short AND yt_public AND coalesce(extra->>'category','') = '') uncategorized FROM videos`),
    pool.query(`SELECT count(*) FILTER (WHERE status='active') active FROM push_subscriptions`),
    pool.query(`SELECT count(*) FILTER (WHERE status='scheduled') pending, max(sent_at) last FROM notifications`),
    pool.query(`SELECT * FROM sync_runs ORDER BY id DESC LIMIT 1`),
    pool.query(`SELECT count(*) c FROM visits WHERE ts > now() - interval '7 days'`),
    pool.query(`SELECT lower(x) term, count(*)::int sessions FROM analytics_sessions, jsonb_array_elements_text(searches) x
      WHERE ts > now() - interval '30 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 200`),
    pool.query(`SELECT title, description, slug, key_tip, extra->>'category' category FROM videos WHERE NOT hidden AND NOT is_short AND yt_public AND NOT delay_hold`),
    safe(pool.query(`SELECT count(*)::int n FROM collaborations WHERE status = 'new'`)),
    safe(pool.query(`SELECT count(*)::int n FROM subscribers s WHERE ${CAN_RECEIVE}`)),
    safe(pool.query(`SELECT count(*)::int n FROM yt_members WHERE status = 'active'`)),
    safe(getConfig(pool)),
    safe(BACKUPS.todo(pool)),
    safe(ACCESS.todo(pool)),
    safe(ACCESS.offer(pool))
  ]);
  const run = r.rows[0], t = v.rows[0];
  const missing = searchesWithoutResults(q.rows, live.rows);
  const fresh = col?.rows[0].n || 0;
  const todo = [
    backup,
    memList,
    ...(offer?.todo || []),
    fresh && [`<a href="/admin/collaborations">${plural(fresh, 'mensaje nuevo', 'mensajes nuevos')}</a> en Colaboraciones.`, '/admin/collaborations', 'Leer'],
    Number(t.uncategorized) && [`<a href="/admin/videos?ver=sincat">${plural(t.uncategorized, 'vídeo sin categoría', 'vídeos sin categoría')}</a>: ponles una para que se sumen a su curso.`, '/admin/videos?ver=sincat', 'Ver cuáles'],
    Number(t.held) && [`<a href="/admin/videos?ver=retenido">${plural(t.held, 'vídeo retenido', 'vídeos retenidos')}</a>: sale solo al cumplirse el retraso, o ya con «Publicar ya».`, '/admin/videos?ver=retenido', 'Verlos'],
    missing.length && [`Lo buscan en la web y no hay vídeo (30 días): ${missing.map((m) => `<b>${esc(m.term)}</b> (${num(m.sessions)})`).join(', ')}.`]
  ].filter(Boolean);
  const checks = configChecks(), bad = checks.filter(([, ok]) => !ok).length;
  const quick = [
    ['videos', 'Añadir un vídeo', 'Pegando su enlace de YouTube', '/admin/videos#nuevo'],
    ['emails', 'Escribir un email', 'A todos o a la lista del curso', '/admin/emails/editor'],
    ['subscribers', 'Emails enviados', 'Los que ya han salido y tus borradores', '/admin/emails#enviados'],
    ['calendar', 'Calendario de emails', 'Qué sale cada día', '/admin/emails/calendar'],
    ['messages', 'Copiar un mensaje privado', 'Para Instagram, TikTok…', '/admin/messages'],
    ['notifications', 'Enviar una notificación', 'Aviso push a los dispositivos', '/admin/notifications']
  ];
  return `${head('Inicio', { sub: 'Lo pendiente, las cifras de hoy y los atajos a lo que más se usa.', actions: btn('Ver la web', { href: '/', ic: 'eye', sec: true, view: 'capacero3d.com' }) })}${flashBox(ctx.query)}
  ${pins.length ? `<div class="card"><h2>Fijado por ti</h2><div class="quick fill">${pins.map(pinTile).join('')}</div></div>` : ''}
  <div class="card"><h2>Qué hacer</h2>${todo.length ? `<ul class="todo">${todo.map(([text, href, label]) => `<li><span class="t">${text}</span>${href ? `<span class="acts"><a href="${href}">${label}</a></span>` : ''}</li>`).join('')}</ul>` : '<p class="ok" style="margin:0">Nada pendiente.</p>'}</div>
  ${kpis([
    ['Visitas, 7 días', num(d.rows[0].c), 'a la web', '/admin/stats'],
    subs && ['Reciben emails', num(subs.rows[0].n), 'suscriptores', '/admin/subscribers'],
    mem && ['Miembros activos', num(mem.rows[0].n), 'del canal', '/admin/members'],
    ...(offer?.tiles || []),
    ['Vídeos en la web', num(t.visible), `de ${num(t.total)} guardados`, '/admin/videos'],
    ['Visualizaciones', num(t.views), 'en YouTube', '/admin/stats'],
    ['Avisos push', num(s.rows[0].active), 'dispositivos', '/admin/notifications']
  ])}
  <div class="card"><h2>Atajos</h2><div class="quick">${quick.map(([ic, label, note, href]) => `<a href="${href}">${icon(ic)}<span>${label}<small>${note}</small></span></a>`).join('')}</div>
    <p class="mut" style="margin:12px 0 0">Para tener aquí arriba cualquier otra cosa, pulsa la chincheta <span class="pin" style="opacity:1;margin:-6px 0;cursor:default">${icon('pin')}</span> que hay junto al título de cada pantalla y de cada bloque.</p></div>
  <div class="cols"><div class="card"><h2>Estado</h2><ul class="state">
    <li class="${!run ? 'off' : run.status === 'ok' ? '' : 'no'}"><span>Sincronización con YouTube: ${run ? `${fmtDate(run.started_at)} · <span class="${run.status === 'ok' ? 'ok' : 'bad'}">${esc(run.status)}</span> · ${run.new_videos ?? 0} nuevos · ${run.updated_videos ?? 0} actualizados${run.error ? `<br><span class="bad">${esc(run.error)}</span>` : ''}` : 'aún no se ha ejecutado.'}<div class="mut">Último vídeo publicado: ${fmtDate(t.last)}</div></span></li>
    ${auto ? `<li class="${auto.on ? '' : 'off'}"><span>Newsletter automática: ${auto.on ? '<span class="ok">activada</span>' : 'apagada'} · <a href="/admin/emails">ver envíos</a></span></li>` : ''}
    <li class="${Number(n.rows[0].pending) ? '' : 'off'}"><span>Notificaciones push: ${plural(n.rows[0].pending, 'programada', 'programadas')}<div class="mut">Última enviada: ${fmtDate(n.rows[0].last)}</div></span></li></ul></div>
  <div class="card"><h2>Estado de la configuración</h2><ul class="state">${checks.map(([l, ok]) => `<li${ok ? '' : ' class="no"'}><span>${esc(l)}${ok ? '' : ' <span class="bad">· falta</span>'}</span></li>`).join('')}</ul>
    ${bad ? '<p class="mut" style="margin:10px 0 0">Lo que falta se añade en Cloudflare, como secreto del Worker.</p>' : ''}</div></div>`;
}

const VIDEO_VIEWS = { web: 'En la web', retenido: 'Retenidos', sincat: 'Sin categoría', oculto: 'Ocultos', nopublico: 'No públicos en YouTube', destacado: 'Destacados' };

async function pageVideos(pool, ctx) {
  const { rows } = await pool.query(`SELECT youtube_id, slug, title, published_at, views, hidden, is_featured, is_scheduled, is_short, extra->>'category' AS category, key_tip, delay_hold, yt_public FROM videos ORDER BY published_at DESC NULLS LAST LIMIT 300`);
  const cats = (await pool.query(`SELECT DISTINCT extra->>'category' c FROM videos WHERE extra->>'category' IS NOT NULL ORDER BY 1`)).rows.map(r => r.c);
  const csrf = esc(ctx.session.csrf);
  const ver = ctx.query.ver in VIDEO_VIEWS ? ctx.query.ver : '';
  const live = (v) => !v.hidden && v.yt_public && !v.delay_hold && !v.is_short;
  const marks = (v) => [live(v) && 'web', v.hidden && 'oculto', !v.yt_public && 'nopublico', v.delay_hold && !v.hidden && v.yt_public && 'retenido', !v.category && 'sincat', v.is_featured && 'destacado', v.category && `c:${v.category}`].filter(Boolean);
  const count = (k) => rows.filter(v => marks(v).includes(k)).length;
  const post = (v, action, extra, label, cls) => `<form method="post" action="/admin/videos/${action}"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="id" value="${esc(v.youtube_id)}">${extra}<button${cls ? ` class="${cls}"` : ''}>${label}</button></form>`;
  return `${head('Vídeos', { sub: `${num(count('web'))} en la web de ${num(rows.length)} guardados. Los nuevos del canal entran solos; aquí se les pone categoría, se ocultan o se adelantan.`, actions: btn('Añadir vídeo', { open: 'nuevo', ic: 'plus' }) })}${flashBox(ctx.query)}
  <details class="card pop" id="nuevo"><summary>Añadir un vídeo pegando el enlace</summary>
  <form class="form" method="post" action="/admin/videos/add"><input type="hidden" name="csrf" value="${csrf}">
    <label>Enlace de YouTube</label><input name="url" required placeholder="https://www.youtube.com/watch?v=..." autocomplete="off">
    <div class="row"><div><label>Categoría</label><select name="category"><option value="">(sin categoría)</option>${cats.map(c => `<option>${esc(c)}</option>`).join('')}</select></div>
    <div><label>Consejo clave (opcional)</label><input name="tip" maxlength="300"></div></div>
    <div class="chk"><input type="checkbox" name="notify" id="n" checked><label for="n" style="margin:0;color:inherit">Avisar a los suscriptores cuando la página esté publicada</label></div>
    <button>Añadir vídeo</button></form>
    <p class="mut">Se leen los datos del vídeo, se guarda en la base, se regenera la web y se programa el aviso.</p></details>
  <div class="card scroll"><div class="filters" data-list="vids" style="margin-top:0"><input type="search" placeholder="Buscar por título" aria-label="Buscar">
    <select aria-label="Estado"><option value="">Todos los estados</option>${Object.entries(VIDEO_VIEWS).map(([k, l]) => `<option value="${k}"${k === ver ? ' selected' : ''}>${l} (${num(count(k))})</option>`).join('')}</select>
    <select aria-label="Categoría"><option value="">Todas las categorías</option>${cats.map(c => `<option value="${esc(`c:${c}`)}">${esc(c)}</option>`).join('')}</select><span class="mut" data-count></span></div>
  <table class="rows" id="vids"><tr><th>Vídeo</th><th>Publicado</th><th class="num">Vistas</th><th></th></tr>
  ${rows.map(v => `<tr data-row="|${esc(marks(v).join('|'))}|" data-find="${esc(`${v.title} ${v.category || ''}`)}"><td style="min-width:240px"><a class="t" href="/video/${esc(v.slug)}" ${VIEW}>${esc(v.title)}</a>
    <div class="tags"><span class="tag">${esc(v.category || 'Sin categoría')}</span>${v.hidden ? '<span class="tag bad">Oculto</span>' : ''}${v.yt_public ? '' : '<span class="tag bad">No público en YouTube</span>'}${v.delay_hold ? '<span class="tag warn">Retenido</span>' : ''}${v.is_scheduled ? '<span class="tag">Programado</span>' : ''}${v.is_featured ? '<span class="tag ok">★ Destacado</span>' : ''}</div>
    <details style="margin-top:8px"><summary class="mut" style="cursor:pointer">Editar categoría y consejo</summary>
    <form method="post" action="/admin/videos/edit" style="max-width:420px"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="id" value="${esc(v.youtube_id)}">
    <label>Categoría</label><select name="category"><option value="">(sin categoría)</option>${cats.map(c => `<option${c === v.category ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>
    <label>Consejo clave</label><textarea name="tip" rows="3" maxlength="1000">${esc(v.key_tip || '')}</textarea>
    <p><button>Guardar</button></p></form></details></td>
    <td class="mut" data-l="Publicado" data-s="${v.published_at ? new Date(v.published_at).getTime() : ''}" style="white-space:nowrap">${fmtDay(v.published_at)}</td><td class="num" data-l="Vistas">${num(v.views)}</td>
    <td><div class="acts">${v.delay_hold && !v.hidden && v.yt_public && !v.is_scheduled ? post(v, 'release', '', 'Publicar ya', 'main') : ''}
    ${post(v, 'toggle', '<input type="hidden" name="field" value="hidden">', v.hidden ? 'Mostrar' : 'Ocultar')}
    ${post(v, 'toggle', '<input type="hidden" name="field" value="is_featured">', v.is_featured ? 'Quitar destacado' : '☆ Destacar')}</div></td></tr>`).join('') || '<tr><td colspan="4" class="mut">Todavía no hay vídeos.</td></tr>'}
  </table></div>
  <details class="card"><summary>Qué significa cada estado</summary>
    <p><b>No público en YouTube</b>: no sale en la web; vuelve solo si lo haces público.</p>
    <p><b>Retenido</b>: sale al cumplirse el retraso de <a href="/admin/settings">Ajustes</a> o al pulsar «Publicar ya».</p>
    <p><b>Sin categoría</b>: la web lo pone en «Bambu Studio».</p>
    <p style="margin-bottom:0"><b>Oculto</b>: lo has quitado tú de la web; vuelve con «Mostrar».</p></details>`;
}

async function pageNotifications(pool, ctx) {
  await processDueNotifications(pool).catch(() => {});
  const [subs, list] = await Promise.all([
    pool.query(`SELECT count(*) FILTER (WHERE status='active') active, count(*) total FROM push_subscriptions`),
    pool.query(`SELECT * FROM notifications ORDER BY id DESC LIMIT 50`)
  ]);
  const csrf = esc(ctx.session.csrf);
  const enabled = asBool(await getSetting(pool, 'notifications_enabled', false));
  const STATUS = { draft: 'borrador', scheduled: 'programada', sending: 'enviando', sent: 'enviada', failed: 'falló', cancelled: 'cancelada' };
  return `${head('Notificaciones push', { sub: 'Avisos que llegan al navegador o al móvil de quien los activó en la web. No son emails: esos están en Newsletter.' })}${flashBox(ctx.query)}
  ${enabled ? '' : '<div class="flash err">Las notificaciones están desactivadas en <a href="/admin/settings">Ajustes</a>: no se enviará nada.</div>'}
  ${kpis([['Dispositivos activos', num(subs.rows[0].active)], ['Registrados en total', num(subs.rows[0].total)], ['Programadas', num(list.rows.filter(x => x.status === 'scheduled').length)]])}
  <div class="card"><h2>Enviar una notificación</h2>
  <form class="form" method="post" action="/admin/notifications/send"><input type="hidden" name="csrf" value="${csrf}">
    <label>Título</label><input name="title" required maxlength="80"><label>Mensaje</label><textarea name="body" rows="3" required maxlength="200"></textarea>
    <label>Enlace al pulsar (ruta de la web)</label><input name="url" value="/" maxlength="300">
    <div class="row"><div><label>Cuándo</label><select name="when"><option value="now">Ahora</option><option value="later">Programar…</option></select></div>
    <div><label>Fecha y hora (hora de Madrid, solo si programas)</label><input name="at" type="datetime-local"></div></div>
    <p><button>Enviar</button></p></form></div>
  <div class="card scroll"><h2>Historial</h2><table class="rows"><tr><th>Aviso</th><th>Estado</th><th>Fecha</th><th>Enviados</th></tr>
  ${list.rows.map(x => `<tr><td><b>${esc(x.title)}</b><div class="mut">${esc(x.body)}</div><div class="mut">${esc(x.url)}</div></td><td><span class="tag${x.status === 'sent' ? ' ok' : x.status === 'failed' ? ' bad' : x.status === 'scheduled' ? ' warn' : ''}">${STATUS[x.status] || esc(x.status)}</span>${x.status === 'scheduled' ? ` <form class="inline" method="post" action="/admin/notifications/cancel"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="id" value="${x.id}"><button class="link">cancelar</button></form>` : ''}</td>
    <td class="mut" data-l="Fecha">${fmtDate(x.sent_at || x.scheduled_for || x.created_at)}</td><td data-l="Enviados">${x.status === 'sent' ? `${num(x.sent_count)} (${num(x.failed_count)} fallos)` : '—'}</td></tr>`).join('') || '<tr><td colspan="4" class="mut">Todavía no hay avisos.</td></tr>'}
  </table></div>
  <details class="card"><summary>Recibir los avisos en este dispositivo</summary><p class="mut">Registra este navegador como suscriptor de prueba, para ver cómo llegan.</p>
    <button id="sub" class="sec" type="button">Activar en este dispositivo</button> <span id="subst" class="mut"></span></details>`;
}

const SUBSCRIBE_JS = (csrf, vapid) => `
const b=document.getElementById('sub'),st=document.getElementById('subst');
const key=${JSON.stringify(vapid)};
function u8(s){const p='='.repeat((4-s.length%4)%4),r=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(r,c=>c.charCodeAt(0));}
b&&b.addEventListener('click',async()=>{try{
 if(!key){st.textContent='Faltan las claves VAPID en el servidor.';return;}
 if(!('serviceWorker' in navigator)||!('PushManager' in window)){st.textContent='Este navegador no admite push.';return;}
 if(await Notification.requestPermission()!=='granted'){st.textContent='Permiso denegado.';return;}
 const reg=await navigator.serviceWorker.register('/sw.js',{scope:'/'});await navigator.serviceWorker.ready;
 let sub=await reg.pushManager.getSubscription();if(sub)await sub.unsubscribe();
 sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:u8(key)});
 const r=await fetch('/admin/push/subscribe',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF':${JSON.stringify(csrf)}},body:JSON.stringify(sub.toJSON())});
 st.textContent=r.ok?'Dispositivo activado ✔':'Error al registrar ('+r.status+')';
}catch(e){st.textContent='Error: '+e.message;}});`;

async function pageStats(pool) {
  const [tot, top, subs, vis] = await Promise.all([
    pool.query(`SELECT coalesce(sum(views),0) v, coalesce(sum(likes),0) l, coalesce(sum(comments),0) c FROM videos WHERE NOT hidden AND yt_public`),
    pool.query(`SELECT title, slug, views, likes, comments FROM videos WHERE NOT hidden AND yt_public ORDER BY views DESC LIMIT 10`),
    pool.query(`SELECT count(*) FILTER (WHERE status = 'active') active FROM push_subscriptions`),
    pool.query(`SELECT date_trunc('day', ts) d, count(*) c, count(DISTINCT visitor_id) u FROM visits WHERE ts > now() - interval '14 days' GROUP BY 1 ORDER BY 1 DESC`)
  ]);
  const more = [
    ['camino', 'Camino a miembro', 'De la visita a hacerse miembro, paso a paso', '/admin/camino'],
    ['stats', 'Panel completo de la web', 'Visitas, búsquedas, países y vídeos', '/estadisticas', true],
    ['emails', 'Emails', 'Aperturas, clics y bajas', '/admin/emails/stats'],
    ['subscribers', 'Enlace de la guía', 'Quién lo pulsa y hasta dónde llega', '/admin/emails/guide'],
    ['subscribers', 'Qué hacen en la web', 'Qué ven y qué tocan los que se apuntan', '/admin/emails/web'],
    ['messages', 'Enlace para hacerse miembro', 'Pulsaciones por red social', '/admin/messages#pulsaciones']
  ];
  return `${head('Estadísticas', { sub: 'Resumen del canal y de la web. Cada apartado guarda además sus propias cifras.' })}
  <div class="card"><h2>Todas las estadísticas</h2><div class="quick two">${more.map(([ic, label, note, href, view]) => `<a href="${href}"${view ? ` ${VIEW} data-title="${label}"` : ''}>${icon(ic)}<span>${label}<small>${note}</small></span></a>`).join('')}</div></div>
  ${kpis([['Visualizaciones', num(tot.rows[0].v), 'en YouTube'], ['Me gusta', num(tot.rows[0].l)], ['Comentarios', num(tot.rows[0].c)], ['Visitas, 14 días', num(vis.rows.reduce((a, x) => a + Number(x.c), 0)), 'a la web'], ['Avisos push', num(subs.rows[0].active), 'dispositivos activos']])}
  <div class="card scroll"><h2>Vídeos más vistos</h2><table><tr><th>Vídeo</th><th class="num">Vistas</th><th class="num">Me gusta</th><th class="num">Comentarios</th></tr>
  ${top.rows.map(x => `<tr><td><a class="t" href="/video/${esc(x.slug)}" ${VIEW}>${esc(x.title)}</a></td><td class="num">${num(x.views)}</td><td class="num">${num(x.likes)}</td><td class="num">${num(x.comments)}</td></tr>`).join('')}</table></div>
  <div class="card scroll"><h2>Visitas a la web (14 días)</h2><table><tr><th>Día</th><th class="num">Visitas</th><th class="num">Visitantes</th></tr>${vis.rows.map(x => `<tr><td data-s="${new Date(x.d).getTime()}">${fmtDay(x.d)}</td><td class="num">${num(x.c)}</td><td class="num">${num(x.u)}</td></tr>`).join('') || '<tr><td colspan="3" class="mut">Todavía no hay visitas registradas.</td></tr>'}</table></div>`;
}

async function pageSettings(pool, ctx) {
  const notif = asBool(await getSetting(pool, 'notifications_enabled', false));
  const auto = asBool(await getSetting(pool, 'auto_notify_new_video', false));
  const interval = Number(await getSetting(pool, 'sync_interval_minutes', 360)) || 360;
  const delayDays = await getDelayDays(pool);
  const held = Number((await pool.query(`SELECT count(*) c FROM videos WHERE delay_hold AND NOT hidden AND yt_public`)).rows[0].c);
  const runs = (await pool.query(`SELECT * FROM sync_runs ORDER BY id DESC LIMIT 15`)).rows;
  const csrf = esc(ctx.session.csrf);
  return `${head('Ajustes', { sub: 'Cómo se sincroniza la web con YouTube, los avisos y la seguridad del panel.' })}${flashBox(ctx.query)}
  <div class="card"><h2>Sincronización con YouTube</h2><p class="mut">Busca vídeos nuevos del canal y actualiza estadísticas de forma automática con la frecuencia que elijas.</p>
    <form class="form" method="post" action="/admin/settings/sync-interval"><input type="hidden" name="csrf" value="${csrf}"><label>Frecuencia de la búsqueda automática</label>
      <select name="minutes">${SYNC_INTERVALS.map(([m, l]) => `<option value="${m}"${m === interval ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <p style="margin-top:14px"><button>Guardar frecuencia</button></p></form>
    <hr>
    <div class="acts left"><form method="post" action="/admin/sync"><input type="hidden" name="csrf" value="${csrf}"><button>Sincronizar ahora</button></form>
    <form method="post" action="/admin/deploy"><input type="hidden" name="csrf" value="${csrf}"><button>Regenerar la web ahora</button></form></div>
    <details style="margin-top:16px"><summary class="mut" style="cursor:pointer">Últimas sincronizaciones</summary><div class="scroll"><table><tr><th>Inicio</th><th>Origen</th><th>Estado</th><th>Nuevos</th><th>Error</th></tr>
    ${runs.map(x => `<tr><td>${fmtDate(x.started_at)}</td><td>${esc(x.source)}</td><td class="${x.status === 'ok' ? 'ok' : 'bad'}">${esc(x.status)}</td><td>${x.new_videos ?? '—'}</td><td>${esc(x.error || '')}</td></tr>`).join('') || '<tr><td colspan="5" class="mut">Aún no se ha ejecutado.</td></tr>'}</table></div></details></div>
  <div class="card"><h2>Retraso de vídeos nuevos</h2><p class="mut">Un vídeo nuevo de YouTube aparece en la web pasados estos días desde su fecha de publicación (si publicas hoy, entra dentro de ese número de días). Solo afecta a los vídeos nuevos detectados por la sincronización; los que ya están en la web no cambian. Al guardar, se aplica al momento a los vídeos retenidos.</p>
    <form class="form" method="post" action="/admin/settings/delay"><input type="hidden" name="csrf" value="${csrf}"><label>Días de retraso (0 = aparece de inmediato)</label>
      <input name="days" type="number" min="0" max="${MAX_DELAY_DAYS}" step="1" value="${delayDays}" required>
      <p class="mut">Ahora mismo hay ${held} vídeo${held === 1 ? '' : 's'} retenido${held === 1 ? '' : 's'} (en la lista de <a href="/admin/videos?ver=retenido">Vídeos</a> llevan la etiqueta «Retenido»).</p>
      <p style="margin-top:14px"><button>Guardar retraso</button></p></form></div>
  <div class="card"><h2>Notificaciones push</h2><form method="post" action="/admin/settings"><input type="hidden" name="csrf" value="${csrf}">
    <div class="chk"><input type="checkbox" name="notifications_enabled" id="a" ${notif ? 'checked' : ''}><label for="a" style="margin:0;color:inherit">Notificaciones activadas</label></div>
    <div class="chk"><input type="checkbox" name="auto_notify_new_video" id="b" ${auto ? 'checked' : ''}><label for="b" style="margin:0;color:inherit">Avisar automáticamente de cada vídeo nuevo que detecte la sincronización</label></div>
    <button>Guardar</button></form></div>
  <div class="card"><h2>Otros ajustes</h2><p class="mut">Están junto a lo que cambian.</p><div class="quick">
    <a href="/admin/emails/calendar#ajustes">${icon('calendar')}<span>Newsletter<small>Días, hora, tope semanal y pausas</small></span></a>
    <a href="/admin/tools">${icon('tools')}<span>Herramientas<small>Quién puede usar cada una</small></span></a>
    <a href="/admin/members">${icon('members')}<span>Miembros<small>Conexión con el canal e invitados</small></span></a>
    <a href="/admin/settings/backups">${icon('audit')}<span>Copias de seguridad<small>La base de datos, cada noche en tu Google Drive</small></span></a></div></div>
  <div class="card"><h2>Estado de la configuración</h2><ul class="state">${configChecks().map(([l, ok]) => `<li${ok ? '' : ' class="no"'}><span>${esc(l)}${ok ? '' : ' <span class="bad">· falta</span>'}</span></li>`).join('')}</ul></div>
  <div class="card"><h2>Seguridad</h2><p class="mut">Sesión de ${esc(ctx.session.email)}. Cada dispositivo pide entrar de nuevo a los ${SESSION_DAYS} días.</p>
    <div class="acts left"><a href="/admin/password">Cambiar la contraseña</a><a href="/admin/audit">Ver la auditoría</a>
    <form method="post" action="/admin/logout-all"><input type="hidden" name="csrf" value="${csrf}"><button class="del">Cerrar todas las sesiones</button></form></div></div>`;
}

async function pageModels(pool, ctx) {
  const { rows } = await pool.query('SELECT * FROM models ORDER BY sort_order, id');
  const csrf = esc(ctx.session.csrf);
  const editId = parseInt(ctx.query.edit, 10) || 0;
  const m = rows.find(r => r.id == editId) || { id: '', sort_order: (rows.length ? Math.max(...rows.map(r => r.sort_order)) + 1 : 1), name: '', link: 'https://makerworld.com/es/models/', description: '', tag: '✨ NUEVO', button_text: 'IR A DISEÑO', price: '0', show_price: false, carousel_interval: 3500, images: [] };
  return `${head('Modelos', { sub: 'Los modelos de MakerWorld que salen en la portada, en el orden que les des.', actions: btn('Añadir modelo', { open: 'nuevo', ic: 'plus' }) })}${flashBox(ctx.query)}
  <details class="card pop" id="nuevo"${m.id ? ' open' : ''}><summary>${m.id ? `Editar «${esc(m.name)}»` : 'Añadir un modelo'}</summary>
  <form class="form" method="post" action="/admin/models/save"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="id" value="${esc(m.id)}">
    <div class="row"><div><label>Nombre</label><input name="name" required maxlength="150" value="${esc(m.name)}"></div><div><label>Orden</label><input name="sort_order" type="number" value="${esc(m.sort_order)}"></div></div>
    <label>Enlace al modelo</label><input name="link" required maxlength="400" value="${esc(m.link)}">
    <label>Descripción</label><textarea name="description" rows="3" maxlength="600">${esc(m.description)}</textarea>
    <div class="row"><div><label>Etiqueta</label><input name="tag" maxlength="40" value="${esc(m.tag)}"></div><div><label>Texto del botón</label><input name="button_text" maxlength="40" value="${esc(m.button_text)}"></div>
    <div><label>Precio</label><input name="price" maxlength="20" value="${esc(m.price)}"></div><div><label>Segundos por imagen</label><input name="interval" type="number" step="0.5" min="2.5" value="${esc(m.carousel_interval / 1000)}"></div></div>
    <div class="chk"><input type="checkbox" name="show_price" id="sp" ${m.show_price ? 'checked' : ''}><label for="sp" style="margin:0;color:inherit">Mostrar precio</label></div>
    <label>Imágenes (una URL por línea, máximo 10)</label><textarea name="images" rows="5">${esc((m.images || []).join('\n'))}</textarea>
    <p><button>Guardar</button> ${m.id ? '<a href="/admin/models" style="color:var(--mut);margin-left:10px">cancelar</a>' : ''}</p></form></details>
  <div class="card scroll"><table class="rows"><tr><th>Orden</th><th>Modelo</th><th></th></tr>
  ${rows.map(r => `<tr><td class="mut" data-l="Orden" style="width:70px">${r.sort_order}</td><td><b>${esc(r.name)}</b>${r.active ? '' : ' <span class="tag bad">Oculto</span>'}<div class="mut">${plural((r.images || []).length, 'imagen', 'imágenes')} · <a href="${esc(r.link)}" target="_blank" rel="noopener" style="color:inherit">${esc(r.link)}</a></div></td>
    <td><div class="acts"><a href="/admin/models?edit=${r.id}#nuevo">Editar</a>${postBtn(ctx, 'models/toggle', { id: r.id }, r.active ? 'Ocultar' : 'Mostrar')}${postBtn(ctx, 'models/delete', { id: r.id }, 'Borrar', 'del')}</div></td></tr>`).join('') || '<tr><td colspan="3" class="mut">Sin modelos. Añade el primero con el botón de arriba.</td></tr>'}
  </table></div>`;
}

async function pageCollaborations(pool, ctx) {
  const show = ['new', 'read', 'archived'].includes(ctx.query.s) ? ctx.query.s : 'new';
  const [counts, list] = await Promise.all([
    pool.query(`SELECT status, count(*)::int n FROM collaborations GROUP BY status`),
    pool.query(`SELECT * FROM collaborations WHERE status = $1 ORDER BY created_at DESC, id DESC LIMIT 200`, [show])
  ]);
  const n = Object.fromEntries(counts.rows.map(r => [r.status, r.n]));
  const tab = (s, l) => `<a href="/admin/collaborations?s=${s}"${s === show ? ' class="on" aria-current="page"' : ''}>${l} (${num(n[s])})</a>`;
  const move = (id, status, label) => postBtn(ctx, 'collaborations/status', { id, status, s: show }, label);
  return `${head('Colaboraciones', { sub: 'Los mensajes que llegan desde el formulario de colaboración de la web.' })}
  <div class="tabs">${tab('new', 'Nuevos')}${tab('read', 'Leídos')}${tab('archived', 'Archivados')}</div>${flashBox(ctx.query)}
  ${list.rows.map(r => `<div class="card" data-loose><div class="mut">${fmtDate(r.created_at)} · ${esc(r.kind || 'Sin tipo')}</div>
    <h2 style="margin:4px 0 10px">${esc(r.name)} <span class="mut" style="font-weight:500">· ${esc(r.email)}</span></h2>
    <div style="white-space:pre-wrap;overflow-wrap:anywhere;margin-bottom:14px">${esc(r.message)}</div>
    <div class="acts left"><a href="mailto:${esc(r.email)}">Responder por email</a>${r.status !== 'read' ? move(r.id, 'read', 'Marcar leído') : ''}${r.status !== 'new' ? move(r.id, 'new', 'Marcar nuevo') : ''}${r.status !== 'archived' ? move(r.id, 'archived', 'Archivar') : ''}</div></div>`).join('') || `<div class="card mut">${show === 'new' ? 'No hay mensajes nuevos.' : 'No hay mensajes.'}</div>`}`;
}

async function pageAudit(pool) {
  const { rows } = await pool.query(`SELECT * FROM audit_log ORDER BY id DESC LIMIT 100`);
  return `${head('Auditoría', { sub: 'Las últimas 100 acciones hechas en el panel, con su fecha y desde dónde.' })}<div class="card scroll"><table class="rows"><tr><th>Fecha</th><th>Acción</th><th>Detalle</th><th>IP</th></tr>
  ${rows.map(r => `<tr><td style="white-space:nowrap">${fmtDate(r.ts)}</td><td>${esc(r.action)}</td><td class="mut" style="overflow-wrap:anywhere">${esc(JSON.stringify(r.detail))}</td><td class="mut" data-l="IP">${esc(r.ip)}</td></tr>`).join('') || '<tr><td colspan="4" class="mut">Todavía no hay acciones registradas.</td></tr>'}</table></div>`;
}

// ---------- Acciones (POST) ----------
async function addVideo(pool, ctx) {
  const id = extractYoutubeId(ctx.body.url);
  if (!id) return ['e', 'No reconozco ese enlace de YouTube.'];
  if ((await pool.query('SELECT 1 FROM videos WHERE youtube_id = $1', [id])).rowCount) return ['e', 'Ese vídeo ya está en la web.'];
  let meta;
  try { meta = await fetchVideoById(id); } catch (err) { return ['e', `No pude leer el vídeo en YouTube: ${err.message}`]; }
  if (!meta) return ['e', 'YouTube no devuelve datos de ese vídeo (¿es privado, oculto o no existe?). La web solo muestra vídeos públicos.'];
  if (meta.isShort) return ['e', 'Ese vídeo es un Short (un vídeo vertical de hasta 3 minutos); la web solo muestra vídeos largos.'];
  const slug = await insertVideo(pool, meta, { source: 'admin', category: String(ctx.body.category || '').slice(0, 80) || null, keyTip: String(ctx.body.tip || '').slice(0, 300) || null });
  if (!slug) return ['e', 'Ese vídeo ya estaba guardado.'];
  const deployed = await triggerDeploy();
  let extra = '';
  if (ctx.body.notify === 'on' && asBool(await getSetting(pool, 'notifications_enabled', false))) {
    await pool.query(`INSERT INTO notifications (kind, title, body, url, status, scheduled_for, youtube_id, created_by) VALUES ('new_video',$1,$2,$3,'scheduled', now() + interval '5 minutes',$4,$5)`,
      ['Nuevo vídeo en Capa Cero 3D', meta.title, `/video/${slug}`, id, ctx.session.adminId]);
    extra = ' Aviso programado para dentro de 5 minutos.';
  } else if (ctx.body.notify === 'on') extra = ' El aviso no se programó porque las notificaciones están desactivadas en Ajustes.';
  await audit(pool, ctx.session, 'video_added', { id, slug, deployed }, ctx.ip);
  return ['m', deployed
    ? `Añadido «${meta.title}». La web se está regenerando (1-2 minutos).${extra}`
    : `Añadido «${meta.title}». Falta configurar el Deploy Hook: la página saldrá en el próximo despliegue automático.${extra}`];
}

const ACCESS = makeAccessAdmin({ esc, fmtDate, num, flashBox, audit });
const NEWSLETTER = makeNewsletterAdmin({ esc, fmtDate, num, flashBox, audit });
const MESSAGES = makeMessagesAdmin({ esc, num, flashBox, audit });
const CAMPAIGNS = makeCampaignsAdmin({ esc, num, flashBox, audit });
const SUBSCRIBERS = makeSubscribersAdmin({ esc, fmtDate, num, flashBox, audit });
const BACKUPS = makeBackupAdmin({ esc, fmtDate, num, flashBox, audit });
const MEMBER_PATH = makeMemberPathAdmin({ esc, fmtDate, num });

const POST_ACTIONS = {
  ...BACKUPS.actions,
  ...CAMPAIGNS.actions,
  ...ACCESS.actions,
  ...NEWSLETTER.actions,
  ...SUBSCRIBERS.actions,
  ...MESSAGES.actions,
  async 'collaborations/status'(pool, ctx) {
    const back = `/admin/collaborations?s=${['new', 'read', 'archived'].includes(ctx.body.s) ? ctx.body.s : 'new'}`;
    const id = parseInt(ctx.body.id, 10);
    if (!Number.isInteger(id) || !['new', 'read', 'archived'].includes(ctx.body.status)) return [back, 'e', 'Petición no válida.'];
    await pool.query('UPDATE collaborations SET status = $2 WHERE id = $1', [id, ctx.body.status]);
    return [back, 'm', 'Guardado.'];
  },
  async 'videos/add'(pool, ctx) { return ['/admin/videos', ...(await addVideo(pool, ctx))]; },
  async 'videos/toggle'(pool, ctx) {
    const field = { hidden: 'hidden', is_featured: 'is_featured' }[ctx.body.field];
    if (!field || !/^[A-Za-z0-9_-]{11}$/.test(String(ctx.body.id))) return ['/admin/videos', 'e', 'Petición no válida.'];
    await pool.query(`UPDATE videos SET ${field} = NOT ${field}, updated_at = now() WHERE youtube_id = $1`, [ctx.body.id]);
    await audit(pool, ctx.session, 'video_toggle', { id: ctx.body.id, field }, ctx.ip);
    const deployed = await triggerDeploy();
    return ['/admin/videos', 'm', deployed ? 'Guardado. La web se está regenerando.' : 'Guardado. Se verá en el próximo despliegue.'];
  },
  async 'videos/release'(pool, ctx) {
    const id = String(ctx.body.id);
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return ['/admin/videos', 'e', 'Petición no válida.'];
    const rel = await releaseVideo(pool, id);
    if (!rel) return ['/admin/videos', 'e', 'Ese vídeo no está retenido o no es público.'];
    await audit(pool, ctx.session, 'video_released', { id, slug: rel.slug, deployed: rel.deployTriggered, notificationsQueued: rel.notificationsQueued }, ctx.ip);
    return ['/admin/videos', 'm', `Publicado «${rel.title}». ${rel.deployTriggered ? 'La web se está regenerando (1-2 minutos).' : 'Se verá en el próximo despliegue.'}${rel.notificationsQueued ? ' Aviso a los suscriptores programado para dentro de 5 minutos.' : ''}`];
  },
  async 'videos/edit'(pool, ctx) {
    const id = String(ctx.body.id), category = String(ctx.body.category || '').trim(), tip = String(ctx.body.tip || '').trim().slice(0, 1000);
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return ['/admin/videos', 'e', 'Petición no válida.'];
    if (category && !(await pool.query(`SELECT 1 FROM videos WHERE extra->>'category' = $1 LIMIT 1`, [category])).rowCount) return ['/admin/videos', 'e', 'Esa categoría no existe.'];
    const { rows } = await pool.query(`SELECT title, extra->>'category' AS category, key_tip FROM videos WHERE youtube_id = $1`, [id]);
    if (!rows[0]) return ['/admin/videos', 'e', 'Ese vídeo no existe.'];
    const before = { category: rows[0].category || '', tip: rows[0].key_tip || '' };
    if (before.category === category && before.tip === tip) return ['/admin/videos', 'm', 'No había cambios.'];
    await pool.query(
      `UPDATE videos SET key_tip = $2, updated_at = now(),
         extra = CASE WHEN $3 = '' THEN coalesce(extra, '{}'::jsonb) - 'category' - 'categoryAuto' ELSE (coalesce(extra, '{}'::jsonb) - 'categoryAuto') || jsonb_build_object('category', $3::text) END
       WHERE youtube_id = $1`, [id, tip || null, category]);
    await audit(pool, ctx.session, 'video_edited', { id, before, after: { category, tip } }, ctx.ip);
    const deployed = await triggerDeploy();
    return ['/admin/videos', 'm', `Guardado «${rows[0].title}». ${deployed ? 'La web se está regenerando (1-2 minutos).' : 'Se verá en el próximo despliegue.'}`];
  },
  async 'notifications/send'(pool, ctx) {
    const title = String(ctx.body.title || '').trim().slice(0, 80), body = String(ctx.body.body || '').trim().slice(0, 200);
    let url = String(ctx.body.url || '/').trim();
    if (!/^\/[^\s]*$/.test(url) && !/^https:\/\/(www\.)?capacero3d\.com(\/\S*)?$/.test(url)) return ['/admin/notifications', 'e', 'El enlace debe ser una ruta de la web (por ejemplo /video/...).'];
    if (!title || !body) return ['/admin/notifications', 'e', 'Falta el título o el mensaje.'];
    let at = new Date();
    if (ctx.body.when === 'later') {
      // El campo datetime-local viene sin zona: se interpreta como hora de Madrid.
      const m = String(ctx.body.at || '').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/);
      if (!m) return ['/admin/notifications', 'e', 'Indica la fecha y hora.'];
      const guess = new Date(`${m[1]}T${m[2]}:00Z`);
      const madrid = new Date(guess.toLocaleString('en-US', { timeZone: 'Europe/Madrid' }));
      at = new Date(guess.getTime() - (madrid.getTime() - new Date(guess.toLocaleString('en-US', { timeZone: 'UTC' })).getTime()));
      if (at.getTime() < Date.now()) return ['/admin/notifications', 'e', 'La fecha ya ha pasado.'];
    }
    const { rows } = await pool.query(`INSERT INTO notifications (kind, title, body, url, status, scheduled_for, created_by) VALUES ('manual',$1,$2,$3,'scheduled',$4,$5) RETURNING id`, [title, body, url, at, ctx.session.adminId]);
    await audit(pool, ctx.session, 'notification_created', { id: rows[0].id, title, at }, ctx.ip);
    if (ctx.body.when !== 'later') {
      if (!asBool(await getSetting(pool, 'notifications_enabled', false))) return ['/admin/notifications', 'e', 'Las notificaciones están desactivadas en Ajustes. El aviso queda programado.'];
      const r = await sendNotification(pool, rows[0].id).catch(err => ({ error: err.message }));
      return ['/admin/notifications', r.error ? 'e' : 'm', r.error ? `No se pudo enviar: ${r.error}` : `Enviado a ${r.sent} dispositivos (${r.failed} fallos).`];
    }
    return ['/admin/notifications', 'm', 'Aviso programado.'];
  },
  async 'notifications/cancel'(pool, ctx) {
    await pool.query(`UPDATE notifications SET status = 'cancelled' WHERE id = $1 AND status = 'scheduled'`, [parseInt(ctx.body.id, 10) || 0]);
    await audit(pool, ctx.session, 'notification_cancelled', { id: ctx.body.id }, ctx.ip);
    return ['/admin/notifications', 'm', 'Aviso cancelado.'];
  },
  async 'models/save'(pool, ctx) {
    const b = ctx.body;
    const name = String(b.name || '').trim().slice(0, 150);
    const link = String(b.link || '').trim().slice(0, 400);
    if (!name || !/^https:\/\/(www\.)?makerworld\.com\/\S*$/.test(link)) return ['/admin/models', 'e', 'Falta el nombre o el enlace no es de makerworld.com.'];
    const images = String(b.images || '').split(/\r?\n/).map(x => x.trim()).filter(x => /^https:\/\/\S+$/.test(x)).slice(0, 10);
    const interval = Math.max(2500, Math.round((parseFloat(b.interval) || 3.5) * 1000));
    const vals = [parseInt(b.sort_order, 10) || 0, name, link, String(b.description || '').slice(0, 600), String(b.tag || '').slice(0, 40), String(b.button_text || '').slice(0, 40) || 'IR A DISEÑO', String(b.price || '0').slice(0, 20), b.show_price === 'on', interval, JSON.stringify(images)];
    const id = parseInt(b.id, 10) || 0;
    if (id) await pool.query(`UPDATE models SET sort_order=$1, name=$2, link=$3, description=$4, tag=$5, button_text=$6, price=$7, show_price=$8, carousel_interval=$9, images=$10, updated_at=now() WHERE id=$11`, [...vals, id]);
    else await pool.query(`INSERT INTO models (sort_order, name, link, description, tag, button_text, price, show_price, carousel_interval, images) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, vals);
    await audit(pool, ctx.session, id ? 'model_updated' : 'model_created', { id, name }, ctx.ip);
    return ['/admin/models', 'm', 'Modelo guardado. En la web se verá en un minuto.'];
  },
  async 'models/toggle'(pool, ctx) {
    await pool.query('UPDATE models SET active = NOT active, updated_at = now() WHERE id = $1', [parseInt(ctx.body.id, 10) || 0]);
    await audit(pool, ctx.session, 'model_toggle', { id: ctx.body.id }, ctx.ip);
    return ['/admin/models', 'm', 'Guardado.'];
  },
  async 'models/delete'(pool, ctx) {
    await pool.query('DELETE FROM models WHERE id = $1', [parseInt(ctx.body.id, 10) || 0]);
    await audit(pool, ctx.session, 'model_deleted', { id: ctx.body.id }, ctx.ip);
    return ['/admin/models', 'm', 'Modelo borrado.'];
  },
  async 'subscribers/add'(pool, ctx) {
    const email = String(ctx.body.email || '').trim().toLowerCase().slice(0, 200);
    if (!/^[a-z0-9][a-z0-9._%+'-]*@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) return ['/admin/subscribers', 'e', 'Email no válido.'];
    const consent = ctx.body.consent === 'on';
    const r = await pool.query(
      `INSERT INTO subscribers (email, first_name, source, consent_marketing, consent_at, consent_note, tracking_ok, tracking_note) VALUES ($1,$2,$3,$4,$5,$6,true,$7) ON CONFLICT (lower(email)) DO NOTHING`,
      [email, String(ctx.body.first_name || '').slice(0, 80) || null, String(ctx.body.source || 'manual').slice(0, 60), consent, consent ? new Date() : null, consent ? 'Marcado manualmente en el panel' : null, ADMIN_TRACKING]);
    await audit(pool, ctx.session, 'subscriber_added', { added: r.rowCount }, ctx.ip);
    return ['/admin/subscribers', r.rowCount ? 'm' : 'e', r.rowCount ? 'Suscriptor añadido.' : 'Ese email ya existe.'];
  },
  async settings(pool, ctx) {
    await setSetting(pool, 'notifications_enabled', ctx.body.notifications_enabled === 'on');
    await setSetting(pool, 'auto_notify_new_video', ctx.body.auto_notify_new_video === 'on');
    await audit(pool, ctx.session, 'settings_saved', { notifications: ctx.body.notifications_enabled === 'on', auto: ctx.body.auto_notify_new_video === 'on' }, ctx.ip);
    return ['/admin/settings', 'm', 'Ajustes guardados.'];
  },
  async 'settings/sync-interval'(pool, ctx) {
    const minutes = parseInt(ctx.body.minutes, 10);
    if (!SYNC_INTERVALS.some(([m]) => m === minutes)) return ['/admin/settings', 'e', 'Frecuencia no válida.'];
    await setSetting(pool, 'sync_interval_minutes', minutes);
    await audit(pool, ctx.session, 'sync_interval_saved', { minutes }, ctx.ip);
    return ['/admin/settings', 'm', 'Frecuencia guardada.'];
  },
  async 'settings/delay'(pool, ctx) {
    const raw = String(ctx.body.days ?? '').trim();
    const days = /^\d{1,3}$/.test(raw) ? parseInt(raw, 10) : -1;
    if (days < 0 || days > MAX_DELAY_DAYS) return ['/admin/settings', 'e', `Indica un número de días entre 0 y ${MAX_DELAY_DAYS}.`];
    const before = await getDelayDays(pool);
    await setSetting(pool, 'new_video_delay_days', days);
    // Aplicación inmediata: libera los retenidos que ya cumplen el nuevo plazo y regenera la web.
    const rel = await releaseDueVideos(pool);
    let deployed = rel.deployTriggered;
    if (!rel.released && days !== before) deployed = await triggerDeploy();
    await audit(pool, ctx.session, 'new_video_delay_saved', { before, days, released: rel.released, deployed }, ctx.ip);
    return ['/admin/settings', 'm', `Retraso guardado: ${days} día${days === 1 ? '' : 's'}.${rel.released ? ` Se liberan ${rel.released} vídeo(s).` : ''}${deployed ? ' La web se está regenerando (1-2 minutos).' : ''}`];
  },
  async sync(pool, ctx) {
    const r = await runSync(pool, 'admin').catch(err => ({ error: err.message }));
    await audit(pool, ctx.session, 'sync_now', r, ctx.ip);
    return ['/admin/settings', r.error ? 'e' : 'm', r.error ? `Error: ${r.error}` : `Sincronizado: ${r.new} vídeos nuevos, ${r.updated} actualizados.${r.unpublished.length ? ` ${r.unpublished.length} ya no son públicos en YouTube y salen de la web.` : ''}${r.republished.length ? ` ${r.republished.length} vuelven a ser públicos.` : ''}${r.refreshError ? ' No se pudieron actualizar los datos de los ya guardados; se reintentará.' : ''}`];
  },
  async deploy(pool, ctx) {
    const ok = await triggerDeploy();
    await audit(pool, ctx.session, 'deploy_now', { ok }, ctx.ip);
    return ['/admin/settings', ok ? 'm' : 'e', ok ? 'Despliegue lanzado.' : 'No hay Deploy Hook configurado (DEPLOY_HOOK_URL).'];
  },
  async 'logout-all'(pool, ctx) {
    await pool.query(`UPDATE admin_sessions SET revoked_at = now() WHERE admin_id = $1 AND revoked_at IS NULL`, [ctx.session.adminId]);
    await audit(pool, ctx.session, 'logout_all', {}, ctx.ip);
    return ['/admin/login'];
  }
};

// ---------- Acceso por membresía: enganches para Llamadas rápidas y Dieta ----------
const startDietSession = async (pool, req, res, ownerId) => (await import('./_lib/dieta/handler.js')).startOwnerSession(pool, req, res, ownerId);

/** Llamadas rápidas exige sesión con acceso a «llamadas» para la página, la descarga y el emparejamiento del iPhone. */
function qpushAccess(pool) {
  return {
    async check(req) {
      const r = await checkTool(pool, req, 'llamadas');
      return { ok: r.ok, status: r.status, userId: r.ctx?.user?.id ?? null };
    },
    async bindLink(linkId, userId) { if (userId) await pool.query('UPDATE call_links SET user_id = $2 WHERE id = $1', [linkId, userId]); },
    async loggedIn(req) { return Boolean(await loadAccessContext(pool, req)); }
  };
}

// ---------- Enrutador ----------
export default async function handler(req, res) {
  // Llamadas rápidas (/qpush): PWA oculta + API propia, aditiva. Se enruta aquí para no añadir otra función.
  const qroute = String(req.query.p || '').replace(/^\/+|\/+$/g, '');
  if (qroute === 'qpush' || qroute.startsWith('qpush/')) {
    const [{ qpushHandler }, { pgStore }] = await Promise.all([import('./_lib/qpush/handler.js'), import('./_lib/qpush/store.js')]);
    return qpushHandler(req, res, qroute.slice(5), { store: pgStore(), access: qpushAccess(getPool()) });
  }
  // Inicio de sesión con Google y acceso por membresía (/api/auth/*): rutas propias, sin la CSP del panel.
  if (qroute === 'auth' || qroute.startsWith('auth/')) {
    const pool = getPool();
    return accessHandler(req, res, qroute, { pool, getAdminSession: () => getSession(pool, req), startAdminSession: startSession, startDietSession, audit });
  }
  // Newsletter: alta, confirmación y baja (públicas, sin sesión).
  if (qroute.startsWith('newsletter/')) {
    const { newsletterHandler } = await import('./_lib/newsletter/handler.js');
    return newsletterHandler(req, res, qroute, { pool: getPool() });
  }
  // Campañas de la web: las activas, sus fotos y vídeos, y el recuento (públicas, sin sesión).
  if (qroute.startsWith('avisos/')) {
    const { campaignsHandler } = await import('./_lib/campaigns/store.js');
    return campaignsHandler(req, res, qroute, { pool: getPool() });
  }
  // Enlace corto para hacerse miembro: cuenta la pulsación y redirige a YouTube.
  if (qroute === 'unirme' || qroute.startsWith('unirme/')) return joinRedirect(req, res, qroute.slice(7), getPool);
  const nonce = crypto.randomBytes(16).toString('base64');
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  res.setHeader('Content-Security-Policy', `default-src 'none'; style-src 'nonce-${nonce}'; style-src-attr 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src 'self' data:; media-src 'self'; font-src 'self'; connect-src 'self'; frame-src 'self' https://www.youtube-nocookie.com; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`);

  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).end();
  const route = String(req.query.p || '').replace(/^\/+|\/+$/g, '');
  // Las antiguas páginas /producto/* (afiliados) ya no existen: se responde 410 para que Google las retire en vez de redirigirlas a la portada.
  if (route === 'gone') {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(410).setHeader('Content-Type', 'text/html; charset=utf-8').send('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Página eliminada</title><body style="font-family:system-ui;text-align:center;padding:60px"><h1>Esta página ya no existe</h1><p><a href="https://www.capacero3d.com/">Ir a Capa Cero 3D</a></p></body></html>');
  }
  // Módulo privado /dieta: API JSON propia (se sirve aquí para no añadir otra función).
  if (route === 'dieta' || route.startsWith('dieta/')) {
    const { dietaHandler } = await import('./_lib/dieta/handler.js');
    return dietaHandler(req, res, route);
  }
  const pool = getPool();
  try {
    if (route === 'login' && req.method === 'GET' && await getSession(pool, req)) return redirect(res, '/admin');
    if (route === 'login') return await handleLogin(pool, req, res, nonce);
    if (route === 'setup') return await handleSetup(pool, req, res, nonce);

    if (route === 'recuperar' && req.method === 'GET') return pageRecover(res, nonce);

    const session = await getSession(pool, req);
    if (!session) return route === '' && req.method === 'GET' ? loginForm(nonce, res) : redirect(res, '/admin/login');
    const ctx = { session, query: req.query, body: req.body || {}, ip: clientIp(req) };

    if (req.method === 'POST') {
      if (!sameOrigin(req)) return res.status(403).send('Origen no permitido');
      const token = req.headers['x-csrf'] || ctx.body.csrf;
      if (!token || !safeEqual(token, session.csrf)) return res.status(403).send('Token de seguridad no válido. Recarga la página.');
      if (route === 'logout') {
        await pool.query('UPDATE admin_sessions SET revoked_at = now() WHERE id = $1', [session.id]);
        res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`);
        return redirect(res, '/admin/login');
      }
      if (route === 'push/subscribe') {
        const s = req.body || {};
        if (!/^https:\/\/[^\s]+$/.test(String(s.endpoint)) || !s.keys?.p256dh || !s.keys?.auth) return res.status(400).json({ ok: false });
        await pool.query(
          `INSERT INTO push_subscriptions (endpoint, p256dh, auth, status, device, user_agent) VALUES ($1,$2,$3,'active','admin',$4)
           ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, status = 'active', last_seen_at = now()`,
          [s.endpoint, s.keys.p256dh, s.keys.auth, String(req.headers['user-agent'] || '').slice(0, 300)]);
        await audit(pool, session, 'push_device_added', {}, ctx.ip);
        return res.status(200).json({ ok: true });
      }
      if (route === 'pins') {
        const next = togglePin(await getSetting(pool, PINS_KEY, []), req.body, req.body?.on === true || req.body?.on === '1');
        if (next.error) return res.status(400).json({ ok: false, error: next.error });
        await setSetting(pool, PINS_KEY, next.pins);
        return res.status(200).json({ ok: true, pins: next.pins.map((x) => x.href) });
      }
      if (route === 'password') return await handlePassword(pool, req, res, nonce, ctx);
      if (route === 'emails/render') return await NEWSLETTER.render(pool, ctx, res);
      if (Object.hasOwn(CAMPAIGNS.json, route)) return await CAMPAIGNS.json[route](pool, ctx, res);
      const action = POST_ACTIONS[route];
      if (!action) return res.status(404).send('No encontrado');
      const [to, kind, msg] = await action(pool, ctx);
      return redirect(res, to, kind, msg);
    }

    if (route === 'subscribers/export' && req.method === 'GET') {
      const { rows } = await pool.query(`SELECT email, first_name, last_name, country, source, consent_at FROM subscribers s WHERE ${CAN_RECEIVE} ORDER BY id`);
      // Los campos que empiezan por = + - @ se neutralizan para que Excel no los ejecute como fórmulas.
      const cell = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
      const csv = ['email,first_name,last_name,country,source,consent_at', ...rows.map(r => [r.email, r.first_name, r.last_name, r.country, r.source, r.consent_at ? new Date(r.consent_at).toISOString() : ''].map(cell).join(','))].join('\n');
      await audit(pool, session, 'subscribers_exported', { rows: rows.length }, ctx.ip);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="suscriptores.csv"');
      return res.status(200).send(csv);
    }

    if (route === 'password') return await handlePassword(pool, req, res, nonce, ctx);
    if (route === 'emails/export' && req.method === 'GET') return await NEWSLETTER.exportStats(pool, ctx, res);
    if (route === 'emails/guide-export' && req.method === 'GET') return await NEWSLETTER.exportGuide(pool, ctx, res);
    if (route === 'emails/preview' && req.method === 'GET') return await NEWSLETTER.preview(pool, req, res);

    if (route === 'campaigns/data') return await CAMPAIGNS.data(pool, ctx, res);

    const views = { ...BACKUPS.views, ...MEMBER_PATH.views, ...CAMPAIGNS.views, ...ACCESS.views, ...NEWSLETTER.views, ...SUBSCRIBERS.views, ...MESSAGES.views, '': pageDashboard, videos: pageVideos, models: pageModels, collaborations: pageCollaborations, notifications: pageNotifications, stats: pageStats, settings: pageSettings, audit: pageAudit };
    // Un trozo de pantalla que se pide solo para refrescarlo no necesita el menú.
    const partial = Boolean(ctx.query.parte);
    const [badges, pins] = partial ? [{}, []] : await Promise.all([navBadges(pool), safe(getSetting(pool, PINS_KEY, [])).then(listPins)]);
    ctx.pins = pins;
    if (!(route in views)) return page(res, 'No encontrado', `${head('No encontrado', { sub: 'Esa pantalla no existe.', actions: btn('Ir a Inicio', { href: '/admin' }) })}`, { nonce, session, status: 404, route, badges });
    const body = await views[route](pool, ctx);
    const script = route === 'settings/backups' ? BACKUP_JS : route === 'notifications' ? SUBSCRIBE_JS(session.csrf, process.env.VAPID_PUBLIC_KEY || '') : route === 'members' ? MEMBERS_JS : route === 'messages' ? MESSAGES_JS : route === 'emails' ? [OLD_WRITE_JS, LIST_JS, SENDING_JS] : route === 'emails/calendar' ? CALENDAR_JS : route === 'emails/editor' ? EDITOR_JS : ['videos', 'emails/stats', 'emails/guide', 'emails/web'].includes(route) || (route === 'emails/templates' && ctx.query.enviar) ? LIST_JS : ['emails/templates', 'subscribers'].includes(route) ? TEMPLATES_JS : '';
    return page(res, sectionOf(route) || 'Panel', body, { nonce, session, script: route.startsWith('emails') ? [].concat(script, READ_JS) : script, src: route.startsWith('campaigns') ? CAMPAIGNS_SCRIPT : '', css: route === 'emails/editor' ? EDITOR_CSS : route === 'campaigns' ? CAMPAIGNS_CSS : route === 'campaigns/editor' ? COMPOSER_CSS : '', route, badges, pins });
  } catch (err) {
    console.error('admin error:', err);
    return page(res, 'Error', '<div class="card"><h1>Algo ha fallado</h1><p>Revisa los registros del servidor.</p></div>', { nonce, status: 500, nav: false });
  }
}
