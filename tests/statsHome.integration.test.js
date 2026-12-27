// Portada de estadísticas contra un Postgres de PRUEBA (nunca producción): borra el esquema public de esa base.
// Uso: TEST_DATABASE_URL=postgres://... npm run test:integration
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';

const URL_DB = process.env.TEST_DATABASE_URL;
if (!URL_DB) { test('integración portada de estadísticas (omitida: falta TEST_DATABASE_URL)', { skip: true }, () => {}); } else {
  Object.assign(process.env, { DATABASE_URL: URL_DB, ADMIN_ENC_KEY: crypto.randomBytes(32).toString('base64') });
  const { getPool } = await import('../api/_lib/db.js');
  const { sha256 } = await import('../api/_lib/adminSecurity.js');
  const { statsData, readPeriod } = await import('../api/_lib/panel/statsHome.js');
  const admin = (await import('../api/admin.js')).default;
  const pool = getPool();

  test('estadísticas: una portada con la cifra de cada apartado y un solo periodo', async (t) => {
    t.after(() => pool.end());
    await pool.query(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;
      CREATE TABLE admin_users (id bigserial PRIMARY KEY, email text UNIQUE);
      CREATE TABLE admin_sessions (id bigserial PRIMARY KEY, admin_id bigint, token_hash text, expires_at timestamptz, revoked_at timestamptz);
      CREATE TABLE videos (youtube_id text PRIMARY KEY, slug text, title text, views bigint DEFAULT 0, likes bigint DEFAULT 0, comments bigint DEFAULT 0, hidden boolean DEFAULT false, yt_public boolean DEFAULT true);
      CREATE TABLE visits (ts timestamptz DEFAULT now(), visitor_id text);`);
    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query(`INSERT INTO admin_users (email) VALUES ('admin@x.es')`);
    await pool.query(`INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES (1, $1, now() + interval '1 hour')`, [sha256(token)]);
    const view = async (query = {}, cookie = `__Host-cc_admin=${token}`) => {
      const out = { status: 200, body: null };
      const res = { setHeader() { return res; }, status(s) { out.status = s; return res; }, send(b) { out.body = b; return res; }, json(b) { out.body = b; return res; }, end() { return res; } };
      await admin({ method: 'GET', query: { p: 'stats', ...query }, headers: { host: 'www.capacero3d.com', cookie } }, res);
      return out;
    };
    assert.deepEqual([readPeriod(undefined), readPeriod('0'), readPeriod('30'), readPeriod('8'), readPeriod('x')], [7, 0, 30, 7, 7]);
    assert.equal((await view({}, '')).status, 303, 'sin sesión no se ve');

    // Solo con vídeos y visitas, la portada sale entera: los apartados sin tabla dicen que no hay datos.
    const ago = (d) => `now() - interval '${d} days'`;
    await pool.query(`INSERT INTO videos (youtube_id, slug, title, views, likes, comments) VALUES ('aaaaaaaaaaa', 'uno', 'Uno <b>', 1200, 30, 4)`);
    await pool.query(`INSERT INTO visits (ts, visitor_id) VALUES (now(), 'a'), (now(), 'a'), (${ago(3)}, 'b'), (${ago(20)}, 'c'), (${ago(200)}, 'd')`);
    let html = (await view()).body;
    assert.ok(html.includes('<h1>Estadísticas</h1>') && html.includes('todas de los últimos 7 días') && html.includes('Uno &lt;b&gt;'));
    assert.equal(html.match(/Todavía no hay datos\./g).length, 6);
    assert.ok(html.includes('<b>3</b><span class="mut">Visitas</span>') && html.includes('<b>2</b><span class="mut">Visitantes distintos</span>'));
    assert.match(html, /<a href="\/admin\/stats" class="main" aria-current="true">7 días<\/a>/);
    assert.match(html, /<a href="\/estadisticas" data-view [^>]*data-title="Panel completo de la web">/);

    await pool.query(`CREATE TABLE push_subscriptions (status text);
      CREATE TABLE subscribers (id bigserial PRIMARY KEY, email text, status text NOT NULL DEFAULT 'active', consent_marketing boolean NOT NULL DEFAULT true, receives boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(), unsubscribed_at timestamptz);
      CREATE TABLE email_templates (id bigserial PRIMARY KEY, audience text);
      CREATE TABLE email_campaigns (id bigserial PRIMARY KEY, kind text, template_id bigint);
      CREATE TABLE email_deliveries (id bigserial PRIMARY KEY, campaign_id bigint, subscriber_id bigint, status text, attempted_at timestamptz);
      CREATE TABLE email_events (id bigserial PRIMARY KEY, delivery_id bigint, type text, url text, at timestamptz NOT NULL DEFAULT now());
      CREATE TABLE newsletter_requests (id bigserial PRIMARY KEY);
      CREATE TABLE web_steps (id bigserial PRIMARY KEY, trail text, at timestamptz NOT NULL DEFAULT now(), kind text, label text);
      CREATE TABLE join_clicks (day date, network text, clicks int);
      CREATE TABLE yt_members (channel_id text PRIMARY KEY, member_since timestamptz, status text NOT NULL DEFAULT 'active', first_seen_at timestamptz NOT NULL DEFAULT now());
      CREATE TABLE web_campaign_stats (campaign_id bigint, day date, step text, device text DEFAULT '', n int);`);
    await pool.query(fs.readFileSync(new URL('../db/migrations/048_guia_visitas.sql', import.meta.url), 'utf8'));
    const day = (d) => `(now() AT TIME ZONE 'Europe/Madrid')::date - ${d}`, id = (c) => c.repeat(32);
    await pool.query(`INSERT INTO push_subscriptions VALUES ('active'), ('gone');
      INSERT INTO subscribers (email, status, created_at, unsubscribed_at) VALUES ('a@x.es', 'active', now(), NULL), ('b@x.es', 'active', ${ago(10)}, NULL), ('c@x.es', 'unsubscribed', ${ago(50)}, ${ago(2)}), ('d@x.es', 'unsubscribed', ${ago(50)}, ${ago(40)});
      INSERT INTO email_campaigns (kind) VALUES ('normal');
      INSERT INTO email_deliveries (campaign_id, subscriber_id, status, attempted_at) VALUES (1, 1, 'sent', now()), (1, 2, 'sent', ${ago(2)}), (1, 3, 'failed', now()), (1, 4, 'sent', ${ago(30)});
      INSERT INTO email_events (delivery_id, type, url, at) VALUES (1, 'open', NULL, now()), (1, 'click', 'https://www.youtube.com/channel/UC/join', now()), (2, 'click', 'https://youtu.be/x', ${ago(1)}), (4, 'click', 'https://www.youtube.com/channel/UC/join', ${ago(29)});
      INSERT INTO guide_visits (id, at, sent_at, confirmed_at, downloaded_at) VALUES ('${id('a')}', now(), now(), now(), now()), ('${id('b')}', ${ago(1)}, now(), NULL, NULL), ('${id('c')}', ${ago(3)}, NULL, NULL, NULL), ('${id('d')}', ${ago(60)}, now(), now(), NULL);
      INSERT INTO web_steps (trail, at, kind, label) VALUES ('t1', now(), 'page', '/'), ('t1', now(), 'click', 'x'), ('t2', ${ago(5)}, 'page', '/'), ('t3', ${ago(100)}, 'page', '/');
      INSERT INTO join_clicks VALUES (${day(0)}, 'web', 3), (${day(6)}, 'ig', 2), (${day(7)}, 'ig', 9);
      INSERT INTO yt_members (channel_id, member_since, status, first_seen_at) VALUES ('m1', NULL, 'active', now()), ('m2', ${ago(90)}, 'active', now()), ('m3', ${ago(3)}, 'gone', now());
      INSERT INTO web_campaign_stats VALUES (1, ${day(0)}, 'view', 'm', 40), (1, ${day(0)}, 'view', 'pc', 10), (1, ${day(1)}, 'click', 'm', 6), (1, ${day(2)}, 'total', '', 2), (1, ${day(30)}, 'view', 'm', 99);`);

    const d = await statsData(pool, 7);
    assert.deepEqual(d.web, { visits: 3, people: 2 });
    assert.deepEqual(d.subs, { joined: 1, gone: 1, now: 2 });
    assert.deepEqual(d.mail, { sent: 2, guides: 0, opened: 2, clicks: 2 }, 'solo lo que salió bien; pulsar también es abrir');
    assert.deepEqual(d.guide, { visits: 3, sent: 2, confirmed: 1, downloaded: 1 });
    assert.deepEqual(d.trail, { people: 2, steps: 3 });
    assert.deepEqual(d.join, { clicks: 6 }, 'enlaces /unirme de 7 días más el botón de los emails');
    assert.deepEqual(d.members, { joined: 2, now: 2 });
    assert.deepEqual(d.camp, { views: 50, clicks: 6, signups: 2 });
    assert.deepEqual([d.yt.v, d.push.n].map(Number), [1200, 1]);
    const today = await statsData(pool, 1), all = await statsData(pool, 0);
    assert.deepEqual([today.web.visits, today.join.clicks, today.camp.views, today.guide.visits, today.subs.joined], [2, 4, 50, 1, 1], 'hoy');
    assert.deepEqual([all.web.visits, all.join.clicks, all.camp.views, all.guide.visits, all.subs.gone, all.mail.sent, all.members.joined], [5, 16, 149, 4, 2, 3, 3], 'desde el principio');

    html = (await view({ dias: '30' })).body;
    assert.ok(!html.includes('Todavía no hay datos.') && html.includes('todas de el último mes') === false && html.includes('todas del último mes'));
    assert.match(html, /<a href="\/admin\/stats\?dias=30" class="main" aria-current="true">1 mes<\/a>/);
    for (const href of ['/admin/camino', '/admin/messages#pulsaciones', '/admin/subscribers', '/admin/emails/stats', '/admin/emails/guide', '/admin/campaigns', '/admin/emails/web']) assert.ok(html.includes(`href="${href}"`), href);
    assert.ok(html.includes('<b>4</b><span class="mut">Visitas</span>') && html.includes('<b>149</b>') === false && html.includes('Descargan la guía'));
    if (process.env.DUMP_HTML) fs.writeFileSync(process.env.DUMP_HTML, html);
  });
}
