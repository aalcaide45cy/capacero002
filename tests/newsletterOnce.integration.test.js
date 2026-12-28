// Emails con versiones (la invitación al canal), contra un Postgres de PRUEBA (nunca producción): borra el esquema public de esa base.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';

const URL_DB = process.env.TEST_DATABASE_URL;
if (!URL_DB) { test('integración versiones (omitida: falta TEST_DATABASE_URL)', { skip: true }, () => {}); } else {
  process.env.DATABASE_URL = URL_DB;
  process.env.ADMIN_ENC_KEY = crypto.randomBytes(32).toString('base64');
  delete process.env.YOUTUBE_API_KEY;
  const { getPool } = await import('../api/_lib/db.js');
  const { setMailTransport } = await import('../api/_lib/mail.js');
  const { csrfFor, sha256 } = await import('../api/_lib/adminSecurity.js');
  const { PACE, processCampaigns } = await import('../api/_lib/newsletter/campaigns.js');
  const { madrid } = await import('../api/_lib/newsletter/auto.js');
  const { channelSubscribers, fillSubscribers, roundDown, runOnce, share } = await import('../api/_lib/newsletter/once.js');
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

  test('invitación al canal: cuatro versiones, solas a los nuevos y a mano a quien se quiera', async (t) => {
    t.after(() => pool.end());
    PACE.gapMs = 0; PACE.hourly = PACE.guideHourly = 400;
    await pool.query(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;
      CREATE TABLE settings (key text PRIMARY KEY, value jsonb, updated_at timestamptz);
      CREATE TABLE admin_users (id bigserial PRIMARY KEY, email text UNIQUE, password_hash text, totp_secret_enc text, last_login_at timestamptz);
      CREATE TABLE admin_sessions (id bigserial PRIMARY KEY, admin_id bigint, token_hash text, ip text, user_agent text, expires_at timestamptz, revoked_at timestamptz);
      CREATE TABLE sync_runs (id bigserial PRIMARY KEY, source text, status text, started_at timestamptz DEFAULT now(), finished_at timestamptz, new_videos int, updated_videos int, error text);
      CREATE TABLE audit_log (id bigserial PRIMARY KEY, admin_id bigint, action text, detail jsonb, ip text, ts timestamptz DEFAULT now());`);
    const wanted = /^(001|003|006|010|014|015|016|017|018|019|020|021|022|023|024|025|026|027|028|029|030|031|032|033|034|035|036|047|048|049|050|052|053|055|056|057|063|064|065|066)_/;
    for (const f of fs.readdirSync(new URL('../db/migrations/', import.meta.url)).filter(f => wanted.test(f)).sort()) await pool.query(fs.readFileSync(new URL(`../db/migrations/${f}`, import.meta.url), 'utf8'));
    let outbox = [], reject = null;
    setMailTransport(async (m) => { if (m.to === reject) throw Object.assign(new Error('550 rejected as spam'), { responseCode: 550 }); outbox.push(m); });
    const one = async (sql, p) => (await pool.query(sql, p)).rows[0];
    const sent = () => { const to = outbox.map(m => m.to).sort(); outbox = []; return to; };

    // La cifra: siempre por debajo de la real, una consulta por hora y, si YouTube falla, la última conocida
    assert.deepEqual([3530, 3500, 3501, 12345, 101, 100, 7].map(roundDown), [3500, 3400, 3500, 12300, 100, null, null]);
    assert.equal(fillSubscribers('Ya somos más de {suscriptores}. Ven.', 3530), 'Ya somos más de 3.500. Ven.');
    assert.equal(fillSubscribers('Hola:\n\nYa somos más de {suscriptores}. Ven gratis.', null), 'Hola:\n\nVen gratis.');
    await pool.query(`DELETE FROM settings WHERE key = 'yt_subscribers'`);
    let asked = 0; const yt = (n) => async () => { asked++; if (!n) throw new Error('caído'); return n; };
    assert.equal(await channelSubscribers(pool, yt(0)), null); assert.equal(await channelSubscribers(pool, yt(3530)), 3530); assert.equal(await channelSubscribers(pool, yt(9999)), 3530); assert.equal(asked, 2);
    await pool.query(`UPDATE settings SET updated_at = now() - interval '2 hours' WHERE key = 'yt_subscribers'`); assert.equal(await channelSubscribers(pool, yt(0)), 3530);

    const token = crypto.randomBytes(32).toString('base64url');
    const u = await one(`INSERT INTO admin_users (email, password_hash, totp_secret_enc) VALUES ('admin@x.es','x','x') RETURNING id`);
    await pool.query(`INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES ($1,$2, now() + interval '1 hour')`, [u.id, sha256(token)]);
    const cookie = `__Host-cc_admin=${token}`;
    const post = async (p, body) => decodeURIComponent((await call('POST', p, { cookie, body: { csrf: csrfFor(token), ...body } })).headers.location);
    const page = async (query) => (await call('GET', 'emails/templates', { cookie, query })).body;
    const vs = (await pool.query(`SELECT * FROM email_templates WHERE family = 'canal' ORDER BY position`)).rows, [old, ...live] = vs, tpl = live[1], id = String(tpl.id);
    assert.ok(old.discarded && !old.approved); assert.equal(live.length, 4); assert.equal(new Set(vs.map(v => v.image)).size, 5, 'cada versión, con su imagen');
    for (const v of live) { assert.ok(v.approved && !v.discarded && v.auto_days === 5 && +v.auto_since === +old.auto_since, v.subject); assert.ok(fs.existsSync(new URL(`../public${v.image}`, import.meta.url))); assert.match(v.body, /^Hola, \{nombre\}:\n\n.*\{suscriptores\}.*\n\n\[\[Suscribirme al canal\]\]/s); }
    const add = async (email) => (await one(`INSERT INTO subscribers (email, first_name, status, consent_marketing, tracking_ok, consent_at) VALUES ($1, 'Luis', 'active', true, true, now()) RETURNING id`, [email])).id;
    const a = await add('a@x.es'), b = await add('b@x.es'), c = await add('c@x.es');
    await pool.query(`UPDATE subscribers SET receives = false WHERE id = $1`, [c]);

    // El reparto: por igual, contando lo ya asignado
    { const got = share([1, 2, 3, 4, 5, 6, 7, 8], ['a', 'b', 'c', 'd']); assert.deepEqual([...got.values()].map(x => x.length), [2, 2, 2, 2]); assert.deepEqual(share([1, 2], ['a', 'b'], new Map([['a', 5]])).get('b'), [1, 2]); }

    // A mano: a quien se quiera y las veces que se quiera, diciendo qué ha recibido ya cada persona
    assert.match(await page({}), /Automática<\/span><div class="mut">A una de cada 4 altas nuevas, a los 5 días<\/div><div class="mut">Sin enviar todavía/);
    let to = await page({ enviar: id }); assert.doesNotMatch(to, /name="ids"[^>]* checked|c@x\.es/); assert.match(to, /Marcar a quien no lo ha recibido \(2\)/); assert.equal(to.match(/data-row="[^"]*\|falta\|/g).length, 2);
    reject = 'b@x.es'; assert.match(await post('emails/send-to', { id, ids: [a, b, c] }), /Enviados 1, 1 fallidos/); reject = null;
    const mail = outbox[0]; assert.deepEqual(sent(), ['a@x.es']);
    assert.match(mail.text, /Hola, Luis:\n\nSoy Alfonso, el que te escribe estos emails\..*Ya somos más de 3\.500 y me encantaría verte por allí\./s); assert.doesNotMatch(mail.html + mail.text, /Hazte miembro|\/join|\{/); assert.match(mail.text, /Que tengas un buen día 😊👍\n\n--/);
    assert.equal(mail.html.match(/u=[^"]*sub_confirmation/g).length, 2, 'la imagen y el botón llevan a suscribirse');
    to = await page({ enviar: id }); assert.match(to, /Este ya lo recibió hoy</); assert.match(to, /Último email: hoy\. Ver qué le has enviado<\/summary><ul><li>Te quiero enseñar una cosa/); assert.match(to, /Marcar a quien no lo ha recibido \(1\)/);
    assert.match(await page({ enviar: String(live[3].id) }), /Recibió otra versión hoy: «Te quiero enseñar una cosa»/); assert.doesNotMatch(await page({ enviar: '1' }), /otra versión/);
    await post('emails/send-to', { id, ids: a }); assert.deepEqual(sent(), ['a@x.es'], 'a mano se puede repetir');
    assert.match(await page({ enviar: id }), /Este ya lo recibió hoy \(2 veces\)/);
    const people = (await call('GET', 'subscribers', { cookie })).body; assert.match(people, /Último email hoy: «Te quiero enseñar una cosa»/); assert.match(people, new RegExp(`persona=${a}#recibidos">Ver los 2 emails enviados`)); assert.match(people, /Sin emails todavía/);
    assert.equal((await call('GET', 'emails/stats', { cookie, query: { persona: String(a) } })).body.match(/hoy, [^·]* · <a href="\/admin\/emails\/preview\?envio=/g).length, 2);

    // Sola: 5 días después de apuntarse en la web, a la hora de los demás, con sus pausas, días y tope
    const { day } = madrid(), at = (h = 18) => new Date(`${day}T${h - 1}:40:00Z`);
    const joined = async (email, days, web = true) => { const s = await add(email); await pool.query(`UPDATE subscribers SET consent_at = now() - make_interval(days => $2), guide_at = CASE WHEN $3 THEN now() - make_interval(days => $2) END WHERE id = $1`, [s, days, web]); return s; };
    const go = async (now = at()) => { const r = await runOnce(pool, now); await processCampaigns(pool); return [r.invited, sent()]; };
    await joined('viejo@x.es', 40); await joined('cuatro@x.es', 4); await joined('importado@x.es', 6, false); const five = await joined('cinco@x.es', 5);
    await pool.query(`UPDATE email_templates SET auto_since = now() - interval '30 days' WHERE family = 'canal'`);
    assert.deepEqual(await go(), [0, []], 'con los automáticos apagados no sale');
    const base = { on: true, since: '2026-01-01T00:00:00Z' }; await saveConfig(pool, base);
    assert.deepEqual(await go(at(12)), [0, []], 'antes de la hora');
    await saveConfig(pool, { pauses: [{ from: day, to: day }] }); assert.deepEqual(await go(), [0, []], 'en pausa');
    await saveConfig(pool, { pauses: [], days: [weekday(day) % 7 + 1] }); assert.deepEqual(await go(), [0, []], 'día no marcado'); await saveConfig(pool, { days: [1, 2, 3, 4, 5, 6, 7] });
    await pool.query(`INSERT INTO email_plan (day) VALUES ($1)`, [day]); assert.deepEqual(await go(), [0, []], 'día sin envíos'); await pool.query('DELETE FROM email_plan');
    for (const v of live) await post('emails/template-approve', { id: v.id, on: '' }); assert.deepEqual(await go(), [0, []], 'apagadas'); assert.match(await page({}), /Solo a mano<\/span><div class="mut">No sale sola/); for (const v of live) assert.match(await post('emails/template-approve', { id: v.id, on: '1' }), /Saldrá sola/);
    // Otro email hoy, o el tope de la semana lleno: espera
    const other = await one(`INSERT INTO email_campaigns (subject, body, status, started_at) VALUES ('Otro', 'x', 'sent', now()) RETURNING id`);
    await pool.query(`INSERT INTO email_deliveries (campaign_id, subscriber_id, status, attempted_at) VALUES ($1, $2, 'sent', now())`, [other.id, five]); assert.deepEqual(await go(), [0, []], 'ya recibe uno hoy');
    await pool.query(`UPDATE email_deliveries SET attempted_at = $2::date - 1 + time '12:00' WHERE campaign_id = $1`, [other.id, day]); await saveConfig(pool, { max: 1 }); assert.deepEqual(await go(), [0, []], 'tope semanal'); await saveConfig(pool, { max: 3 });
    assert.deepEqual(await go(), [1, ['cinco@x.es']]); assert.deepEqual(await go(), [0, []], 'una sola vez');
    assert.deepEqual(await go(new Date(at().getTime() + 86400000)), [1, ['cuatro@x.es']], 'al día siguiente le toca al de cuatro días');
    // Volver a apuntarse no la repite, y a quien ya recibió una a mano tampoco le llega otra sola
    await pool.query(`UPDATE subscribers SET consent_at = now() - interval '6 days' WHERE id = $1`, [five]); assert.deepEqual(await go(), [0, []]);
    const six = await joined('seis@x.es', 6); await post('emails/send-to', { id, ids: six }); sent(); await pool.query(`UPDATE email_deliveries SET attempted_at = now() - interval '2 days' WHERE subscriber_id = $1`, [six]); assert.deepEqual(await go(), [0, []]);
    // Diez altas más, con dos tareas a la vez: nadie recibe dos. Con las siguientes, las cuatro versiones se igualan
    for (let i = 0; i < 10; i++) await joined(`n${i}@x.es`, 5);
    await Promise.all([runOnce(pool, at()), runOnce(pool, at())]); await processCampaigns(pool); await processCampaigns(pool); assert.deepEqual(sent(), Array.from({ length: 10 }, (_, i) => `n${i}@x.es`));
    for (let i = 0; i < 12; i++) await joined(`o${i}@x.es`, 5); await go();
    const split = (await pool.query(`SELECT count(*)::int n FROM email_once GROUP BY template_id`)).rows.map(r => r.n); assert.deepEqual(split, [6, 6, 6, 6]);

    // Comparación: cuenta aperturas y pulsaciones, y no señala ganadora con pocos datos
    const { rows: [d] } = await pool.query(`SELECT d.id FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE c.template_id = $1 AND d.status = 'sent' AND c.kind = 'manual' LIMIT 1`, [id]);
    await pool.query(`INSERT INTO email_events (delivery_id, type, url) VALUES ($1, 'click', 'https://www.youtube.com/@CapaCero0?sub_confirmation=1')`, [d.id]);
    const cmp = (await call('GET', 'emails/stats', { cookie })).body.match(/<div class="card scroll" id="canal">.*?<\/table>/s)[0];
    assert.match(cmp, /Todavía es pronto para elegir una/); for (const v of live) assert.ok(cmp.includes(v.subject)); assert.ok(!cmp.includes(old.subject), 'la retirada, si no se envió, no estorba');
    assert.match(cmp, /Te quiero enseñar una cosa<\/a><\/td><td>\d+<div class="mut">Automáticos: \d · A mano: 3<\/div><\/td><td>1 <span class="mut">\d+ %<\/span><\/td><td>1 </); assert.match(await page({}), /Abierta 1 · Suscribirme 1/);

    // Las demás pantallas las conocen
    for (const [p, q, re] of [['emails', {}, /automático a los nuevos · Personas elegidas/], ['emails/stats', {}, /Automático a los nuevos/], ['emails/calendar', {}, /Calendario/]]) { const r = await call('GET', p, { cookie, query: q }); assert.equal(r.status, 200); assert.match(r.body, re); assert.doesNotMatch(r.body, />undefined|undefined</); }
    if (process.env.ONCE_HTML) fs.writeFileSync(process.env.ONCE_HTML, mail.html);
  });
}
