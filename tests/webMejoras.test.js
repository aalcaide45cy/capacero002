import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/auth-stats.js';
import { getSession, sameOrigin } from '../api/_lib/adminSession.js';
import { searchesWithoutResults } from '../api/_lib/searchGaps.js';
import { countSearchResults } from '../src/utils/videoFilter.js';

const video = (title, extra = {}) => ({ title, description: '', category: 'Bambu Studio', slug: '', ...extra });

test('buscador: sinónimos y «A1 mini»', () => {
  const videos = [video('Quita los hilos de tus piezas'), video('Limpia la boquilla'), video('Bambu Lab A1: primeros pasos')];
  assert.equal(countSearchResults(videos, 'stringing'), 1);
  assert.equal(countSearchResults(videos, 'nozzle'), 1);
  assert.equal(countSearchResults(videos, 'A1 mini'), 1);
  assert.equal(countSearchResults(videos, 'litofanía'), 0);
});

test('búsquedas sin resultado: junta variantes, ordena y descarta las que ya tienen vídeo', () => {
  const rows = [{ title: 'Soportes fáciles', description: null, slug: 's', key_tip: null, category: null }];
  const searches = [{ term: 'litofanía', sessions: 2 }, { term: 'Litofania', sessions: 1 }, { term: 'soporte', sessions: 9 }, { term: 'lego', sessions: 4 }, { term: 'a', sessions: 50 }];
  assert.deepEqual(searchesWithoutResults(searches, rows), [{ term: 'lego', sessions: 4 }, { term: 'litofania', sessions: 3 }]);
});

test('sesión del panel: sin cookie no consulta la base; con cookie busca solo su hash', async () => {
  const seen = [];
  process.env.ADMIN_ENC_KEY = Buffer.alloc(32, 1).toString('base64');
  const pool = { query: async (sql, params) => { seen.push(params); return { rows: [{ id: 1, admin_id: 2, email: 'x' }] }; } };
  assert.equal(await getSession(pool, { headers: {} }), null);
  assert.equal(seen.length, 0);
  const token = 't'.repeat(43);
  assert.equal((await getSession(pool, { headers: { cookie: `__Host-cc_admin=${token}` } })).id, 1);
  assert.notEqual(seen[0][0], token);
  assert.equal(sameOrigin({ headers: { host: 'a.com', origin: 'https://b.com' } }), false);
});

test('auth-stats: sin sesión del panel no da permiso, y la contraseña sigue valiendo', async () => {
  process.env.STATS_PASSWORD = 'clave-de-prueba';
  process.env.STATS_SECRET = 'secreto-de-prueba';
  const call = async (body, headers = {}) => {
    const out = {};
    const res = { setHeader() {}, status(c) { out.status = c; return res; }, json(b) { out.body = b; return res; }, end() { return res; } };
    await handler({ method: 'POST', headers: { host: 'a.com', ...headers }, body }, res);
    return out;
  };
  assert.deepEqual((await call({ session: true }, { origin: 'https://a.com' })).body, { success: false });
  assert.deepEqual((await call({ session: true }, { origin: 'https://b.com', cookie: `__Host-cc_admin=${'t'.repeat(43)}` })).body, { success: false });
  assert.equal((await call({ password: 'mala' })).status, 401);
  assert.ok((await call({ password: 'clave-de-prueba' })).body.token);
});
