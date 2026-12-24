// api/_lib/access/handler.js - Rutas /api/auth/*: inicio de sesión con Google, estado de la sesión y conexión del canal.
// Se sirve desde api/admin.js (p=auth/...) para no añadir otra función de Vercel (límite de 12).
import { randomToken, signState, readState, parseCookies } from '../adminSecurity.js';
import {
  googleConfigured, redirectUri, pkcePair, buildAuthUrl, exchangeCode, parseIdToken, SCOPE_LOGIN, SCOPE_CHANNEL, SCOPE_MEMBERS
} from './google.js';
import {
  JOIN_URL, safeNext, addCookie, siteCookie, loadAccessContext, createSiteSession, revokeSession
} from './core.js';
import { getDiscord, discordReady, discordRedirectUri, buildDiscordAuthUrl, fetchDiscordUser, lookupMember, saveMember } from './discord.js';
import { checkMemberLive, fetchOwnChannelId, saveOwnerConnection, syncMembers } from './members.js';

const OAUTH_COOKIE = '__Host-cc_oauth';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clientIp = (req) => String(req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'desconocida';

function sameOrigin(req) {
  const src = req.headers.origin || req.headers.referer;
  if (!src) return false;
  try { return new URL(src).host === req.headers.host; } catch { return false; }
}

const oauthCookie = (value, maxAge) => `${OAUTH_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

function html(res, title, body, status = 200, extraHead = '') {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  res.status(status).setHeader('Content-Type', 'text/html; charset=utf-8').send(
    `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">${extraHead}<title>${esc(title)}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#09090b;color:#f4f4f5;font:16px/1.5 system-ui,sans-serif;padding:20px}main{max-width:440px;background:#18181b;border:1px solid #27272a;border-radius:16px;padding:28px}h1{font-size:20px;margin:0 0 10px}p{color:#a1a1aa}a.b{display:inline-block;margin-top:10px;background:#0ea5e9;color:#04121c;font-weight:600;text-decoration:none;padding:10px 16px;border-radius:10px}a{color:#38bdf8}</style></head><body><main>${body}</main></body></html>`);
}
const errorPage = (res, msg, status = 400) =>
  html(res, 'No se pudo entrar', `<h1>No se pudo entrar</h1><p>${esc(msg)}</p><a class="b" href="/">Volver a la web</a>`, status);

/** Página intermedia: la siguiente navegación sale de nuestra propia web, así las cookies Strict del panel sí viajan. */
function goTo(res, to) {
  const url = safeNext(to, '/');
  html(res, 'Entrando…', `<h1>Entrando…</h1><p><a href="${esc(url)}">Continuar</a></p>`, 200, `<meta http-equiv="refresh" content="0;url=${esc(url)}">`);
}

function startOauth(req, res, { phase, next, scope, offline = false, loginHint, extra = {} }) {
  const { verifier, challenge } = pkcePair();
  const state = randomToken(16), nonce = randomToken(16);
  const cookie = signState({ s: state, v: verifier, n: nonce, ph: phase, next: safeNext(next, '/'), ...extra }, 10 * 60000);
  addCookie(res, oauthCookie(cookie, 600));
  const url = buildAuthUrl({ clientId: process.env.GOOGLE_CLIENT_ID, redirectUri: redirectUri(req), scope, state, nonce, challenge, loginHint, offline });
  res.setHeader('Cache-Control', 'no-store');
  res.status(302).setHeader('Location', url).end();
}

async function getSetting(pool, key) {
  const { rows } = await pool.query('SELECT value FROM settings WHERE key = $1', [key]);
  return rows[0] ? rows[0].value : null;
}

