// Sesión del panel /admin: la usan el propio panel y /api/auth-stats (para no pedir otra contraseña en /estadisticas).
import { csrfFor, parseCookies, sha256 } from './adminSecurity.js';

export const COOKIE = '__Host-cc_admin';

export async function getSession(pool, req) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (!token || token.length < 30) return null;
  const { rows } = await pool.query(
    `SELECT s.id, s.admin_id, u.email FROM admin_sessions s JOIN admin_users u ON u.id = s.admin_id
     WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`, [sha256(token)]);
  if (!rows[0]) return null;
  return { id: rows[0].id, adminId: rows[0].admin_id, email: rows[0].email, token, csrf: csrfFor(token) };
}

export function sameOrigin(req) {
  const host = req.headers.host;
  const src = req.headers.origin || req.headers.referer;
  if (!src) return false;
  try { return new URL(src).host === host; } catch { return false; }
}
