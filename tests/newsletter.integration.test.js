// Recorrido completo de la newsletter contra un Postgres de PRUEBA (nunca producción): borra el esquema public de esa base.
// Uso: TEST_DATABASE_URL=postgres://... npm run test:integration
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';

const URL_DB = process.env.TEST_DATABASE_URL;
if (!URL_DB) { test('integración newsletter (omitida: falta TEST_DATABASE_URL)', { skip: true }, () => {}); } else {
  process.env.DATABASE_URL = URL_DB;
  process.env.ADMIN_ENC_KEY = crypto.randomBytes(32).toString('base64');
  const { getPool } = await import('../api/_lib/db.js');
  const { setMailTransport } = await import('../api/_lib/mail.js');
  const { csrfFor, sha256 } = await import('../api/_lib/adminSecurity.js');
  const { processCampaigns } = await import('../api/_lib/newsletter/campaigns.js');
  const admin = (await import('../api/admin.js')).default;
  const pool = getPool();
  const ORIGIN = 'https://www.capacero3d.com';
  const call = async (method, p, { body, query = {}, cookie, origin = ORIGIN, ip = '1.1.1.1' } = {}) => {
    const out = { status: 200, headers: {}, body: null };
    const res = { setHeader(k, v) { out.headers[k.toLowerCase()] = v; return res; }, status(s) { out.status = s; return res; }, send(b) { out.body = b; return res; }, json(b) { out.body = b; return res; }, end() { return res; } };
    await admin({ method, query: { p, ...query }, body, headers: { host: 'www.capacero3d.com', origin, cookie, 'x-real-ip': ip } }, res);
    return out;
  };

  test('alta, confirmación, envío y baja', async (t) => {
    t.after(() => pool.end());
    // Las tablas del panel se crearon fuera de las migraciones: aquí basta con las columnas que se usan.
    await pool.query(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;
      CREATE TABLE settings (key text PRIMARY KEY, value jsonb, updated_at timestamptz);
      CREATE TABLE admin_users (id bigserial PRIMARY KEY, email text UNIQUE, password_hash text, totp_secret_enc text, last_login_at timestamptz);
      CREATE TABLE admin_sessions (id bigserial PRIMARY KEY, admin_id bigint, token_hash text, ip text, user_agent text, expires_at timestamptz, revoked_at timestamptz);
      CREATE TABLE audit_log (id bigserial PRIMARY KEY, admin_id bigint, action text, detail jsonb, ip text, ts timestamptz DEFAULT now());`);
    const apply = (f) => pool.query(fs.readFileSync(new URL(`../db/migrations/${f}.sql`, import.meta.url), 'utf8'));
    for (const f of ['001_init', '003_models_subscribers', '010_new_video_delay', '014_public_videos_only', '015_newsletter', '015_newsletter']) await apply(f);
    let outbox = [], fail = null;
    setMailTransport(async (m) => { if (fail) { const e = fail(m); if (e) throw e; } outbox.push(m); });
    const subs = async () => (await pool.query('SELECT email, status, consent_marketing c, interests FROM subscribers ORDER BY email')).rows;
    // Un correo antiguo sin consentimiento nunca debe recibir la newsletter.
    await pool.query(`INSERT INTO subscribers (email, source) VALUES ('vieja@x.es','antiguo'), ('ana@x.es','antiguo')`);

    // Alta: validaciones
    const alta = (body, o) => call('POST', 'newsletter/alta', { body: { consent: true, ...body }, ...o });
    assert.equal((await alta({ email: 'ana@x.es' }, { origin: 'https://evil.test' })).status, 403);
    assert.equal((await alta({ email: 'ana@x.es', consent: false })).status, 400);
    assert.equal((await alta({ email: 'bot@x.es', website: 'x' })).status, 200);
    assert.equal(outbox.length, 0);
    assert.equal((await alta({ email: 'Ana@x.es', interests: ['curso', 'otro'] })).status, 200);
    assert.equal(outbox.length, 1);
    assert.equal((await subs()).filter(s => s.c).length, 0, 'sin confirmar no hay consentimiento');

    // Confirmación: abrir el enlace no confirma, pulsar el botón sí
    const tok = /confirmar\?t=([\w-]+)/.exec(outbox[0].text)[1];
    assert.match((await call('GET', 'newsletter/confirmar', { query: { t: tok } })).body, /<button>Confirmar/);
    assert.equal((await subs()).filter(s => s.c).length, 0);
    assert.match((await call('POST', 'newsletter/confirmar', { body: { t: tok } })).body, /ya estás dentro/);
    assert.deepEqual((await subs()).find(s => s.email === 'ana@x.es'), { email: 'ana@x.es', status: 'active', c: true, interests: ['curso'] });
    assert.match((await call('POST', 'newsletter/confirmar', { body: { t: tok } })).body, /Ya habías/);
    assert.equal((await call('GET', 'newsletter/confirmar', { query: { t: 'nada' } })).status, 404);

    // Topes: 3 emails al día por dirección y 5 altas por hora e IP
    for (let i = 0; i < 3; i++) await alta({ email: 'ana@x.es' }, { ip: '2.2.2.2' });
    assert.equal(outbox.length, 3);
    for (const e of ['b@x.es', 'c@x.es', 'd@x.es']) assert.equal((await alta({ email: e }, { ip: '3.3.3.3' })).status, 200);
    for (const m of outbox.slice(3)) await call('POST', 'newsletter/confirmar', { body: { t: /t=([\w-]+)/.exec(m.text)[1] } });
    await alta({ email: 'e@x.es' }, { ip: '3.3.3.3' }); await alta({ email: 'f@x.es' }, { ip: '3.3.3.3' });
    assert.equal((await alta({ email: 'g@x.es' }, { ip: '3.3.3.3' })).status, 429);
    fail = () => new Error('sin conexión');
    assert.equal((await alta({ email: 'h@x.es' }, { ip: '4.4.4.4' })).status, 502);
    fail = null;

    // Panel: sesión de administrador
    const token = crypto.randomBytes(32).toString('base64url');
    const { rows: [u] } = await pool.query(`INSERT INTO admin_users (email, password_hash, totp_secret_enc) VALUES ('admin@x.es','x','x') RETURNING id`);
    await pool.query(`INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES ($1,$2, now() + interval '1 hour')`, [u.id, sha256(token)]);
    const cookie = `__Host-cc_admin=${token}`;
    const post = async (p, body) => decodeURIComponent((await call('POST', p, { cookie, body: { csrf: csrfFor(token), ...body } })).headers.location);
    assert.equal((await call('POST', 'emails/send', { body: { id: 1 } })).headers.location, '/admin/login');
    assert.match(await post('emails/save', { subject: 'Hola', body: 'Nuevo **vídeo**', audience: 'all' }), /guardado/);
    const id = (await pool.query('SELECT id FROM email_campaigns')).rows[0].id;
    const list = await call('GET', 'emails', { cookie });
    assert.equal(list.status, 200); assert.match(list.body, /Enviar a 4 personas/);
    assert.match((await call('GET', 'emails/preview', { cookie, query: { id } })).body, /<strong>vídeo/);
    outbox = [];
    assert.match(await post('emails/test', { id }), /admin@x\.es/);
    assert.equal(outbox[0].to, 'admin@x.es');

    // Envío con un corte a mitad: el resto queda en cola, y quien se da de baja entretanto no lo recibe
    outbox = [];
    fail = (m) => m.to === 'b@x.es' ? Object.assign(new Error('550 no existe'), { responseCode: 550 }) : outbox.length >= 1 ? Object.assign(new Error('450 más tarde'), { responseCode: 450 }) : null;
    assert.match(await post('emails/send', { id }), /queda en cola/);
    fail = null;
    const first = outbox[0];
    assert.match(first.headers['List-Unsubscribe-Post'], /One-Click/);
    const { rows: pend } = await pool.query(`SELECT s.id, s.email FROM email_deliveries d JOIN subscribers s ON s.id = d.subscriber_id WHERE d.status = 'pending' ORDER BY s.id DESC`);
    const { unsubToken } = await import('../api/_lib/newsletter/core.js');
    const t1 = unsubToken(pend[0].id);
    assert.match((await call('GET', 'newsletter/baja', { query: { t: t1 } })).body, /<button>Darme de baja/);
    assert.equal((await subs()).find(s => s.email === pend[0].email).c, true, 'abrir el enlace no da de baja');
    assert.match((await call('POST', 'newsletter/baja', { query: { t: t1 }, origin: undefined, body: { 'List-Unsubscribe': 'One-Click' } })).body, /Baja hecha/);
    await processCampaigns(pool);
    const all = outbox.map(m => m.to);
    assert.equal(new Set(all).size, all.length, 'nadie lo recibe dos veces');
    assert.ok(!all.includes(pend[0].email) && !all.includes('vieja@x.es') && !all.includes('b@x.es'));
    assert.equal((await pool.query('SELECT status FROM email_campaigns')).rows[0].status, 'sent');
    assert.match(await post('emails/send', { id }), /ya se envió/);
    assert.match(await post('emails/save', { id, subject: 'x', body: 'y' }), /ya se envió/);

    // Lista del curso, y cupo por hora
    await post('emails/save', { subject: 'Curso', body: 'Ya', audience: 'curso' });
    await pool.query(`UPDATE subscribers SET status='active', consent_marketing=true`);
    outbox = [];
    assert.match(await post('emails/send', { id: Number(id) + 1 }), /Enviados 1\./);
    assert.deepEqual(outbox.map(m => m.to), ['ana@x.es']);
    await pool.query(`INSERT INTO subscribers (email, consent_marketing) SELECT 'n' || g || '@x.es', true FROM generate_series(1, 420) g`);
    await post('emails/save', { subject: 'Grande', body: 'x', audience: 'all' });
    await post('emails/send', { id: Number(id) + 2 });
    const n = (await pool.query(`SELECT count(*)::int n FROM email_deliveries WHERE status = 'sent'`)).rows[0].n;
    assert.equal(n, 400);
  });
}
