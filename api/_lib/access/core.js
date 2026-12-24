// api/_lib/access/core.js - Sesiones de la web, permisos por herramienta y retirada de accesos.
import { sha256, randomToken, parseCookies } from '../adminSecurity.js';
import { googleConfigured } from './google.js';

export const SITE_COOKIE = '__Host-cc_site';
export const SESSION_DAYS = 30;
export const JOIN_URL = 'https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join';

/** Ruta interna segura para volver tras el login (nada de //host ni esquemas). */
export function safeNext(next, fallback = '/') {
  const n = String(next || '');
  return /^\/(?!\/)[A-Za-z0-9\-._~!$&'()*+,;=:@/%?#]*$/.test(n) && !n.includes('\\') ? n : fallback;
}

/** Añade una cookie sin pisar las que ya tenga la respuesta. */
export function addCookie(res, cookie) {
  const prev = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', prev ? [].concat(prev, cookie) : cookie);
}
export const siteCookie = (token, maxAgeSec = SESSION_DAYS * 86400) =>
  `${SITE_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`;

/**
 * Herramientas a las que puede entrar un usuario (función pura).
 * data = { tools:[{slug,enabled,access}], levelTools: Map(levelId -> Set(slug)), guest, member }
 * Cada herramienta tiene un modo (lo decide el administrador): 'admin' solo propietario, 'members' miembros e invitados, 'public' cualquiera.
 * - Todos: las públicas activas.
 * - Propietario: todas las activas.
 * - Invitado vigente: las suyas (o todas las de modo 'members').
 * - Miembro activo: las de "Cualquier miembro" y las de cada nivel al que accede, solo si son de modo 'members'.
 * Las desactivadas no se dan a nadie, y las de modo 'admin' a nadie más que al propietario.
 */
export function toolsFor(user, data, now = Date.now()) {
  const enabled = data.tools.filter(t => t.enabled);
  if (user.is_owner) return enabled.map(t => t.slug);
  const open = new Set(enabled.filter(t => t.access === 'members').map(t => t.slug));
  const out = new Set(enabled.filter(t => t.access === 'public').map(t => t.slug));
  const g = data.guest;
  if (g && !g.revoked_at && (!g.expires_at || new Date(g.expires_at).getTime() > now)) {
    if (g.all_tools) open.forEach(s => out.add(s));
    else for (const s of g.tool_slugs || []) if (open.has(s)) out.add(s);
  }
  const m = data.member;
  if (m && m.status === 'active') {
    for (const lvl of ['*', ...(m.level_ids || [])]) for (const s of data.levelTools.get(lvl) || []) if (open.has(s)) out.add(s);
  }
  return [...out];
}

const rowsToLevelTools = (rows) => {
  const map = new Map();
  for (const r of rows) { if (!map.has(r.level_id)) map.set(r.level_id, new Set()); map.get(r.level_id).add(r.tool_slug); }
  return map;
};

/** Datos de permisos de un usuario concreto (consultas pequeñas, pensadas para cada petición). */
async function dataFor(pool, user) {
  const memberQuery = user.discord_id ? ['SELECT * FROM discord_members WHERE discord_id = $1', user.discord_id]
    : user.channel_id ? ['SELECT * FROM yt_members WHERE channel_id = $1', user.channel_id] : null;
  const [tools, lt, guest, member] = await Promise.all([
    pool.query('SELECT slug, name, path, description, enabled, access, sort_order FROM access_tools ORDER BY sort_order, slug'),
    pool.query('SELECT level_id, tool_slug FROM access_level_tools'),
    pool.query('SELECT * FROM access_guests WHERE lower(email) = $1 AND revoked_at IS NULL', [String(user.email || '').toLowerCase()]),
    memberQuery ? pool.query(memberQuery[0], [memberQuery[1]]) : { rows: [] }
  ]);
  return { tools: tools.rows, levelTools: rowsToLevelTools(lt.rows), guest: guest.rows[0] || null, member: member.rows[0] || null };
}

/** Sesión + permisos de la petición, o null si no hay sesión válida. */
export async function loadAccessContext(pool, req) {
  const token = parseCookies(req.headers.cookie)[SITE_COOKIE];
  if (!token || token.length < 30) return null;
  const { rows } = await pool.query(
    `SELECT s.id AS sid, u.* FROM site_sessions s JOIN site_users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`, [sha256(token)]);
  const user = rows[0];
  if (!user) return null;
  const data = await dataFor(pool, user);
  const allowed = new Set(toolsFor(user, data));
  const via = user.is_owner ? 'propietario' : data.member?.status === 'active' ? 'miembro' : data.guest ? 'invitado' : null;
  return { sessionId: Number(user.sid), user, isOwner: user.is_owner, allowed, tools: data.tools, via, member: data.member };
}

/**
 * Comprueba el acceso a una herramienta en una API. Devuelve { ok, ctx, status }.
 * Si Google aún no está configurado (o no hay base de datos, p. ej. en local) no se exige nada, para no dejar fuera al propietario.
 */
export async function checkTool(pool, req, slug) {
  if (!googleConfigured() || !process.env.DATABASE_URL) return { ok: true, ctx: null };
  const ctx = await loadAccessContext(pool, req);
  if (!ctx) {
    const { rows } = await pool.query(`SELECT 1 FROM access_tools WHERE slug = $1 AND enabled AND access = 'public'`, [slug]);
    return rows[0] ? { ok: true, ctx: null } : { ok: false, status: 401, ctx: null };
  }
  return ctx.allowed.has(slug) ? { ok: true, ctx } : { ok: false, status: 403, ctx };
}

export async function createSiteSession(pool, req, userId, ip) {
  const token = randomToken(32);
  await pool.query(
    `INSERT INTO site_sessions (user_id, token_hash, ip, user_agent, expires_at) VALUES ($1,$2,$3,$4, now() + ($5 || ' days')::interval)`,
    [userId, sha256(token), ip, String(req.headers['user-agent'] || '').slice(0, 300), String(SESSION_DAYS)]);
  return token;
}

export async function revokeSession(pool, req, reason = 'logout') {
  const token = parseCookies(req.headers.cookie)[SITE_COOKIE];
  if (token) await pool.query(`UPDATE site_sessions SET revoked_at = now(), revoked_reason = $2 WHERE token_hash = $1 AND revoked_at IS NULL`, [sha256(token), reason]);
}

/**
 * Retira sesiones y vínculos de Llamadas rápidas a quien ya no tiene acceso (a nada, o a «llamadas»).
 * Se ejecuta tras cada sincronización de miembros y al cambiar permisos.
 */
export async function revokeLostAccess(pool) {
  const [tools, lt, guests, members, discord, users] = await Promise.all([
    pool.query('SELECT slug, enabled, access FROM access_tools'),
    pool.query('SELECT level_id, tool_slug FROM access_level_tools'),
    pool.query('SELECT * FROM access_guests WHERE revoked_at IS NULL'),
    pool.query(`SELECT * FROM yt_members WHERE status = 'active'`),
    pool.query(`SELECT * FROM discord_members WHERE status = 'active'`),
    pool.query(`SELECT * FROM site_users WHERE NOT is_owner AND (
        EXISTS (SELECT 1 FROM site_sessions s WHERE s.user_id = site_users.id AND s.revoked_at IS NULL AND s.expires_at > now())
        OR EXISTS (SELECT 1 FROM call_links l WHERE l.user_id = site_users.id))`)
  ]);
  const levelTools = rowsToLevelTools(lt.rows);
  // Las herramientas públicas no cuentan: tener acceso es tener alguna que no sea para todo el mundo.
  tools.rows = tools.rows.filter(t => t.access !== 'public');
  const guestBy = new Map(guests.rows.map(g => [g.email.toLowerCase(), g]));
  const memberBy = new Map(members.rows.map(m => [m.channel_id, m]));
  const discordBy = new Map(discord.rows.map(m => [m.discord_id, m]));
  let sessions = 0, links = 0, affected = 0;
  for (const u of users.rows) {
    const allowed = toolsFor(u, { tools: tools.rows, levelTools, guest: guestBy.get(String(u.email || '').toLowerCase()),
      member: u.discord_id ? discordBy.get(u.discord_id) : u.channel_id ? memberBy.get(u.channel_id) : null });
    if (!allowed.length) {
      const r = await pool.query(`UPDATE site_sessions SET revoked_at = now(), revoked_reason = 'sin acceso' WHERE user_id = $1 AND revoked_at IS NULL`, [u.id]);
      sessions += r.rowCount; if (r.rowCount) affected++;
    }
    if (!allowed.includes('llamadas')) {
      const r = await pool.query('DELETE FROM call_links WHERE user_id = $1', [u.id]);
      links += r.rowCount;
    }
  }
  return { users: affected, sessions, links };
}
