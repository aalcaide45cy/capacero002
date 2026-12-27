// api/_lib/access/members.js - Miembros del canal de YouTube (API members.list) y sincronización diaria.
// El token de refresco del propietario (scope youtube.channel-memberships.creator) se guarda cifrado en access_oauth.
import { encrypt, decrypt } from '../adminSecurity.js';
import { refreshAccessToken } from './google.js';
import { revokeLostAccess } from './core.js';

const API = 'https://www.googleapis.com/youtube/v3';

export function normalizeMember(item) {
  const s = item?.snippet || {};
  const d = s.memberDetails || {};
  const m = s.membershipsDetails || {};
  const levelIds = [...new Set([...(m.accessibleLevels || []), m.highestAccessibleLevel].filter(Boolean))];
  return {
    channel_id: d.channelId || null,
    display_name: d.displayName || null,
    level_ids: levelIds,
    highest_level_id: m.highestAccessibleLevel || null,
    highest_level_name: m.highestAccessibleLevelDisplayName || null,
    member_since: m.membershipsDuration?.memberSince || null
  };
}

async function ytGet(path, params, token, f = fetch) {
  const res = await f(`${API}/${path}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reason = json.error?.errors?.[0]?.reason || json.error?.status || '';
    const e = new Error(`${json.error?.message || `HTTP ${res.status}`} [${path}${reason ? `: ${reason}` : ''}, HTTP ${res.status}]`);
    e.status = res.status; throw e;
  }
  return json;
}

export async function fetchMembersApi(token, { f = fetch, channelIds } = {}) {
  const out = [];
  let pageToken;
  for (let i = 0; i < 50; i++) {
    const params = { part: 'snippet', mode: 'all_current', maxResults: '1000' };
    if (pageToken) params.pageToken = pageToken;
    if (channelIds) params.filterByMemberChannelId = channelIds.join(',');
    const json = await ytGet('members', params, token, f);
    for (const it of json.items || []) { const m = normalizeMember(it); if (m.channel_id) out.push(m); }
    pageToken = json.nextPageToken;
    if (!pageToken) break;
  }
  return out;
}

export async function fetchLevelsApi(token, f = fetch) {
  const json = await ytGet('membershipsLevels', { part: 'snippet' }, token, f);
  return (json.items || []).map((it, i) => ({ level_id: it.id, name: it.snippet?.levelDetails?.displayName || it.id, sort_order: i })).filter(l => l.level_id);
}

/** Token de acceso del propietario a partir del token de refresco guardado. Devuelve null si no está conectado. */
export async function getOwnerAccessToken(pool, env = process.env, f = fetch) {
  const { rows } = await pool.query('SELECT refresh_token_enc FROM access_oauth WHERE id = 1');
  if (!rows[0]?.refresh_token_enc) return null;
  const j = await refreshAccessToken(decrypt(rows[0].refresh_token_enc), env, f);
  return j.access_token;
}

export async function saveOwnerConnection(pool, { refreshToken, scope, accountEmail }) {
  await pool.query(
    `INSERT INTO access_oauth (id, refresh_token_enc, account_email, scope, connected_at, last_error) VALUES (1,$1,$2,$3,now(),NULL)
     ON CONFLICT (id) DO UPDATE SET refresh_token_enc = EXCLUDED.refresh_token_enc, account_email = EXCLUDED.account_email, scope = EXCLUDED.scope, connected_at = now(), last_error = NULL`,
    [encrypt(refreshToken), accountEmail, scope]);
}

async function recordResult(pool, ok, error, counts) {
  await pool.query(
    `UPDATE access_oauth SET last_sync_at = now(), last_ok_at = CASE WHEN $1 THEN now() ELSE last_ok_at END, last_error = $2, last_counts = COALESCE($3::jsonb, last_counts) WHERE id = 1`,
    [ok, error, counts ? JSON.stringify(counts) : null]);
}

/** Guarda los niveles de membresía (sin tocar la lista de miembros). */
export async function applyLevels(pool, levels) {
  for (const l of levels) {
    await pool.query(
      `INSERT INTO access_levels (level_id, name, sort_order, active, synced_at) VALUES ($1,$2,$3,true,now())
       ON CONFLICT (level_id) DO UPDATE SET name = EXCLUDED.name, sort_order = EXCLUDED.sort_order, active = true, synced_at = now()`, [l.level_id, l.name, l.sort_order]);
  }
  if (levels.length) await pool.query(`UPDATE access_levels SET active = false WHERE level_id <> '*' AND level_id <> ALL($1::text[])`, [levels.map(l => l.level_id)]);
  // Si en YouTube se cambia el nombre de un nivel, quien ya lo tiene lo ve también con el nombre nuevo.
  await pool.query('UPDATE yt_members m SET highest_level_name = l.name FROM access_levels l WHERE l.level_id = m.highest_level_id AND m.highest_level_name IS DISTINCT FROM l.name');
}

/** Guarda la lista completa de miembros y marca como baja a los que ya no aparecen. */
export async function applyMembers(pool, members, levels = []) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (members.length) {
      await client.query(
        `INSERT INTO yt_members (channel_id, display_name, level_ids, highest_level_id, highest_level_name, member_since, status, last_seen_at, gone_at)
         SELECT channel_id, display_name, COALESCE(level_ids, '{}'), highest_level_id, highest_level_name, member_since, 'active', now(), NULL
           FROM jsonb_to_recordset($1::jsonb) AS x(channel_id text, display_name text, level_ids text[], highest_level_id text, highest_level_name text, member_since timestamptz)
         ON CONFLICT (channel_id) DO UPDATE SET display_name = EXCLUDED.display_name, level_ids = EXCLUDED.level_ids,
           highest_level_id = EXCLUDED.highest_level_id, highest_level_name = EXCLUDED.highest_level_name,
           member_since = COALESCE(EXCLUDED.member_since, yt_members.member_since), status = 'active', last_seen_at = now(), gone_at = NULL`,
        [JSON.stringify(members)]);
    }
    const gone = await client.query(
      `UPDATE yt_members SET status = 'gone', gone_at = now() WHERE status = 'active' AND channel_id <> ALL($1::text[])`, [members.map(m => m.channel_id)]);
    for (const l of levels) {
      await client.query(
        `INSERT INTO access_levels (level_id, name, sort_order, active, synced_at) VALUES ($1,$2,$3,true,now())
         ON CONFLICT (level_id) DO UPDATE SET name = EXCLUDED.name, sort_order = EXCLUDED.sort_order, active = true, synced_at = now()`, [l.level_id, l.name, l.sort_order]);
    }
    if (levels.length) await client.query(`UPDATE access_levels SET active = false WHERE level_id <> '*' AND level_id <> ALL($1::text[])`, [levels.map(l => l.level_id)]);
    await client.query('COMMIT');
    return { gone: gone.rowCount };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
}

/**
 * Sincronización completa (la lanza el cron diario y el botón del panel).
 * Si algo falla NO se retira ningún acceso: solo se deja constancia del error.
 */
export async function syncMembers(pool, { env = process.env, f = fetch } = {}) {
  const { rows } = await pool.query('SELECT refresh_token_enc FROM access_oauth WHERE id = 1');
  if (!rows[0]?.refresh_token_enc) return { skipped: 'canal sin conectar' };
  try {
    const token = await getOwnerAccessToken(pool, env, f);
    let levelsNote = '';
    const levels = await fetchLevelsApi(token, f).then(l => { levelsNote = `niveles: ${l.length}`; return l; }, e => { levelsNote = `niveles: error (${String(e.message).slice(0, 120)})`; return []; });
    let members;
    try { members = await fetchMembersApi(token, { f }); }
    catch (e) {
      // 403 en la lista de miembros con los niveles funcionando: el canal no tiene acceso a members.list (lo concede Google a mano).
      // No es un error: se guardan los niveles y la lista de miembros sigue siendo la del último CSV subido.
      if (e.status === 403 && levels.length) {
        await applyLevels(pool, levels);
        await pool.query(`UPDATE access_oauth SET members_api = 'forbidden' WHERE id = 1`);
        await recordResult(pool, true, null, null);
        return { ok: true, csvOnly: true, levels: levels.length };
      }
      e.message += ` · ${levelsNote}`; throw e;
    }
    await pool.query(`UPDATE access_oauth SET members_api = 'ok' WHERE id = 1`);
    const { rows: prev } = await pool.query(`SELECT count(*)::int n FROM yt_members WHERE status = 'active'`);
    if (members.length === 0 && prev[0].n >= 3) throw new Error('YouTube devolvió 0 miembros pero había ' + prev[0].n + ': se ignora por seguridad');
    const { gone } = await applyMembers(pool, members, levels);
    const revoked = await revokeLostAccess(pool);
    const counts = { members: members.length, levels: levels.length, gone, revoked };
    await recordResult(pool, true, null, counts);
    return { ok: true, ...counts };
  } catch (err) {
    const msg = err.code === 'invalid_grant' ? 'Google rechazó el token del canal (caducado o revocado). Vuelve a conectar el canal.' : String(err.message || err).slice(0, 300);
    await recordResult(pool, false, msg, null).catch(() => {});
    return { error: msg };
  }
}

/**
 * Comprobación en directo de un canal al iniciar sesión. Devuelve el miembro (o null si no lo es),
 * o undefined si no se pudo consultar (entonces se usa lo sincronizado).
 */
export async function checkMemberLive(pool, channelId, { env = process.env, f = fetch } = {}) {
  try {
    const token = await getOwnerAccessToken(pool, env, f);
    if (!token) return undefined;
    const [m] = await fetchMembersApi(token, { f, channelIds: [channelId] });
    if (m) { await applyMembers1(pool, m); return m; }
    await pool.query(`UPDATE yt_members SET status = 'gone', gone_at = now() WHERE channel_id = $1 AND status = 'active'`, [channelId]);
    return null;
  } catch { return undefined; }
}

async function applyMembers1(pool, m) {
  await pool.query(
    `INSERT INTO yt_members (channel_id, display_name, level_ids, highest_level_id, highest_level_name, member_since, status, last_seen_at)
     VALUES ($1,$2,$3,$4,$5,$6,'active',now())
     ON CONFLICT (channel_id) DO UPDATE SET display_name = EXCLUDED.display_name, level_ids = EXCLUDED.level_ids, highest_level_id = EXCLUDED.highest_level_id,
       highest_level_name = EXCLUDED.highest_level_name, member_since = COALESCE(EXCLUDED.member_since, yt_members.member_since), status = 'active', last_seen_at = now(), gone_at = NULL`,
    [m.channel_id, m.display_name, m.level_ids, m.highest_level_id, m.highest_level_name, m.member_since]);
}

/** Canal de YouTube de la cuenta que acaba de autorizar (scope youtube.readonly). */
export async function fetchOwnChannelId(accessToken, f = fetch) {
  const json = await ytGet('channels', { part: 'id', mine: 'true' }, accessToken, f);
  return json.items?.[0]?.id || null;
}

/** Sincroniza solo si la última comprobación correcta tiene más de `hours` horas (para el cron). */
export async function syncMembersIfDue(pool, hours = 20, opts) {
  const { rows } = await pool.query(`SELECT refresh_token_enc IS NOT NULL AS connected, last_error, extract(epoch FROM now() - last_sync_at) / 3600 AS ago FROM access_oauth WHERE id = 1`);
  if (!rows[0]?.connected) return { skipped: 'canal sin conectar' };
  // Si la última vez falló se reintenta en la siguiente llamada del cron; si fue bien, una vez al día.
  if (!rows[0].last_error && rows[0].ago !== null && Number(rows[0].ago) < hours) return { skipped: 'reciente' };
  return syncMembers(pool, opts);
}

/** Lee un CSV (comas o punto y coma, con comillas) y devuelve las filas como arrays de texto. */
export function parseCsv(text) {
  const src = String(text || '').replace(/^\uFEFF/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] || '';
  const sep = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : (firstLine.includes('\t') && !firstLine.includes(',') ? '\t' : ',');
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && src[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
}

const CHANNEL_RE = /UC[A-Za-z0-9_-]{22}/;
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

/**
 * Convierte el CSV de «Miembros de tu canal» que descarga YouTube Studio en miembros.
 * Busca el ID de canal (UC…) en cada fila, el nombre en la primera columna y el nivel en la columna «Nivel actual»/«Current level».
 * levels = [{ level_id, name }] (los sincronizados desde YouTube). Devuelve { members, unknownLevels, skipped }.
 */
export function membersFromCsv(text, levels = []) {
  const rows = parseCsv(text);
  if (!rows.length) return { members: [], unknownLevels: [], skipped: 0 };
  const header = rows[0].map(norm);
  const hasHeader = !rows[0].some(c => CHANNEL_RE.test(c));
  const levelCol = header.findIndex(h => /nivel actual|current level|^nivel$|^level$|^tier$/.test(h));
  const lvlCol = levelCol >= 0 ? levelCol : header.findIndex(h => /nivel|level|tier/.test(h) && !/tiempo|time|mes|month|dia|day/.test(h));
  const byName = new Map(levels.filter(l => l.level_id !== '*').map(l => [norm(l.name), l]));
  const out = new Map(); const unknown = new Set(); let skipped = 0;
  for (const r of rows.slice(hasHeader ? 1 : 0)) {
    const id = r.map(c => (c.match(CHANNEL_RE) || [])[0]).find(Boolean);
    if (!id) { skipped++; continue; }
    const lvlName = lvlCol >= 0 ? r[lvlCol] || '' : '';
    const lvl = byName.get(norm(lvlName));
    if (lvlName && !lvl) unknown.add(lvlName);
    out.set(id, {
      channel_id: id,
      display_name: (r[0] && !CHANNEL_RE.test(r[0]) ? r[0] : null),
      level_ids: lvl ? [lvl.level_id] : [],
      highest_level_id: lvl?.level_id || null,
      highest_level_name: lvl?.name || lvlName || null,
      member_since: null
    });
  }
  return { members: [...out.values()], unknownLevels: [...unknown], skipped };
}

/** Sustituye la lista de miembros por la del CSV de Studio y retira el acceso a quien ya no esté. */
export async function importMembersCsv(pool, text) {
  const { rows: levels } = await pool.query('SELECT level_id, name FROM access_levels WHERE active');
  const parsed = membersFromCsv(text, levels);
  if (!parsed.members.length) return { error: 'No he encontrado ningún miembro en el archivo. Sube el CSV que descarga Studio en «Miembros de tu canal».' };
  const { rows: prev } = await pool.query(`SELECT count(*)::int n FROM yt_members WHERE status = 'active'`);
  const { gone } = await applyMembers(pool, parsed.members, []);
  const revoked = await revokeLostAccess(pool);
  const counts = { members: parsed.members.length, gone, revoked, source: 'csv' };
  await pool.query(`UPDATE access_oauth SET last_import_at = now(), last_counts = $1::jsonb WHERE id = 1`, [JSON.stringify(counts)]).catch(() => {});
  return { ok: true, ...counts, before: prev[0].n, unknownLevels: parsed.unknownLevels, skipped: parsed.skipped };
}
