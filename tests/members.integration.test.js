// Miembros como negocio (niveles, altas, bajas, precios y aviso de lista vieja) contra un Postgres de PRUEBA (nunca producción): borra el esquema public de esa base.
// Uso: TEST_DATABASE_URL=postgres://... npm run test:integration
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';

const URL_DB = process.env.TEST_DATABASE_URL;
if (!URL_DB) { test('integración miembros (omitida: falta TEST_DATABASE_URL)', { skip: true }, () => {}); } else {
  Object.assign(process.env, { DATABASE_URL: URL_DB, ADMIN_ENC_KEY: crypto.randomBytes(32).toString('base64') });
  const { getPool } = await import('../api/_lib/db.js');
  const { csrfFor, sha256 } = await import('../api/_lib/adminSecurity.js');
  const { businessData } = await import('../api/_lib/access/business.js');
  const admin = (await import('../api/admin.js')).default;
  const pool = getPool();
  const sql = (f) => fs.readFileSync(new URL(`../db/migrations/${f}`, import.meta.url), 'utf8');
  const call = async (method, p, { body, cookie } = {}) => {
    const out = { status: 200, headers: {}, body: null };
    const res = { setHeader(k, v) { out.headers[k.toLowerCase()] = v; return res; }, status(s) { out.status = s; return res; }, send(b) { out.body = b; return res; }, json(b) { out.body = b; return res; }, end() { return res; } };
    await admin({ method, query: { p }, body, headers: { host: 'www.capacero3d.com', origin: 'https://www.capacero3d.com', cookie, 'user-agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/143' } }, res);
    return out;
  };

  test('miembros: niveles con precio, altas y bajas del mes, lo que pagan y aviso de lista vieja', async (t) => {
    t.after(() => pool.end());
    // Lo justo para que salga Inicio (vídeos, visitas, avisos) y las migraciones de verdad de los miembros.
    await pool.query(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;
      CREATE TABLE admin_users (id bigserial PRIMARY KEY, email text UNIQUE);
      CREATE TABLE admin_sessions (id bigserial PRIMARY KEY, admin_id bigint, token_hash text, expires_at timestamptz, revoked_at timestamptz);
      CREATE TABLE audit_log (id bigserial PRIMARY KEY, admin_id bigint, action text, detail jsonb, ip text, ts timestamptz DEFAULT now());
      CREATE TABLE videos (youtube_id text PRIMARY KEY, slug text, title text, description text DEFAULT '', key_tip text, views bigint DEFAULT 0, published_at timestamptz,
        hidden boolean DEFAULT false, is_short boolean DEFAULT false, yt_public boolean DEFAULT true, delay_hold boolean DEFAULT false, extra jsonb NOT NULL DEFAULT '{}');
      CREATE TABLE analytics_sessions (session_id text PRIMARY KEY, ts timestamptz, searches jsonb NOT NULL DEFAULT '[]');
      CREATE TABLE push_subscriptions (status text); CREATE TABLE notifications (status text, sent_at timestamptz);
      CREATE TABLE visits (ts timestamptz); CREATE TABLE sync_runs (id bigserial PRIMARY KEY);
      CREATE TABLE call_links (id bigserial PRIMARY KEY);`);
    for (const f of ['011_member_access.sql', '012_tool_access_mode.sql', '013_members_csv_import.sql']) await pool.query(sql(f));
    await pool.query(`INSERT INTO access_levels (level_id, name, sort_order) VALUES ('a', 'APOYO ☕ - ❌SIN SOPORTE❌', 0), ('p', 'SOPORTE POR DISCORD PROMO', 1), ('s', 'SOPORTE POR DISCORD', 2),
      ('y', 'SOPORTE DISCORD+YouTube', 3), ('v', 'Taller Pro', 4), ('n', 'Uno <nuevo>', 5)`);
    await pool.query(`UPDATE access_levels SET active = false WHERE level_id = 'v'`);
    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query(`INSERT INTO admin_users (email) VALUES ('admin@x.es')`);
    await pool.query(`INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES (1, $1, now() + interval '1 hour')`, [sha256(token)]);
    const cookie = `__Host-cc_admin=${token}`, csrf = csrfFor(token);
    const view = async (p = 'members') => (await call('GET', p, { cookie })).body;

    // Antes de la migración 061 (sin columna de precio) la pantalla sale igual, sin importes.
    let html = await view();
    assert.ok(html.includes('<h2>Niveles</h2>') && html.includes('Uno &lt;nuevo&gt;') && !html.includes('lista de miembros es de hace'));
    const home = await view('');
    assert.ok(home.includes('<h2>Qué hacer</h2>') && !home.includes('lista de miembros'), 'sin canal conectado no hay nada que avisar');

    await pool.query(sql('061_precio_niveles.sql'));
    await pool.query(sql('061_precio_niveles.sql'));
    assert.deepEqual((await pool.query('SELECT level_id, price_cents FROM access_levels ORDER BY sort_order')).rows.map((r) => [r.level_id, r.price_cents]),
      [['*', null], ['a', 199], ['p', 399], ['s', 999], ['y', 4999], ['v', 999], ['n', null]], 'cada nivel coge su precio por el nombre, nuevo o antiguo');

    // Antes de la 062 (sin plazas) la pantalla sale con los precios; después, la oferta lleva sus 100 plazas.
    assert.ok((await view()).includes('value="3,99"'));
    await pool.query(sql('062_plazas_niveles.sql'));
    await pool.query(sql('062_plazas_niveles.sql'));
    assert.deepEqual((await pool.query('SELECT level_id FROM access_levels WHERE seats = 100')).rows, [{ level_id: 'p' }]);

    const month = `date_trunc('month', now() AT TIME ZONE 'Europe/Madrid') AT TIME ZONE 'Europe/Madrid'`;
    await pool.query(`INSERT INTO yt_members (channel_id, display_name, highest_level_id, member_since, status, first_seen_at, gone_at) VALUES
      ('m1', 'Uno', 'p', NULL, 'active', ${month} + interval '1 hour', NULL), ('m2', 'Dos', 'p', ${month} - interval '10 days', 'active', now(), NULL),
      ('m3', 'Tres', 's', ${month} - interval '100 days', 'active', now(), NULL), ('m4', 'Cuatro', 'n', ${month} - interval '100 days', 'active', now(), NULL),
      ('m5', 'Cinco', NULL, ${month} - interval '100 days', 'active', now(), NULL), ('m6', 'Seis', 'a', ${month} - interval '100 days', 'gone', now(), ${month} + interval '1 hour'),
      ('m7', 'Siete', 'a', ${month} - interval '100 days', 'gone', now(), ${month} - interval '2 days'), ('m8', 'Ocho', 'v', ${month} - interval '100 days', 'active', now(), NULL)`);
    await pool.query(`INSERT INTO access_oauth (id, last_import_at, last_ok_at, members_api) VALUES (1, now() - interval '9 days', now(), 'forbidden')
      ON CONFLICT (id) DO UPDATE SET last_import_at = EXCLUDED.last_import_at, last_ok_at = EXCLUDED.last_ok_at, members_api = EXCLUDED.members_api`);
    const d = await businessData(pool);
    assert.deepEqual(d.levels.map((l) => [l.level_id, l.members, l.price_cents]), [['a', 0, 199], ['p', 2, 399], ['s', 1, 999], ['y', 0, 4999], ['n', 1, null]]);
    assert.deepEqual(d.moves, { active: 6, joined: 1, joined_prev: 1, gone: 1, gone_prev: 1 });
    assert.deepEqual([d.other, d.gross, d.net, d.unpriced], [2, 1797, 1258, 3], 'el nivel apagado y el desconocido van a «no reconozco»');
    assert.deepEqual(d.list, { days: 9, stale: true, manual: true });
    assert.deepEqual(d.offers, [{ name: 'SOPORTE POR DISCORD PROMO', used: 2, seats: 100, left: 98, full: false, near: false }]);

    html = await view();
    assert.ok(html.includes('La lista de miembros es de hace 9 días') && html.includes('17,97') && html.includes('12,58') && html.includes('Hay 3 miembros sin precio'));
    assert.ok(html.includes('value="3,99"') && html.includes('Con un nivel que no reconozco') && html.includes('el mes pasado: 1'));
    // Orden de la pantalla: primero el negocio (cifras, niveles, miembros y subir la lista); el acceso a las herramientas, plegado al final.
    const at = (t) => { const i = html.indexOf(t); assert.ok(i > 0, t); return i; };
    const order = ['Pagan al mes', 'id="niveles"', 'id="miembros"', '<details class="card" id="lista">', 'Acceso a las herramientas de la web', '<details class="card scroll" id="invitados">', '<details class="card scroll" id="cuentas">'].map(at);
    assert.deepEqual(order, [...order].sort((x, y) => x - y));
    assert.ok(html.includes('href="#lista" data-open="lista"') && html.includes('href="#invitar" data-open="invitar"') && !html.includes('<div class="mut">Con sesión abierta</div>'));
    assert.ok(html.includes('Cuentas que han entrado en la web <small>0 sin contarte a ti · 0 con sesión abierta</small>') && html.includes('Invitados <small>ninguno</small>'));
    let home2 = await view('');
    assert.ok(home2.includes('<a href="/admin/members#lista">La lista de miembros</a> es de hace 9 días'), 'aviso en «Qué hacer» de Inicio');
    assert.ok(home2.includes('Plazas de la oferta</div><div class="big">2 de 100</div><div class="mut">SOPORTE POR DISCORD PROMO') && !home2.includes('plazas</a>') && !home2.includes('Quedan'), 'con 98 libres, cifra sí y aviso no');
    assert.ok(html.includes('value="100"') && html.includes('2 de 100</span>'));

    // Guardar precios y plazas: mal escrito no guarda nada; vacío quita el precio o el límite.
    const ids = ['a', 'p', 's', 'y', 'n'], none = ['', '100', '', '', ''];
    const save = (body) => call('POST', 'members/prices', { cookie, body: { csrf, ...body } });
    assert.match((await save({ level: ids, price: ['1,99', '3,99', 'caro', '49,99', '5'], seats: none })).headers.location, /\?e=/);
    assert.match(decodeURIComponent((await save({ level: ids, price: ['1,99', '3,99', '9,99', '49,99', '5'], seats: ['', 'cien', '', '', ''] })).headers.location), /Las plazas van en número/);
    assert.deepEqual((await pool.query(`SELECT price_cents, seats FROM access_levels WHERE level_id IN ('n', 'p') ORDER BY level_id`)).rows, [{ price_cents: null, seats: null }, { price_cents: 399, seats: 100 }]);
    const ok = await save({ level: [...ids, '*'], price: ['', '4.50 €', '9,99', '49,99', '5', '1'], seats: ['2', '10', '', '', '', '7'] });
    assert.match(decodeURIComponent(ok.headers.location), /Guardado/);
    assert.deepEqual((await pool.query('SELECT level_id, price_cents, seats FROM access_levels WHERE active ORDER BY sort_order')).rows.map((r) => [r.level_id, r.price_cents, r.seats]),
      [['*', null, null], ['a', null, 2], ['p', 450, 10], ['s', 999, null], ['y', 4999, null], ['n', 500, null]]);
    assert.deepEqual((await pool.query(`SELECT detail FROM audit_log WHERE action = 'level_prices'`)).rows, [{ detail: { changed: 3 } }]);
    assert.match(decodeURIComponent((await save({ level: 'p', price: '4,5', seats: '10' })).headers.location), /No has cambiado nada/);
    assert.equal((await call('POST', 'members/prices', { cookie, body: { level: 'p', price: '1' } })).status, 403, 'sin la marca del formulario no se guarda');
    // Oferta casi llena (8 libres de 10) y oferta completa (los dos que pasaron por APOYO, aunque ya no estén): aviso en Inicio.
    home2 = await view('');
    assert.ok(home2.includes('Quedan 8 plazas de <a href="/admin/members#niveles">«SOPORTE POR DISCORD PROMO»</a>: van 2 de 10.'));
    if (process.env.DUMP_HOME) fs.writeFileSync(process.env.DUMP_HOME, home2);
    assert.ok(home2.includes('ya no tiene plazas: 2 de 2.') && home2.includes('<div class="big">2 de 2</div>'));
    assert.ok((await view()).includes('<span class="bad" style="white-space:nowrap">2 de 2</span>'));
    await save({ level: ['a', 'p'], price: ['', '4,50'], seats: ['', '100'] });

    // Con la lista al día no hay aviso, ni en Miembros ni en Inicio.
    await pool.query(`UPDATE access_oauth SET last_import_at = now() - interval '2 days'`);
    assert.ok(!(await view()).includes('lista de miembros es de hace') && !(await view('')).includes('La lista de miembros</a> es de hace'));
    await pool.query('UPDATE access_oauth SET last_import_at = NULL');
    assert.ok((await view('')).includes('Sube la lista de miembros') && (await view()).includes('Aún no has subido la lista de miembros'));
    if (process.env.DUMP_HTML) { await pool.query(`UPDATE access_oauth SET last_import_at = now() - interval '9 days'`); fs.writeFileSync(process.env.DUMP_HTML, await view()); }
  });
}
