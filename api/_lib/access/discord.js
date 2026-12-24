// api/_lib/access/discord.js - «Entrar con Discord»: reconoce a los miembros por el rol que YouTube sincroniza en el servidor.
// La persona solo autoriza «identify» (su identificador y su nombre). Los roles los lee el bot del propietario, sin permisos en el servidor.
// El canje del código usa PKCE sin secreto de cliente (Discord lo admite), así que solo hay que guardar el token del bot.
import { encrypt, decrypt } from '../adminSecurity.js';
import { revokeLostAccess } from './core.js';

const API = 'https://discord.com/api/v10';
const AUTH_URL = 'https://discord.com/oauth2/authorize';
const UA = 'DiscordBot (https://www.capacero3d.com, 1.0)';

async function call(path, { f = fetch, headers = {}, ...opt } = {}) {
  for (let attempt = 1; ; attempt++) {
    const res = await f(`${API}${path}`, { ...opt, headers: { 'User-Agent': UA, ...headers }, signal: AbortSignal.timeout(10000) });
    const json = await res.json().catch(() => ({}));
    if (res.ok) return json;
    // Límite de peticiones: se espera lo que pide Discord, una sola vez y solo si es poco.
    const wait = Number(json.retry_after);
    if (res.status === 429 && attempt === 1 && wait >= 0 && wait <= 3) { await new Promise(r => setTimeout(r, wait * 1000 + 50)); continue; }
    const e = new Error(`${json.message || json.error_description || json.error || 'error'} [Discord HTTP ${res.status}]`);
    e.status = res.status; e.code = json.code; throw e;
  }
}
const bot = (token, f) => ({ f, headers: { Authorization: `Bot ${token}` } });

// ---------- Entrada de la persona (OAuth 2.0 con PKCE) ----------
export const discordRedirectUri = (googleRedirect) => googleRedirect.replace(/\/callback$/, '/discord-callback');

export function buildDiscordAuthUrl({ clientId, redirectUri, state, challenge }) {
  return `${AUTH_URL}?${new URLSearchParams({
    client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope: 'identify', state,
    code_challenge: challenge, code_challenge_method: 'S256', prompt: 'none'
  })}`;
}

/** Canjea el código y devuelve { id, name }. El token de la persona no se guarda. */
export async function fetchDiscordUser({ clientId, code, verifier, redirectUri }, f = fetch) {
  const t = await call('/oauth2/token', {
    f, method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verifier })
  });
  const u = await call('/users/@me', { f, headers: { Authorization: `Bearer ${t.access_token}` } });
  if (!/^\d{5,25}$/.test(String(u.id))) throw new Error('Discord no devolvió la cuenta');
  return { id: String(u.id), name: String(u.global_name || u.username || 'Discord').slice(0, 80) };
}

// ---------- Roles y niveles ----------
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

/** Nivel de un rol de YouTube («YouTube Member: Taller Pro»): el nombre de nivel más largo con el que termina el nombre del rol. */
export function levelForRole(roleName, levels) {
  const r = norm(roleName);
  const hit = levels.filter(l => l.level_id !== '*' && norm(l.name)).filter(l => {
    const n = norm(l.name);
    return r === n || (r.endsWith(n) && /[^\p{L}\p{N}]/u.test(r[r.length - n.length - 1]));
  }).sort((a, b) => norm(b.name).length - norm(a.name).length)[0];
  return hit ? hit.level_id : null;
}

/** Roles de membresía: los que gestiona una integración (no los de bots ni el de impulsores del servidor). */
export function memberRoles(roles, levels) {
  return roles.filter(r => r.managed && r.tags?.integration_id && !r.tags.bot_id && !('premium_subscriber' in r.tags))
    .map(r => ({ id: String(r.id), name: r.name, position: r.position || 0, level_id: levelForRole(r.name, levels) }))
    .sort((a, b) => b.position - a.position);
}

const effectiveLevel = (role, overrides) => (role.id in (overrides || {}) ? overrides[role.id] || null : role.level_id);

/** Miembro según sus roles de Discord, o null si no tiene ninguno de membresía. */
export function memberFromRoles(roleIds, cfg) {
  const mine = new Set((roleIds || []).map(String));
  const roles = (cfg.roles || []).filter(r => mine.has(r.id));
  if (!roles.length) return null;
  const withLevel = roles.map(r => ({ ...r, level_id: effectiveLevel(r, cfg.overrides) })).filter(r => r.level_id);
  return { level_ids: [...new Set(withLevel.map(r => r.level_id))], highest_level_name: withLevel[0] ? withLevel[0].name.replace(/^[^:]*:\s*/, '') : null };
}

// ---------- Conexión del propietario ----------
export async function getDiscord(pool) {
  const { rows } = await pool.query('SELECT * FROM access_discord WHERE id = 1');
  return rows[0] || null;
}
export const discordReady = (cfg) => Boolean(cfg?.bot_token_enc && cfg.client_id && cfg.guild_id && cfg.roles?.length);

/** Enlace para añadir el bot al servidor, sin ningún permiso. */
export const botInviteUrl = (clientId) => `${AUTH_URL}?${new URLSearchParams({ client_id: clientId, scope: 'bot', permissions: '0' })}`;

