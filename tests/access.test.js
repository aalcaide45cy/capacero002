import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { toolsFor, safeNext, addCookie } from '../api/_lib/access/core.js';
import { parseIdToken, pkcePair, redirectUri, buildAuthUrl, SCOPE_MEMBERS } from '../api/_lib/access/google.js';
import { normalizeMember } from '../api/_lib/access/members.js';
import { accessHandler } from '../api/_lib/access/handler.js';

const TOOLS = [
  { slug: 'teleprompter', enabled: true, access: 'members' },
  { slug: 'editor', enabled: true, access: 'members' },
  { slug: 'llamadas', enabled: false, access: 'members' },
  { slug: 'dieta', enabled: true, access: 'admin' },
  { slug: 'lectura', enabled: true, access: 'public' }
];
const lt = (o) => new Map(Object.entries(o).map(([k, v]) => [k, new Set(v)]));
const data = (extra = {}) => ({ tools: TOLOGS(), levelTools: lt({ '*': ['teleprompter'], gold: ['editor', 'llamadas', 'dieta'] }), guest: null, member: null, ...extra });
const TOLOGS = () => TOOLS;

test('toolsFor: el propietario entra en todo lo activo, incluido lo reservado', () => {
  assert.deepEqual(toolsFor({ is_owner: true }, data()).sort(), ['dieta', 'editor', 'lectura', 'teleprompter']);
});
test('toolsFor: sin miembro ni invitado solo las públicas', () => {
  assert.deepEqual(toolsFor({ is_owner: false }, data()), ['lectura']);
});
test('toolsFor: miembro = «cualquier miembro» + su nivel; nunca lo desactivado ni lo reservado', () => {
  const m = { status: 'active', level_ids: ['gold'] };
  assert.deepEqual(toolsFor({}, data({ member: m })).sort(), ['editor', 'lectura', 'teleprompter']);
  assert.deepEqual(toolsFor({}, data({ member: { status: 'active', level_ids: [] } })).sort(), ['lectura', 'teleprompter']);
});
test('toolsFor: un miembro dado de baja pierde el acceso', () => {
  assert.deepEqual(toolsFor({}, data({ member: { status: 'gone', level_ids: ['gold'] } })), ['lectura']);
});
test('toolsFor: invitado con herramientas, todas, caducado y revocado', () => {
  const g = (o) => ({ tool_slugs: [], all_tools: false, expires_at: null, revoked_at: null, ...o });
  assert.deepEqual(toolsFor({}, data({ guest: g({ tool_slugs: ['editor', 'dieta', 'llamadas'] }) })).sort(), ['editor', 'lectura']);
  assert.deepEqual(toolsFor({}, data({ guest: g({ all_tools: true }) })).sort(), ['editor', 'lectura', 'teleprompter']);
  assert.deepEqual(toolsFor({}, data({ guest: g({ all_tools: true, expires_at: new Date(Date.now() - 1000).toISOString() }) })), ['lectura']);
  assert.deepEqual(toolsFor({}, data({ guest: g({ all_tools: true, revoked_at: new Date().toISOString() }) })), ['lectura']);
});

test('safeNext solo admite rutas internas', () => {
  assert.equal(safeNext('/tp'), '/tp');
  assert.equal(safeNext('/admin/members?m=ok'), '/admin/members?m=ok');
  for (const bad of ['//evil.com', 'https://evil.com', '/\\evil.com', 'javascript:alert(1)', '', null, '/a"b', '/a b']) assert.equal(safeNext(bad), '/', String(bad));
});

test('addCookie conserva las cookies anteriores', () => {
  const h = {}; const res = { getHeader: (k) => h[k], setHeader: (k, v) => { h[k] = v; } };
  addCookie(res, 'a=1'); addCookie(res, 'b=2');
  assert.deepEqual(h['Set-Cookie'], ['a=1', 'b=2']);
});

