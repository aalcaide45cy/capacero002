// Mensajes privados y enlace /unirme contra un Postgres de PRUEBA (nunca producción): borra el esquema public de esa base.
// Uso: TEST_DATABASE_URL=postgres://... npm run test:integration
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';

const URL_DB = process.env.TEST_DATABASE_URL;
if (!URL_DB) { test('integración mensajes (omitida: falta TEST_DATABASE_URL)', { skip: true }, () => {}); } else {
  Object.assign(process.env, { DATABASE_URL: URL_DB, ADMIN_ENC_KEY: crypto.randomBytes(32).toString('base64') });
  const { getPool } = await import('../api/_lib/db.js');
  const { csrfFor, sha256 } = await import('../api/_lib/adminSecurity.js');
  const admin = (await import('../api/admin.js')).default;
  const pool = getPool();
  const call = async (method, p, { body, cookie, query = {}, ua = 'Mozilla/5.0 (iPhone) AppleWebKit Instagram 390' } = {}) => {
    const out = { status: 200, headers: {}, body: null };
    const res = { setHeader(k, v) { out.headers[k.toLowerCase()] = v; return res; }, status(s) { out.status = s; return res; }, send(b) { out.body = b; return res; }, json(b) { out.body = b; return res; }, end() { return res; } };
    await admin({ method, query: { p, ...query }, body, headers: { host: 'www.capacero3d.com', origin: 'https://www.capacero3d.com', cookie, 'user-agent': ua } }, res);
    return out;
  };

  test('mensajes: ver, editar, añadir, borrar, recuperar y contar', async (t) => {
    t.after(() => pool.end());
    await pool.query(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;
      CREATE TABLE admin_users (id bigserial PRIMARY KEY, email text UNIQUE);
      CREATE TABLE admin_sessions (id bigserial PRIMARY KEY, admin_id bigint, token_hash text, expires_at timestamptz, revoked_at timestamptz);
      CREATE TABLE audit_log (id bigserial PRIMARY KEY, admin_id bigint, action text, detail jsonb, ip text, ts timestamptz DEFAULT now());`);
    await pool.query(fs.readFileSync(new URL('../db/migrations/030_mensajes_privados.sql', import.meta.url), 'utf8'));
    await pool.query('CREATE TABLE guide_visits (id text PRIMARY KEY)');
    await pool.query(fs.readFileSync(new URL('../db/migrations/052_guia_por_mensaje.sql', import.meta.url), 'utf8'));
    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query(`INSERT INTO admin_users (email) VALUES ('admin@x.es'); `);
    await pool.query(`INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES (1, $1, now() + interval '1 hour')`, [sha256(token)]);
    const cookie = `__Host-cc_admin=${token}`, csrf = csrfFor(token);
    const post = (p, body) => call('POST', p, { cookie, body: { csrf, ...body } });
    const view = async () => (await call('GET', 'messages', { cookie })).body;

    assert.equal((await call('GET', 'messages')).status, 303);
    let html = await view();
    assert.equal(html.match(/data-dm="/g).length, 12);
    assert.ok(html.includes('{guia}') && html.includes('data-guide="https://www.capacero3d.com/guia"'));
    if (process.env.DUMP_HTML) fs.writeFileSync(process.env.DUMP_HTML, html);

    await post('messages/save', { id: '1', title: 'Uno <b>', hint: '', body: 'Hola\r\n{enlace}' });
    assert.deepEqual((await pool.query('SELECT title, body FROM dm_messages WHERE id = 1')).rows[0], { title: 'Uno <b>', body: 'Hola\n{enlace}' });
    assert.ok((await view()).includes('Uno &lt;b&gt;'));
    await post('messages/save', { title: 'Nuevo', body: 'x' });
    assert.equal((await pool.query('SELECT position FROM dm_messages WHERE title = $1', ['Nuevo'])).rows[0].position, 120);
    assert.match((await post('messages/save', { title: '', body: 'x' })).headers.location, /\?e=/);
    assert.match((await post('messages/delete', { id: 'x' })).headers.location, /\?e=/);
    await post('messages/delete', { id: '1' });
    html = await view();
    assert.equal(html.match(/data-dm="/g).length, 12);
    assert.ok(html.includes('Borrados (1)'));
    await post('messages/restore', { id: '1' });
    assert.equal((await view()).match(/data-dm="/g).length, 13);

    for (const p of ['unirme/ig', 'unirme/ig/', 'unirme', 'unirme/loquesea']) assert.equal((await call('GET', p)).status, 302, p);
    await call('GET', 'unirme/ig', { ua: 'facebookexternalhit/1.1 (+http://www.facebook.com)' });
    assert.deepEqual((await pool.query('SELECT network, clicks FROM join_clicks ORDER BY network')).rows, [{ network: 'ig', clicks: 2 }, { network: 'otro', clicks: 2 }]);
    assert.ok((await view()).includes('<td>Instagram</td><td>2</td><td>2</td>'));
  });
}
