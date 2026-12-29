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
  const { esc } = await import('../api/_lib/panel/layout.js');
  const { PACE, processCampaigns, sendNext, setWaker } = await import('../api/_lib/newsletter/campaigns.js');
  const { MEMBERS_VIDEO, MEMBERS_VIDEO_READY, campaignEmail } = await import('../api/_lib/newsletter/core.js');
  const { JOIN_URL } = await import('../api/_lib/access/core.js');
  const admin = (await import('../api/admin.js')).default;
  const tracker = (await import('../api/track.js')).default;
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
    const ALL = { days: ['1', '2', '3', '4', '5', '6', '7'], v1: 'on', v2: 'on', v2days: '1', videoAny: 'on' };
    PACE.gapMs = 0; PACE.hourly = PACE.guideHourly = 400; // el ritmo se prueba aparte, abajo
    // Las tablas del panel se crearon fuera de las migraciones: aquí basta con las columnas que se usan.
    await pool.query(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;
      CREATE TABLE settings (key text PRIMARY KEY, value jsonb, updated_at timestamptz);
      CREATE TABLE admin_users (id bigserial PRIMARY KEY, email text UNIQUE, password_hash text, totp_secret_enc text, last_login_at timestamptz);
      CREATE TABLE admin_sessions (id bigserial PRIMARY KEY, admin_id bigint, token_hash text, ip text, user_agent text, expires_at timestamptz, revoked_at timestamptz);
      CREATE TABLE sync_runs (id bigserial PRIMARY KEY, source text, status text, started_at timestamptz DEFAULT now(), finished_at timestamptz, new_videos int, updated_videos int, error text);
      CREATE TABLE audit_log (id bigserial PRIMARY KEY, admin_id bigint, action text, detail jsonb, ip text, ts timestamptz DEFAULT now());`);
    const apply = (f) => pool.query(fs.readFileSync(new URL(`../db/migrations/${f}.sql`, import.meta.url), 'utf8'));
    const tandas = fs.readdirSync(new URL('../db/migrations/', import.meta.url)).filter(f => /^0[4-9]\d_newsletter_tanda/.test(f)).sort().map(f => f.replace('.sql', '')).concat('044_nombres_niveles', '045_nombres_niveles_vuelta', '045_nombres_niveles_vuelta', '046_newsletter_oferta_iphone', '046_newsletter_oferta_iphone', '047_newsletter_guia', '048_guia_visitas', '049_guia_visita_suscriptor', '057_pais_suscriptores', '057_pais_suscriptores', '050_newsletter_rechazadas', '050_newsletter_rechazadas', '054_sin_directos', '054_sin_directos', '047_newsletter_guia'); // las tandas de plantillas se añaden solas
    for (const f of ['001_init', '003_models_subscribers', '006_sheets_migration', '010_new_video_delay', '014_public_videos_only', '015_newsletter', '015_newsletter', '016_newsletter_auto', '016_newsletter_auto', '017_newsletter_ajustes', '017_newsletter_ajustes', '018_newsletter_plantillas', '018_newsletter_plantillas', '019_newsletter_miembros', '019_newsletter_miembros', '020_newsletter_gestion', '020_newsletter_gestion', '021_newsletter_niveles', '021_newsletter_niveles', '022_newsletter_tanda1', '022_newsletter_tanda1', '023_newsletter_imagenes', '023_newsletter_imagenes', '024_newsletter_medicion', '024_newsletter_medicion', '025_newsletter_bajas', '025_newsletter_bajas', '026_newsletter_rebotes', '026_newsletter_rebotes', '053_newsletter_copia_enviada', '053_newsletter_copia_enviada', '055_recorrido_web', '055_recorrido_web', '056_campanas_web', '056_campanas_web', '027_newsletter_medir_todos', '029_newsletter_elegir_personas', '029_newsletter_elegir_personas', '031_newsletter_reactivar', '031_newsletter_reactivar', '032_newsletter_parar', '032_newsletter_parar', '033_newsletter_calendario', '033_newsletter_calendario', '034_newsletter_frases', '034_newsletter_frases', '035_newsletter_captacion', '035_newsletter_captacion', '036_newsletter_fiestas', '036_newsletter_fiestas', '037_newsletter_oferta_100', '037_newsletter_oferta_100', '038_newsletter_oferta_nombre', '038_newsletter_oferta_nombre', ...tandas, ...tandas, '059_nombres_niveles_soporte', '063_invitar_al_canal', '063_invitar_al_canal', '064_canal_texto_cercano', '065_canal_cuatro_versiones', '065_canal_cuatro_versiones', '066_canal_imagenes']) await apply(f);
    let outbox = [], fail = null;
    setMailTransport(async (m) => { if (fail) { const e = fail(m); if (e) throw e; } outbox.push(m); });
    const subs = async () => (await pool.query('SELECT email, status, consent_marketing c, interests FROM subscribers ORDER BY email')).rows;
    // Un correo antiguo sin consentimiento nunca debe recibir la newsletter.
    await pool.query(`INSERT INTO subscribers (email, source) VALUES ('vieja@x.es','antiguo'), ('ana@x.es','antiguo')`);

    // Alta: validaciones
    const alta = (body, o) => call('POST', 'newsletter/alta', { body: { consent: true, name: 'Ana', elapsed: 5000, ...body }, ...o });
    assert.equal((await alta({ email: 'ana@x.es' }, { origin: 'https://evil.test' })).status, 403);
    assert.equal((await alta({ email: 'ana@x.es', consent: false })).status, 400);
    assert.equal((await alta({ email: 'ana@x.es', name: '' })).status, 400);
    for (const elapsed of [undefined, 0, 'x']) assert.equal((await alta({ email: 'bot@x.es', elapsed })).status, 400, 'demasiado rápido');
    assert.equal((await alta({ email: 'bot@x.es', website: 'x' })).status, 200);
    assert.equal(outbox.length, 0);
    assert.equal((await alta({ email: 'Ana@x.es', interests: ['curso', 'otro'], tracking: true, hook: 'Falla menos piezas', source: 'web: portada', counted: true })).status, 200);
    assert.equal(outbox.length, 1);
    assert.equal((await subs()).filter(s => s.c).length, 0, 'sin confirmar no hay consentimiento');

    // Confirmación: abrir el enlace no confirma, pulsar el botón sí
    const tok = /confirmar\?t=([\w-]+)/.exec(outbox[0].text)[1];
    assert.match((await call('GET', 'newsletter/confirmar', { query: { t: tok } })).body, /<button>Confirmar/);
    assert.match((await call('GET', 'newsletter/confirmar', { query: { t: tok } })).headers['content-security-policy'], /script-src 'sha256-/);
    assert.equal((await subs()).filter(s => s.c).length, 0);
    assert.match((await call('POST', 'newsletter/confirmar', { body: { t: tok } })).body, /La guía va de camino/);
    assert.deepEqual((await subs()).find(s => s.email === 'ana@x.es'), { email: 'ana@x.es', status: 'active', c: true, interests: ['curso'] });
    const perms = (await pool.query(`SELECT tracking_ok, tracking_at IS NOT NULL dated, tracking_note, consent_note FROM subscribers WHERE email = 'ana@x.es'`)).rows[0];
    assert.ok(perms.tracking_ok && perms.dated); assert.match(perms.tracking_note, /según la política de privacidad»/); assert.match(perms.consent_note, /Acepto recibir/);
    assert.match((await call('POST', 'newsletter/confirmar', { body: { t: tok } })).body, /Ya habías/);
    assert.equal((await call('GET', 'newsletter/confirmar', { query: { t: 'nada' } })).status, 404);

    // Topes: 3 emails al día por dirección y 5 altas por hora e IP
    for (let i = 0; i < 3; i++) await alta({ email: 'ana@x.es' }, { ip: '2.2.2.2' });
    assert.equal(outbox.length, 3);
    for (const e of ['b@x.es', 'c@x.es', 'd@x.es']) assert.equal((await alta({ email: e, hook: '<b>inventada</b>' }, { ip: '3.3.3.3' })).status, 200);
    for (const m of outbox.slice(3)) await call('POST', 'newsletter/confirmar', { body: { t: /t=([\w-]+)/.exec(m.text)[1] } });
    const counts = async () => (await pool.query(`SELECT place, step, hook, n FROM newsletter_stats ORDER BY place, step, hook`)).rows.map(r => `${r.place} ${r.step} ${r.hook} ${r.n}`);
    assert.deepEqual(await counts(), ['linea confirm Falla menos piezas 1', 'linea total Falla menos piezas 1', 'otro total  3'], 'solo frases de la lista y altas confirmadas');
    const track = async (signup) => { const res = { setHeader() {}, status(s) { this.s = s; return this; }, end() { return this; } }; await tracker({ method: 'POST', headers: { origin: ORIGIN }, body: JSON.stringify({ sessionId: 'ses_prueba_1', signup }) }, res); return res.s; };
    const seen = { place: 'linea', step: 'view', hook: 'Falla menos piezas' };
    assert.equal(await track([seen, seen, { place: 'ventana', step: 'close' }, { place: 'linea', step: 'confirm' }, { place: 'x', step: 'view' }, null]), 204);
    assert.equal(await track([seen]), 204); assert.equal(await track('roto'), 204);
    assert.deepEqual((await counts()).filter(c => /view|close|confirm/.test(c)), ['linea confirm Falla menos piezas 1', 'linea view Falla menos piezas 2', 'ventana close  1'], 'el navegador no puede inventar altas ni repetir un paso');
    await alta({ email: 'e@x.es' }, { ip: '3.3.3.3' }); await alta({ email: 'f@x.es' }, { ip: '3.3.3.3' });
    assert.equal((await alta({ email: 'g@x.es' }, { ip: '3.3.3.3' })).status, 429);
    fail = () => new Error('sin conexión');
    assert.equal((await alta({ email: 'h@x.es' }, { ip: '4.4.4.4' })).status, 502);
    fail = null;

    // La guía tiene su propia prueba (newsletterGuide.integration.test.js): aquí se aparta para no mezclar envíos
    await pool.query(`DELETE FROM email_campaigns; UPDATE subscribers SET guide_at = NULL; UPDATE email_templates SET approved = false WHERE topic = 'Guía'; DELETE FROM email_plan`);

    // Panel: sesión de administrador
    const token = crypto.randomBytes(32).toString('base64url');
    const { rows: [u] } = await pool.query(`INSERT INTO admin_users (email, password_hash, totp_secret_enc) VALUES ('admin@x.es','x','x') RETURNING id`);
    await pool.query(`INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES ($1,$2, now() + interval '1 hour')`, [u.id, sha256(token)]);
    const cookie = `__Host-cc_admin=${token}`;
    const post = async (p, body) => decodeURIComponent((await call('POST', p, { cookie, body: { csrf: csrfFor(token), ...body } })).headers.location);
    assert.equal((await call('POST', 'emails/send', { body: { id: 1 } })).headers.location, '/admin/login');
    assert.match(await post('emails/save', { subject: 'Hola', body: 'Nuevo **vídeo** [aquí](https://www.youtube.com/@CapaCero0)', audience: 'all' }), /guardado/);
    const id = (await pool.query('SELECT id FROM email_campaigns')).rows[0].id;
    const list = await call('GET', 'emails', { cookie });
    assert.equal(list.status, 200); assert.match(list.body, /Enviar a 4 personas/);
    assert.match((await call('GET', 'emails/preview', { cookie, query: { id } })).body, /<strong>vídeo/);
    // Editor: la pantalla trae el borrador, la vista previa monta lo escrito sin guardarlo y guardar deja en el editor, con su imagen.
    { const ed = (await call('GET', 'emails/editor', { cookie, query: { id } })).body; assert.match(ed, /id="ed-form"/); assert.match(ed, /Nuevo \*\*vídeo\*\*/);
      assert.equal((await call('POST', 'emails/render', { cookie, body: { subject: 'x', body: 'y' } })).status, 403, 'sin token no se monta nada');
      const pv = await call('POST', 'emails/render', { cookie, body: { csrf: csrfFor(token), id, subject: 'Prueba', body: 'Hola, {nombre}:\n\n![foto](/email/x.jpg)\n\n{miembros}', image: '/email/y.jpg' } });
      assert.match(pv.body, /Hola, Alfonso:/); assert.match(pv.body, /\/email\/x\.jpg/); assert.match(pv.body, /\/email\/y\.jpg/); assert.match(pv.body, />Hazte miembro</); assert.match(pv.headers['content-security-policy'], /frame-ancestors 'self'/);
      assert.match((await pool.query('SELECT body FROM email_campaigns WHERE id = $1', [id])).rows[0].body, /^Nuevo/, 'la vista previa no guarda');
      const to = await post('emails/save', { id, subject: 'Hola', body: 'Nuevo **vídeo** [aquí](https://www.youtube.com/@CapaCero0)', audience: 'all', image: '/email/y.jpg' });
      assert.match(to, new RegExp(`^/admin/emails/editor\\?id=${id}&m=Borrador guardado`));
      assert.equal((await pool.query('SELECT image FROM email_campaigns WHERE id = $1', [id])).rows[0].image, '/email/y.jpg');
      await post('emails/save', { id, subject: 'Hola', body: 'Nuevo **vídeo** [aquí](https://www.youtube.com/@CapaCero0)', audience: 'all', image: 'javascript:x' });
      assert.equal((await pool.query('SELECT image FROM email_campaigns WHERE id = $1', [id])).rows[0].image, null); }
    outbox = [];
    assert.match(await post('emails/test', { id }), /admin@x\.es/);
    assert.equal(outbox[0].to, 'admin@x.es');
    // Los enlaces de una prueba pasan por el contador como los de verdad: llevan a su destino y no apuntan nada
    { const [, d, u] = /newsletter\/c\?d=([\w.-]+)&amp;u=([^"]+)/.exec(outbox[0].html), n = async () => (await pool.query('SELECT count(*)::int n FROM email_events')).rows[0].n, had = await n();
      const go = await call('GET', 'newsletter/c', { query: { d, u: decodeURIComponent(u) } }); assert.equal(go.status, 302); assert.equal(go.headers.location, 'https://www.youtube.com/@CapaCero0'); assert.equal(await n(), had); }
    // El enlace de baja de una prueba recorre la baja entera sin tocar a nadie
    {
      const before = await subs(), t0 = /baja\?t=([\w.-]+)/.exec(outbox[0].text)[1];
      assert.match((await call('GET', 'newsletter/baja', { query: { t: t0 } })).body, /<button>Darme de baja/);
      assert.match((await call('POST', 'newsletter/baja', { body: { t: t0, motivo: 'muchos', comentario: 'x' } })).body, /La baja funciona/);
      assert.equal((await pool.query('SELECT count(*)::int n FROM newsletter_bajas')).rows[0].n, 0, 'la prueba no deja motivos guardados');
      assert.deepEqual(await subs(), before);
      assert.equal((await call('POST', 'newsletter/baja', { body: { t: '0.' + 'x'.repeat(43) } })).status, 404);
    }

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
    // Ver el email que salió hacia cada persona: un botón por línea. Del que se envía ahora se guarda la copia tal cual; se enseña sin píxel y con enlaces de prueba.
    { const { rows: [kept] } = await pool.query(`SELECT d.id, d.subscriber_id, d.sent_subject, d.sent_html, s.email FROM email_deliveries d JOIN subscribers s ON s.id = d.subscriber_id WHERE d.status = 'sent' AND s.email = $1`, [first.to]);
      assert.equal(kept.sent_html, first.html, 'se guarda lo mismo que salió'); assert.equal(kept.sent_subject, first.subject);
      const theirToken = unsubToken(kept.subscriber_id), events = async () => (await pool.query('SELECT count(*)::int n FROM email_events')).rows[0].n, had = await events();
      assert.ok(first.html.includes(theirToken) && new RegExp(`newsletter/a\\?d=${kept.id}\\.`).test(first.html), 'el email real lleva su baja y su píxel');
      const page = (await call('GET', 'emails/stats', { cookie, query: { id: String(id) } })).body;
      assert.match(page, new RegExp(`<a href="/admin/emails/preview\\?envio=${kept.id}" data-title="${kept.email.replace('.', '\\.')}" data-k="g">Ver el email</a>`));
      assert.doesNotMatch(page, /class="btn" href="\/admin\/emails\/preview/, 'sin botón general arriba');
      const copy = (await call('GET', 'emails/preview', { cookie, query: { envio: String(kept.id) } })).body;
      assert.ok(!copy.includes(theirToken) && !/newsletter\/a\?d=/.test(copy) && !new RegExp(`[?&;]d=${kept.id}\\.`).test(copy), 'sin su baja, su píxel ni sus enlaces');
      assert.ok(copy.includes(unsubToken('0')) && /newsletter\/c\?d=0\./.test(copy) && copy.includes('<strong>vídeo'));
      assert.equal(await events(), had, 'mirarlo no cuenta como apertura');
      // Un envío anterior, sin copia: se monta de nuevo con el nombre de la persona, y la línea lo distingue (r) y avisa si no llegó (f).
      const sid = pend[0].id, { rows: [was] } = await pool.query(`UPDATE subscribers n SET first_name = 'Lucía' FROM subscribers o WHERE n.id = $1 AND o.id = n.id RETURNING o.first_name`, [sid]);
      await pool.query(`INSERT INTO email_campaigns (id, subject, body, status) VALUES (990001, 'Hola, {nombre}', 'Para {nombre}: [canal](https://www.youtube.com/@CapaCero0)', 'sent')`); // con id propio, para no mover la numeración del resto de la prueba
      await pool.query(`INSERT INTO email_deliveries (id, campaign_id, subscriber_id, status, attempted_at) VALUES (990001, 990001, $1, 'sent', now()), (990002, 990001, $2, 'failed', now()), (990003, 990001, $3, 'pending', NULL)`, [sid, kept.subscriber_id, pend[1].id]);
      const old = (await call('GET', 'emails/stats', { cookie, query: { id: '990001' } })).body;
      assert.match(old, /envio=990001" data-title="[^"]+" data-k="r">/); assert.match(old, /envio=990002" data-title="[^"]+" data-k="fr">/); assert.doesNotMatch(old, /envio=990003/);
      assert.match((await call('GET', 'emails/stats', { cookie, query: { persona: String(sid) } })).body, /envio=990001" data-title="Hola, \{nombre\}" data-k="r">ver el email<\/a>/);
      const rebuilt = (await call('GET', 'emails/preview', { cookie, query: { envio: '990001' } })).body;
      assert.match(rebuilt, /Para Lucía:/); assert.ok(!rebuilt.includes(t1) && !/newsletter\/a\?d=/.test(rebuilt), 'sin su enlace de baja ni píxel');
      assert.equal((await call('GET', 'emails/preview', { cookie, query: { envio: '990003' } })).status, 404, 'lo que no ha salido no se enseña como enviado');
      assert.equal((await call('GET', 'emails/preview', { cookie, query: { envio: '123456789' } })).status, 404);
      await pool.query('DELETE FROM email_deliveries WHERE campaign_id = 990001'); await pool.query('DELETE FROM email_campaigns WHERE id = 990001');
      await pool.query('UPDATE subscribers SET first_name = $2 WHERE id = $1', [sid, was.first_name]); }
    assert.match((await call('GET', 'newsletter/baja', { query: { t: t1 } })).body, /<button>Darme de baja/);
    assert.equal((await subs()).find(s => s.email === pend[0].email).c, true, 'abrir el enlace no da de baja');
    assert.match((await call('POST', 'newsletter/baja', { query: { t: t1 }, origin: undefined, body: { 'List-Unsubscribe': 'One-Click' } })).body, /Baja hecha/);
    assert.equal((await pool.query('SELECT reason FROM newsletter_bajas')).rows[0].reason, null, 'la baja directa del correo no pide motivo');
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
    assert.ok(n >= 397 && n <= 400, `cupo por hora: ${n}`);

    // ---------- Envío automático ----------
    const { runAuto } = await import('../api/_lib/newsletter/auto.js');
    await pool.query(`DELETE FROM email_campaigns; DELETE FROM subscribers;
      INSERT INTO subscribers (email, first_name, status, unsubscribed_at) VALUES ('baja@x.es','B','unsubscribed', now())`);
    assert.match(await post('emails/import', { ok: 'on', curso: 'on', note: 'prueba', rows: 'Nombre\tEmail\nmarta\tmarta@x.es\nLeo\tleo@x.es\nB\tbaja@x.es\nZ\tz@gmail.con' }), /2 contactos listos.*1 se habían dado de baja.*z@gmail\.con/);
    const vid = (id, title, at, extra = '') => pool.query(`INSERT INTO videos (youtube_id, slug, title, description, published_at, delay_hold) VALUES ($1,$1,$2,$3,$4,true)`, [id, title, `Descubre cómo hacerlo tú mismo en casa sin fallos.\n\nLo que aprenderás\n• Punto uno\n• Punto dos\n${extra}`, at]);
    await vid('hVCS-uyGflk', 'Capítulo 1', '2026-06-22'); await vid('bDHWPCaP4EA', 'Pie de rey', '2026-10-16');
    const at = (d, h) => new Date(`${d}T${String(h - 1).padStart(2, '0')}:40:00Z`); // hora de Madrid en invierno
    const go = async (d, h) => { outbox = []; const r = await runAuto(pool, at(d, h)); await processCampaigns(pool); return { ...r, to: outbox.map(m => m.to).sort(), subject: outbox[0]?.subject }; };
    assert.equal((await go('2027-01-10', 18)).skipped, 'desactivado');
    assert.match(await post('emails/auto-switch', { on: '1' }), /activado/);
    await pool.query(`UPDATE settings SET value = value || '{"since":"2027-01-09T00:00:00Z"}' WHERE key = 'newsletter_auto'`);
    assert.equal((await go('2027-01-10', 18)).skipped, 'nada pendiente', 'sin aprobar no sale nada');
    for (const { id: tid } of (await pool.query('SELECT id FROM email_templates WHERE kind LIKE \'video%\' OR (kind = \'cola\' AND position IN (1, 7, 13, 19))')).rows) await post('emails/template-approve', { id: tid, on: '1' });
    assert.equal((await go('2027-01-10', 17)).skipped, 'hora');
    assert.equal((await runAuto(pool, new Date('2027-01-10T17:29:00Z'))).skipped, 'hora');
    assert.equal((await go('2027-01-10', 23)).skipped, 'hora');
    // Los importados del curso se miden, y consta de dónde viene el permiso: sin fecha inventada
    { const { rows } = await pool.query(`SELECT tracking_ok, tracking_at, tracking_note FROM subscribers WHERE email IN ('leo@x.es','marta@x.es')`); assert.equal(rows.length, 2); for (const r of rows) { assert.equal(r.tracking_ok, true); assert.equal(r.tracking_at, null); assert.match(r.tracking_note, /^Aceptó al apuntarse al curso, según Alfonso$/); } }
    await pool.query(`INSERT INTO subscribers (email, source, created_at) VALUES ('c1@x.es','lista-espera-curso-bambu','2026-03-05T10:00:00Z'), ('c2@x.es','lista-espera-curso-bambu','2026-04-01T10:00:00Z'), ('c3@x.es','lista-espera-curso-bambu','2026-04-01T10:00:00Z')`);
    await apply('027_newsletter_medir_todos'); await apply('028_newsletter_permiso_curso'); await apply('028_newsletter_permiso_curso');
    assert.deepEqual((await pool.query(`SELECT tracking_note n FROM subscribers WHERE email LIKE 'c_@x.es' ORDER BY email`)).rows.map(r => r.n), ['Aceptó al apuntarse al curso, según Alfonso (alta en el curso: 05/03/2026)', 'Aceptó al apuntarse al curso, según Alfonso', 'Aceptó al apuntarse al curso, según Alfonso']);
    await pool.query(`DELETE FROM subscribers WHERE email LIKE 'c_@x.es'`);
    // Quien lo retiró sigue sin medirse aunque se le vuelva a importar o se repita la migración
    await pool.query(`UPDATE subscribers SET tracking_ok = false, tracking_at = now(), tracking_note = 'Retirado desde el enlace de un email' WHERE email = 'marta@x.es'`);
    await post('emails/import', { ok: 'on', curso: 'on', note: 'prueba', rows: 'Nombre\tEmail\nmarta\tmarta@x.es' });
    await apply('027_newsletter_medir_todos');
    { const { rows: [r] } = await pool.query(`SELECT tracking_ok, tracking_note FROM subscribers WHERE email = 'marta@x.es'`); assert.equal(r.tracking_ok, false); assert.match(r.tracking_note, /^Retirado/); }
    assert.equal((await pool.query(`SELECT tracking_ok FROM subscribers WHERE email = 'baja@x.es'`)).rows[0].tracking_ok, false);
    let r = await go('2027-01-10', 18);
    assert.deepEqual(r.to, ['leo@x.es', 'marta@x.es']); assert.match(r.subject, /curso de Bambu/);
    assert.match(outbox.find(m => m.to === 'marta@x.es').html, /Hola, Marta:/);
    assert.doesNotMatch(outbox.find(m => m.to === 'marta@x.es').html, /newsletter\/(a|c|medicion)\?/, 'sin permiso no se mide');
    const mail = outbox.find(m => m.to === 'leo@x.es');
    assert.equal((await go('2027-01-10', 19)).skipped, 'ya hay uno hoy');
    assert.equal((await go('2027-01-12', 18)).skipped, 'nada pendiente');
    // Un vídeo nuevo: aviso el mismo día, otro al día siguiente, y la cola espera 3 días
    await pool.query(`UPDATE videos SET published_at = '2026-01-01'`);
    const realNow = (await pool.query('SELECT now() n')).rows[0].n;
    await vid('nuevonuevo1', 'Título <nuevo>', realNow, 'Este vídeo incluye una colaboración remunerada.');
    await pool.query(`UPDATE settings SET value = value || jsonb_build_object('since', (now() - interval '1 hour')::text) WHERE key = 'newsletter_auto'`);
    r = await go('2027-01-13', 18);
    assert.equal(r.subject, 'Vídeo nuevo: Título <nuevo>'); assert.equal(r.to.length, 2);
    assert.match(outbox[0].html, /<li[^>]*>Punto uno/); assert.match(outbox[0].html, /Publicidad/); assert.match(outbox[0].text, /watch\?v=nuevonuevo1/);
    r = await go('2027-01-14', 18); assert.match(r.subject, /tiempo a verlo/);
    // Tope de 3 en 7 días: los días 10, 13 y 14 lo llenan hasta el 17
    assert.equal((await go('2027-01-16', 18)).skipped, 'tope semanal');
    const [x, y] = await Promise.all([runAuto(pool, at('2027-01-17', 18)), runAuto(pool, at('2027-01-17', 18))]);
    outbox = []; await processCampaigns(pool);
    assert.equal(outbox.length, 2, `dos ejecuciones a la vez no duplican: ${JSON.stringify([x, y])}`); assert.match(outbox[0].subject, /20 mm/); assert.match(outbox[0].text, /Hazte miembro: https/); assert.match(outbox[0].html, />Hazte miembro</);
    // Varios vídeos con el tope lleno: se juntan en el siguiente email, y el segundo aviso cede si hay otro vídeo
    await vid('nuevonuevo2', 'Dos', realNow); await vid('nuevonuevo3', 'Tres [x]', new Date(realNow.getTime() - 60000), 'Este vídeo incluye una colaboración pagada.');
    assert.equal((await go('2027-01-19', 18)).skipped, 'tope semanal');
    r = await go('2027-01-20', 18);
    assert.equal(r.subject, 'Vídeo nuevo: Dos'); assert.match(outbox[0].text, /También es nuevo:\n\n- Tres x \(https:\/\/www\.youtube\.com\/watch\?v=nuevonuevo3\) \(publicidad\)/);
    await vid('nuevonuevo4', 'Cuatro', realNow);
    r = await go('2027-01-21', 18); assert.equal(r.subject, 'Vídeo nuevo: Cuatro'); assert.doesNotMatch(outbox[0].text, /También/);
    assert.equal((await go('2027-01-24', 18)).skipped, 'nada pendiente', 'una plantilla sin su vídeo en la web se salta');
    await vid('PCbMinEbUd4', 'Costuras', '2026-08-13'); await vid('utIYIcUG0tM', 'Cajas', '2026-08-25');
    assert.match((await go('2027-01-27', 18)).subject, /línea vertical/);
    assert.equal((await go('2027-01-29', 18)).skipped, 'nada pendiente');
    assert.match((await go('2027-01-30', 18)).subject, /caja perfecta/);
    assert.equal((await go('2027-02-08', 18)).skipped, 'nada pendiente', 'cola agotada');
    assert.match(await post('emails/auto', { every: '3', time: '19:15', max: '2', track: 'on', replace: 'on', ...ALL }), /guardados/);
    assert.equal((await go('2027-02-08', 18)).skipped, 'hora');

    // Nadie invita a responder al email, y ningún marcador se queda sin rellenar
    const { rows: tpls } = await pool.query('SELECT * FROM email_templates');
    for (const t of tpls) { assert.doesNotMatch(t.body, /responde (a este|y)|escríbeme|déjala en los comentarios/i, t.subject); assert.doesNotMatch(t.body, /\{\{|\}\}/); if (!t.yearly && t.kind !== 'guia2') assert.doesNotMatch(t.body, /\/join\)/); 
      // Cada email pide una cosa: suscribirse (vídeos nuevos y bienvenida del curso) o la membresía (los demás; los que llevan otro vídeo, con el recuadro final)
      assert.equal(t.body.includes('sub_confirmation'), t.kind.startsWith('video') || t.kind === 'unica' || (t.kind === 'cola' && t.position === 1), t.subject);
      if (!t.youtube_id && t.kind === 'cola' && !t.yearly && t.topic !== 'Guía') { assert.ok(t.body.includes('skuAHe8m0oQ'), t.subject); assert.match(t.body, /soporte (por|de) Discord|con soporte|Discord de soporte|el Taller|del Taller|al Taller|SOPORTE/, t.subject); assert.ok(t.topic, t.subject); } }
    // Sin vídeo de miembros nuevo, ningún email montado lleva al viejo ni lo anuncia: abre los niveles
    if (!MEMBERS_VIDEO_READY) for (const t of tpls) {
      const m = campaignEmail(t, t.youtube_id ? { youtube_id: t.youtube_id, title: 'V' } : null, 'https://x/u', { members: true });
      assert.match(m.html, /Que tengas un buen día 😊👍<\/p><\/td>/, t.subject); assert.equal(m.html.match(/que tengas un buen/gi).length, 1, t.subject);
      assert.doesNotMatch(m.html + m.text, new RegExp(`${MEMBERS_VIDEO.youtube_id}|51 segundos|\\[\\[`), t.subject);
      if (t.body.includes(MEMBERS_VIDEO.youtube_id) || t.youtube_id === MEMBERS_VIDEO.youtube_id) assert.ok(m.html.includes(JOIN_URL) && m.text.includes(JOIN_URL), t.subject);
    }
    const cola = tpls.filter(t => t.kind === 'cola'), enCola = cola.filter(t => !t.yearly);
    assert.deepEqual(enCola.map(t => t.position).sort((a, b) => a - b), Array.from({ length: enCola.length }, (_, i) => i + 1)); assert.ok(cola.length >= 120);
    assert.equal(new Set(cola.map(t => t.subject.toLowerCase())).size, cola.length, 'asuntos repetidos');
    assert.equal(new Set(cola.map(t => t.body)).size, cola.length, 'textos repetidos');
    assert.equal(cola.filter(t => t.approved && t.position > 120).length, 0, 'las tandas nuevas entran sin aprobar');
    // Las que no llevan vídeo tienen cada una su ilustración, y el archivo existe
    for (const t of tpls) assert.equal(Boolean(t.image), !t.kind.startsWith('video') && !t.youtube_id, t.subject);
    const images = cola.filter(t => t.image).map(t => t.image);
    assert.equal(images.length, cola.filter(t => !t.youtube_id).length); assert.equal(new Set(images).size, images.length, 'imágenes repetidas');
    for (const f of images) assert.ok(fs.existsSync(new URL(`../public${f}`, import.meta.url)), f);

    assert.equal((await pool.query("SELECT count(*)::int n FROM email_templates WHERE concat(subject, preheader, body) ~ 'Fundador|Primera Capacero|Taller Pro|Dios del 3D|(nivel|está|«) ?Primera Capa'")).rows[0].n, 0, 'nombres de nivel que no existen en YouTube');
    assert.equal((await pool.query("SELECT count(*)::int n FROM email_templates WHERE yearly IS NOT NULL AND body LIKE '%nivel de 3,99 €%«SOPORTE POR DISCORD PROMO»%{/solo}%'")).rows[0].n, 3, 'la oferta nombra el nivel tal como sale en YouTube');
    assert.equal((await pool.query("SELECT count(*)::int n FROM email_templates WHERE body LIKE '%**SOPORTE POR DISCORD PROMO** y **SOPORTE POR DISCORD**%'")).rows[0].n, 2);
    assert.equal((await pool.query("SELECT count(*)::int n FROM email_templates WHERE NOT discarded AND body ~* '\\ydirectos\\y|en directo'")).rows[0].n, 0, 'a los miembros no se les ofrecen directos');
    assert.equal((await pool.query("UPDATE email_templates SET discarded = false WHERE discarded AND kind <> 'unica' RETURNING subject")).rows.map(r => r.subject).join(), 'El directo de miembros'); // se recupera para no alterar las cuentas de abajo
    // Filtros y acciones en lote (deja todo como estaba)
    {
      const cnt = async (w) => (await pool.query(`SELECT count(*)::int n FROM email_templates WHERE ${w}`)).rows[0].n;
      const list = async (query) => (await call('GET', 'emails/templates', { cookie, query })).body;
      const before = (await pool.query('SELECT id FROM email_templates WHERE approved')).rows.map(x => x.id);
      const miembros = (await pool.query("SELECT id FROM email_templates WHERE topic = 'Miembros' ORDER BY id")).rows.map(x => x.id);
      const nm = miembros.length, enPagina = Math.min(nm, 25); assert.ok(nm >= 20); assert.equal(await cnt("topic = ''"), 0);
      const names = (h) => (h.match(/name="ids"/g) || []).length;
      assert.equal(names(await list({ topic: 'Miembros' })), enPagina);
      assert.equal(names(await list({ q: 'batman' })), 1); assert.equal(names(await list({ q: '%_%' })), 0); assert.equal(names(await list({ q: "'; DROP--" })), 0);
      assert.match(await post('emails/template-bulk', { act: 'on', scope: 'sel' }), /Marca al menos/);
      assert.match(await post('emails/template-bulk', { act: 'on', scope: 'sel', ids: miembros[0] }), /1 plantilla aprobada\./);
      assert.match(await post('emails/template-bulk', { act: 'on', scope: 'sel', ids: miembros }), new RegExp(`${nm} plantillas aprobadas`));
      assert.match(await post('emails/template-bulk', { act: 'on', scope: 'all', st: 'no', expect: '3' }), /ha cambiado/);
      const loc = await post('emails/template-bulk', { act: 'out', scope: 'all', topic: 'Miembros', expect: String(nm), pg: '1' });
      assert.match(loc, /topic=Miembros/); assert.match(loc, new RegExp(`${nm} plantillas descartadas`));
      assert.equal(await cnt("topic = 'Miembros' AND approved"), 0); assert.equal(names(await list({ topic: 'Miembros' })), 0);
      await post('emails/template-approve', { id: miembros[0], on: '1' }); assert.equal(await cnt('approved AND discarded'), 0, 'una descartada no se aprueba');
      assert.match(await post('emails/template-bulk', { act: 'back', scope: 'all', st: 'fuera', expect: String(nm + 1) }), new RegExp(`${nm + 1} plantillas recuperadas`)); // con la primera versión del email del canal, ya retirada
      await pool.query("UPDATE email_templates SET discarded = true WHERE kind = 'unica' AND position = 1");
      const no = await cnt('NOT approved AND NOT discarded');
      assert.match(await post('emails/template-bulk', { act: 'on', scope: 'all', st: 'no', expect: String(no) }), new RegExp(`${no} plantillas aprobadas`));
      await pool.query('UPDATE email_templates SET approved = id = ANY($1)', [before]);
    }

    // Membresía: sus dos plantillas salen aunque el vídeo no esté en la web, y los demás automáticos llevan el recuadro final
    const { nextTemplate } = await import('../api/_lib/newsletter/auto.js');
    await pool.query('UPDATE email_templates SET approved = true WHERE position = 49');
    assert.equal((await nextTemplate(pool)).position, 49);
    await pool.query('UPDATE email_templates SET approved = false WHERE position = 49');
    // La ilustración de la plantilla viaja con el email: arriba, con el enlace medido
    await pool.query('UPDATE email_templates SET approved = true WHERE position = 2');
    await post('emails/auto', { every: '3', time: '18:30', max: '3', track: 'on', replace: 'on', members: 'on', ...ALL });
    await go('2027-02-20', 18);
    assert.match(outbox.find(m => m.to === 'leo@x.es').html, /<a href="[^"]*newsletter\/c[^"]*"><img src="https:\/\/capacero3d\.aalcaide45cy\.workers\.dev\/email\/lleva-once-horas-imprimiendo\.jpg"/);
    assert.doesNotMatch(outbox[0].html, />Hazte miembro</, 'la membresía se pide una sola vez');
    await pool.query('UPDATE email_templates SET approved = false WHERE position = 2');

    // Vídeo primero para miembros: no entra hasta que pasa a público, y entonces cuenta como nuevo aunque sea antiguo
    {
      const real = globalThis.fetch, key = process.env.YOUTUBE_API_KEY; process.env.YOUTUBE_API_KEY = 'k';
      let members = ['primeromiem'], status = 200;
      const ids = (l) => ({ items: l.map(videoId => ({ contentDetails: { videoId } })) });
      globalThis.fetch = async (u) => {
        const q = new URL(u).searchParams, ok = (b) => ({ ok: true, status: 200, json: async () => b });
        if ((q.get('playlistId') || '').startsWith('UUMO')) return status === 200 ? ok(ids(members)) : { ok: false, status };
        if (q.get('playlistId')) return ok(ids(['nuevonuevo4']));
        if (q.get('id')) return ok({ items: q.get('id').split(',').map(id => ({ id, snippet: { title: 'T ' + id, description: 'd', publishedAt: '2026-01-01T00:00:00Z' }, contentDetails: { duration: 'PT10M' }, statistics: { viewCount: '1' }, status: { privacyStatus: 'public' } })) });
        return { ok: false, status: 500 };
      };
      const { runSync } = await import('../api/_lib/sync.js');
      const has = async () => (await pool.query(`SELECT published_at > now() - interval '1 minute' fresh, yt_public FROM videos WHERE youtube_id = 'primeromiem'`)).rows[0];
      await runSync(pool, 'test'); assert.equal(await has(), undefined);
      members = []; status = 500; await runSync(pool, 'test'); assert.equal(await has(), undefined, 'si YouTube falla no se da de alta');
      status = 404; await runSync(pool, 'test'); assert.deepEqual(await has(), { fresh: true, yt_public: true });
      members = ['primeromiem']; status = 200; await runSync(pool, 'test'); assert.equal((await has()).yt_public, false, 'si vuelve a ser de miembros sale de la web');
      await pool.query(`DELETE FROM videos WHERE youtube_id = 'primeromiem'`);
      globalThis.fetch = real; if (key === undefined) delete process.env.YOUTUBE_API_KEY; else process.env.YOUTUBE_API_KEY = key;
    }

    // Medición: abrir, pulsar y baja; un destino cambiado no redirige
    const q = (u) => { const url = new globalThis.URL(u.replaceAll('&amp;', '&')); return Object.fromEntries(url.searchParams); };
    const px = q(/src="([^"]*newsletter\/a[^"]*)"/.exec(mail.html)[1]), ck = q(/href="([^"]*newsletter\/c[^"]*)"/.exec(mail.html)[1]);
    const open = await call('GET', 'newsletter/a', { query: px });
    assert.equal(open.headers['content-type'], 'image/gif'); await call('GET', 'newsletter/a', { query: px });
    const go2 = await call('GET', 'newsletter/c', { query: ck });
    assert.equal(go2.status, 302); assert.equal(go2.headers.location, 'https://www.youtube.com/watch?v=hVCS-uyGflk');
    assert.equal((await call('GET', 'newsletter/c', { query: { ...ck, u: 'https://malo.es' } })).status, 404);
    // Al pie, solo la baja y la privacidad
    assert.doesNotMatch(mail.html + mail.text, /[Nn]o medir|medicion/); assert.match(mail.html, /Darme de baja<\/a> · <a [^>]*>Privacidad<\/a><\//);
    assert.equal((await call('GET', 'newsletter/medicion', {})).status, 404);
    await call('POST', 'newsletter/baja', { body: { t: /baja\?t=([\w.-]+)/.exec(mail.text)[1], motivo: 'muchos', comentario: 'Uno a la <b>semana</b>' } });
    // Tras la baja, el píxel de un email ya enviado no cuenta
    await pool.query(`UPDATE email_events SET at = at - interval '1 hour'`); await call('GET', 'newsletter/a', { query: px });
    assert.deepEqual((await pool.query('SELECT reason, comment FROM newsletter_bajas ORDER BY id')).rows.at(-1), { reason: 'muchos', comment: 'Uno a la <b>semana</b>' });
    { const { body } = await call('GET', 'emails/stats', { cookie }); assert.match(body, /Recibo demasiados emails/); assert.match(body, /Uno a la &lt;b&gt;/); assert.match(body, /Falla menos piezas<\/td><td>2<\/td><td>0 <span class="mut">0 %/); }
    assert.deepEqual((await pool.query('SELECT type, count(*)::int n FROM email_events GROUP BY type ORDER BY type')).rows, [{ type: 'click', n: 1 }, { type: 'open', n: 1 }, { type: 'unsub', n: 1 }]);
    const camp = (await pool.query(`SELECT id FROM email_campaigns WHERE subject LIKE 'El curso%'`)).rows[0].id;
    const { rows: [{ total }] } = await pool.query('SELECT count(*)::int total FROM email_templates WHERE NOT discarded');
    for (const [p, query, re] of [['emails', {}, /activado/], ['emails/templates', {}, new RegExp(`${total} plantillas, 9 aprobadas`)], ['emails/editor', { tpl: '1' }, /Editar plantilla/], ['emails/stats', {}, /Por persona/], ['emails/stats', { id: camp }, /2 enviados · 1 medidos · 1 abiertos \(100 %\)/], ['emails/export', {}, /email_id,subject/]]) {
      const v = await call('GET', p, { cookie, query }); assert.equal(v.status, 200, p); assert.match(v.body, re);
    }
    // Quién recibe: activar y desactivar en lote, sin revivir bajas ni dar permiso a quien no lo dio
    await pool.query(`INSERT INTO subscribers (email, first_name, source, status, unsubscribed_at) VALUES ('w1@x.es','Uno','lista-espera-curso-bambu','active',NULL), ('w2@x.es','Dos','lista-espera-curso-bambu','active',NULL), ('w3@x.es','Tres','lista-espera-curso-bambu','unsubscribed',now()), ('w4@x.es','Cuatro','lista-espera-curso-bambu','active',NULL), ('w5@x.es','Cinco','manual','active',NULL)`);
    const idOf = async (e) => String((await pool.query('SELECT id FROM subscribers WHERE email = $1', [e])).rows[0].id);
    await pool.query('INSERT INTO newsletter_bajas (subscriber_id) VALUES ($1)', [await idOf('w4@x.es')]); // se dio de baja y alguien lo reactivó a mano
    const gets = async () => (await pool.query(`SELECT email FROM subscribers WHERE email LIKE 'w_@x.es' AND status = 'active' AND consent_marketing AND receives ORDER BY 1`)).rows.map(r => r.email[1]).join('');
    assert.match((await call('GET', 'subscribers', { cookie, query: { q: 'w', st: 'no' } })).body, /Las 4 de esta búsqueda/);
    // Ordenar pulsando el título de una columna: lo hace el servidor, porque la lista va por páginas. La fecha de alta tiene columna propia
    { const list = async (orden) => (await call('GET', 'subscribers', { cookie, query: { q: 'w', orden } })).body;
      const order = (html) => [...html.matchAll(/>(w\d)@x\.es<\/a>/g)].map(m => m[1]);
      const usual = await list(''), up = order(await list('persona')), down = await list('-persona');
      assert.match(usual, /<th aria-sort="descending"><a class="th" href="\/admin\/subscribers\?q=w&amp;orden=alta"[^>]*>Se apuntó<\/a><\/th>/);
      assert.match(usual, /data-l="Se apuntó"[^>]*>\d{1,2}\/\d{1,2}\/\d{2}, \d{1,2}:\d{2}</);
      assert.doesNotMatch(usual, /name="orden" value="[^"]/); // el orden de siempre no viaja en la dirección
      assert.equal(up.length, 5); assert.deepEqual(up, [...up].sort()); assert.deepEqual(order(down), [...up].reverse());
      assert.match(down, /<a class="btn sec" href="\/admin\/subscribers">Quitar filtros<\/a>/); assert.match(down, /<input type="hidden" name="orden" value="-persona">/);
      assert.match(down, /<th aria-sort="descending"><a class="th" href="\/admin\/subscribers\?q=w&amp;orden=persona"/);
      assert.deepEqual(order(await list('id; DROP TABLE subscribers')), order(usual)); // una clave que no está en la lista no llega a la consulta
      assert.match(await post('subscribers/receive', { act: 'x', q: 'w', orden: '-persona' }), /^\/admin\/subscribers\?q=w&orden=-persona&e=/); // las acciones vuelven a la lista como estaba
      const first = async (orden) => { const html = (await call('GET', 'emails/templates', { cookie, query: { orden } })).body; return [/<td><b>([^<]+)<\/b>/.exec(html)[1], html]; };
      const [queue, plain] = await first(''), [az, sorted] = await first('email'), [za] = await first('-email');
      const edge = async (dir) => esc((await pool.query(`SELECT subject FROM email_templates WHERE NOT discarded ORDER BY lower(subject) ${dir} LIMIT 1`)).rows[0].subject);
      assert.equal(az, await edge('ASC')); assert.equal(za, await edge('DESC')); assert.notEqual(queue, za); assert.doesNotMatch(plain, /<th aria-sort/);
      assert.match(sorted, /<th aria-sort="ascending"><a class="th" href="\/admin\/emails\/templates\?orden=-email"/); assert.match(sorted, /pg=2[^"]*orden=email|orden=email[^"]*pg=2/); }
    assert.match(await post('subscribers/receive', { act: 'on', scope: 'all', q: 'w', expect: '3' }), /La lista ha cambiado/);
    assert.match(await post('subscribers/receive', { act: 'on', scope: 'all', q: 'w', expect: '5' }), /2 personas activadas\. 3 sin cambiar/); assert.equal(await gets(), '12');
    { const { rows: [w] } = await pool.query(`SELECT interests, consent_note, consent_at FROM subscribers WHERE email = 'w1@x.es'`); assert.deepEqual(w.interests, ['curso']); assert.match(w.consent_note, /^Aceptó al apuntarse al curso/); assert.equal(w.consent_at, null); }
    assert.match(await post('subscribers/receive', { act: 'off', scope: 'sel', ids: [await idOf('w1@x.es')] }), /1 persona desactivada/); assert.equal(await gets(), '2');
    assert.match(await post('subscribers/receive', { act: 'on', scope: 'sel', ids: await idOf('w3@x.es') }), /0 personas activadas/); assert.equal(await gets(), '2');
    assert.match(await post('subscribers/status', { id: await idOf('w3@x.es'), status: 'otro' }), /Elige qué hacer/);
    assert.match((await call('GET', 'emails/stats', { cookie, query: { persona: await idOf('w1@x.es') } })).body, /desactivado en el panel/);

    // Editar: valida, no pisa a otra persona, no activa a nadie y conserva permiso e historial
    { const row = async (id) => (await pool.query('SELECT email, first_name, status, receives, consent_marketing FROM subscribers WHERE id = $1', [id])).rows[0];
      const w2 = await idOf('w2@x.es'), w3 = await idOf('w3@x.es'); const before = await row(w2);
      assert.match(await post('subscribers/edit', { id: w2, email: 'W1@x.es', first_name: 'Dos' }), /ya es de otra persona/);
      for (const email of ['mal', 'a@gmail.con']) assert.match(await post('subscribers/edit', { id: w2, email, first_name: 'Dos' }), /no está bien escrito/);
      assert.deepEqual(await row(w2), before);
      assert.match(await post('subscribers/edit', { id: w2, email: 'w2@x.es', first_name: 'Dora' }), /Guardado/); assert.deepEqual(await row(w2), { ...before, first_name: 'Dora' }); await post('subscribers/edit', { id: w2, email: 'w2@x.es', first_name: 'Dos' });
      assert.match(await post('subscribers/edit', { id: w3, email: 'otro@x.es', first_name: 'Tres' }), /Guardado\.$/); assert.deepEqual(await row(w3), { email: 'otro@x.es', first_name: 'Tres', status: 'unsubscribed', receives: true, consent_marketing: false });
      const { rows: [bad] } = await pool.query(`INSERT INTO subscribers (email, source, status) VALUES ('w9@gmail.con','lista-espera-curso-bambu','invalid') RETURNING id`);
      assert.match(await post('subscribers/edit', { id: bad.id, email: 'w9@x.es', first_name: 'Nueve' }), /Sigue sin recibir/);
      assert.deepEqual(await row(bad.id), { email: 'w9@x.es', first_name: 'Nueve', status: 'active', receives: false, consent_marketing: false });
      assert.match((await call('GET', 'emails/stats', { cookie, query: { persona: String(bad.id) } })).body, /Editar datos/);
      await pool.query('DELETE FROM subscribers WHERE id = $1', [bad.id]); }

    // Reutilizar: enviar una plantilla solo a los elegidos, y devolver una enviada a la cola
    const { rows: [tpl] } = await pool.query(`SELECT t.id, t.subject FROM email_templates t JOIN email_campaigns c ON c.template_id = t.id AND c.kind = 'cola' LIMIT 1`);
    { const { body } = await call('GET', 'emails/templates', { cookie, query: { enviar: String(tpl.id) } }); assert.match(body, /w2@x\.es/); assert.doesNotMatch(body, /w1@x\.es/); assert.match(body, /data-list="to"/); }
    // Interesados: quien ya pulsó «Hazte miembro» en un email se puede ver aparte y recibir un email solo para ellos
    { const list = async (query) => (await call('GET', 'subscribers', { cookie, query })).body, w2 = await idOf('w2@x.es');
      assert.doesNotMatch(await list({}), /class="tag warn"[^>]*>Interesado/); assert.match(await list({ st: 'int' }), /Sin resultados\./); assert.doesNotMatch(await list({ st: 'int' }), /Enviarles un email/);
      const { rows: [d] } = await pool.query(`INSERT INTO email_deliveries (campaign_id, subscriber_id, status) SELECT c.id, $1, 'sent' FROM email_campaigns c WHERE NOT EXISTS (SELECT 1 FROM email_deliveries x WHERE x.campaign_id = c.id AND x.subscriber_id = $1) LIMIT 1 RETURNING id`, [w2]);
      await pool.query(`INSERT INTO email_events (delivery_id, type, url) VALUES ($1, 'click', 'https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join'), ($1, 'click', 'https://youtu.be/otro')`, [d.id]);
      const keen = await list({ st: 'int' });
      assert.match(keen, /w2@x\.es/); assert.doesNotMatch(keen, /w3@x\.es/); assert.match(keen, /Pulsó «Hazte miembro» en un email">Interesado/); assert.match(keen, /href="\/admin\/emails\/templates\?para=int"[^>]*>.*Enviarles un email/);
      assert.match(await list({}), /Interesados en ser miembro<\/div><div class="big">1</);
      const pick = (await call('GET', 'emails/templates', { cookie, query: { para: 'int' } })).body;
      assert.match(pick, /Elige el email para los interesados/); assert.match(pick, new RegExp(`enviar=${tpl.id}&marca=int" class="main">Enviar a los interesados`)); assert.match(pick, /name="para" value="int"/);
      assert.doesNotMatch((await call('GET', 'emails/templates', { cookie })).body, /marca=int|Enviar a los interesados/);
      const to = (await call('GET', 'emails/templates', { cookie, query: { enviar: String(tpl.id), marca: 'int' } })).body;
      assert.match(to, new RegExp(`value="${w2}" id="p${w2}" checked`)); assert.equal(to.match(/name="ids"[^>]* checked/g).length, 1); assert.match(to, /<option value="int" selected>Han pulsado «Hazte miembro»/); assert.match(to, /Ya están marcados/);
      const plain = (await call('GET', 'emails/templates', { cookie, query: { enviar: String(tpl.id) } })).body;
      assert.doesNotMatch(plain, / checked|Ya están marcados|value="int" selected/); assert.match(plain, /<option value="int">Han pulsado/);
      await pool.query('DELETE FROM email_deliveries WHERE id = $1', [d.id]); }
    outbox = [];
    assert.match(await post('emails/send-to', { id: tpl.id, ids: [await idOf('w1@x.es')] }), /Ninguna de esas personas/);
    assert.match(await post('emails/send-to', { id: tpl.id, ids: [await idOf('w1@x.es'), await idOf('w2@x.es')] }), /Enviados 1\./);
    assert.deepEqual(outbox.map(m => m.to), ['w2@x.es']); assert.match(outbox[0].html, /Hola, Dos/); assert.match(outbox[0].html, /no respondas a este email/); assert.equal(outbox[0].replyTo, undefined); assert.match(outbox[0].html, /miembro/i);
    { const { nextTemplate, madrid } = await import('../api/_lib/newsletter/auto.js'), { loadPlan } = await import('../api/_lib/newsletter/schedule.js'); const sentThisWeek = async () => (await loadPlan(pool, { replace: true }, madrid().day)).sent.length;
      const week = await sentThisWeek(); await post('emails/send-to', { id: tpl.id, ids: await idOf('w2@x.es') }); assert.equal(await sentThisWeek(), week, 'las pruebas no gastan el tope');
      await pool.query(`UPDATE email_templates SET approved = (id = $1)`, [tpl.id]); assert.equal(await nextTemplate(pool), undefined, 'ya enviada');
      assert.match((await call('GET', 'emails/templates', { cookie, query: { st: 'enviada' } })).body, /Volver a la cola/);
      assert.match(await post('emails/template-requeue', { id: tpl.id }), /al final/); assert.equal((await nextTemplate(pool)).id, tpl.id); }

    // Volver a dar de alta desde la ficha: recibe otra vez, la baja queda en el historial y puede volver a irse
    { const id = await idOf('w2@x.es'), send = async () => { outbox = []; const r = await post('emails/send-to', { id: tpl.id, ids: [id] }); return [r, outbox.at(-1)]; };
      const card = async () => (await call('GET', 'emails/stats', { cookie, query: { persona: id } })).body, last = async () => (await pool.query('SELECT status, receives, consent_marketing c, tracking_ok t, consent_note FROM subscribers WHERE id = $1', [id])).rows[0];
      const leave = async (html) => call('POST', 'newsletter/baja', { body: { t: /baja\?t=([\w.-]+)/.exec(html)[1], motivo: 'muchos' } });
      const [, first] = await send(); await leave(first.html);
      assert.equal((await last()).status, 'unsubscribed'); assert.match(await card(), /Volver a dar de alta/); assert.match((await send())[0], /Ninguna de esas personas/);
      await post('subscribers/receive', { act: 'on', scope: 'sel', ids: [id] }); assert.equal((await last()).status, 'unsubscribed', 'en lote no se reactiva');
      assert.match(await post('subscribers/status', { id, status: 'active' }), /Vuelve a recibir/);
      { const r = await last(); assert.ok(r.status === 'active' && r.receives && r.c && r.t); assert.match(r.consent_note, /^Reactivado por el administrador el \d\d\/\d\d\/\d{4}\. Aceptó al apuntarse/); }
      assert.match(await post('subscribers/status', { id, status: 'active' }), /no está de baja/);
      { const b = await card(); assert.match(b, /Recibo demasiados emails<div class="mut">Reactivado por el administrador/); assert.doesNotMatch(b, /Volver a dar de alta</); }
      const [said, again] = await send(); assert.match(said, /Enviados 1\./); assert.equal(again.to, 'w2@x.es'); assert.match(again.html, /newsletter\/a\?/);
      await leave(again.html); assert.equal((await last()).status, 'unsubscribed');
      assert.deepEqual((await pool.query('SELECT reactivated_at IS NOT NULL r FROM newsletter_bajas WHERE subscriber_id = $1 ORDER BY id', [id])).rows, [{ r: true }, { r: false }]);
      // Una baja hecha desde el panel también queda anotada al deshacerla
      const w1 = await idOf('w1@x.es'); await post('subscribers/status', { id: w1, status: 'unsubscribed' }); await post('subscribers/status', { id: w1, status: 'active' });
      assert.equal((await pool.query('SELECT 1 FROM newsletter_bajas WHERE subscriber_id = $1 AND reactivated_at IS NOT NULL', [w1])).rowCount, 1); }

    // Calendario: lo que enseña es lo que sale. Fijar manda sobre los vídeos, y las pausas y los días quitados se respetan
    { const { project, loadPlan, queueList, addDays } = await import('../api/_lib/newsletter/schedule.js'), { getConfig } = await import('../api/_lib/newsletter/config.js'), { madrid } = await import('../api/_lib/newsletter/auto.js');
      const saved = (await pool.query('SELECT id FROM email_templates WHERE approved')).rows.map(x => x.id), D = (n) => addDays(madrid().day, n), cal = async (query = {}) => { const r = await call('GET', 'emails/calendar', { cookie, query }); assert.equal(r.status, 200); return r.body; };
      await pool.query(`UPDATE email_campaigns SET auto_day = NULL, started_at = now() - interval '30 days'; UPDATE email_templates SET approved = false; UPDATE videos SET published_at = '2026-01-01'; UPDATE settings SET value = value || '{"since":"2026-02-01T00:00:00Z"}' WHERE key = 'newsletter_auto'`);
      assert.match(await cal(), /cómo quedaría con todas aprobadas/);
      const tid = async (pos) => String((await pool.query('SELECT id FROM email_templates WHERE position = $1 AND kind = \'cola\'', [pos])).rows[0].id);
      await pool.query(`UPDATE email_templates SET approved = true WHERE kind = 'cola' AND position BETWEEN 30 AND 45 AND youtube_id IS NULL`);
      const a = await tid(40), far = await tid(100), subject = async (id) => (await pool.query('SELECT subject FROM email_templates WHERE id = $1', [id])).rows[0].subject;
      assert.match(await post('emails/plan-pin', { template: far, day: D(5) }), /Queda aprobada/); assert.match(await post('emails/plan-pin', { template: a, day: D(7) }), /saldrá el/);
      assert.match(await post('emails/plan-pin', { template: a, day: D(-1) }), /ya ha pasado/); assert.match(await post('emails/plan-pin', { template: a, day: '2027-02-31' }), /Elige una fecha/); assert.match(await post('emails/plan-pin', { template: '999999', day: D(5) }), /no existe/);
      const pins = async () => (await pool.query(`SELECT to_char(day,'YYYY-MM-DD') d, template_id::text t FROM email_plan ORDER BY day`)).rows.map(r => [r.d, r.t]);
      await post('emails/plan-pin', { template: a, day: D(5), from: D(7) }); assert.deepEqual(await pins(), [[D(5), a], [D(7), far]], 'dos fijados se intercambian');
      await post('emails/plan-skip', { day: D(13) }); assert.match(await post('emails/pause-add', { from: D(17), to: D(20) }), /4 días/); assert.match(await post('emails/pause-add', { from: D(20), to: D(17) }), /Revisa las fechas/);
      assert.match(await post('emails/plan-pin', { template: a, day: D(18) }), /en pausa/);
      const cfg = await getConfig(pool), want = project(cfg, await loadPlan(pool, cfg, D(0)), await queueList(pool, { day: D(0) }), D(1), D(25));
      { const body = await cal({ dia: D(5) }); assert.match(body, /class="ev pin"/); assert.match(body, /Soltar/); assert.match(body, /Mover al/); assert.match(await cal({ dia: D(18) }), /está en pausa/); assert.match(await cal({ dia: D(13) }), /Volver a permitir/); assert.match(await cal({ dia: D(6), q: 'batman' }), /Poner este día/); await cal({ mes: '2199-01' }); await cal({ dia: 'x', mes: '9' }); }
      await vid('nuevonuevo9', 'Nueve', new Date(Date.now() - 1000)); await pool.query(`UPDATE videos SET published_at = '2026-01-02' WHERE youtube_id = 'nuevonuevo9'`);
      const got = []; for (let i = 1; i <= 25; i++) { const r = await go(D(i), 18); if (r.campaign) got.push([D(i), r.subject]); else if (i === 18) assert.equal(r.skipped, 'pausa'); }
      assert.deepEqual(got, want.map(e => [e.day, e.t.subject])); assert.ok(got.length >= 5); assert.ok(got.some(([d]) => d === D(5)));
      assert.match(await post('emails/auto', { every: '1', time: '18:30', max: '7' }), /al menos un día/);
      await post('emails/plan-pin', { template: a, day: D(40) }); assert.match(await post('emails/plan-out', { template: a, day: D(40) }), /sale de la cola/); assert.equal((await pins()).some(([d]) => d === D(40)), false);
      assert.match(await post('emails/plan-clear', { day: D(13) }), /vuelve a contar/); assert.match(await post('emails/pause-del', { from: D(17), to: D(20) }), /quitada/); assert.deepEqual((await getConfig(pool)).pauses, []);
      await pool.query('DELETE FROM email_plan'); await pool.query('UPDATE email_templates SET approved = id = ANY($1)', [saved]); await pool.query(`DELETE FROM videos WHERE youtube_id = 'nuevonuevo9'`); outbox = []; }

    // Felicitaciones: salen cada año en su día, con el año que toca, aunque haya pausa, otro email fijado o un vídeo nuevo; nunca entran en la cola
    { const { project, loadPlan, queueList } = await import('../api/_lib/newsletter/schedule.js'), { getConfig, saveConfig } = await import('../api/_lib/newsletter/config.js');
      const before = await getConfig(pool), saved = (await pool.query('SELECT id FROM email_templates WHERE approved')).rows.map(x => x.id), id = async (pos) => String((await pool.query(`SELECT id FROM email_templates WHERE position = $1 AND kind = 'cola'`, [pos])).rows[0].id);
      const tpl = async (w) => (await pool.query('SELECT 1 FROM email_templates t WHERE t.approved AND ' + w)).rowCount;
      await pool.query(`UPDATE email_campaigns SET auto_day = NULL, started_at = now() - interval '30 days'; UPDATE videos SET published_at = '2026-01-01'; UPDATE email_templates SET approved = kind = 'cola' AND youtube_id IS NULL`); assert.equal(await tpl('t.yearly IS NOT NULL'), 3);
      await saveConfig(pool, { on: true, since: '2027-12-01T00:00:00Z', every: 3, max: 3, days: [1, 2, 3, 4, 5, 6, 7], time: '18:30', pauses: [{ from: '2027-12-24', to: '2028-01-01' }] });
      const course = await id(51), other = await id(50);
      await pool.query(`INSERT INTO email_plan (day, template_id) VALUES ('2028-01-02', $1), ('2028-01-05', $2)`, [course, other]);
      const cfg = await getConfig(pool), want = project(cfg, await loadPlan(pool, cfg, '2027-12-24'), await queueList(pool, { day: '2027-12-24' }), '2027-12-24', '2028-01-12').map(e => [e.day, e.t.subject]);
      const run = async (days) => { const got = []; for (const d of days) { const r = await go(d, 18); if (r.campaign) got.push([d, r.subject]); } return got; };
      const days = Array.from({ length: 20 }, (_, i) => new Date(Date.parse('2027-12-24T12:00:00Z') + i * 864e5).toISOString().slice(0, 10)), got = await run(days);
      assert.deepEqual(got.map(g => g[0]), ['2027-12-24', '2027-12-31', '2028-01-02', '2028-01-05', '2028-01-08', '2028-01-11']); assert.deepEqual(got, want);
      assert.deepEqual([0, 1, 3].map(i => got[i][1]), ['Feliz Navidad', 'Feliz 2028', 'Esta noche vienen los Reyes']);
      assert.deepEqual(await run(days), [], 'el mismo día no sale otro');
      const { rows: [nye] } = await pool.query(`SELECT body FROM email_campaigns WHERE auto_day = '2027-12-31'`); assert.match(nye.body, /se quedan en 2027/); assert.match(nye.body, /Para 2028/); assert.doesNotMatch(nye.body, /\{año|solo|3,99/, 'la oferta no se repite otros años');
      await saveConfig(pool, { pauses: [] }); assert.equal((await run(['2028-12-31']))[0][1], 'Feliz 2029', 'al año siguiente vuelve a salir');
      assert.equal((await queueList(pool, { day: '2028-02-01', all: true })).some(t => /Navidad|Feliz|Reyes/.test(t.subject)), false);
      assert.match(await post('emails/plan-pin', { template: await id(9001), day: '2029-01-10' }), /salen solas/); assert.match(await post('emails/plan-pin', { template: other, day: '2029-01-05' }), /sale una felicitación/);
      const page = async (dia) => (await call('GET', 'emails/calendar', { cookie, query: { dia } })).body; assert.match(await page('2029-01-05'), /todos los años/);
      await post('emails/plan-skip', { day: '2029-01-05' }); assert.match(await page('2029-01-05'), /Volver a permitir/);
      assert.match((await call('GET', 'emails/templates', { cookie, query: { q: 'uvas' } })).body, /cada 31\/12/);
      const prev = (await call('GET', 'emails/preview', { cookie, query: { t: await id(9002) } })).body; assert.doesNotMatch(prev, /\{año|\{solo|\{\/solo/); assert.equal(/3,99/.test(prev), new Date().getFullYear() === 2026); assert.equal(/Únete al taller/.test(prev), new Date().getFullYear() !== 2026);
      await pool.query('DELETE FROM email_plan'); await pool.query(`UPDATE email_campaigns SET auto_day = NULL, started_at = now() - interval '30 days'`); await pool.query('UPDATE email_templates SET approved = id = ANY($1)', [saved]); await saveConfig(pool, before); outbox = []; }

    // Ritmo: de uno en uno, con pausa, aunque dos procesos lo intenten a la vez; se puede parar, seguir y cancelar
    { await pool.query(`INSERT INTO subscribers (email, first_name, source, consent_marketing) SELECT 'r' || g || '@x.es', 'R', 'ritmo', true FROM generate_series(1, 6) g`);
      const ids = (await pool.query(`SELECT id FROM subscribers WHERE source = 'ritmo' ORDER BY id`)).rows.map(r => String(r.id)); let woken = 0, times = [];
      setMailTransport(async (m) => { times.push([m.to, Date.now()]); await new Promise(r => setTimeout(r, 20)); times.at(-1).push(Date.now()); }); PACE.gapMs = 150; setWaker(() => { woken++; });
      assert.match(await post('emails/send-to', { id: tpl.id, ids }), /En marcha: 6 personas, de uno en uno/); assert.equal(woken, 1); assert.equal(times.length, 0, 'el panel no espera al envío');
      assert.match(await post('emails/send-to', { id: tpl.id, ids }), /pendiente de salir/, 'un doble clic no lo manda dos veces');
      const c = (await pool.query(`SELECT id FROM email_campaigns WHERE status = 'sending'`)).rows; assert.equal(c.length, 1); const cid = String(c[0].id);
      await new Promise(r => setTimeout(r, 160));
      assert.equal((await Promise.all([sendNext(pool), sendNext(pool), sendNext(pool)])).filter(r => r.sent).length, 1, 'tres a la vez: sale uno');
      await Promise.all([processCampaigns(pool, 400), processCampaigns(pool, 400)]);
      for (let i = 1; i < times.length; i++) assert.ok(times[i][1] - times[i - 1][2] >= 145, `pausa de ${times[i][1] - times[i - 1][2]} ms`);
      const before = times.length; assert.ok(before >= 2 && before < 6);
      { const { body } = await call('GET', 'emails', { cookie, query: { parte: 'envio' } }); assert.match(body, new RegExp(`<b>${before} de 6</b> enviados`)); assert.match(body, /data-live/); assert.doesNotMatch(body, /Escribir un email/); }
      assert.match(await post('emails/stop', { id: cid }), /Parado/); await new Promise(r => setTimeout(r, 160)); assert.equal((await sendNext(pool)).wait, null); assert.equal(times.length, before);
      assert.match(await post('emails/resume', { id: cid }), /En marcha/); assert.equal(woken, 2); await sendNext(pool); assert.equal(times.length, before + 1);
      await post('emails/stop', { id: cid }); assert.match(await post('emails/cancel', { id: cid }), new RegExp(`${5 - before} se quedan sin enviar`));
      assert.equal(new Set(times.map(x => x[0])).size, times.length, 'nadie dos veces');
      // Tope por hora: espera justo hasta que se libera el hueco
      PACE.gapMs = 0; PACE.hourly = 3; await post('emails/send-to', { id: tpl.id, ids }); { const r = await sendNext(pool); assert.equal(r.stopped, 'cupo'); assert.ok(r.wait > 3000000 && r.wait <= 3602000); } PACE.hourly = 400;
      // Si el buzón llega a su cupo, nadie se pierde aunque se reintente muchas veces
      setMailTransport(async () => { throw Object.assign(new Error('450 Mail send limit exceeded.'), { responseCode: 450 }); });
      for (let i = 0; i < 40; i++) await sendNext(pool);
      { const { rows: [r] } = await pool.query(`SELECT count(*) FILTER (WHERE status = 'failed')::int malos, max(attempts)::int veces FROM email_deliveries WHERE error LIKE '%limit exceeded%'`); assert.equal(r.malos, 0); assert.ok(r.veces > 3); }
      // Tampoco si no se llega a conectar con el servidor: ni se pierde el email ni se retira a la persona
      setMailTransport(async () => { throw Object.assign(new Error('El servidor de correo no responde'), { command: 'CONN' }); });
      for (let i = 0; i < 80; i++) assert.equal((await sendNext(pool)).wait, 600000);
      setMailTransport(async () => { throw new Error('fallo raro'); }); await sendNext(pool);
      { const { rows: [r] } = await pool.query(`SELECT count(*) FILTER (WHERE d.status = 'failed')::int malos, count(*) FILTER (WHERE d.status = 'pending')::int esperan, count(d.bounce)::int rechazos, count(*) FILTER (WHERE s.status <> 'active')::int fuera FROM email_deliveries d JOIN subscribers s ON s.id = d.subscriber_id WHERE d.campaign_id = (SELECT max(id) FROM email_campaigns WHERE status = 'sending')`); assert.deepEqual(r, { malos: 1, esperan: 5, rechazos: 0, fuera: 0 }); }
      await pool.query(`DELETE FROM email_campaigns WHERE status = 'sending'; DELETE FROM subscribers WHERE source = 'ritmo'`);
      await post('emails/save', { subject: 'B1', body: 'x' }); await post('emails/save', { subject: 'B2', body: 'x' });
      { const { rows } = await pool.query(`SELECT id FROM email_campaigns WHERE status = 'draft'`); assert.match(await post('emails/delete', { ids: rows.map(r => String(r.id)) }), new RegExp(`${rows.length} borradores borrados`)); }
      setWaker(null); setMailTransport(async (m) => { outbox.push(m); }); }

    // Rebotes: un aviso del buzón marca el último envío; uno por la dirección retira a la persona, uno por spam no
    const { collectBounces, setMailboxReader } = await import('../api/_lib/newsletter/bounces.js');
    process.env.SMTP_USER ||= 'pruebas@x.es'; process.env.SMTP_PASS ||= 'x';
    const { rows: [who] } = await pool.query(`INSERT INTO subscribers (email, source, status, consent_marketing) VALUES ('rebota@x.es','prueba','active',true) RETURNING id`);
    const { rows: cs } = await pool.query('SELECT id FROM email_campaigns ORDER BY id LIMIT 3');
    for (const [i, { id }] of cs.entries()) await pool.query(`INSERT INTO email_deliveries (campaign_id, subscriber_id, status, attempted_at) VALUES ($1, $2, 'sent', now() - make_interval(hours => $3))`, [id, who.id, i + 1]);
    const bounce = async (status) => { setMailboxReader(async () => ({ mails: [`Final-Recipient: rfc822; Rebota@x.es\r\nAction: failed\r\nStatus: ${status}\r\nDiagnostic-Code: smtp; <b>no</b>\r\n`, 'Hola'], validity: '1', uid: 5 })); const r = await collectBounces(pool); return [r.bounced, (await pool.query('SELECT status FROM subscribers WHERE id = $1', [who.id])).rows[0].status]; };
    assert.deepEqual(await bounce('5.7.1'), [1, 'active']);
    await pool.query(`UPDATE email_deliveries SET attempted_at = now() - interval '3 days' WHERE subscriber_id = $1 AND status = 'failed'`, [who.id]); // el rechazo por spam queda como el más antiguo
    // Un rechazo sin motivo claro retira a la persona, salvo que ese día les pase a tres o más
    await pool.query(`UPDATE email_deliveries SET bounce = NULL WHERE bounce = 'otro'`);
    const { rows: many } = await pool.query(`INSERT INTO subscribers (email, source, status, consent_marketing) SELECT 'raro' || g || '@x.es', 'prueba', 'active', true FROM generate_series(1, 3) g RETURNING id`);
    const { retireIfDead } = await import('../api/_lib/newsletter/bounces.js');
    const out = [];
    for (const { id } of many) { await pool.query(`INSERT INTO email_deliveries (campaign_id, subscriber_id, status, bounce, attempted_at) VALUES ($1, $2, 'failed', 'otro', now())`, [cs[0].id, id]); await retireIfDead(pool, id); out.push((await pool.query('SELECT status FROM subscribers WHERE id = $1', [id])).rows[0].status); }
    assert.deepEqual(out, ['bounced', 'bounced', 'active']);
    assert.deepEqual(await bounce('5.1.1'), [1, 'bounced']);
    { const { body } = await call('GET', 'emails/stats', { cookie }); assert.match(body, /Por qué no llegaron/); assert.match(body, /La dirección no existe/); }
    { const { body } = await call('GET', 'emails/stats', { cookie, query: { persona: String(who.id) } }); assert.match(body, /ya no se le envía/); assert.match(body, /&lt;b&gt;no/); }
    { const { rows: [r] } = await pool.query('SELECT id FROM subscribers WHERE email = $1', [mail.to]); const { body } = await call('GET', 'emails/stats', { cookie, query: { persona: String(r.id) } }); assert.match(body, /hVCS-uyGflk/); assert.match(body, /Recibo demasiados emails/); }
    // Eliminar de una vez las que fallan: ni se envía a nadie más ni vuelven a entrar al importar
    { const { rows: [{ n }] } = await pool.query(`SELECT count(*)::int n FROM subscribers WHERE status = 'bounced'`), all = async () => (await pool.query('SELECT count(*)::int n FROM subscribers')).rows[0].n, had = await all();
      assert.match((await call('GET', 'subscribers', { cookie, query: { st: 'falla' } })).body, new RegExp(`Eliminar las ${n} direcciones que fallan[^]*rebota@x\\.es`));
      assert.match(await post('subscribers/purge', { expect: String(n + 1) }), /La lista ha cambiado/); assert.equal(await all(), had);
      assert.match(await post('subscribers/purge', { expect: String(n) }), new RegExp(`${n} direcciones eliminadas`)); assert.equal(await all(), had - n);
      assert.match(await post('emails/import', { ok: 'on', note: 'prueba', rows: 'Nombre\tEmail\nR\tRebota@x.es\nN\tnueva@x.es' }), /1 contactos listos.*1 se habían dado de baja o su dirección falla/); assert.equal(await all(), had - n + 1);
      assert.doesNotMatch((await call('GET', 'subscribers', { cookie })).body, /subscribers\/purge/); }
    { // Editar plantillas en el editor: abrir y guardar cualquiera deja el email igual, y sus marcas y su tipo no se pierden.
      const { BLOCKS_JS } = await import('../api/_lib/newsletter/editorUi.js'); const { bodyToHtml } = await import('../api/_lib/newsletter/core.js');
      const blocks = new Function(`${BLOCKS_JS};return {parse,write}`)(), marks = (x) => (x.match(/\{[^}\n]*\}/g) || []).join();
      const all = (await pool.query('SELECT * FROM email_templates ORDER BY id')).rows; assert.ok(all.length > 500);
      for (const t of all) { const again = blocks.parse(t.body).map(b => blocks.write(b, true)).join('\n\n'); assert.equal(bodyToHtml(again, { members: 'M' }), bodyToHtml(t.body, { members: 'M' }), `plantilla ${t.id}`); assert.equal(marks(again), marks(t.body), `marcas de la plantilla ${t.id}`); }
      const year = all.find(t => t.yearly && /\{solo \d{4}\}/.test(t.body)), vid = all.find(t => t.kind === 'video1'), plain = all.find(t => t.kind === 'cola' && !t.yearly && t.image);
      const page = (await call('GET', 'emails/editor', { cookie, query: { tpl: String(year.id), back: '/admin/emails/templates?q=feliz&pg=2' } })).body;
      assert.match(page, /action="\/admin\/emails\/template-save"/); assert.match(page, /\{solo \d{4}\}/, 'se abre el texto tal cual, con sus marcas'); assert.match(page, /href="\/admin\/emails\/templates\?q=feliz&amp;pg=2"/); assert.match(page, /no se cambia aquí/);
      assert.match((await call('GET', 'emails/editor', { cookie, query: { tpl: String(year.id), back: 'https://evil.test/' } })).body, /class="back" href="\/admin\/emails\/templates"/);
      assert.match((await call('GET', 'emails/editor', { cookie, query: { tpl: '99999999' } })).body, /no existe/);
      const pv = (await call('POST', 'emails/render', { cookie, body: { csrf: csrfFor(token), tpl: String(year.id), subject: year.subject, body: 'Feliz {año}\n\n{solo 1999}viejo{/solo}', image: '/email/otra.jpg' } })).body;
      assert.match(pv, /Feliz 20\d\d/); assert.doesNotMatch(pv, /viejo|\{solo|otra\.jpg/); assert.match(pv, /fiestas-/); assert.match(pv, /<title>[^<{]+<\/title>/); assert.match(pv, /Que tengas un buen día/);
      const save = (t, extra) => post('emails/template-save', { from: 'editor', id: String(t.id), subject: t.subject, preheader: t.preheader, body: t.body, image: t.image || '', youtube_id: t.youtube_id || '', ...extra });
      const row = async (t) => (await pool.query('SELECT * FROM email_templates WHERE id = $1', [t.id])).rows[0], same = (a, b) => ['subject', 'preheader', 'body', 'image', 'youtube_id', 'approved', 'yearly', 'kind', 'position', 'family', 'topic', 'discarded'].forEach(k => assert.deepEqual(a[k], b[k], k));
      for (const t of [year, vid, plain, ...all.filter(x => x.kind === 'unica')]) { assert.match(await save(t), new RegExp(`^/admin/emails/editor\\?tpl=${t.id}&back=.*Plantilla guardada`)); same(await row(t), t); }
      await save(year, { image: '/email/otra.jpg' }); assert.equal((await row(year)).image, year.image, 'la imagen de una felicitación no se cambia');
      await save(vid, { youtube_id: 'abcdefghijk' }); assert.equal((await row(vid)).youtube_id, vid.youtube_id, 'el vídeo de las de vídeo nuevo no se fija');
      await save(plain, { image: '/email/otra.jpg', youtube_id: 'abcdefghijk', body: 'Nuevo\n\n{video}' }); { const r = await row(plain); assert.equal(r.image, '/email/otra.jpg'); assert.equal(r.youtube_id, 'abcdefghijk'); assert.equal(r.body, 'Nuevo\n\n{video}'); }
      await save(plain); same(await row(plain), plain);
      assert.match(await save(plain, { body: ' ' }), /Falta el asunto o el mensaje/); same(await row(plain), plain); }
    for (const { id: tid, kind } of (await pool.query('SELECT id, kind FROM email_templates')).rows) assert.match((await call('GET', 'emails/preview', { cookie, query: { t: tid } })).body, !kind.startsWith('video') ? /Hola, Alfonso/ : /Vídeo|vídeo/);
    { const r = await call('GET', 'emails/preview', { cookie, query: { t: '1' } }); assert.match(r.headers['content-security-policy'], /frame-ancestors 'self'/); assert.equal(r.headers['x-frame-options'], 'SAMEORIGIN'); assert.match((await call('GET', 'emails', { cookie })).headers['content-security-policy'], /frame-ancestors 'none'/); }
  });
}