/** Guarda el token del bot (comprobándolo antes) y busca el servidor. */
export async function connectDiscord(pool, token, f = fetch) {
  const app = await call('/applications/@me', bot(token, f));
  await pool.query(
    `INSERT INTO access_discord (id, bot_token_enc, client_id, connected_at, last_error) VALUES (1,$1,$2,now(),NULL)
     ON CONFLICT (id) DO UPDATE SET bot_token_enc = EXCLUDED.bot_token_enc, connected_at = now(), last_error = NULL,
       guild_id = CASE WHEN access_discord.client_id = EXCLUDED.client_id THEN access_discord.guild_id END, client_id = EXCLUDED.client_id`,
    [encrypt(token), String(app.id)]);
  return refreshDiscord(pool, { f });
}

/** Busca el servidor (si aún no se sabe cuál es) y actualiza sus roles de membresía. Lanza si Discord falla. */
export async function refreshDiscord(pool, { f = fetch } = {}) {
  const cfg = await getDiscord(pool);
  if (!cfg?.bot_token_enc) return { skipped: 'sin conectar' };
  try {
    const auth = bot(decrypt(cfg.bot_token_enc), f);
    let { guild_id: id, guild_name: name } = cfg;
    if (!id) {
      const guilds = await call('/users/@me/guilds', auth);
      if (!guilds.length) return { needsInvite: true };
      // El bot solo debe estar en el servidor del canal. Si alguien lo metió en otro, no se elige por él.
      if (guilds.length > 1) throw new Error(`El bot está en ${guilds.length} servidores (${guilds.map(g => g.name).join(', ')}). Sácalo de los que no sean el del canal`);
      id = String(guilds[0].id); name = guilds[0].name;
    }
    const [roles, { rows: levels }] = await Promise.all([
      call(`/guilds/${id}/roles`, auth), pool.query('SELECT level_id, name FROM access_levels WHERE active')
    ]);
    const mine = memberRoles(roles, levels);
    // Sin roles de membresía no se borra lo que ya se sabía: puede ser un corte de la integración.
    if (!mine.length) throw new Error('No encuentro en el servidor los roles que crea YouTube');
    await pool.query('UPDATE access_discord SET guild_id = $1, guild_name = $2, roles = $3::jsonb, last_ok_at = now(), last_error = NULL WHERE id = 1', [id, name, JSON.stringify(mine)]);
    return { ok: true, guild: name, roles: mine.length };
  } catch (err) {
    await pool.query('UPDATE access_discord SET last_error = $1 WHERE id = 1', [String(err.message).slice(0, 300)]).catch(() => {});
    throw err;
  }
}

// ---------- Comprobación de miembros ----------
/** Roles actuales de una cuenta en el servidor: { inGuild, member }. Lanza si Discord falla (entonces no se cambia nada). */
export async function lookupMember(cfg, discordId, f = fetch) {
  try {
    const m = await call(`/guilds/${cfg.guild_id}/members/${discordId}`, bot(decrypt(cfg.bot_token_enc), f));
    return { inGuild: true, member: memberFromRoles(m.roles, cfg) };
  } catch (err) {
    if (err.status === 404 && err.code === 10007) return { inGuild: false, member: null }; // Unknown Member
    throw err;
  }
}

export async function saveMember(pool, discordId, name, member) {
  if (member) {
    await pool.query(
      `INSERT INTO discord_members (discord_id, display_name, level_ids, highest_level_name, status, checked_at) VALUES ($1,$2,$3,$4,'active',now())
       ON CONFLICT (discord_id) DO UPDATE SET display_name = COALESCE(EXCLUDED.display_name, discord_members.display_name), level_ids = EXCLUDED.level_ids,
         highest_level_name = EXCLUDED.highest_level_name, status = 'active', checked_at = now(), gone_at = NULL`,
      [discordId, name, member.level_ids, member.highest_level_name]);
  } else {
    await pool.query(`UPDATE discord_members SET status = 'gone', gone_at = COALESCE(gone_at, now()), checked_at = now() WHERE discord_id = $1`, [discordId]);
  }
}

/**
 * Repasa a quien entró con Discord hace más de `hours` horas (lo llama el cron, como mucho `limit` por vez para no agotar
 * las peticiones de Cloudflare) y retira el acceso a quien ya no tenga el rol. Si Discord falla no se quita nada.
 */
export async function recheckDiscord(pool, { hours = 20, limit = 15, f = fetch } = {}) {
  if (!discordReady(await getDiscord(pool))) return { skipped: 'sin conectar' };
  const { rows } = await pool.query(
    `SELECT discord_id FROM discord_members WHERE status = 'active' AND checked_at < now() - ($1 || ' hours')::interval ORDER BY checked_at LIMIT $2`, [String(hours), limit]);
  if (!rows.length) return { checked: 0 };
  await refreshDiscord(pool, { f });
  const cfg = await getDiscord(pool);
  let gone = 0;
  for (const r of rows) {
    const { member } = await lookupMember(cfg, r.discord_id, f);
    await saveMember(pool, r.discord_id, null, member);
    if (!member) gone++;
  }
  const revoked = await revokeLostAccess(pool);
  return { checked: rows.length, gone, revoked };
}
