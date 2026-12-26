// Campañas de la web de principio a fin contra un Postgres de PRUEBA (nunca producción): borra el esquema public de esa base.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { TEMPLATES } from '../src/campaign/templates.js';

const URL_DB = process.env.TEST_DATABASE_URL;
if (!URL_DB) { test('integración campañas (omitida: falta TEST_DATABASE_URL)', { skip: true }, () => {}); } else {
  Object.assign(process.env, { DATABASE_URL: URL_DB, ADMIN_ENC_KEY: crypto.randomBytes(32).toString('base64') });
  const { getPool } = await import('../api/_lib/db.js');
  const { setMailTransport } = await import('../api/_lib/mail.js');
  const { csrfFor, sha256 } = await import('../api/_lib/adminSecurity.js');
  const admin = (await import('../api/admin.js')).default;
  const pool = getPool(), ORIGIN = 'https://www.capacero3d.com';
  const call = async (method, p, { body, query = {}, cookie, headers = {} } = {}) => {
    const out = { status: 200, headers: {}, body: null };
    const res = { setHeader(k, v) { out.headers[k.toLowerCase()] = v; return res; }, status(s) { out.status = s; return res; }, send(b) { out.body = b; return res; }, json(b) { out.body = b; return res; }, end() { return res; } };
    await admin({ method, query: { p, ...query }, body, headers: { host: 'www.capacero3d.com', origin: ORIGIN, cookie, 'x-real-ip': '1.1.1.1', 'user-agent': 'Mozilla/5.0 Chrome/140', ...headers } }, res);
    return out;
  };

  test('campaña: componer, activar, ver, apuntarse y contar', async (t) => {
    t.after(() => pool.end());
    await pool.query(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;
      CREATE TABLE settings (key text PRIMARY KEY, value jsonb, updated_at timestamptz);
      CREATE TABLE admin_users (id bigserial PRIMARY KEY, email text UNIQUE, password_hash text, totp_secret_enc text, last_login_at timestamptz);
      CREATE TABLE admin_sessions (id bigserial PRIMARY KEY, admin_id bigint, token_hash text, ip text, user_agent text, expires_at timestamptz, revoked_at timestamptz);
      CREATE TABLE sync_runs (id bigserial PRIMARY KEY, source text, status text, started_at timestamptz DEFAULT now(), finished_at timestamptz, new_videos int, updated_videos int, error text);
      CREATE TABLE audit_log (id bigserial PRIMARY KEY, admin_id bigint, action text, detail jsonb, ip text, ts timestamptz DEFAULT now());`);
    const wanted = /^(001|003|006|010|01[4-9]|02\d|03[0-6]|047|048|049|050|052|053|055|056|057)_/;
    for (const f of fs.readdirSync(new URL('../db/migrations/', import.meta.url)).filter((f) => wanted.test(f)).sort()) await pool.query(fs.readFileSync(new URL(`../db/migrations/${f}`, import.meta.url), 'utf8'));
    await pool.query(fs.readFileSync(new URL('../db/migrations/056_campanas_web.sql', import.meta.url), 'utf8')); // repetirla no rompe nada
    const token = crypto.randomBytes(32).toString('base64url'), cookie = `__Host-cc_admin=${token}`, csrf = csrfFor(token);
    const { rows: [u] } = await pool.query(`INSERT INTO admin_users (email) VALUES ('admin@x.es') RETURNING id`);
    await pool.query(`INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 hour')`, [u.id, sha256(token)]);
    const json = (p, body, more = {}) => call('POST', p, { cookie, body, headers: { 'x-csrf': csrf }, ...more });
    const active = async () => (await call('GET', 'avisos/activos')).body.list;

    // Sin sesión o sin clave de seguridad no se toca nada
    assert.notEqual((await call('POST', 'campaigns/save', { body: { name: 'x' } })).status, 200);
    assert.equal((await call('POST', 'campaigns/save', { cookie, body: { name: 'x' } })).status, 403);
    assert.notEqual((await call('GET', 'campaigns/data', { query: { id: '1' } })).status, 200);
    assert.match((await call('GET', 'campaigns', { cookie })).body, /Aún no hay campañas/);

    // Vacía no se activa; con diseño, sí
    assert.match((await json('campaigns/save', { name: 'Vacía', design: {}, rules: {}, activate: true })).body.error, /vacía/);
    const save = (more) => json('campaigns/save', { name: 'Guía <b>', design: TEMPLATES[0].design, rules: {}, ...more });
    const { body: { id } } = await save(); assert.deepEqual(await active(), []);
    assert.equal((await save({ id, activate: true })).body.active, true);
    assert.deepEqual((await active()).map((c) => c.id), [id]);
    assert.match((await call('GET', 'avisos/activos')).headers['cache-control'], /public.*s-maxage=60/);
    const list = (await call('GET', 'campaigns', { cookie })).body;
    assert.ok(list.includes('Guía &lt;b&gt;') && list.includes('En la web'));
    assert.match((await call('GET', 'campaigns/editor', { cookie, query: { id } })).body, /src="\/panel\/campanas\.js" nonce=|nonce="[^"]+" src="\/panel\/campanas\.js"/);

    // Fechas: la de mañana espera y la de ayer ha terminado
    const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    await save({ id, from: day(2) }); assert.deepEqual(await active(), []);
    await save({ id, to: day(-2) }); assert.deepEqual(await active(), []);
    await save({ id, from: day(-2), to: day(2) }); assert.equal((await active()).length, 1);

    // Archivos: por su contenido, con trozos para los vídeos, y no se borra lo que está en uso
    const up = (b) => call('POST', 'campaigns/upload', { cookie, body: b, query: { name: 'v.mp4' }, headers: { 'x-csrf': csrf } });
    assert.equal((await up(Buffer.from('<svg onload=alert(1)>'))).status, 400);
    const mp4 = Buffer.concat([Buffer.from('....ftypisom', 'latin1'), crypto.randomBytes(500)]), { body: { file } } = await up(mp4), src = file.src.slice(1);
    const whole = await call('GET', src); assert.ok(whole.body.equals(mp4)); assert.equal(whole.headers['content-type'], 'video/mp4');
    const part = await call('GET', src, { headers: { range: 'bytes=10-19' } });
    assert.equal(part.status, 206); assert.equal(part.headers['content-range'], `bytes 10-19/${mp4.length}`); assert.ok(part.body.equals(mp4.subarray(10, 20)));
    assert.equal((await call('GET', src, { headers: { range: 'bytes=9999-' } })).status, 416);
    assert.equal((await call('GET', 'avisos/m/zzz.mp4')).status, 404);
    const { body: { id: other } } = await json('campaigns/save', { name: 'Vídeo', design: { items: [{ type: 'video', src: file.src }] }, rules: {} });
    assert.match((await json('campaigns/file-delete', { src: file.src })).body.error, /«Vídeo»/);
    await json('campaigns/save', { id: other, name: 'Vídeo', design: { items: [] }, rules: {} });
    assert.equal((await json('campaigns/file-delete', { src: file.src })).body.ok, true); assert.equal((await call('GET', src)).status, 404);

    // Recuento: solo desde la web, solo pasos conocidos y nunca de robots
    const hit = (step, more = {}) => call('POST', 'avisos/cuenta', { body: { id, step, device: 'm' }, ...more });
    for (const s of ['view', 'view', 'click']) assert.equal((await hit(s)).status, 204);
    assert.equal((await hit('confirm')).status, 400); assert.equal((await hit('view', { headers: { origin: 'https://malo.com' } })).status, 403);
    await hit('view', { headers: { 'user-agent': 'Googlebot/2.1' } }); await call('POST', 'avisos/cuenta', { body: { id: '999', step: 'view' } });

    // El alta desde la campaña recibe la guía y se cuenta, también al confirmar
    let mail; setMailTransport(async (m) => { mail = m; });
    const join = async (email, counted) => {
      assert.equal((await call('POST', 'newsletter/alta', { body: { name: 'Eva', email, consent: true, tracking: true, elapsed: 5000, source: 'web: campaña', campaign: { id, device: 'm' }, counted } })).status, 200);
      assert.match(mail.subject, /te mando la guía/);
      const confirm = () => call('POST', 'newsletter/confirmar', { body: { t: /confirmar\?t=([\w-]+)/.exec(mail.text)[1] } });
      assert.match((await confirm()).body, /La guía va de camino/); await confirm();
    };
    await join('eva@x.es', true); await join('sin-cookies@x.es', false);
    const { rows } = await pool.query('SELECT step, sum(n)::int n FROM web_campaign_stats WHERE campaign_id = $1 GROUP BY step', [id]);
    assert.deepEqual(Object.fromEntries(rows.map((r) => [r.step, r.n])), { view: 2, click: 1, sent: 1, confirm: 1, total: 2 });
    assert.match((await call('GET', 'campaigns', { cookie })).body, /Apuntados en total: <b>2<\/b>/);

    // Interruptores de móvil y ordenador: los de la campaña y los de la ventana de la guía
    const flip = (a, device) => call('POST', `campaigns/${a}`, { cookie, body: { csrf, id, device } });
    await flip('device', 'm'); assert.equal((await active())[0].rules.devices, 'd');
    await flip('device', 'd'); assert.deepEqual(await active(), [], 'apagada en los dos');
    await flip('device', 'm'); assert.equal((await active())[0].rules.devices, 'm');
    await flip('device', 'd'); assert.equal((await active())[0].rules.devices, 'todos');
    const guide = async () => (await call('GET', 'avisos/activos')).body.guide;
    assert.deepEqual(await guide(), { d: true, m: true });
    await flip('guide', 'm'); assert.deepEqual(await guide(), { d: true, m: false });
    await flip('guide', 'x'); await flip('guide', 'm'); assert.deepEqual(await guide(), { d: true, m: true });

    // Duplicar, apagar, borrar y recuperar
    const act = (a) => call('POST', `campaigns/${a}`, { cookie, body: { csrf, id } });
    await act('duplicate'); await act('toggle'); assert.deepEqual(await active(), []);
    await act('toggle'); await act('delete'); assert.deepEqual(await active(), []);
    await act('restore'); assert.deepEqual(await active(), [], 'vuelve apagada');
    assert.equal((await pool.query('SELECT count(*)::int n FROM web_campaigns WHERE deleted_at IS NULL')).rows[0].n, 3);
  });
}
