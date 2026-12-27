// Camino a miembro contra un Postgres de PRUEBA (nunca producción): borra el esquema public de esa base.
// Uso: TEST_DATABASE_URL=postgres://... npm run test:integration
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';

const URL_DB = process.env.TEST_DATABASE_URL;
if (!URL_DB) { test('integración camino a miembro (omitida: falta TEST_DATABASE_URL)', { skip: true }, () => {}); } else {
  Object.assign(process.env, { DATABASE_URL: URL_DB, ADMIN_ENC_KEY: crypto.randomBytes(32).toString('base64') });
  const { getPool } = await import('../api/_lib/db.js');
  const { sha256 } = await import('../api/_lib/adminSecurity.js');
  const { glance, pathData } = await import('../api/_lib/panel/memberPath.js');
  const admin = (await import('../api/admin.js')).default;
  const pool = getPool();
  const call = async (p, { cookie, query = {} } = {}) => {
    const out = { status: 200, body: null };
    const res = { setHeader() { return res; }, status(s) { out.status = s; return res; }, send(b) { out.body = b; return res; }, json(b) { out.body = b; return res; }, end() { return res; } };
    await admin({ method: 'GET', query: { p, ...query }, headers: { host: 'www.capacero3d.com', cookie } }, res);
    return out;
  };

  test('camino a miembro: cada paso, su comparación y de dónde vienen las pulsaciones', async (t) => {
    t.after(() => pool.end());
    await pool.query(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;
      CREATE TABLE admin_users (id bigserial PRIMARY KEY, email text UNIQUE);
      CREATE TABLE admin_sessions (id bigserial PRIMARY KEY, admin_id bigint, token_hash text, expires_at timestamptz, revoked_at timestamptz);
      CREATE TABLE visits (ts timestamptz DEFAULT now(), visitor_id text);
      CREATE TABLE subscribers (id bigserial PRIMARY KEY, email text, source text NOT NULL DEFAULT 'web', created_at timestamptz NOT NULL DEFAULT now(),
        status text NOT NULL DEFAULT 'active', consent_marketing boolean NOT NULL DEFAULT true, receives boolean NOT NULL DEFAULT true);
      CREATE TABLE web_trails (id text PRIMARY KEY, subscriber_id bigint); CREATE TABLE web_steps (id bigserial PRIMARY KEY, trail text, at timestamptz NOT NULL DEFAULT now(), kind text, label text);
      CREATE TABLE email_campaigns (id bigserial PRIMARY KEY, subject text, started_at timestamptz);
      CREATE TABLE email_deliveries (id bigserial PRIMARY KEY, campaign_id bigint, subscriber_id bigint);
      CREATE TABLE email_events (id bigserial PRIMARY KEY, delivery_id bigint, type text, url text, at timestamptz NOT NULL DEFAULT now());
      CREATE TABLE yt_members (channel_id text PRIMARY KEY, member_since timestamptz, status text NOT NULL DEFAULT 'active', first_seen_at timestamptz NOT NULL DEFAULT now(), gone_at timestamptz);
      CREATE TABLE access_oauth (id int PRIMARY KEY, last_import_at timestamptz, last_ok_at timestamptz, members_api text);`);
    await pool.query(fs.readFileSync(new URL('../db/migrations/030_mensajes_privados.sql', import.meta.url), 'utf8'));
    await pool.query(`CREATE TABLE videos (youtube_id text PRIMARY KEY, slug text, title text)`);
    await pool.query(fs.readFileSync(new URL('../db/migrations/060_miembro_por_video.sql', import.meta.url), 'utf8'));
    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query(`INSERT INTO admin_users (email) VALUES ('admin@x.es')`);
    await pool.query(`INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES (1, $1, now() + interval '1 hour')`, [sha256(token)]);
    const cookie = `__Host-cc_admin=${token}`;

    assert.equal((await call('camino')).status, 303, 'sin sesión no se ve');
    // Sin datos, la pantalla sale entera y a cero.
    let html = (await call('camino', { cookie })).body;
    assert.ok(html.includes('<h1>Camino a miembro</h1>') && html.includes('Nadie ha pulsado «Hazte miembro»') && html.includes('que aún no se ha subido'));
    assert.equal(html.match(/Igual que antes/g).length, 5);
    assert.ok(!html.includes('Sin red'));
    assert.ok(html.includes('Todavía nadie de tu lista ha pulsado «Hazte miembro»'));

    const ago = (d) => `now() - interval '${d} days'`;
    const join = 'https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join';
    await pool.query(`INSERT INTO visits (ts, visitor_id) VALUES (now(), 'a'), (${ago(2)}, 'b'), (${ago(3)}, 'a'), (${ago(10)}, 'c'), (${ago(40)}, 'd'), (${ago(70)}, 'e')`);
    await pool.query(`INSERT INTO subscribers (email, source, created_at) VALUES ('a@x.es', 'web: guia', ${ago(1)}), ('b@x.es', 'web: portada', ${ago(9)}),
      ('c@x.es', 'lista-espera-curso-2026', ${ago(1)}), ('d@x.es', 'manual', ${ago(1)})`);
    await pool.query(`INSERT INTO email_campaigns (subject, started_at) VALUES ('Se despega <la> primera capa', ${ago(5)}), ('Otro', ${ago(5)})`);
    await pool.query(`INSERT INTO email_deliveries (campaign_id, subscriber_id) VALUES (1, 1), (1, 2), (2, 1)`);
    await pool.query(`INSERT INTO email_events (delivery_id, type, url, at) VALUES (1, 'open', NULL, ${ago(1)}), (1, 'click', $1, ${ago(1)}), (1, 'click', $1, ${ago(2)}),
      (2, 'click', $1, ${ago(3)}), (3, 'click', 'https://youtu.be/x', ${ago(1)}), (2, 'open', NULL, ${ago(8)}), (3, 'click', $1, ${ago(8)})`, [join]);
    await pool.query(`INSERT INTO join_clicks (day, network, clicks) VALUES ((now() AT TIME ZONE 'Europe/Madrid')::date, 'web', 4), ((now() AT TIME ZONE 'Europe/Madrid')::date - 6, 'ig', 2),
      ((now() AT TIME ZONE 'Europe/Madrid')::date - 7, 'ig', 5), ((now() AT TIME ZONE 'Europe/Madrid')::date - 1, 'otro', 1), ((now() AT TIME ZONE 'Europe/Madrid')::date - 20, 'web', 9)`);
    await pool.query(`INSERT INTO yt_members (channel_id, member_since, status, first_seen_at, gone_at) VALUES ('m1', NULL, 'active', ${ago(1)}, NULL), ('m2', ${ago(9)}, 'active', now(), NULL), ('m3', ${ago(100)}, 'gone', ${ago(100)}, ${ago(2)})`);
    await pool.query(`INSERT INTO access_oauth (id, last_import_at, last_ok_at, members_api) VALUES (1, ${ago(1)}, now(), 'forbidden')`);

    // Interesados: a@ pulsó en dos emails, b@ en un email hace poco, d@ en un botón de la web; c@ también, pero se dio de baja
    await pool.query(`INSERT INTO web_trails (id, subscriber_id) VALUES ('t1', 4), ('t2', 3), ('t3', NULL)`);
    await pool.query(`INSERT INTO web_steps (trail, at, kind, label) VALUES ('t1', ${ago(20)}, 'click', 'Hacerme miembro: Bajo el vídeo (web)'), ('t1', now(), 'click', 'YouTube'), ('t2', now(), 'click', 'Hacerme miembro: Cabecera del vídeo'), ('t3', now(), 'click', 'Hacerme miembro: x')`);
    await pool.query(`UPDATE subscribers SET status = 'unsubscribed' WHERE id = 3`);
    // Por vídeo: dos pulsaciones de verdad por /unirme/web y otras ya guardadas; una fuera del periodo y una de un vídeo retirado de la web.
    await pool.query(`INSERT INTO videos (youtube_id, slug, title) VALUES ('aaaaaaaaaaa', 'primera-capa', 'La <primera> capa'), ('bbbbbbbbbbb', 'soportes', 'Soportes')`);
    const press = (query, ua = 'Mozilla/5.0 (Windows NT 10.0) Chrome/143') => admin({ method: 'GET', query: { p: 'unirme/web', ...query }, headers: { host: 'www.capacero3d.com', 'user-agent': ua } },
      { setHeader() { return this; }, status() { return this; }, end() { return this; } });
    await press({ v: 'aaaaaaaaaaa', l: 'bajo' }); await press({ v: 'aaaaaaaaaaa', l: 'cabecera' });
    await press({ v: 'aaaaaaaaaaa', l: 'bajo' }, 'Googlebot/2.1 (+http://www.google.com/bot.html)'); await press({ v: 'mal', l: 'bajo' }); await press({});
    await pool.query(`UPDATE join_clicks SET clicks = clicks - 4 WHERE network = 'web' AND day = (now() AT TIME ZONE 'Europe/Madrid')::date`);
    await pool.query(`INSERT INTO join_video_clicks (day, video, place, clicks) VALUES ((now() AT TIME ZONE 'Europe/Madrid')::date - 3, 'bbbbbbbbbbb', 'bajo', 5),
      ((now() AT TIME ZONE 'Europe/Madrid')::date - 20, 'bbbbbbbbbbb', 'bajo', 9), ((now() AT TIME ZONE 'Europe/Madrid')::date - 1, 'ccccccccccc', 'cabecera', 1)`);
    const d = await pathData(pool, 7);
    assert.deepEqual(d.visits, { cur: 3, prev: 1 });
    assert.deepEqual(d.signups, { cur: 1, prev: 1 }, 'los importados y los añadidos a mano no cuentan');
    assert.deepEqual(d.openers, { cur: 2, prev: 2 }, 'personas distintas, abran o pulsen');
    assert.deepEqual(d.origins.map((o) => [o.key, o.cur, o.prev]), [['web', 4, 0], ['email', 3, 1], ['ig', 2, 5], ['fb', 0, 0], ['tiktok', 0, 0], ['yt', 0, 0], ['otro', 1, 0]]);
    assert.deepEqual(d.clicks, { cur: 10, prev: 6 });
    assert.deepEqual(d.members, { cur: 1, prev: 1 }, 'sin fecha de YouTube vale el día en que apareció en la lista');
    assert.deepEqual(d.gone, { cur: 1, prev: 0 });
    assert.deepEqual(d.mails.map((m) => [m.id, m.people, m.clicks]), [['1', 2, 3]]);
    assert.deepEqual(d.keen, { n: 3, cur: 2 }, 'solo quien sigue recibiendo emails');
    assert.deepEqual(d.videos.map((v) => [v.video, v.bajo, v.cabecera, v.clicks]), [['bbbbbbbbbbb', 5, 0, 5], ['aaaaaaaaaaa', 1, 1, 2], ['ccccccccccc', 0, 1, 1]], 'ni robots ni vídeos mal escritos');
    assert.deepEqual(await glance(pool, 7), { visits: d.visits, signups: d.signups, clicks: d.clicks, members: d.members }, 'Inicio enseña los mismos pasos, sin el resto de la pantalla');
    assert.equal(d.weeks.length, 8);
    assert.equal(d.weeks.reduce((a, w) => a + w.visits, 0), 5, 'ocho semanas: la visita de hace 70 días queda fuera');

    html = (await call('camino', { cookie, query: { dias: '7' } })).body;
    assert.ok(html.includes('Se despega &lt;la&gt; primera capa') && html.includes('href="/admin/emails/stats?id=1"'));
    assert.match(html, /<a href="\/admin\/camino\?dias=7" class="main" aria-current="true">7 días<\/a>/);
    assert.ok(html.includes('▲ 4 más</span> · antes 6') && html.includes('Sin red') && html.includes('ha habido 1 baja.'));
    assert.match(html, /<a href="\/admin\/camino" class="on" aria-current="page">/, 'está en el menú');
    assert.ok(html.includes('<b>3 personas de tu lista han pulsado «Hazte miembro»</b>, 2 en estos 7 días') && html.includes('href="/admin/emails/templates?para=int"') && html.includes('href="/admin/subscribers?st=int"'));
    assert.ok(html.includes('<a class="t" href="/video/primera-capa" data-view') && html.includes('>La &lt;primera&gt; capa</a>') && html.includes('ya no está en la web (ccccccccccc)'));
    assert.equal((await pathData(pool, 30)).videos[0].clicks, 14);
    await pool.query('DROP TABLE join_video_clicks');
    assert.ok((await call('camino', { cookie })).body.includes('Nadie ha pulsado «Hacerme miembro» bajo un vídeo'), 'sin la tabla, la pantalla sale igual');
    // Con 30 días entra todo lo de este mes y lo anterior queda como «antes».
    const month = await pathData(pool, 30);
    assert.deepEqual(month.visits, { cur: 4, prev: 1 });
    assert.deepEqual(month.clicks, { cur: 25, prev: 0 });
    assert.deepEqual((await pathData(pool, 90)).visits, { cur: 6, prev: 0 });
    if (process.env.DUMP_HTML) fs.writeFileSync(process.env.DUMP_HTML, html);
  });
}