/** ¿Es la cuenta del propietario? Mismo email que el administrador del panel y misma cuenta de Google desde el primer acceso. */
async function isOwnerAccount(pool, claims) {
  const env = String(process.env.ADMIN_EMAIL || '').toLowerCase();
  const { rows } = await pool.query('SELECT id FROM admin_users WHERE lower(email) = $1', [claims.email]);
  if (!rows[0] && claims.email !== env) return { owner: false };
  const bound = await getSetting(pool, 'owner_google_sub');
  if (!bound) {
    await pool.query(`INSERT INTO settings (key, value, updated_at) VALUES ('owner_google_sub', $1, now()) ON CONFLICT (key) DO NOTHING`, [JSON.stringify(claims.sub)]);
    return { owner: true, adminId: rows[0]?.id || null };
  }
  return bound === claims.sub ? { owner: true, adminId: rows[0]?.id || null } : { owner: false, mismatch: true };
}

async function upsertUser(pool, claims, owner) {
  const { rows } = await pool.query(
    `INSERT INTO site_users (google_sub, email, name, picture, is_owner, last_login_at) VALUES ($1,$2,$3,$4,$5,now())
     ON CONFLICT (google_sub) DO UPDATE SET email = EXCLUDED.email, name = EXCLUDED.name, picture = EXCLUDED.picture, is_owner = EXCLUDED.is_owner, last_login_at = now()
     RETURNING *`, [claims.sub, claims.email, claims.name, claims.picture, owner]);
  return rows[0];
}

async function finishLogin(pool, req, res, user, st, deps, ownerInfo) {
  const ip = clientIp(req);
  if (user.is_owner && ownerInfo?.adminId && st.next.startsWith('/admin') && deps.startAdminSession) {
    await deps.startAdminSession(pool, req, res, ownerInfo.adminId);
    await deps.audit?.(pool, { adminId: ownerInfo.adminId }, 'login_google', {}, ip);
  } else if (user.is_owner && ownerInfo?.adminId && st.next.startsWith('/dieta') && deps.startDietSession) {
    await deps.startDietSession(pool, req, res, ownerInfo.adminId);
  }
  const token = await createSiteSession(pool, req, user.id, ip);
  addCookie(res, siteCookie(token));
  addCookie(res, oauthCookie('', 0));
  return goTo(res, st.next);
}

async function callback(req, res, deps) {
  const pool = deps.pool;
  const st = readState(parseCookies(req.headers.cookie)[OAUTH_COOKIE]);
  addCookie(res, oauthCookie('', 0));
  const q = req.query || {};
  if (!st || st.ph === 'discord' || !q.state || String(q.state) !== st.s) return errorPage(res, 'El intento de acceso caducó o no es válido. Vuelve a empezar.');
  if (q.error) return errorPage(res, q.error === 'access_denied' ? 'Has cancelado el acceso con Google.' : `Google respondió: ${String(q.error).slice(0, 80)}`);
  if (!q.code) return errorPage(res, 'Falta el código de Google.');

  let tokens, claims;
  try {
    tokens = await exchangeCode({ code: String(q.code), verifier: st.v, redirectUri: redirectUri(req) });
    claims = parseIdToken(tokens.id_token, { clientId: process.env.GOOGLE_CLIENT_ID, nonce: st.n });
  } catch (err) {
    console.error('auth callback:', err.message);
    return errorPage(res, 'Google no confirmó la cuenta. Inténtalo de nuevo.');
  }

  // --- Conexión del canal por el propietario (guarda el token de refresco cifrado) ---
  if (st.ph === 'connect') {
    const { rows } = await pool.query('SELECT id FROM admin_users WHERE id = $1', [st.admin || 0]);
    if (!rows[0]) return errorPage(res, 'Esta conexión solo puede iniciarla el administrador desde el panel.', 403);
    if (!tokens.refresh_token) return errorPage(res, 'Google no entregó el permiso permanente. Quita el acceso de esta app en myaccount.google.com/permissions y vuelve a conectar.');
    if (!String(tokens.scope || '').includes(SCOPE_MEMBERS)) return errorPage(res, 'Falta marcar el permiso de miembros del canal. Vuelve a conectar y acepta todos los permisos.');
    await saveOwnerConnection(pool, { refreshToken: tokens.refresh_token, scope: tokens.scope, accountEmail: claims.email });
    const r = await syncMembers(pool);
    await deps.audit?.(pool, { adminId: rows[0].id }, 'youtube_connected', { account: claims.email, ...r }, clientIp(req));
    const msg = r.error ? `Canal conectado, pero la primera sincronización falló: ${r.error}` : `Canal conectado. ${r.members ?? 0} miembros sincronizados.`;
    return goTo(res, `/admin/members?${r.error ? 'e' : 'm'}=${encodeURIComponent(msg)}`);
  }

  // --- Inicio de sesión normal ---
  const ownerInfo = await isOwnerAccount(pool, claims);
  let user = await upsertUser(pool, claims, ownerInfo.owner);

  if (st.ph === 'channel') {
    let channelId = null;
    try { channelId = await fetchOwnChannelId(tokens.access_token); } catch (err) { console.error('channels.list:', err.message); }
    if (!channelId) return errorPage(res, 'No encuentro un canal de YouTube en esa cuenta. Entra con la cuenta con la que eres miembro del canal.');
    await pool.query('UPDATE site_users SET channel_id = $2 WHERE id = $1', [user.id, channelId]);
    user = { ...user, channel_id: channelId };
  }

  if (!user.is_owner) {
    const { rows: g } = await pool.query('SELECT 1 FROM access_guests WHERE lower(email) = $1 AND revoked_at IS NULL', [user.email.toLowerCase()]);
    if (!g[0] && !user.channel_id) {
      // Primera vez como posible miembro: hay que saber cuál es su canal de YouTube (permiso de solo lectura, no se guarda).
      return startOauth(req, res, { phase: 'channel', next: st.next, scope: `${SCOPE_LOGIN} ${SCOPE_CHANNEL}`, loginHint: user.email });
    }
    if (user.channel_id) await checkMemberLive(pool, user.channel_id); // actualiza la tabla si la API responde
  }
  return finishLogin(pool, req, res, user, st, deps, ownerInfo);
}

