// La guía a cambio del email, de principio a fin, contra un Postgres de PRUEBA (nunca producción): borra el esquema public de esa base.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';

const URL_DB = process.env.TEST_DATABASE_URL;
if (!URL_DB) { test('integración guía (omitida: falta TEST_DATABASE_URL)', { skip: true }, () => {}); } else {
  process.env.DATABASE_URL = URL_DB;
  process.env.ADMIN_ENC_KEY = crypto.randomBytes(32).toString('base64');
  const { getPool } = await import('../api/_lib/db.js');
  const { setMailTransport } = await import('../api/_lib/mail.js');
  const { csrfFor, sha256 } = await import('../api/_lib/adminSecurity.js');
  const { PACE, processCampaigns, sendNext, setWaker } = await import('../api/_lib/newsletter/campaigns.js');
  const { runAuto } = await import('../api/_lib/newsletter/auto.js');
  const { runGuide } = await import('../api/_lib/newsletter/guide.js');
  const { saveConfig } = await import('../api/_lib/newsletter/config.js');
  const { GUIDE_FILE, GUIDE_URL, guideKeyOk, unsubToken } = await import('../api/_lib/newsletter/core.js');
  const { mailCounts } = await import('../api/_lib/newsletter/subscribersUi.js');
  const admin = (await import('../api/admin.js')).default;
  const pool = getPool(), ORIGIN = 'https://www.capacero3d.com';
  const call = async (method, p, { body, query = {}, cookie, ip = '1.1.1.1', headers = {} } = {}) => {
    const out = { status: 200, headers: {}, body: null };
    const res = { setHeader(k, v) { out.headers[k.toLowerCase()] = v; return res; }, status(s) { out.status = s; return res; }, send(b) { out.body = b; return res; }, json(b) { out.body = b; return res; }, end() { return res; } };
    await admin({ method, query: { p, ...query }, body, headers: { host: 'www.capacero3d.com', origin: ORIGIN, cookie, 'x-real-ip': ip, ...headers } }, res);
    return out;
  };

  test('ventana, confirmación, guía, invitación y regalo a los que ya estaban', async (t) => {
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
    let outbox = [], woken = 0;
    setMailTransport(async (m) => { outbox.push(m); }); setWaker(() => { woken++; });
    const one = async (sql, p) => (await pool.query(sql, p)).rows[0];
    const signUp = async (email, source = 'web: ventana', ip = email) => {
      outbox = []; assert.equal((await call('POST', 'newsletter/alta', { ip, body: { name: 'Eva', email, consent: true, tracking: true, elapsed: 5000, source } })).status, 200);
      const mail = outbox[0]; outbox = []; return { mail, ok: () => call('POST', 'newsletter/confirmar', { body: { t: /confirmar\?t=([\w-]+)/.exec(mail.text)[1] } }) };
    };
    const at = (day, h = 18) => new Date(`${day}T${String(h - 1).padStart(2, '0')}:40:00Z`); // hora de Madrid en invierno
    await pool.query(`INSERT INTO subscribers (email, first_name, status, consent_marketing, tracking_ok) VALUES ('antes@x.es', 'Luis', 'active', true, true)`);

    // Una campaña grande a medias no retrasa la guía
    const { rows: [big] } = await pool.query(`INSERT INTO email_campaigns (subject, body, audience, status, started_at) VALUES ('Grande', 'x', 'all', 'sending', now() - interval '1 hour') RETURNING id`);
    await pool.query(`INSERT INTO email_deliveries (campaign_id, subscriber_id) SELECT $1, id FROM subscribers`, [big.id]);

    // El email de confirmación habla de la guía solo a quien la pide en la ventana
    const eva = await signUp('eva@x.es');
    assert.match(eva.mail.subject, /te mando la guía/); assert.match(eva.mail.html, /Confirmar y recibir la guía/);
    assert.match((await signUp('enlace@x.es', 'web: guia')).mail.subject, /te mando la guía/);
    const linea = await signUp('linea@x.es', 'web: portada'); assert.doesNotMatch(linea.mail.subject, /guía/);
    assert.equal((await one(`SELECT count(*)::int n FROM email_campaigns WHERE kind = 'guia1'`)).n, 0, 'sin confirmar no sale nada');
    assert.match((await eva.ok()).body, /La guía va de camino/); assert.equal(woken, 1); assert.equal(outbox.length, 0, 'la página no espera al envío');
    await sendNext(pool);
    assert.equal(outbox[0].to, 'eva@x.es', 'la guía se adelanta'); assert.equal(outbox[0].subject, 'Aquí tienes tu guía, Eva'); assert.ok(outbox[0].text.includes(GUIDE_URL)); assert.match(outbox[0].text, /Hazte miembro/);
    assert.match(outbox[0].html, /<a href="[^"]*newsletter%2Fguia%3Fk%3D[^"]*"><img src="[^"]*guia-por-que-ha-fallado\.jpg"/); assert.ok(outbox[0].headers['List-Unsubscribe']);
    const guideMail = outbox[0];
    assert.match((await eva.ok()).body, /Ya habías/); await linea.ok(); await processCampaigns(pool);
    assert.deepEqual(outbox.map(m => m.to), ['eva@x.es', 'linea@x.es', 'antes@x.es'], 'una guía por persona');
    assert.equal((await one(`SELECT status FROM email_campaigns WHERE kind = 'guia1'`)).status, 'sent');

    // Quien la vuelve a pedir la recibe otra vez, en el mismo envío
    await (await signUp('eva@x.es')).ok(); await processCampaigns(pool); assert.deepEqual(outbox.map(m => m.to), ['eva@x.es']);
    assert.equal((await one(`SELECT count(*)::int n FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE c.kind = 'guia1'`)).n, 2);

    // Descarga: el clic se apunta a la persona y el total cuenta; desde una prueba, no
    const link = (html) => { const [, d, u] = /newsletter\/c\?d=([\w.-]+)&amp;u=([^"]*guia%3Fk%3D[^"]*)"/.exec(html); return { d, u: decodeURIComponent(u) }; };
    const total = async () => (await one(`SELECT coalesce(sum(n), 0)::int n FROM newsletter_stats WHERE place = 'guia'`)).n;
    const follow = async (q) => { const hop = await call('GET', 'newsletter/c', { query: q }), u = new URL(hop.headers.location); assert.equal(u.origin + u.pathname, GUIDE_URL); return call('GET', 'newsletter/guia', { query: Object.fromEntries(u.searchParams) }); };
    { const r = await follow(link(guideMail.html)); assert.equal(r.status, 302); { const pdf = new URL(r.headers.location, 'https://x.es'); assert.equal(pdf.pathname, GUIDE_FILE); assert.ok(guideKeyOk(pdf.searchParams.get('k'))); } assert.ok(fs.existsSync(new URL(`../public${GUIDE_FILE}`, import.meta.url))); assert.equal(await total(), 1); }

    // Sin la clave del email no hay PDF: al formulario, y sin contar
    for (const query of [{}, { k: 'x' }]) assert.equal((await call('GET', 'newsletter/guia', { query })).headers.location, '/guia');
    assert.equal(await total(), 1);
    // Un email que seguro está mal escrito no recibe nada
    { const r = await call('POST', 'newsletter/alta', { ip: 'mal', body: { name: 'Eva', email: 'eva@gmial.con', consent: true, elapsed: 5000 } }); assert.equal(r.status, 400); assert.match(JSON.stringify(r.body), /email/); }

    // Panel: textos, prueba, etiquetas y recuento
    const token = crypto.randomBytes(32).toString('base64url'), u = await one(`INSERT INTO admin_users (email, password_hash, totp_secret_enc) VALUES ('admin@x.es','x','x') RETURNING id`);
    await pool.query(`INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES ($1,$2, now() + interval '1 hour')`, [u.id, sha256(token)]);
    const cookie = `__Host-cc_admin=${token}`, post = (p, body) => call('POST', p, { cookie, body: { csrf: csrfFor(token), ...body } }), tpl = async (kind) => one('SELECT * FROM email_templates WHERE kind = $1 AND topic = \'Guía\'', [kind]);
    outbox = []; await post('emails/template-test', { id: (await tpl('guia1')).id }); await follow(link(outbox[0].html)); assert.equal(await total(), 1, 'una prueba no cuenta');
    { const { body } = await call('GET', 'emails/templates', { cookie, query: { topic: 'Guía' } }); assert.match(body, /al confirmar el alta/); assert.match(body, /a los dos días/); assert.match(body, /solo quien no la ha pedido/); }
    { const { body } = await call('GET', 'emails/stats', { cookie }); assert.match(body, /Les llegó la guía<\/td><td>2</); assert.match(body, /La descargaron<\/td><td>1 <span class="mut">50 %/); assert.match(body, /Descargas en total: <b>1</); }

    // Bienvenida: ese día y los dos siguientes no llega ningún automático; el tercero ya sí
    await saveConfig(pool, { on: true, since: '2027-01-01T00:00:00Z', every: 1, max: 7, pauses: [{ from: '2027-01-01', to: '2027-02-28' }] });
    await pool.query(`UPDATE email_campaigns SET started_at = '2026-06-01'; UPDATE subscribers SET guide_at = '2027-01-10T23:30:00Z' WHERE guide_at IS NOT NULL`); // en Madrid ya es día 11
    const invite = async (d, h) => { outbox = []; const r = await runGuide(pool, at(d, h)); await processCampaigns(pool); return [r.invited, outbox.map(m => m.to).sort()]; };
    assert.deepEqual(await invite('2027-01-12'), [0, []]); assert.deepEqual(await invite('2027-01-13', 12), [0, []], 'a su hora'); assert.deepEqual(await invite('2027-01-19'), [0, []], 'demasiado tarde');
    await pool.query(`UPDATE subscribers SET status = 'unsubscribed' WHERE email = 'linea@x.es'`);
    assert.deepEqual(await invite('2027-01-13'), [1, ['eva@x.es']], 'sale aunque el calendario esté en pausa'); assert.match(outbox[0].subject, /encontrado tu fallo/); assert.match(outbox[0].html, /Ver los niveles/); assert.doesNotMatch(outbox[0].html, />Hazte miembro</, 'la membresía se pide una sola vez');
    assert.deepEqual(await invite('2027-01-14'), [0, []], 'una sola vez');
    await (await signUp('eva@x.es', undefined, 'otra')).ok(); await processCampaigns(pool); assert.deepEqual(await invite('2027-01-14'), [0, []], 'volver a pedir la guía no repite la invitación');

    // El regalo solo llega a quien ya estaba, en su día fijado
    await saveConfig(pool, { pauses: [] });
    assert.equal((await one(`SELECT to_char(day, 'YYYY-MM-DD') d FROM email_plan`)).d, '2027-01-08');
    outbox = []; const r = await runAuto(pool, at('2027-01-08')); await processCampaigns(pool); assert.equal(r.total, 1); assert.equal(outbox[0].to, 'antes@x.es'); assert.equal(outbox[0].subject, 'Te regalo una guía, Luis');
    await pool.query(`UPDATE email_templates SET approved = kind = 'cola' AND position IN (2, 3), youtube_id = NULL`);
    const auto = async (d) => { outbox = []; await runAuto(pool, at(d)); await processCampaigns(pool); return outbox.map(m => m.to).sort(); };
    assert.deepEqual(await auto('2027-01-13'), ['antes@x.es'], 'nadie recibe dos emails el mismo día'); assert.deepEqual(await auto('2027-01-14'), ['antes@x.es', 'eva@x.es']);

    await pool.query(`UPDATE email_templates SET approved = true WHERE kind = 'guia1'`);
    // Enlace de YouTube: cada visita se cuenta una vez, sin IP, con su país, su vídeo y hasta dónde llega
    {
      const id = 'a'.repeat(32), UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148', from = { 'user-agent': UA, 'x-geo-country': 'MX', 'x-geo-region': encodeURIComponent('Yucatán'), 'x-geo-city': encodeURIComponent('Mérida'), 'accept-language': 'es-MX,es;q=0.9' };
      const visit = { id, video: 'abcdefghijk', ref: 'https://m.youtube.com/watch?v=x' }, hit = (body, headers = from) => call('POST', 'newsletter/visita', { body, headers });
      await pool.query(`INSERT INTO videos (youtube_id, slug, title) VALUES ('abcdefghijk', 'v', 'Mi vídeo <1>')`);
      assert.equal((await hit({ ...visit, step: 'view' })).status, 204); await hit({ ...visit, step: 'view' }); await hit({ ...visit, step: 'fill' });
      assert.equal((await hit({ id: 'x' })).status, 400);
      await hit({ id: 'b'.repeat(32) }, { 'user-agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)' });
      await hit({ id: 'c'.repeat(32), video: '<script>', net: 'ig', step: 'view' }, { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'x-geo-country': 'ES' });
      const seen = async () => one(`SELECT video, country, region, city, lang, device, os, origin, filled_at IS NOT NULL f, sent_at IS NOT NULL s, confirmed_at IS NOT NULL c, downloaded_at IS NOT NULL d, levels_at IS NOT NULL l FROM guide_visits WHERE id = $1`, [id]);
      assert.deepEqual(await seen(), { video: 'abcdefghijk', country: 'MX', region: 'Yucatán', city: 'Mérida', lang: 'es-mx', device: 'Móvil', os: 'iPhone o iPad', origin: 'YouTube', f: true, s: false, c: false, d: false, l: false });
      outbox = []; assert.equal((await call('POST', 'newsletter/alta', { ip: 'mx', headers: from, body: { name: 'Mex', email: 'mex@x.es', consent: true, tracking: true, elapsed: 5000, source: 'web: guia', visit } })).status, 200);
      assert.equal((await seen()).s, true);
      await call('POST', 'newsletter/confirmar', { body: { t: /confirmar\?t=([\w-]+)/.exec(outbox[0].text)[1] } }); assert.equal((await seen()).c, true);
      // El país queda en su ficha, venga del formulario que venga, y no pisa el que ya tenía
      const land = async (email) => (await one('SELECT country FROM subscribers WHERE email = $1', [email])).country;
      const joinFrom = async (email, headers) => { outbox = []; await call('POST', 'newsletter/alta', { ip: email, headers, body: { name: 'Pía', email, consent: true, elapsed: 5000, source: 'web: portada' } }); await call('POST', 'newsletter/confirmar', { body: { t: /confirmar\?t=([\w-]+)/.exec(outbox[0].text)[1] } }); return land(email); };
      assert.equal(await land('mex@x.es'), 'México');
      assert.equal(await joinFrom('pais@x.es', { 'cf-ipcountry': 'AR' }), 'Argentina'); assert.equal(await joinFrom('pais@x.es', { 'x-geo-country': 'FR' }), 'Argentina'); assert.equal(await joinFrom('sinpais@x.es', { 'x-geo-country': 'T1' }), null);
      // La migración recupera el de quien se apuntó antes, desde su visita
      await pool.query(`UPDATE subscribers SET country = NULL WHERE email = 'mex@x.es'`); await pool.query(fs.readFileSync(new URL('../db/migrations/057_pais_suscriptores.sql', import.meta.url), 'utf8'));
      assert.equal(await land('mex@x.es'), 'México'); assert.equal(await land('pais@x.es'), 'Argentina');
      { const list = async (query) => (await call('GET', 'subscribers', { cookie, query })).body, all = await list({ orden: 'pais' }), ar = await list({ pais: 'Argentina' }), none = await list({ pais: '-' });
        assert.match(all, /<th aria-sort="ascending" data-pick="pais">/); assert.match(all, /<option value="México">México \(1\)</); assert.match(all, /data-l="País">México</);
        assert.match(ar, /pais@x\.es<\/a>/); assert.doesNotMatch(ar, /mex@x\.es<\/a>/); assert.match(none, /sinpais@x\.es<\/a>/); assert.doesNotMatch(none, /[^n]pais@x\.es<\/a>/);
        if (process.env.PANEL_SUBS) fs.writeFileSync(process.env.PANEL_SUBS, all); }
      // Contadores por fechas: hoy empieza a las 0:00 de Madrid, y una apertura cuenta el día en que se abre, una vez por email
      { const { rows: old } = await pool.query(`SELECT id, attempted_at FROM email_deliveries`), ev = (await pool.query('SELECT id, at FROM email_events')).rows;
        await pool.query(`UPDATE email_deliveries SET attempted_at = now() - interval '2 years'`); await pool.query(`UPDATE email_events SET at = now() - interval '2 years'`);
        const g = await one(`SELECT d.id FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE d.status = 'sent' AND c.kind = 'guia1' LIMIT 1`), o = await one(`SELECT d.id FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE d.status = 'sent' AND c.kind = 'manual' LIMIT 1`);
        const midnight = `((now() AT TIME ZONE 'Europe/Madrid')::date)::timestamp AT TIME ZONE 'Europe/Madrid'`;
        await pool.query(`UPDATE email_deliveries SET attempted_at = ${midnight} WHERE id = $1`, [g.id]); await pool.query(`UPDATE email_deliveries SET attempted_at = ${midnight} - interval '1 second' WHERE id = $1`, [o.id]);
        const { rows: added } = await pool.query(`INSERT INTO email_events (delivery_id, type, at) VALUES ($1, 'open', now()), ($1, 'open', now()), ($1, 'click', now()), ($1, 'unsub', now()) RETURNING id`, [o.id]);
        assert.deepEqual(await mailCounts(pool, 1), { sent: 1, guides: 1, opened: 1 }); assert.deepEqual(await mailCounts(pool, 7), { sent: 2, guides: 1, opened: 1 }); assert.deepEqual(await mailCounts(pool, 365), { sent: 2, guides: 1, opened: 1 });
        const every = await mailCounts(pool, 0); assert.equal(every.sent, (await one(`SELECT count(*)::int n FROM email_deliveries WHERE status = 'sent'`)).n); assert.ok(every.sent > 2);
        const list = async (query) => (await call('GET', 'subscribers', { cookie, query })).body, today = await list({}), week = await list({ dias: '7', pais: 'Argentina' });
        assert.match(today, /class="main" aria-current="true">Hoy</); assert.match(today, /Emails enviados<\/div><div class="big">1<\/div><div class="mut">hoy</);
        assert.match(week, /class="main" aria-current="true">7 días</); assert.match(week, /Emails enviados<\/div><div class="big">2</); assert.match(week, /pais=Argentina&amp;dias=15"/, 'cambiar de fechas no quita el filtro de la lista'); assert.match(week, /name="dias" value="7"/); assert.match(await list({ dias: 'x' }), /aria-current="true">Hoy</); assert.match(await list({ dias: '0' }), /aria-current="true">Todo</);
        await pool.query('DELETE FROM email_events WHERE id = ANY($1::bigint[])', [added.map(r => r.id)]);
        for (const r of old) await pool.query('UPDATE email_deliveries SET attempted_at = $2 WHERE id = $1', [r.id, r.attempted_at]); for (const r of ev) await pool.query('UPDATE email_events SET at = $2 WHERE id = $1', [r.id, r.at]); }
      await pool.query(`DELETE FROM subscribers WHERE email LIKE '%pais@x.es'`);
      outbox = []; await processCampaigns(pool); await follow(link(outbox.find(m => m.to === 'mex@x.es').html)); assert.equal((await seen()).d, true);
      const html = outbox.find(m => m.to === 'mex@x.es').html, [, d, u] = /newsletter\/c\?d=([\w.-]+)&amp;u=([^"]*join)"/.exec(html);
      assert.equal((await seen()).l, false); await call('GET', 'newsletter/c', { query: { d, u: decodeURIComponent(u) } }); assert.equal((await seen()).l, true);
      assert.equal((await one('SELECT count(*)::int n FROM guide_visits')).n, 2, 'ni robots ni repetidas');
      await call('POST', 'newsletter/alta', { ip: 'mx2', body: { name: 'Duda', email: 'duda@x.es', consent: true, tracking: true, elapsed: 5000, source: 'web: guia' } });
      for (const dias of ['1', '30', '0']) {
        const { status, body } = await call('GET', 'emails/guide', { cookie, query: { dias } }); assert.equal(status, 200);
        for (const re of [/Latinoamérica<\/td><td>1</, /España<\/td><td>1</, /México<\/td><td>1</, /Mérida, Yucatán<\/td><td>1</, /español de México/, /Mi vídeo &lt;1&gt;/, /Sin vídeo indicado/, /Instagram<\/td><td>1</, /<td>Mensaje de Instagram<\/td>/, /Fue a «Hazte miembro»/, /Solo la abrió/, /iPhone o iPad/, /mex@x\.es<\/a>.*?<td>Enlace<\/td><td><a [^>]*>Mi vídeo &lt;1&gt;<\/a><\/td><td>[^<]*Mérida, México<\/td><td>Sí<\/td><td>1 de 1<\/td><td>2<\/td><td>Sí<\/td><td>Sí</, /data-row="\|enlace\|pendiente\|"><td>duda@x\.es/]) assert.match(body, re);
        if (process.env.PANEL_HTML) fs.writeFileSync(process.env.PANEL_HTML, body);
      }
      const csv = (await call('GET', 'emails/guide-export', { cookie })).body; assert.equal(csv.split('\n').length, 3); assert.match(csv, /;"Instagram";/); assert.match(csv, /"México";"Yucatán";"Mérida"/); assert.doesNotMatch(csv, /mex@x\.es/);
      assert.equal((await call('GET', 'emails/guide-export')).body?.includes?.('Mérida') || false, false, 'sin sesión no hay datos');
    }

    // Lo que hace en la web quien se apunta: solo con un alta de verdad, separado por visitas y hasta su baja
    {
      const track = (await import('../api/track.js')).default, T = 'd'.repeat(32);
      const send = async (body, origin = ORIGIN) => { let code; const res = { setHeader() { return res; }, status(s) { code = s; return res; }, end() { return res; } }; await track({ method: 'POST', headers: { origin }, body: JSON.stringify(body) }, res); return code; };
      const steps = async () => (await one('SELECT count(*)::int n FROM web_steps')).n;
      const page = { kind: 'page', label: 'Portada', path: '/', ago: 7200000 };
      assert.equal(await send({ trail: T, steps: [page] }), 204); assert.equal(await steps(), 0, 'sin alta no se guarda nada');
      const join = async (email, trail) => { outbox = []; await call('POST', 'newsletter/alta', { ip: email, headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0)' }, body: { name: 'Web', email, consent: true, tracking: true, elapsed: 5000, source: 'web: portada', trail } }); return /confirmar\?t=([\w-]+)/.exec(outbox[0].text)[1]; };
      const token = await join('web@x.es', T); await join('nada@x.es', 'e'.repeat(32));
      await send({ trail: T, steps: [page, { kind: 'raro', label: 'x' }, { kind: 'search', label: 'secreto', path: '/', ago: 3000 }, { kind: 'video', label: 'Mi <b>vídeo</b>', path: '/', ago: 2000 }, { kind: 'click', label: 'Hacerme miembro: Cabecera', path: '/', ago: 1000 }] });
      await pool.query(`UPDATE web_steps SET at = at - interval '1 hour' WHERE kind = 'page'`);
      assert.equal(await steps(), 4); assert.equal((await one(`SELECT label FROM web_steps WHERE kind = 'search'`)).label, '');
      assert.equal(await send({ trail: 'x', steps: [page] }), 400); assert.equal(await send({ trail: T, steps: [page] }, 'https://otra.com'), 403);
      const web = async (query = {}) => { const r = await call('GET', 'emails/web', { cookie, query }); assert.equal(r.status, 200); return r.body; };
      assert.match(await web(), /data-row="\|video\|miembro\|vuelve\|"><td>web@x\.es<div class="mut">Web · sin confirmar/); assert.match(await web(), /nada@x\.es.*?No aceptó las cookies/);
      await call('POST', 'newsletter/confirmar', { body: { t: token } });
      const { id } = await one(`SELECT id FROM subscribers WHERE email = 'web@x.es'`);
      const seen = await web({ persona: String(id) }); assert.match(seen, /Visita 2 .*Usó el buscador.*Abrió el vídeo <b>Mi &lt;b&gt;vídeo.*Visita 1 .*Entró en <b>Portada/s);
      if (process.env.PANEL_WEB) { fs.writeFileSync(process.env.PANEL_WEB, await web()); fs.writeFileSync(`${process.env.PANEL_WEB}.persona.html`, seen); }
      // Punto en Suscriptores: nada por la guía, el alta en portada o cerrar la ventana; verde si mira algo más; azul con 3 sitios o parte de un vídeo
      const go = (...s) => send({ trail: T, steps: s.map(([kind, path, label = '']) => ({ kind, path, label })) });
      const color = async (...s) => { await pool.query('DELETE FROM web_steps'); await go(...s); const b = (await call('GET', 'subscribers', { cookie, query: { q: 'web@x.es' } })).body; assert.match(b, /Curioseó más.*Sin punto/s); if (process.env.PANEL_WEB) fs.writeFileSync(`${process.env.PANEL_WEB}.sus.html`, b); return /emails\/web\?persona=\d+"[^>]*>.*?background:(#\w+)/.exec(b)?.[1] || null; };
      const G = '#22c55e', B = '#3b82f6';
      assert.equal(await color(['page', '/guia'], ['click', '/guia', 'x'], ['page', '/politica-privacidad'], ['leave', '/']), null);
      assert.equal(await color(['page', '/'], ['click', '/', 'Cerrar'], ['leave', '/']), null);
      assert.equal(await color(['page', '/guia'], ['page', '/']), G); assert.equal(await color(['page', '/'], ['click', '/', 'Bambu Studio']), G);
      assert.equal(await color(['page', '/'], ['video', '/video/a'], ['play', '/video/a']), G);
      assert.equal(await color(['page', '/'], ['video', '/video/a'], ['progress', '/video/a']), B); assert.equal(await color(['page', '/'], ['video', '/video/a'], ['video', '/video/b']), B);
      assert.match(await web({ persona: '999999' }), /no hay datos de la web/);
      await call('POST', 'newsletter/baja', { body: { t: unsubToken(id) } }); assert.equal(await steps(), 0, 'la baja borra el recorrido');
      await send({ trail: T, steps: [page] }); assert.equal(await steps(), 0);
    }

    // La baja separa a la persona de su visita, que se queda en el recuento
    const lk = () => one(`SELECT visit, (SELECT count(visit)::int FROM newsletter_requests WHERE email = 'mex@x.es') r, (SELECT count(*)::int FROM guide_visits) n FROM subscribers WHERE email = 'mex@x.es'`);
    assert.deepEqual(await lk(), { visit: 'a'.repeat(32), r: 0, n: 2 });
    await call('POST', 'newsletter/baja', { body: { t: unsubToken((await one(`SELECT id FROM subscribers WHERE email = 'mex@x.es'`)).id) } });
    assert.deepEqual(await lk(), { visit: null, r: 0, n: 2 });

    await pool.query(`UPDATE email_templates SET approved = false`);
    // Con la plantilla sin aprobar, el alta sigue funcionando y no promete nada
    assert.match((await (await signUp('nueva@x.es')).ok()).body, /ya estás dentro/); setWaker(null);
  });
}
