// Recuperación de la contraseña del panel contra un Postgres de PRUEBA (nunca producción): borra el esquema public de esa base.
// Uso: TEST_DATABASE_URL=postgres://... npm run test:integration
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const URL_DB = process.env.TEST_DATABASE_URL;
if (!URL_DB) { test('integración contraseña (omitida: falta TEST_DATABASE_URL)', { skip: true }, () => {}); } else {
  Object.assign(process.env, { DATABASE_URL: URL_DB, ADMIN_ENC_KEY: crypto.randomBytes(32).toString('base64'), GOOGLE_CLIENT_ID: 'x', GOOGLE_CLIENT_SECRET: 'x' });
  const { getPool } = await import('../api/_lib/db.js');
  const { csrfFor, sha256, encrypt, hashPassword, newTotpSecret, verifyTotp } = await import('../api/_lib/adminSecurity.js');
  const admin = (await import('../api/admin.js')).default;
  const pool = getPool();
  const ORIGIN = 'https://www.capacero3d.com';
  const call = async (method, p, { body, cookie, origin = ORIGIN, ip = '1.1.1.1' } = {}) => {
    const out = { status: 200, headers: {}, body: null };
    const res = { setHeader(k, v) { out.headers[k.toLowerCase()] = v; return res; }, getHeader(k) { return out.headers[k.toLowerCase()]; }, status(s) { out.status = s; return res; }, send(b) { out.body = b; return res; }, json(b) { out.body = b; return res; }, end() { return res; } };
    await admin({ method, query: { p }, body, headers: { host: 'www.capacero3d.com', origin, cookie, 'x-real-ip': ip } }, res);
    return out;
  };
  // Código válido ahora mismo, buscado con el propio verificador.
  const codeFor = (secret) => { for (let i = 0; i < 1e6; i++) { const c = String(i).padStart(6, '0'); if (verifyTotp(secret, c) !== null) return c; } };

  test('recuperar la contraseña del panel', async (t) => {
    t.after(() => pool.end());
    await pool.query(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;
      CREATE TABLE settings (key text PRIMARY KEY, value jsonb, updated_at timestamptz);
      CREATE TABLE admin_users (id bigserial PRIMARY KEY, email text UNIQUE, password_hash text, totp_secret_enc text, last_login_at timestamptz);
      CREATE TABLE admin_sessions (id bigserial PRIMARY KEY, admin_id bigint, token_hash text, ip text, user_agent text, expires_at timestamptz, revoked_at timestamptz);
      CREATE TABLE diet_sessions (id bigserial PRIMARY KEY, owner_id bigint, revoked_at timestamptz);
      CREATE TABLE login_attempts (id bigserial PRIMARY KEY, ip text, email text, success boolean, ts timestamptz DEFAULT now());
      CREATE TABLE audit_log (id bigserial PRIMARY KEY, admin_id bigint, action text, detail jsonb, ip text, ts timestamptz DEFAULT now());`);
    const secret = newTotpSecret(), code = codeFor(secret);
    const { rows: [u] } = await pool.query('INSERT INTO admin_users (email, password_hash, totp_secret_enc) VALUES ($1,$2,$3) RETURNING id', ['admin@x.es', hashPassword('la-antigua-123'), encrypt(secret)]);
    const newSession = async () => {
      const token = crypto.randomBytes(32).toString('base64url');
      await pool.query(`INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES ($1,$2, now() + interval '1 hour')`, [u.id, sha256(token)]);
      return token;
    };
    const token = await newSession(), other = await newSession();
    await pool.query('INSERT INTO diet_sessions (owner_id) VALUES ($1)', [u.id]);
    const cookie = `__Host-cc_admin=${token}`;
    const good = { csrf: csrfFor(token), password: 'una-nueva-456', password2: 'una-nueva-456', code };
    const save = (extra, o) => call('POST', 'password', { cookie, body: { ...good, ...extra }, ...o });
    const hash = async () => (await pool.query('SELECT password_hash h FROM admin_users')).rows[0].h;
    const before = await hash();

    // Pantallas públicas
    assert.match((await call('GET', 'login')).body, /href="\/admin\/recuperar"/);
    assert.match((await call('GET', 'recuperar')).body, /\/api\/auth\/login\?next=\/admin\/password/);

    // Sin sesión, sin CSRF, desde otro origen o con datos malos no cambia nada
    assert.equal((await call('GET', 'password')).headers.location, '/admin/login');
    assert.equal((await call('POST', 'password', { body: good })).headers.location, '/admin/login');
    assert.equal((await save({ csrf: 'x' })).status, 403);
    assert.equal((await save({}, { origin: 'https://evil.test' })).status, 403);
    assert.equal((await save({ password: 'corta', password2: 'corta' })).status, 400);
    assert.equal((await save({ password2: 'otra-distinta-1' })).status, 400);
    assert.equal((await save({ code: 'abc' })).status, 400);
    assert.equal(await hash(), before);

    // Haber agotado los intentos de entrada no impide recuperarla
    for (let i = 0; i < 9; i++) await pool.query(`INSERT INTO login_attempts (ip, email, success) VALUES ('1.1.1.1','admin@x.es',false)`);
    const blocked = await call('GET', 'login').then(() => call('POST', 'login', { body: { email: 'admin@x.es', password: 'x', code: '1' } }));
    assert.equal(blocked.status, 429); assert.match(blocked.body, /href="\/admin\/recuperar"/);
    assert.match((await call('GET', 'password', { cookie })).body, /Nueva contraseña/);
    const ok = await save();
    assert.equal(ok.status, 303); assert.match(decodeURIComponent(ok.headers.location), /Contraseña cambiada/);
    assert.equal((await pool.query('SELECT count(*)::int c FROM diet_sessions WHERE revoked_at IS NULL')).rows[0].c, 0);
    assert.equal((await call('GET', 'password', { cookie })).status, 200, 'la sesión actual sigue abierta');
    assert.equal((await call('GET', 'password', { cookie: `__Host-cc_admin=${other}` })).headers.location, '/admin/login');

    // El código no se puede reutilizar, y la contraseña nueva entra y la antigua no
    assert.equal((await save({ password: 'otra-mas-7890', password2: 'otra-mas-7890' })).status, 400);
    await pool.query(`DELETE FROM login_attempts; `); await pool.query(`DELETE FROM settings WHERE key = 'admin_totp_last'`);
    const login = (password) => call('POST', 'login', { body: { email: 'admin@x.es', password, code: codeFor(secret) }, ip: '2.2.2.2' });
    assert.equal((await login('la-antigua-123')).status, 401);
    const entered = await login('una-nueva-456');
    assert.equal(entered.headers.location, '/admin');

    // La sesión dura 15 días en el navegador y en la base, y con ella abierta no se vuelve a pedir la contraseña
    assert.match(entered.headers['set-cookie'], /Max-Age=1296000$/);
    const fresh = entered.headers['set-cookie'].split(';')[0];
    const { rows: [s] } = await pool.query(`SELECT expires_at BETWEEN now() + interval '14 days 23 hours' AND now() + interval '15 days' ok FROM admin_sessions ORDER BY id DESC LIMIT 1`);
    assert.equal(s.ok, true);
    assert.equal((await call('GET', 'login', { cookie: fresh })).headers.location, '/admin');
    await pool.query('UPDATE admin_sessions SET expires_at = now() WHERE id = (SELECT max(id) FROM admin_sessions)');
    assert.equal((await call('GET', 'password', { cookie: fresh })).headers.location, '/admin/login');
    assert.match((await call('GET', 'login', { cookie: fresh })).body, /Bienvenido/);

    // Tope propio de códigos fallidos
    for (let i = 0; i < 8; i++) assert.equal((await save({ code: 'abc' })).status, 400);
    assert.equal((await save()).status, 429);
  });
}