// ---------- Entrar con Discord ----------
async function startDiscord(req, res, pool) {
  const cfg = await getDiscord(pool);
  if (!discordReady(cfg)) return errorPage(res, 'La entrada con Discord aún no está disponible.', 503);
  const { verifier, challenge } = pkcePair();
  const state = randomToken(16);
  addCookie(res, oauthCookie(signState({ s: state, v: verifier, ph: 'discord', next: safeNext(req.query?.next, '/') }, 10 * 60000), 600));
  res.status(302).setHeader('Location', buildDiscordAuthUrl({ clientId: cfg.client_id, redirectUri: discordRedirectUri(redirectUri(req)), state, challenge })).end();
}

async function discordCallback(req, res, deps) {
  const pool = deps.pool;
  const st = readState(parseCookies(req.headers.cookie)[OAUTH_COOKIE]);
  addCookie(res, oauthCookie('', 0));
  const q = req.query || {};
  if (!st || st.ph !== 'discord' || !q.state || String(q.state) !== st.s) return errorPage(res, 'El intento de acceso caducó o no es válido. Vuelve a empezar.');
  if (q.error) return errorPage(res, q.error === 'access_denied' ? 'Has cancelado el acceso con Discord.' : `Discord respondió: ${String(q.error).slice(0, 80)}`);
  if (!q.code) return errorPage(res, 'Falta el código de Discord.');
  const cfg = await getDiscord(pool);
  if (!discordReady(cfg)) return errorPage(res, 'La entrada con Discord aún no está disponible.', 503);

  let account, found;
  try {
    account = await fetchDiscordUser({ clientId: cfg.client_id, code: String(q.code), verifier: st.v, redirectUri: discordRedirectUri(redirectUri(req)) });
    found = await lookupMember(cfg, account.id);
  } catch (err) {
    console.error('discord callback:', err.message);
    return errorPage(res, 'Discord no ha respondido bien. Inténtalo de nuevo en un momento.', 502);
  }
  await saveMember(pool, account.id, account.name, found.member);
  // A quien no es miembro no se le abre sesión ni se le guarda la cuenta.
  if (!found.member) {
    return errorPage(res, found.inGuild
      ? `Tu cuenta de Discord (${account.name}) está en el servidor, pero no tiene el rol de miembro. Si acabas de hacerte miembro, espera unos minutos y vuelve a entrar.`
      : `Tu cuenta de Discord (${account.name}) no está en el servidor del canal. En Discord, abre Ajustes > Conexiones, conecta tu YouTube y únete al servidor.`, 403);
  }
  const { rows } = await pool.query(
    `INSERT INTO site_users (discord_id, name, is_owner, last_login_at) VALUES ($1,$2,false,now())
     ON CONFLICT (discord_id) DO UPDATE SET name = EXCLUDED.name, last_login_at = now() RETURNING *`, [account.id, account.name]);
  return finishLogin(pool, req, res, rows[0], st, deps, null);
}

