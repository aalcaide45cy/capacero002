// Inicio del panel («Qué hacer») y entrada en /estadisticas con la sesión del panel, contra un Postgres de PRUEBA
// (nunca producción): borra el esquema public de esa base. Uso: TEST_DATABASE_URL=postgres://... npm run test:integration
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const URL_DB = process.env.TEST_DATABASE_URL;
if (!URL_DB) { test('integración mejoras (omitida: falta TEST_DATABASE_URL)', { skip: true }, () => {}); } else {
  Object.assign(process.env, { DATABASE_URL: URL_DB, ADMIN_ENC_KEY: crypto.randomBytes(32).toString('base64'), STATS_PASSWORD: 'prueba', STATS_SECRET: 'prueba' });
  const { getPool } = await import('../api/_lib/db.js');
  const { csrfFor, sha256 } = await import('../api/_lib/adminSecurity.js');
  const { verifyToken } = await import('../api/_lib/auth.js');
  const admin = (await import('../api/admin.js')).default;
  const authStats = (await import('../api/auth-stats.js')).default;
  const pool = getPool();
  const call = async (handler, req) => {
    const out = { status: 200, body: null };
    const res = { setHeader() { return res; }, status(s) { out.status = s; return res; }, send(b) { out.body = b; return res; }, json(b) { out.body = b; return res; }, end() { return res; } };
    await handler({ query: {}, ...req, headers: { host: 'a.com', origin: 'https://a.com', ...req.headers } }, res);
    return out;
  };

  test('inicio del panel y estadísticas sin segunda contraseña', async (t) => {
    t.after(() => pool.end());
    await pool.query(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;
      CREATE TABLE admin_users (id bigserial PRIMARY KEY, email text UNIQUE);
      CREATE TABLE admin_sessions (id bigserial PRIMARY KEY, admin_id bigint, token_hash text, expires_at timestamptz, revoked_at timestamptz);
      CREATE TABLE videos (youtube_id text PRIMARY KEY, slug text, title text, description text DEFAULT '', key_tip text, views bigint DEFAULT 0, published_at timestamptz,
        hidden boolean DEFAULT false, is_short boolean DEFAULT false, yt_public boolean DEFAULT true, delay_hold boolean DEFAULT false, extra jsonb NOT NULL DEFAULT '{}');
      CREATE TABLE analytics_sessions (session_id text PRIMARY KEY, ts timestamptz, searches jsonb NOT NULL DEFAULT '[]');
      CREATE TABLE push_subscriptions (status text); CREATE TABLE notifications (status text, sent_at timestamptz);
      CREATE TABLE visits (ts timestamptz); CREATE TABLE sync_runs (id bigserial PRIMARY KEY);`);
    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query(`INSERT INTO admin_users (email) VALUES ('admin@x.es')`);
    await pool.query(`INSERT INTO admin_sessions (admin_id, token_hash, expires_at) SELECT id, $1, now() + interval '1 hour' FROM admin_users`, [sha256(token)]);
    const headers = { cookie: `__Host-cc_admin=${token}` };
    const home = async () => (await call(admin, { method: 'GET', headers })).body;

    assert.ok((await home()).includes('Nada pendiente.'));
    await pool.query(`INSERT INTO videos (youtube_id, slug, title, extra, delay_hold) VALUES
      ('aaaaaaaaaaa', 'a', 'Soportes fáciles', '{}', false), ('bbbbbbbbbbb', 'b', 'Otro', '{"category":"Curso IA"}', true)`);
    await pool.query(`INSERT INTO analytics_sessions (session_id, ts, searches) VALUES ('ses_aaaaaa1', now(), '["Lego <b>","soporte"]'), ('ses_aaaaaa2', now(), '["lego <b>"]'), ('ses_aaaaaa3', now() - interval '60 days', '["dragon"]')`);
    const html = await home();
    assert.ok(html.includes('1 vídeo sin categoría') && html.includes('1 vídeo retenido'));
    // Nada de Inicio se abre en otra pestaña: «Ver la web» va al visor, dentro del panel
    assert.match(html, /<a class="btn sec" href="\/" data-view [^>]*data-title="capacero3d.com">/);
    assert.equal([...html.matchAll(/<a [^>]*target="_blank"[^>]*>/g)].filter(m => !m[0].includes('data-view')).length, 0);
    assert.ok(html.includes('<b>lego b</b> (2)'));
    assert.ok(!html.includes('dragon') && !html.includes('<b>soporte</b>'));
    // Sin las tablas de otros apartados, Inicio sale igual y sin esas cifras; cuando existen, avisa en la lista y en el menú.
    assert.ok(!html.includes('Reciben emails') && !html.includes('class="badge"'));
    await pool.query(`CREATE TABLE collaborations (status text); INSERT INTO collaborations VALUES ('new'), ('read')`);
    { const now = await home(); assert.ok(now.includes('1 mensaje nuevo')); assert.match(now, /Colaboraciones<\/span><b class="badge">1<\/b>/); }

    // La semana frente a la anterior: solo los pasos que tienen tabla. Y la configuración solo se enseña si falta algo.
    await pool.query(`INSERT INTO visits (ts) VALUES (now()), (now() - interval '2 days'), (now() - interval '3 days'), (now() - interval '9 days')`);
    { const now = await home();
      assert.ok(now.includes('Últimos 7 días, frente a los 7 anteriores') && now.includes('<div class="mut">Visitan la web</div><div class="big">3</div><div class="mut"><span class="ok">▲ 2 más</span> · antes 1</div>'));
      assert.ok(!now.includes('Se apuntan') && !now.includes('Miembros nuevos'));
      assert.ok(now.includes('<h2>Falta por configurar</h2>') && !now.includes('Estado de la configuración'));
      // Palabras llanas: lo que falta se dice en claro y el nombre técnico solo como dato para Cloudflare.
      assert.ok(now.includes('Buzón para enviar los emails <span class="bad">· falta</span><div class="mut">En Cloudflare se llama SMTP_USER y SMTP_PASS</div>') && !now.includes('Deploy Hook') && !now.includes('claves VAPID'));
      const keys = ['DEPLOY_HOOK_URL', 'VAPID_PRIVATE_KEY', 'VAPID_PUBLIC_KEY', 'SMTP_USER', 'SMTP_PASS', 'YOUTUBE_API_KEY'], before = keys.map((k) => process.env[k]);
      for (const k of keys) process.env[k] = 'x';
      try { const full = await home(); assert.ok(!full.includes('Falta por configurar') && full.includes('<h2>Estado</h2>')); }
      finally { keys.forEach((k, i) => { if (before[i] === undefined) delete process.env[k]; else process.env[k] = before[i]; }); } }

    // Chinchetas: sin la tabla de ajustes no hay ninguna; con ella se fijan, salen en Inicio y se quitan.
    assert.ok(!(await home()).includes('Fijado por ti'));
    await pool.query(`CREATE TABLE settings (key text PRIMARY KEY, value jsonb, updated_at timestamptz)`);
    const pin = (body, h = { 'x-csrf': csrfFor(token) }) => call(admin, { method: 'POST', query: { p: 'pins' }, body, headers: { ...headers, ...h } });
    assert.equal((await pin({ href: '/admin/emails#enviados', label: 'Newsletter · Envíos · Enviados y <borradores>', on: true }, {})).status, 403);
    assert.deepEqual((await pin({ href: '/admin/emails#enviados', label: 'Newsletter · Envíos · Enviados y <borradores>', on: true })).body, { ok: true, pins: ['/admin/emails#enviados'] });
    assert.equal((await pin({ href: 'https://otra.web/admin', label: 'Fuera', on: true })).status, 400);
    { const now = await home();
      assert.ok(now.includes('Fijado por ti') && now.includes('<a href="/admin/emails#enviados">') && now.includes('Enviados y &lt;borradores&gt;<small>Newsletter · Envíos</small>'));
      assert.ok(now.includes('data-pins="[&quot;/admin/emails#enviados&quot;]"')); }
    assert.deepEqual((await pin({ href: '/admin/emails#enviados', on: false })).body, { ok: true, pins: [] });
    assert.ok(!(await home()).includes('Fijado por ti'));

    const enter = async (h) => (await call(authStats, { method: 'POST', body: { session: true }, headers: h })).body;
    assert.ok(verifyToken((await enter(headers)).token, 'prueba'));
    assert.deepEqual(await enter({ ...headers, origin: 'https://b.com' }), { success: false });
    await pool.query('UPDATE admin_sessions SET revoked_at = now()');
    assert.deepEqual(await enter(headers), { success: false });
  });
}
