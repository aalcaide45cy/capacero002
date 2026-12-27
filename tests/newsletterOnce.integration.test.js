// Plantillas de una sola vez (la invitación al canal), contra un Postgres de PRUEBA (nunca producción): borra el esquema public de esa base.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';

const URL_DB = process.env.TEST_DATABASE_URL;
if (!URL_DB) { test('integración una sola vez (omitida: falta TEST_DATABASE_URL)', { skip: true }, () => {}); } else {
  process.env.DATABASE_URL = URL_DB;
  process.env.ADMIN_ENC_KEY = crypto.randomBytes(32).toString('base64');
  delete process.env.YOUTUBE_API_KEY;
  const { getPool } = await import('../api/_lib/db.js');
  const { setMailTransport } = await import('../api/_lib/mail.js');
  const { csrfFor, sha256 } = await import('../api/_lib/adminSecurity.js');
  const { PACE, processCampaigns } = await import('../api/_lib/newsletter/campaigns.js');
  const { madrid } = await import('../api/_lib/newsletter/auto.js');
  const { channelSubscribers, fillSubscribers, roundDown, runOnce } = await import('../api/_lib/newsletter/once.js');
  const { saveConfig } = await import('../api/_lib/newsletter/config.js');
  const { weekday } = await import('../api/_lib/newsletter/schedule.js');
  const admin = (await import('../api/admin.js')).default;
  const pool = getPool(), ORIGIN = 'https://www.capacero3d.com';
  const call = async (method, p, { body, query = {}, cookie } = {}) => {
    const out = { status: 200, headers: {}, body: null };
    const res = { setHeader(k, v) { out.headers[k.toLowerCase()] = v; return res; }, status(s) { out.status = s; return res; }, send(b) { out.body = b; return res; }, json(b) { out.body = b; return res; }, end() { return res; } };
    await admin({ method, query: { p, ...query }, body, headers: { host: 'www.capacero3d.com', origin: ORIGIN, cookie, 'x-real-ip': '1.1.1.1' } }, res);
    return out;
  };

  test('invitación al canal: a mano, sola a los nuevos, y nunca dos veces', async (t) => {
    t.after(() => pool.end());
    PACE.gapMs = 0; PACE.hourly = PACE.guideHourly = 400;
    await pool.query(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;
      CREATE TABLE settings (key text PRIMARY KEY, value jsonb, updated_at timestamptz);
      CREATE TABLE admin_users (id bigserial PRIMARY KEY, email text UNIQUE, password_hash text, totp_secret_enc text, last_login_at timestamptz);
      CREATE TABLE admin_sessions (id bigserial PRIMARY KEY, admin_id bigint, token_hash text, ip text, user_agent text, expires_at timestamptz, revoked_at timestamptz);
      CREATE TABLE sync_runs (id bigserial PRIMARY KEY, source text, status text, started_at timestamptz DEFAULT now(), finished_at timestamptz, new_videos int, updated_videos int, error text);
      CREATE TABLE audit_log (id bigserial PRIMARY KEY, admin_id bigint, action text, detail jsonb, ip text, ts timestamptz DEFAULT now());`);
    const wanted = /^(001|003|006|010|014|015|016|017|018|019|020|021|022|023|024|025|026|027|028|029|030|031|032|033|034|035|036|047|048|049|050|052|053|055|056|057|063|064)_/;
    for (const f of fs.readdirSync(new URL('../db/migrations/', import.meta.url)).filter(f => wanted.test(f)).sort()) await pool.query(fs.readFileSync(new URL(`../db/migrations/${f}`, import.meta.url), 'utf8'));
    let outbox = [], reject = null;
    setMailTransport(async (m) => { if (m.to === reject) throw Object.assign(new Error('550 rejected as spam'), { responseCode: 550 }); outbox.push(m); });
    const one = async (sql, p) => (await pool.query(sql, p)).rows[0];
    const sent = () => { const to = outbox.map(m => m.to).sort(); outbox = []; return to; };

    // La cifra: siempre por debajo de la real, una consulta por hora y, si YouTube falla, la última conocida
    assert.deepEqual([3530, 3500, 3501, 12345, 101, 100, 7].map(roundDown), [3500, 3400, 3500, 12300, 100, null, null]);
    assert.equal(fillSubscribers('Ya somos más de {suscriptores}. Ven.', 3530), 'Ya somos más de 3.500. Ven.');
    assert.equal(fillSubscribers('Hola:\n\nYa somos más de {suscriptores}. Ven gratis.', null), 'Hola:\n\nVen gratis.');
    let asked = 0; const yt = (n) => async () => { asked++; if (!n) throw new Error('caído'); return n; };
    assert.equal(await channelSubscribers(pool, yt(0)), null); assert.equal(await channelSubscribers(pool, yt(3530)), 3530); assert.equal(await channelSubscribers(pool, yt(9999)), 3530); assert.equal(asked, 2);
    await pool.query(`UPDATE settings SET updated_at = now() - interval '2 hours' WHERE key = 'yt_subscribers'`); assert.equal(await channelSubscribers(pool, yt(0)), 3530);

    const token = crypto.randomBytes(32).toString('base64url');
    const u = await one(`INSERT INTO admin_users (email, password_hash, totp_secret_enc) VALUES ('admin@x.es','x','x') RETURNING id`);
    await pool.query(`INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES ($1,$2, now() + interval '1 hour')`, [u.id, sha256(token)]);
    const cookie = `__Host-cc_admin=${token}`;
    const post = async (p, body) => decodeURIComponent((await call('POST', p, { cookie, body: { csrf: csrfFor(token), ...body } })).headers.location);
    const page = async (query) => (await call('GET', 'emails/templates', { cookie, query })).body;
    const tpl = await one(`SELECT * FROM email_templates WHERE kind = 'unica'`), id = String(tpl.id);
    assert.ok(tpl.approved && tpl.auto_days === 5 && tpl.auto_since); assert.ok(fs.existsSync(new URL(`../public${tpl.image}`, import.meta.url)));
    const add = async (email) => (await one(`INSERT INTO subscribers (email, first_name, status, consent_marketing, tracking_ok, consent_at) VALUES ($1, 'Luis', 'active', true, true, now()) RETURNING id`, [email])).id;
    const a = await add('a@x.es'), b = await add('b@x.es'), c = await add('c@x.es');
    await pool.query(`UPDATE subscribers SET receives = false WHERE id = $1`, [c]);

    // A mano: salen marcados los que faltan; quien ya la tiene no se puede marcar ni colar
    assert.match(await page({}), /Automática<\/span><div class="mut">A los nuevos, a los 5 días\. Faltan por recibirla: 2/); assert.match(await page({}), />Enviar a quien no la tiene</);
    let to = await page({ enviar: id }); assert.equal(to.match(/name="ids"[^>]* checked/g).length, 2); assert.match(to, /las 2 personas que aún no la han recibido/); assert.doesNotMatch(to, /c@x\.es/);
    reject = 'b@x.es'; assert.match(await post('emails/send-to', { id, ids: [a, b, c] }), /Enviados 1, 1 fallidos/); reject = null;
    const mail = outbox[0]; assert.deepEqual(sent(), ['a@x.es']);
    assert.match(mail.text, /Hola, Luis:/); assert.match(mail.text, /nos podemos ver en YouTube\?.*Ya somos más de 3\.500 y me encantaría que tú también estuvieras\. Suscribirte es gratis\./s); assert.doesNotMatch(mail.html + mail.text, /Hazte miembro|\/join|\{/);
    assert.equal(mail.html.match(/u=[^"]*sub_confirmation/g).length, 2, 'la imagen y el botón llevan a suscribirse');
    to = await page({ enviar: id }); assert.equal(to.match(/name="ids"/g).length, 1); assert.match(to, new RegExp(`value="${b}"[^>]* checked`)); assert.match(to, /Este ya lo recibió/);
    assert.match(await post('emails/send-to', { id, ids: [a] }), /ya la tienen/); assert.deepEqual(sent(), []);
    await Promise.all([post('emails/send-to', { id, ids: [a, b] }), post('emails/send-to', { id, ids: [a, b] })]); await processCampaigns(pool);
    assert.deepEqual(sent(), ['b@x.es'], 'el rechazado sí se reintenta a mano, y un doble clic no lo repite');
    assert.match(await page({ enviar: id }), /Ya la ha recibido todo el mundo/); assert.match(await page({}), /Ya la tienen todos/);
    assert.equal((await one(`SELECT count(*)::int n FROM email_campaigns`)).n, 1, 'un solo envío');

    // Sola: 5 días después de apuntarse en la web, a la hora de los demás, con sus pausas, días y tope
    const { day } = madrid(), at = (h = 18) => new Date(`${day}T${h - 1}:40:00Z`);
    const joined = async (email, days, web = true) => { const s = await add(email); await pool.query(`UPDATE subscribers SET consent_at = now() - make_interval(days => $2), guide_at = CASE WHEN $3 THEN now() - make_interval(days => $2) END WHERE id = $1`, [s, days, web]); return s; };
    const go = async (now = at()) => { const r = await runOnce(pool, now); await processCampaigns(pool); return [r.invited, sent()]; };
    await joined('viejo@x.es', 40); await joined('cuatro@x.es', 4); await joined('importado@x.es', 6, false); const five = await joined('cinco@x.es', 5);
    await pool.query(`UPDATE email_templates SET auto_since = now() - interval '30 days' WHERE id = $1`, [id]);
    assert.deepEqual(await go(), [0, []], 'con los automáticos apagados no sale');
    const base = { on: true, since: '2026-01-01T00:00:00Z' }; await saveConfig(pool, base);
    assert.deepEqual(await go(at(12)), [0, []], 'antes de la hora');
    await saveConfig(pool, { pauses: [{ from: day, to: day }] }); assert.deepEqual(await go(), [0, []], 'en pausa');
    await saveConfig(pool, { pauses: [], days: [weekday(day) % 7 + 1] }); assert.deepEqual(await go(), [0, []], 'día no marcado'); await saveConfig(pool, { days: [1, 2, 3, 4, 5, 6, 7] });
    await pool.query(`INSERT INTO email_plan (day) VALUES ($1)`, [day]); assert.deepEqual(await go(), [0, []], 'día sin envíos'); await pool.query('DELETE FROM email_plan');
    await post('emails/template-approve', { id, on: '' }); assert.deepEqual(await go(), [0, []], 'apagada'); assert.match(await page({}), /Solo a mano/); assert.match(await post('emails/template-approve', { id, on: '1' }), /Saldrá sola/);
    // Otro email hoy, o el tope de la semana lleno: espera
    const other = await one(`INSERT INTO email_campaigns (subject, body, status, started_at) VALUES ('Otro', 'x', 'sent', now()) RETURNING id`);
    await pool.query(`INSERT INTO email_deliveries (campaign_id, subscriber_id, status, attempted_at) VALUES ($1, $2, 'sent', now())`, [other.id, five]); assert.deepEqual(await go(), [0, []], 'ya recibe uno hoy');
    await pool.query(`UPDATE email_deliveries SET attempted_at = $2::date - 1 + time '12:00' WHERE campaign_id = $1`, [other.id, day]); await saveConfig(pool, { max: 1 }); assert.deepEqual(await go(), [0, []], 'tope semanal'); await saveConfig(pool, { max: 3 });
    assert.deepEqual(await go(), [1, ['cinco@x.es']]); assert.deepEqual(await go(), [0, []], 'una sola vez');
    assert.deepEqual(await go(new Date(at().getTime() + 86400000)), [1, ['cuatro@x.es']], 'al día siguiente le toca al de cuatro días');
    // Volver a apuntarse no la repite, y lo cancelado no sale solo
    await pool.query(`UPDATE subscribers SET consent_at = now() - interval '6 days' WHERE id = $1`, [five]); assert.deepEqual(await go(), [0, []]);
    const six = await joined('seis@x.es', 6); await runOnce(pool, at()); await pool.query(`UPDATE email_deliveries SET status = 'skipped' WHERE subscriber_id = $1`, [six]); assert.deepEqual(await go(), [0, []]);
    assert.match(await page({ enviar: id }), new RegExp(`value="${six}"[^>]* checked`));

    // Las demás pantallas la conocen
    for (const [p, q, re] of [['emails', {}, /una sola vez · Personas elegidas/], ['emails/stats', {}, /De una sola vez/], ['emails/calendar', {}, /Calendario/]]) { const r = await call('GET', p, { cookie, query: q }); assert.equal(r.status, 200); assert.match(r.body, re); assert.doesNotMatch(r.body, />undefined|undefined</); }
    if (process.env.ONCE_HTML) fs.writeFileSync(process.env.ONCE_HTML, mail.html);
  });
}