export async function accessHandler(req, res, route, deps) {
  const sub = route.replace(/^auth\/?/, '');
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (sub === 'me' && req.method === 'GET') {
      if (!googleConfigured()) return res.status(200).json({ ok: true, configured: false, enforced: false, loggedIn: false, tools: [], joinUrl: JOIN_URL });
      const ctx = await loadAccessContext(deps.pool, req);
      const discord = ctx ? false : discordReady(await getDiscord(deps.pool));
      // Sin sesión solo se ven las herramientas públicas (las que no piden entrar).
      const pub = ctx ? [] : (await deps.pool.query(`SELECT slug, name, path, access FROM access_tools WHERE enabled AND access = 'public' ORDER BY sort_order, slug`)).rows;
      return res.status(200).json({
        ok: true, configured: true, enforced: true, loggedIn: Boolean(ctx), isOwner: Boolean(ctx?.isOwner), via: ctx?.via || null, joinUrl: JOIN_URL, discord,
        user: ctx ? { name: ctx.user.name, email: ctx.user.email, picture: ctx.user.picture, provider: ctx.user.discord_id ? 'discord' : 'google', level: ctx.member?.highest_level_name || null } : null,
        tools: ctx ? ctx.tools.filter(t => t.enabled).map(t => ({ slug: t.slug, name: t.name, path: t.path, access: t.access, allowed: ctx.allowed.has(t.slug) })) : pub.map(t => ({ ...t, allowed: true }))
      });
    }
    if (sub === 'logout' && req.method === 'POST') {
      if (!sameOrigin(req)) return res.status(403).json({ ok: false });
      await revokeSession(deps.pool, req);
      addCookie(res, siteCookie('', 0));
      return res.status(200).json({ ok: true });
    }
    if (sub === 'login' && req.method === 'GET') {
      if (!googleConfigured()) return errorPage(res, 'El inicio de sesión con Google aún no está configurado en el servidor.', 503);
      return startOauth(req, res, { phase: 'login', next: req.query?.next, scope: SCOPE_LOGIN });
    }
    if (sub === 'connect' && req.method === 'GET') {
      if (!googleConfigured()) return errorPage(res, 'Faltan GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en Vercel.', 503);
      const admin = await deps.getAdminSession();
      if (!admin) { res.status(303).setHeader('Location', '/admin/login').end(); return; }
      return startOauth(req, res, { phase: 'connect', next: '/admin/members', scope: `${SCOPE_LOGIN} ${SCOPE_MEMBERS}`, offline: true, extra: { admin: admin.adminId } });
    }
    if (sub === 'callback' && req.method === 'GET') {
      if (!googleConfigured()) return errorPage(res, 'El inicio de sesión con Google aún no está configurado.', 503);
      return await callback(req, res, deps);
    }
    if (sub === 'discord' && req.method === 'GET') return await startDiscord(req, res, deps.pool);
    if (sub === 'discord-callback' && req.method === 'GET') return await discordCallback(req, res, deps);
    return res.status(404).json({ ok: false, error: 'not_found' });
  } catch (err) {
    console.error('auth error:', err);
    return errorPage(res, 'Error interno. Inténtalo de nuevo en un momento.', 500);
  }
}
