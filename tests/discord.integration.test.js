// «Entrar con Discord» de principio a fin contra un Postgres de PRUEBA (nunca producción) y un Discord simulado: borra el esquema public.
// Uso: TEST_DATABASE_URL=postgres://... npm run test:integration
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';

const URL_DB = process.env.TEST_DATABASE_URL;
if (!URL_DB) { test('integración Discord (omitida: falta TEST_DATABASE_URL)', { skip: true }, () => {}); } else {
  Object.assign(process.env, { DATABASE_URL: URL_DB, ADMIN_ENC_KEY: crypto.randomBytes(32).toString('base64'), GOOGLE_CLIENT_ID: 'x', GOOGLE_CLIENT_SECRET: 'x' });
  const { getPool } = await import('../api/_lib/db.js');
  const { csrfFor, sha256 } = await import('../api/_lib/adminSecurity.js');
  const { recheckDiscord } = await import('../api/_lib/access/discord.js');
  const admin = (await import('../api/admin.js')).default;
  const pool = getPool();
  const TOKEN = `${'a'.repeat(26)}.abcdef.${'b'.repeat(38)}`;

  // Discord simulado
  const yt = (id, name, position) => ({ id, name, position, managed: true, tags: { integration_id: '9' } });
  const D = { guilds: [], members: {}, user: null, down: false, exchange: null };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opt = {}) => {
    const u = new URL(url); if (u.host !== 'discord.com') throw new Error('red no permitida: ' + u.host);
    const p = u.pathname.replace('/api/v10', ''), auth = opt.headers.Authorization;
    const r = (status, body) => new Response(JSON.stringify(body), { status });
    if (D.down) return r(503, { message: 'caído' });
    if (p === '/oauth2/token') { D.exchange = Object.fromEntries(opt.body); return r(200, { access_token: 'persona' }); }
    if (p === '/users/@me') return auth === 'Bearer persona' ? r(200, D.user) : r(401, {});
    if (auth !== `Bot ${TOKEN}`) return r(401, { message: '401: Unauthorized' });
    if (p === '/applications/@me') return r(200, { id: '1234567' });
    if (p === '/users/@me/guilds') return r(200, D.guilds);
    if (p === '/guilds/77/roles') return r(200, [yt('10', 'YouTube Member', 1), yt('11', 'YouTube Member: Primera Capa', 2), yt('12', 'YouTube Member: Taller Pro', 3)]);
    const m = p.match(/^\/guilds\/77\/members\/(\d+)$/);
    if (m) return D.members[m[1]] ? r(200, { roles: D.members[m[1]] }) : r(404, { code: 10007, message: 'Unknown Member' });
    return r(404, { message: 'ruta desconocida' });
  };

  const call = async (method, p, { body, cookie, query = {} } = {}) => {
    const out = { status: 200, headers: {}, body: null };
    const res = { setHeader(k, v) { out.headers[k.toLowerCase()] = v; return res; }, getHeader(k) { return out.headers[k.toLowerCase()]; }, status(s) { out.status = s; return res; }, send(b) { out.body = b; return res; }, json(b) { out.body = b; return res; }, end() { return res; } };
    await admin({ method, query: { p, ...query }, body, headers: { host: 'www.capacero3d.com', origin: 'https://www.capacero3d.com', cookie, 'x-real-ip': '1.1.1.1' } }, res);
    return out;
  };
  const cookies = (r) => [].concat(r.headers['set-cookie'] || []);
  const enter = async (user, next = '/tp') => {
    D.user = user;
    const a = await call('GET', 'auth/discord', { query: { next } });
    assert.equal(a.status, 302);
    const oauth = cookies(a)[0].split(';')[0], state = new URL(a.headers.location).searchParams.get('state');
    const b = await call('GET', 'auth/discord-callback', { cookie: oauth, query: { code: 'c', state } });
    const s = cookies(b).find(c => c.startsWith('__Host-cc_site='));
    return { ...b, oauth, state, site: s && s.split(';')[0] };
  };
  const me = async (cookie) => (await call('GET', 'auth/me', { cookie })).body;
  const allowed = (m) => m.tools.filter(t => t.allowed).map(t => t.slug);

  test('Entrar con Discord', async (t) => {
    t.after(() => { globalThis.fetch = realFetch; return pool.end(); });
    await pool.query(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;
      CREATE TABLE settings (key text PRIMARY KEY, value jsonb, updated_at timestamptz);
      CREATE TABLE admin_users (id bigserial PRIMARY KEY, email text UNIQUE);
      CREATE TABLE admin_sessions (id bigserial PRIMARY KEY, admin_id bigint, token_hash text, expires_at timestamptz, revoked_at timestamptz);
      CREATE TABLE audit_log (id bigserial PRIMARY KEY, admin_id bigint, action text, detail jsonb, ip text, ts timestamptz DEFAULT now());
      CREATE TABLE call_links (id bigserial PRIMARY KEY);`);
    for (const f of ['011_member_access', '012_tool_access_mode', '013_members_csv_import', '047_entrar_con_discord', '047_entrar_con_discord']) {
      await pool.query(fs.readFileSync(new URL(`../db/migrations/${f}.sql`, import.meta.url), 'utf8'));
    }
    await pool.query(`INSERT INTO access_levels (level_id, name, sort_order) VALUES ('L1','Primera Capa',0),('L3','Taller Pro',1);
      UPDATE access_tools SET access = 'members' WHERE slug IN ('teleprompter','editor');
      INSERT INTO access_level_tools VALUES ('*','teleprompter'),('L3','editor');
      INSERT INTO admin_users (email) VALUES ('admin@x.es');`);
    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query(`INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES (1, $1, now() + interval '1 hour')`, [sha256(token)]);
    const cookie = `__Host-cc_admin=${token}`;
    const post = async (p, body = {}) => decodeURIComponent((await call('POST', p, { cookie, body: { csrf: csrfFor(token), ...body } })).headers.location);
    const view = async () => (await call('GET', 'members', { cookie })).body;

    // Sin conectar: ni botón ni entrada
    assert.equal((await me()).discord, false);
    assert.equal((await call('GET', 'auth/discord')).status, 503);
    assert.match(await view(), /Pega el token del bot/);

    // Conexión desde el panel: token malo, sin invitar, y conectado
    assert.match(await post('members/discord', { token: 'hola' }), /no parece el token/);
    assert.match(await post('members/discord', { token: 'c' + TOKEN.slice(1) }), /no acepta el token/);
    assert.match(await post('members/discord', { token: TOKEN }), /añade el bot/);
    assert.match(await view(), /client_id=1234567&amp;scope=bot&amp;permissions=0/);
    assert.equal((await me()).discord, false);
    D.guilds = [{ id: '77', name: 'Taller' }, { id: '78', name: 'Ajeno' }];
    assert.match(await post('members/discord-refresh'), /está en 2 servidores/);
    D.guilds.pop();
    assert.match(await post('members/discord-refresh'), /Conectado con Taller: 3 roles/);
    const html = await view();
    assert.match(html, /<option value="L3" selected>/); assert.ok(!html.includes(TOKEN));
    assert.ok(!(await pool.query('SELECT bot_token_enc e FROM access_discord')).rows[0].e.includes(TOKEN));
    if (process.env.DUMP_HTML) fs.writeFileSync(process.env.DUMP_HTML, html);
    assert.equal((await me()).discord, true);

    // Quien no es miembro no entra ni se guarda
    const no = await enter({ id: '500001', username: 'ajeno' });
    assert.equal(no.status, 403); assert.equal(no.site, undefined); assert.match(no.body, /no está en el servidor/);
    D.members['500002'] = ['99'];
    assert.match((await enter({ id: '500002', username: 'x<b>' })).body, /x&lt;b&gt;\) está en el servidor, pero no tiene el rol/);
    assert.equal((await pool.query('SELECT count(*)::int n FROM site_users')).rows[0].n, 0);

    // Miembros: cada uno con lo de su nivel
    D.members['500003'] = ['10', '11']; D.members['500004'] = ['10', '12'];
    const ana = await enter({ id: '500003', username: 'ana', global_name: 'Ana' });
    assert.equal(ana.status, 200); assert.match(ana.body, /url=\/tp/);
    assert.ok(D.exchange.code_verifier && !('client_secret' in D.exchange));
    const pro = await enter({ id: '500004', username: 'pro' });
    let m = await me(ana.site);
    assert.deepEqual([m.user.name, m.user.level, m.user.provider, m.via, m.isOwner], ['Ana', 'Primera Capa', 'discord', 'miembro', false]);
    assert.deepEqual(allowed(m), ['teleprompter']);
    assert.deepEqual(allowed(await me(pro.site)), ['teleprompter', 'editor']);
    assert.match(await view(), /Discord<div class="mut">Ana/);

    // El state es de un solo flujo: ni ajeno ni reutilizado en la entrada de Google
    assert.equal((await call('GET', 'auth/discord-callback', { cookie: ana.oauth, query: { code: 'c', state: 'otro' } })).status, 400);
    assert.equal((await call('GET', 'auth/callback', { cookie: ana.oauth, query: { code: 'c', state: ana.state } })).status, 400);

    // Repaso: si Discord falla nadie pierde nada; si pierde el rol, se cierra la sesión; si cambia de nivel, cambia lo que ve
    await pool.query(`UPDATE discord_members SET checked_at = now() - interval '2 days'`);
    D.down = true;
    await assert.rejects(recheckDiscord(pool));
    assert.equal((await me(ana.site)).loggedIn, true);
    D.down = false; D.members['500003'] = ['10', '12']; delete D.members['500004'];
    const r = await recheckDiscord(pool);
    assert.equal(r.checked, 2); assert.equal(r.gone, 1);
    assert.deepEqual(allowed(await me(ana.site)), ['teleprompter', 'editor']);
    assert.equal((await me(pro.site)).loggedIn, false);
    assert.deepEqual(await recheckDiscord(pool), { checked: 0 });

    // Nivel puesto a mano y desconexión
    assert.match(await post('members/discord-roles', { r_10: '', r_11: 'L1', r_12: 'L1' }), /guardados/);
    await recheckDiscord(pool);
    assert.deepEqual(allowed(await me(ana.site)), ['teleprompter']);
    assert.match(await post('members/discord-off'), /desconectado/);
    assert.equal((await me(ana.site)).loggedIn, false);
  });
}
