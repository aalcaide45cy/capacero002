// api/_lib/access/google.js - Inicio de sesión con Google (OAuth 2.0 con PKCE) y renovación de tokens. Sin dependencias.
import crypto from 'crypto';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

export const SCOPE_LOGIN = 'openid email profile';
// Solo para averiguar el canal de YouTube de quien entra (solo lectura; el token no se guarda).
export const SCOPE_CHANNEL = 'https://www.googleapis.com/auth/youtube.readonly';
// Solo para la conexión del propietario: leer la lista de miembros del canal.
export const SCOPE_MEMBERS = 'https://www.googleapis.com/auth/youtube.channel-memberships.creator';

const DEFAULT_SITE = 'https://www.capacero3d.com';

export const googleConfigured = (env = process.env) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

/** URI de retorno. Debe estar dada de alta tal cual en Google Cloud. Solo se acepta el dominio propio. */
export function redirectUri(req, env = process.env) {
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').split(',')[0].trim().toLowerCase();
  const base = /^(www\.)?capacero3d\.com$/.test(host) ? `https://${host}` : (env.SITE_URL || DEFAULT_SITE).replace(/\/+$/, '');
  return `${base}/api/auth/callback`;
}

export function pkcePair() {
  const verifier = crypto.randomBytes(48).toString('base64url');
  return { verifier, challenge: crypto.createHash('sha256').update(verifier).digest('base64url') };
}

export function buildAuthUrl({ clientId, redirectUri: ru, scope, state, nonce, challenge, loginHint, offline = false, only = false }) {
  const q = new URLSearchParams({
    client_id: clientId, redirect_uri: ru, response_type: 'code', scope, state, nonce,
    code_challenge: challenge, code_challenge_method: 'S256'
  });
  // Con only, el permiso guardado vale solo para lo que se pide aquí, sin arrastrar los que la cuenta ya dio antes.
  if (!only) q.set('include_granted_scopes', 'true');
  if (loginHint) q.set('login_hint', loginHint);
  if (offline) { q.set('access_type', 'offline'); q.set('prompt', 'consent'); } else q.set('prompt', 'select_account');
  return `${AUTH_URL}?${q}`;
}

async function postForm(body, f) {
  const res = await f(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body), signal: AbortSignal.timeout(10000) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(json.error_description || json.error || `HTTP ${res.status}`); e.code = json.error || 'http_' + res.status; throw e; }
  return json;
}

export function exchangeCode({ code, verifier, redirectUri: ru }, env = process.env, f = fetch) {
  return postForm({ code, code_verifier: verifier, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: ru, grant_type: 'authorization_code' }, f);
}

export function refreshAccessToken(refreshToken, env = process.env, f = fetch) {
  return postForm({ refresh_token: refreshToken, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, grant_type: 'refresh_token' }, f);
}

/**
 * Lee y valida el id_token recibido directamente del endpoint de tokens de Google por TLS (no hace falta verificar la firma).
 * Devuelve { sub, email, name, picture }. Lanza si no es válido.
 */
export function parseIdToken(idToken, { clientId, nonce }, now = Date.now()) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) throw new Error('id_token inválido');
  let c;
  try { c = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')); } catch { throw new Error('id_token ilegible'); }
  if (c.iss !== 'https://accounts.google.com' && c.iss !== 'accounts.google.com') throw new Error('emisor no válido');
  if (c.aud !== clientId) throw new Error('audiencia no válida');
  if (!(Number(c.exp) * 1000 > now)) throw new Error('id_token caducado');
  if (!nonce || c.nonce !== nonce) throw new Error('nonce no válido');
  if (!c.sub || !c.email) throw new Error('faltan datos de la cuenta');
  if (c.email_verified !== true && c.email_verified !== 'true') throw new Error('email de Google sin verificar');
  return { sub: String(c.sub), email: String(c.email).toLowerCase(), name: c.name || null, picture: c.picture || null };
}