const idToken = (claims) => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.y`;
const good = { iss: 'https://accounts.google.com', aud: 'cid', exp: Math.floor(Date.now() / 1000) + 600, nonce: 'n1', sub: '123', email: 'Persona@Example.com', email_verified: true, name: 'P' };
test('parseIdToken acepta un token válido y normaliza el email', () => {
  assert.deepEqual(parseIdToken(idToken(good), { clientId: 'cid', nonce: 'n1' }), { sub: '123', email: 'persona@example.com', name: 'P', picture: null });
});
test('parseIdToken rechaza audiencia, emisor, caducidad, nonce y email sin verificar', () => {
  const opt = { clientId: 'cid', nonce: 'n1' };
  for (const bad of [{ aud: 'otro' }, { iss: 'https://evil.com' }, { exp: 1 }, { nonce: 'x' }, { email_verified: false }, { sub: '' }]) {
    assert.throws(() => parseIdToken(idToken({ ...good, ...bad }), opt), String(Object.keys(bad)));
  }
  assert.throws(() => parseIdToken('abc', opt));
});

test('PKCE: el challenge es el SHA-256 del verifier', () => {
  const { verifier, challenge } = pkcePair();
  assert.equal(challenge, crypto.createHash('sha256').update(verifier).digest('base64url'));
});
test('redirectUri solo usa el dominio propio', () => {
  assert.equal(redirectUri({ headers: { host: 'www.capacero3d.com' } }, {}), 'https://www.capacero3d.com/api/auth/callback');
  assert.equal(redirectUri({ headers: { host: 'evil.com' } }, {}), 'https://www.capacero3d.com/api/auth/callback');
  assert.equal(redirectUri({ headers: { host: 'x.vercel.app' } }, { SITE_URL: 'https://mi.dominio' }), 'https://mi.dominio/api/auth/callback');
});
test('buildAuthUrl pide acceso offline solo para la conexión del canal', () => {
  const base = { clientId: 'c', redirectUri: 'https://x/cb', scope: SCOPE_MEMBERS, state: 's', nonce: 'n', challenge: 'ch' };
  const off = new URL(buildAuthUrl({ ...base, offline: true }));
  assert.equal(off.searchParams.get('access_type'), 'offline');
  assert.equal(off.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(new URL(buildAuthUrl(base)).searchParams.get('access_type'), null);
});

test('normalizeMember lee la respuesta de members.list', () => {
  const m = normalizeMember({ snippet: { memberDetails: { channelId: 'UC1', displayName: 'Ana' }, membershipsDetails: { highestAccessibleLevel: 'L2', highestAccessibleLevelDisplayName: 'Oro', accessibleLevels: ['L1', 'L2'], membershipsDuration: { memberSince: '2026-01-02T00:00:00Z' } } } });
  assert.deepEqual(m, { channel_id: 'UC1', display_name: 'Ana', level_ids: ['L1', 'L2'], highest_level_id: 'L2', highest_level_name: 'Oro', member_since: '2026-01-02T00:00:00Z' });
  assert.equal(normalizeMember({}).channel_id, null);
});

function fakeRes() {
  const r = { headers: {}, code: 200, body: undefined };
  r.setHeader = (k, v) => { r.headers[k] = v; return r; };
  r.getHeader = (k) => r.headers[k];
  r.status = (c) => { r.code = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  r.send = (b) => { r.body = b; return r; };
  r.end = () => r;
  return r;
}
test('/auth/me sin Google configurado no exige nada (no bloquea al propietario)', async () => {
  const saved = { ...process.env }; delete process.env.GOOGLE_CLIENT_ID; delete process.env.GOOGLE_CLIENT_SECRET;
  try {
    const res = fakeRes();
    await accessHandler({ method: 'GET', headers: {}, query: {} }, res, 'auth/me', { pool: null });
    assert.equal(res.body.enforced, false); assert.equal(res.body.configured, false);
  } finally { Object.assign(process.env, saved); }
});
test('/auth/me sin sesión pide login; con la cookie falsa también', async () => {
  process.env.GOOGLE_CLIENT_ID = 'id'; process.env.GOOGLE_CLIENT_SECRET = 'sec';
  try {
    const pool = { query: async () => ({ rows: [] }) };
    const res = fakeRes();
    await accessHandler({ method: 'GET', headers: { cookie: '__Host-cc_site=' + 'a'.repeat(43) }, query: {} }, res, 'auth/me', { pool });
    assert.equal(res.body.enforced, true); assert.equal(res.body.loggedIn, false); assert.deepEqual(res.body.tools, []);
  } finally { delete process.env.GOOGLE_CLIENT_ID; delete process.env.GOOGLE_CLIENT_SECRET; }
});
test('/auth/callback con state ajeno se rechaza', async () => {
  process.env.GOOGLE_CLIENT_ID = 'id'; process.env.GOOGLE_CLIENT_SECRET = 'sec'; process.env.ADMIN_ENC_KEY = crypto.randomBytes(32).toString('base64');
  try {
    const res = fakeRes();
    await accessHandler({ method: 'GET', headers: {}, query: { code: 'x', state: 'y' } }, res, 'auth/callback', { pool: { query: async () => ({ rows: [] }) } });
    assert.equal(res.code, 400);
  } finally { delete process.env.GOOGLE_CLIENT_ID; delete process.env.GOOGLE_CLIENT_SECRET; delete process.env.ADMIN_ENC_KEY; }
});
