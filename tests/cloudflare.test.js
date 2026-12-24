import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { compile, makeRouter } from '../cloudflare/router.js';
import { runHandler, toReq } from '../cloudflare/node-adapter.js';

const config = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const { route, headersFor } = makeRouter(config);

test('rutas: las reglas de vercel.json llegan a la misma función con los mismos parámetros', () => {
  const api = (p) => { const r = route(p); assert.equal(r.type, 'api', p); return [r.name, r.query]; };
  assert.deepEqual(api('/qpush'), ['admin', { p: 'qpush', b: '/qpush' }]);
  assert.deepEqual(api('/qpush/'), ['admin', { p: 'qpush', b: '/qpush' }]);
  assert.deepEqual(api('/qpush/api/send'), ['admin', { p: 'qpush/api/send', b: '/qpush' }]);
  assert.deepEqual(api('/api/auth/callback'), ['admin', { p: 'auth/callback' }]);
  assert.deepEqual(api('/api/dieta/menu/semana'), ['admin', { p: 'dieta/menu/semana' }]);
  assert.deepEqual(api('/newsletter/baja'), ['admin', { p: 'newsletter/baja' }]);
  assert.deepEqual(api('/unirme'), ['admin', { p: 'unirme' }]);
  assert.deepEqual(api('/unirme/ig'), ['admin', { p: 'unirme/ig' }]);
  assert.deepEqual(api('/admin'), ['admin', {}]);
  assert.deepEqual(api('/admin/emails/templates'), ['admin', { p: 'emails/templates' }]);
  assert.deepEqual(api('/producto/x'), ['admin', { p: 'gone' }]);
  assert.deepEqual(api('/api/tp-rtc'), ['tp-rtc', {}]);
});

test('rutas: páginas, ficheros y redirecciones', () => {
  for (const p of ['/estadisticas', '/editor/', '/dieta', '/dieta/semana/2', '/tp/monitor', '/tp/monitor-obs/', '/herramientas']) assert.deepEqual(route(p), { type: 'page', path: '/index.html' }, p);
  assert.deepEqual(route('/tp'), { type: 'page', path: '/tp/index.html' });
  assert.deepEqual(route('/video/un-slug'), { type: 'page', path: '/video/un-slug/index.html' });
  assert.deepEqual(route('/guia'), { type: 'page', path: '/guia/index.html' });
  assert.equal(route('/no-existe').type, 'file');
  assert.equal(route('/administrador').type, 'file');
  assert.deepEqual(route('/cursos/a/b'), { type: 'redirect', location: '/', status: 308 });
  assert.deepEqual(route('/video/un-slug/'), { type: 'redirect', location: '/video/un-slug', status: 308 });
  for (const r of config.redirects.filter((x) => !/[:*]/.test(x.source))) assert.equal(route(r.source).location, r.destination);
});

test('cabeceras: /dieta y /herramientas no se indexan ni se guardan', () => {
  for (const p of ['/dieta', '/dieta/x', '/herramientas']) assert.equal(Object.fromEntries(headersFor(p))['X-Robots-Tag'], 'noindex, nofollow', p);
  assert.deepEqual(headersFor('/'), []);
  assert.equal(compile('/a.b')('/aXb'), null);
});

const request = (path, init) => new Request(`https://www.capacero3d.com${path}`, init);

test('petición: la IP solo sale de Cloudflare y la regla manda sobre la dirección', async () => {
  const { req } = await toReq(request('/admin/videos?p=otra&x=1&x=2', { headers: { 'x-real-ip': '6.6.6.6', 'x-vercel-forwarded-for': '6.6.6.6', 'x-forwarded-for': '6.6.6.6', 'x-forwarded-host': 'malo.com', 'cf-connecting-ip': '1.2.3.4' } }), { p: 'videos' });
  assert.deepEqual(req.query, { p: 'videos', x: ['1', '2'] });
  assert.equal(req.headers['x-real-ip'], '1.2.3.4');
  assert.equal(req.headers['x-vercel-forwarded-for'], undefined);
  assert.equal(req.headers['x-forwarded-host'], undefined);
  assert.equal(req.headers.host, 'www.capacero3d.com');
});

test('petición: interpreta JSON, formularios y texto, y rechaza JSON roto', async () => {
  const body = async (type, b) => { const r = await toReq(request('/api/x', { method: 'POST', body: b, headers: { 'content-type': type } })); return r.error || r.req.body; };
  assert.deepEqual(await body('application/json', '{"a":1}'), { a: 1 });
  assert.deepEqual(await body('application/x-www-form-urlencoded', 'a=1&b=2&b=%C3%B1'), { a: '1', b: ['2', 'ñ'] });
  assert.equal(await body('text/plain;charset=UTF-8', '{"a":1}'), '{"a":1}');
  assert.equal(await body('application/json', '{'), 400);
});

test('respuesta: varias cookies, 204 sin cuerpo y errores controlados', async (t) => {
  const a = await runHandler((req, res) => res.status(303).setHeader('Set-Cookie', ['a=1', 'b=2']).setHeader('Location', '/x').end(), request('/'));
  assert.equal(a.status, 303); assert.deepEqual(a.headers.getSetCookie(), ['a=1', 'b=2']); assert.equal(a.headers.get('location'), '/x');
  assert.equal((await runHandler((q, r) => r.status(204).end(), request('/'))).status, 204);
  const j = await runHandler((q, r) => r.json({ ok: true }), request('/'));
  assert.match(j.headers.get('content-type'), /application\/json/); assert.deepEqual(await j.json(), { ok: true });
  t.mock.method(console, 'error', () => {});
  assert.equal((await runHandler(() => { throw new Error('x'); }, request('/'))).status, 500);
  assert.equal((await runHandler(() => {}, request('/'))).status, 500);
});

test('migraciones: al compilar solo se aplican en main de Cloudflare', () => {
  const run = (env) => spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/db/migrate.js', import.meta.url)), '--build'], { env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' });
  const skipped = [{}, { VERCEL: '1', VERCEL_ENV: 'production' }, { WORKERS_CI: '1' }, { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'claude/prueba' }, { WORKERS_CI_BRANCH: 'main' }];
  for (const env of skipped) { const r = run({ ...env, DATABASE_URL_MIGRATIONS: 'postgres://x@127.0.0.1:1/x' }); assert.equal(r.status, 0); assert.match(r.stdout, /omitidas/); }
  // En main sí se intenta: sin la clave, la compilación se detiene.
  const main = run({ WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main' });
  assert.equal(main.status, 1); assert.match(main.stderr, /DATABASE_URL_MIGRATIONS/);
});
