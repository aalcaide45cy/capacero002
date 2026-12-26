// api/_lib/newsletter/handler.js - Rutas públicas de la newsletter: alta, confirmación y baja.
// Se sirve desde api/admin.js (p=newsletter/...) para no añadir otra función.
import crypto from 'node:crypto';
import { hmac, randomToken, sha256 } from '../adminSecurity.js';
import { mailConfigured, sendMail } from '../mail.js';
import { GUIDE_FILE, guideKeyOk, guideLink, INTERESTS, MAIL_BASE, cleanEmail, confirmEmail, esc, oneLine, TEST_ID, UNSUB_REASONS, readTrack, readUnsubToken } from './core.js';
import { addCounts, placeOf } from './signupStats.js';
import { wake } from './campaigns.js';
import { enqueue } from './guide.js';
import { confirmVisit, countryName, laterVisit, markVisit, placeOfVisit, visitId } from './guideVisits.js';
import { confirmTrail, openTrail } from './webTrail.js';
import { badEmail } from '../emailDomain.js';
import { CAMPAIGN_SOURCE } from '../../../src/campaign/model.js';
import { campaignId, countStep } from '../campaigns/store.js';
import { CONSENT_COPY, GUIDE_LINK_SOURCE, GUIDE_SOURCE, LINE_HOOKS } from '../../../src/utils/newsletterCopy.js';
import { JOIN_URL } from '../access/core.js';
import { ORIGINS } from '../origins.js';

const clientIp = (req) => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'desconocida';

// Confirma solo al abrirse la página en un navegador: los filtros de correo que visitan el enlace no confirman por la persona. Sin JavaScript queda el botón.
const AUTO_SUBMIT = "(function(){function go(){if(document.visibilityState!=='visible')return;document.removeEventListener('visibilitychange',go);document.forms[0].submit()}document.addEventListener('visibilitychange',go);go()})()";

function html(res, title, body, status = 200, script = '') {
  const scriptSrc = script ? ` script-src 'sha256-${crypto.createHash('sha256').update(script).digest('base64')}';` : '';
  res.setHeader('Content-Security-Policy', `default-src 'none'; style-src 'unsafe-inline';${scriptSrc} base-uri 'none'; form-action 'self'; frame-ancestors 'none'`);
  res.status(status).setHeader('Content-Type', 'text/html; charset=utf-8').send(
    `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)} · Capa Cero 3D</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#09090b;color:#f4f4f5;font:16px/1.5 system-ui,sans-serif;padding:20px;box-sizing:border-box}main{max-width:440px;background:#18181b;border:1px solid #27272a;border-radius:16px;padding:28px}h1{font-size:20px;margin:0 0 10px}p{color:#a1a1aa}a{color:#38bdf8}label{display:flex;gap:10px;align-items:center;padding:9px 0;color:#e4e4e7;cursor:pointer}input[type=radio]{width:18px;height:18px;margin:0;accent-color:#0ea5e9}textarea{width:100%;box-sizing:border-box;margin:8px 0 16px;padding:10px 12px;background:#09090b;color:#f4f4f5;border:1px solid #3f3f46;border-radius:10px;font:inherit}button{background:#0ea5e9;color:#04121c;font:inherit;font-weight:600;border:0;padding:11px 18px;border-radius:10px;cursor:pointer}</style></head><body><main><h1>${esc(title)}</h1>${body}<p><a href="/">Ir a la web</a></p></main>${script ? `<script>${script}</script>` : ''}</body></html>`);
}

async function subscribe(pool, req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const origin = String(req.headers.origin || '');
  if (!ORIGINS.test(origin)) return res.status(403).json({ ok: false });
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
  if (!b || typeof b !== 'object') return res.status(400).json({ ok: false });
  if (b.website) return res.status(200).json({ ok: true }); // campo trampa: solo lo rellenan los bots
  const email = cleanEmail(b.email), name = oneLine(b.name, 80);
  if (!email || !name || b.consent !== true) return res.status(400).json({ ok: false, error: 'datos' });
  // Un robot envía al instante o sin este dato. El formulario espera lo que falte, así que a una persona no le afecta.
  if (!(Number(b.elapsed) >= 2000)) return res.status(400).json({ ok: false, error: 'robot' });
  if (!mailConfigured()) return res.status(503).json({ ok: false, error: 'correo' });

  const ipHash = hmac(clientIp(req), 'newsletter-ip');
  const { rows: recent } = await pool.query(
    `SELECT count(*) FILTER (WHERE ip_hash = $1 AND created_at > now() - interval '1 hour')::int by_ip,
            count(*) FILTER (WHERE lower(email) = $2 AND created_at > now() - interval '1 day')::int by_email,
            (SELECT count(*) FROM newsletter_requests WHERE created_at > now() - interval '1 hour')::int by_all
     FROM newsletter_requests WHERE created_at > now() - interval '1 day' AND (ip_hash = $1 OR lower(email) = $2)`, [ipHash, email]);
  // El tope general protege la reputación del buzón si un robot entra desde muchas IP.
  if (recent[0].by_ip >= 5 || recent[0].by_all >= 100) return res.status(429).json({ ok: false, error: 'limite' });
  // Tope por dirección para que nadie use el formulario para llenar el buzón de otro. La respuesta no lo revela.
  if (recent[0].by_email >= 3) return res.status(200).json({ ok: true });

  if (await badEmail(email)) return res.status(400).json({ ok: false, error: 'email' });

  const interests = INTERESTS.filter(i => Array.isArray(b.interests) && b.interests.includes(i));
  const { country } = placeOfVisit(req.headers);
  const token = randomToken(32), campaign = b.source === CAMPAIGN_SOURCE ? campaignId(b.campaign?.id) : null;
  const { rows } = await pool.query(
    `INSERT INTO newsletter_requests (email, first_name, interests, source, token_hash, ip_hash, tracking, hook, counted, visit, campaign_id, country) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
    [email, name, interests, oneLine(b.source, 60) || 'web', sha256(token), ipHash, b.tracking === true, LINE_HOOKS.includes(b.hook) ? b.hook : null, b.counted === true, visitId(b.visit?.id), campaign, country ? countryName(country) : null]);
  try {
    await sendMail({ to: email, ...confirmEmail(`${MAIL_BASE}/newsletter/confirmar?t=${token}`, { course: interests.includes('curso'), guide: [GUIDE_SOURCE, GUIDE_LINK_SOURCE, CAMPAIGN_SOURCE].includes(b.source) }) });
  } catch (err) {
    console.error('newsletter confirm mail error:', err.message);
    await pool.query('DELETE FROM newsletter_requests WHERE id = $1', [rows[0].id]);
    return res.status(502).json({ ok: false, error: 'correo' });
  }
  await openTrail(pool, req, b.trail, rows[0].id).catch(err => console.error('web trail error:', err.message));
  if (campaign && b.counted === true) await countStep(pool, campaign, 'sent', b.campaign.device).catch(err => console.error('campaign stats error:', err.message));
  if (b.visit) await markVisit(pool, req, b.visit, 'sent').catch(err => console.error('guide visit error:', err.message));
  return res.status(200).json({ ok: true });
}

const tokenOf = (req) => String(req.query.t || req.body?.t || '');
const tokenForm = (action, token, label) => `<form method="post" action="/newsletter/${action}"><input type="hidden" name="t" value="${esc(token)}"><button>${label}</button></form>`;

/** Con GET solo se muestra el botón: los antivirus de correo abren los enlaces y confirmarían (o darían de baja) solos. */
async function confirm(pool, req, res) {
  const token = tokenOf(req);
  const { rows } = await pool.query(`SELECT * FROM newsletter_requests WHERE token_hash = $1 AND created_at > now() - interval '7 days'`, [sha256(token)]);
  const r = rows[0];
  if (!r) return html(res, 'Enlace caducado', '<p>Este enlace ya no vale. Vuelve a apuntarte desde la web y te enviaremos otro.</p>', 404);
  if (r.confirmed_at) return html(res, 'Suscripción confirmada', '<p>Ya habías confirmado este correo. No tienes que hacer nada más.</p>');
  if (req.method !== 'POST') return html(res, 'Confirmando tu suscripción…', `<p>Vas a recibir las novedades de Capa Cero 3D en <b>${esc(r.email)}</b>.</p><p>Si esta página no cambia sola, pulsa el botón.</p>${tokenForm('confirmar', token, 'Confirmar')}`, 200, AUTO_SUBMIT);
  const { rows: [s] } = await pool.query(
    `WITH req AS (UPDATE newsletter_requests SET confirmed_at = now() WHERE id = $1 AND confirmed_at IS NULL RETURNING *)
     INSERT INTO subscribers (email, first_name, interests, source, status, consent_marketing, consent_note, consent_at, guide_at, tracking_ok, tracking_note, tracking_at, visit, country)
     SELECT email, first_name, interests, source, 'active', true, $2, now(), now(), tracking, CASE WHEN tracking THEN $3 END, CASE WHEN tracking THEN now() END, visit, country FROM req
     ON CONFLICT (lower(email)) DO UPDATE SET status = 'active', receives = true, consent_marketing = true, consent_note = EXCLUDED.consent_note, consent_at = now(), unsubscribed_at = NULL, guide_at = coalesce(subscribers.guide_at, now()),
       tracking_ok = EXCLUDED.tracking_ok, tracking_note = EXCLUDED.tracking_note, tracking_at = EXCLUDED.tracking_at,
       visit = coalesce(EXCLUDED.visit, subscribers.visit), country = coalesce(nullif(subscribers.country, ''), EXCLUDED.country),
       first_name = coalesce(subscribers.first_name, EXCLUDED.first_name),
       interests = ARRAY(SELECT DISTINCT unnest(subscribers.interests || EXCLUDED.interests))
     RETURNING id`,
    [r.id, `Formulario web con confirmación por email: «${CONSENT_COPY}»`, `Formulario web: «${CONSENT_COPY}»`]);
  const place = placeOf(r.source), hook = r.hook || '';
  await addCounts(pool, ['total', ...(r.counted ? ['confirm'] : [])].map(step => ({ place, step, hook }))).catch(err => console.error('newsletter stats error:', err.message));
  if (s && r.campaign_id) await Promise.all(['total', ...(r.counted ? ['confirm'] : [])].map(step => countStep(pool, r.campaign_id, step))).catch(err => console.error('campaign stats error:', err.message));
  // Desde aquí la visita va con el suscriptor y se borra con su baja: que no quede copia en sus peticiones.
  if (r.visit) await Promise.all([confirmVisit(pool, r.visit), pool.query('UPDATE newsletter_requests SET visit = NULL WHERE lower(email) = lower($1)', [r.email])]).catch(err => console.error('guide visit error:', err.message));
  if (s) await confirmTrail(pool, r.id, s.id).catch(err => console.error('web trail error:', err.message));
  // Si algo falla aquí, el alta ya está hecha: la tarea programada retoma lo que quede en cola.
  const guide = s && await enqueue(pool, 'guia1', [s.id]).catch(err => { console.error('newsletter guide error:', err); return 0; });
  if (guide) {
    await wake().catch(err => console.error('newsletter wake error:', err));
    return html(res, '¡Listo! La guía va de camino', '<p>Te llega por email en un par de minutos. ¿No la ves? Mira en la carpeta de spam.</p>');
  }
  return html(res, '¡Listo, ya estás dentro!', '<p>Te escribiremos cuando haya novedades. Puedes darte de baja desde cualquier email.</p>');
}

/** La baja se apunta al último email recibido, para saber cuál la provocó. */
const unsubscribeById = (db, id, reason = null, comment = null) => db.query(
  `WITH u AS (UPDATE subscribers SET status = 'unsubscribed', consent_marketing = false, tracking_ok = false, visit = NULL, unsubscribed_at = now() WHERE id = $1 AND status <> 'unsubscribed' RETURNING id),
   trail AS (DELETE FROM web_trails t USING u WHERE t.subscriber_id = u.id),
   why AS (INSERT INTO newsletter_bajas (subscriber_id, reason, comment) SELECT id, $2, $3 FROM u)
   INSERT INTO email_events (delivery_id, type) SELECT d.id, 'unsub' FROM u JOIN email_deliveries d ON d.subscriber_id = u.id AND d.status = 'sent' ORDER BY d.attempted_at DESC LIMIT 1`, [id, reason, comment]);

/** Enlace de un email de prueba: da de baja a un suscriptor inventado y lo deshace todo. ¿Ha funcionado? */
async function rehearseUnsubscribe(pool, reason, comment) {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const { rows: [s] } = await db.query(`INSERT INTO subscribers (email, status, consent_marketing) VALUES ('prueba-' || gen_random_uuid() || '@example.invalid', 'active', true) RETURNING id`);
    await unsubscribeById(db, s.id, reason, comment);
    const { rows } = await db.query(`SELECT 1 FROM subscribers s JOIN newsletter_bajas b ON b.subscriber_id = s.id WHERE s.id = $1 AND s.status = 'unsubscribed' AND NOT s.consent_marketing
      AND b.reason IS NOT DISTINCT FROM $2 AND b.comment IS NOT DISTINCT FROM $3`, [s.id, reason, comment]);
    return rows.length === 1;
  } finally {
    await db.query('ROLLBACK').catch(() => {});
    db.release();
  }
}

/** El motivo es opcional y el botón está siempre a la vista: si la baja cuesta, la gente marca el email como spam. */
const unsubForm = (token) => `<p>Si te das de baja, dejarás de recibir los trucos y los avisos de vídeos nuevos. Antes de irte, ¿me cuentas por qué? Me ayuda a mejorar. Es opcional.</p>
<form method="post" action="/newsletter/baja"><input type="hidden" name="t" value="${esc(token)}">${Object.entries(UNSUB_REASONS).map(([k, v]) => `<label><input type="radio" name="motivo" value="${k}">${v}</label>`).join('')}
<textarea name="comentario" rows="2" maxlength="500" aria-label="Cuéntame más" placeholder="Cuéntame más, si quieres"></textarea><button>Darme de baja</button></form>`;

async function unsubscribe(pool, req, res) {
  const token = tokenOf(req);
  const id = readUnsubToken(token);
  if (!id) return html(res, 'Enlace no válido', '<p>Usa el enlace «Darme de baja» que aparece al final de cualquiera de nuestros emails.</p>', 404);
  if (req.method !== 'POST') return html(res, '¿Te vas?', unsubForm(token));
  const reason = Object.hasOwn(UNSUB_REASONS, String(req.body?.motivo)) ? req.body.motivo : null, comment = oneLine(req.body?.comentario, 500) || null;
  if (id === TEST_ID) {
    if (!await rehearseUnsubscribe(pool, reason, comment)) throw new Error('la baja de prueba no ha funcionado');
    return html(res, 'La baja funciona', '<p>Este enlace venía en un email de prueba, así que no se ha dado de baja a nadie ni se ha guardado el motivo. En los emails de verdad, aquí termina la suscripción.</p>');
  }
  await unsubscribeById(pool, id, reason, comment);
  return html(res, 'Baja hecha', `<p>No recibirás más emails.${reason || comment ? ' Gracias por contarme el motivo.' : ''} Puedes volver a apuntarte cuando quieras.</p>`);
}

const PIXEL = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
/** Solo si el permiso sigue en pie: un email ya enviado conserva su píxel aunque después se retire. Se guarda como mucho un suceso igual por minuto y envío, para que nadie infle los datos recargando. */
const addEvent = (pool, id, type, url = null) => pool.query(
  `INSERT INTO email_events (delivery_id, type, url) SELECT d.id, $2, $3 FROM email_deliveries d JOIN subscribers s ON s.id = d.subscriber_id AND s.tracking_ok WHERE d.id = $1
     AND NOT EXISTS (SELECT 1 FROM email_events WHERE delivery_id = $1 AND type = $2 AND url IS NOT DISTINCT FROM $3 AND at > now() - interval '1 minute')`, [id, type, url]);

async function opened(pool, req, res) {
  const id = readTrack(req.query.d);
  if (id && req.method === 'GET') await Promise.all([addEvent(pool, id, 'open'), id !== TEST_ID && laterVisit(pool, id)]).catch(err => console.error('newsletter open error:', err.message));
  return res.status(200).setHeader('Content-Type', 'image/gif').send(PIXEL);
}

async function clicked(pool, req, res) {
  const url = String(req.query.u || '');
  const id = readTrack(req.query.d, url);
  if (!id || !url.startsWith('https://')) return html(res, 'Enlace no válido', '', 404);
  // Si la base de datos falla, la persona llega igual a su enlace.
  if (req.method === 'GET') await addEvent(pool, id, 'click', url.slice(0, 500)).catch(err => console.error('newsletter click error:', err.message));
  if (req.method === 'GET' && id !== TEST_ID) await laterVisit(pool, id, { got: url === guideLink(), levels: url === JOIN_URL }).catch(err => console.error('guide visit error:', err.message));
  // La descarga desde un email de prueba se avisa, para que no cuente.
  return res.status(302).setHeader('Location', id === TEST_ID && url === guideLink() ? `${url}&prueba=1` : url).end();
}

/** Descarga de la guía. El total cuenta todas; qué persona la descarga se sabe por el clic de su email. */
async function guide(pool, req, res) {
  if (!guideKeyOk(req.query.k)) return res.status(302).setHeader('Location', '/guia').end();
  if (req.method === 'GET' && !req.query.prueba) await addCounts(pool, [{ place: 'guia', step: 'download', hook: '' }]).catch(err => console.error('newsletter guide error:', err.message));
  return res.status(302).setHeader('Location', `${GUIDE_FILE}?k=${req.query.k}`).end();
}

/** La página /guia avisa de que se ha abierto y de que han empezado a escribir. */
async function visited(pool, req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  if (!ORIGINS.test(String(req.headers.origin || ''))) return res.status(403).end();
  const b = req.body;
  if (!b || typeof b !== 'object' || !visitId(b.id)) return res.status(400).end();
  await markVisit(pool, req, b, b.step === 'fill' ? 'fill' : 'view');
  return res.status(204).end();
}

export async function newsletterHandler(req, res, route, { pool }) {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const sub = route.replace(/^newsletter\/?/, '');
  try {
    if (sub === 'alta') return await subscribe(pool, req, res);
    if (sub === 'a') return await opened(pool, req, res);
    if (sub === 'c') return await clicked(pool, req, res);
    if (sub === 'visita') return await visited(pool, req, res);
    if (sub === 'guia') return await guide(pool, req, res);
    if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).end();
    if (sub === 'confirmar') return await confirm(pool, req, res);
    if (sub === 'baja') return await unsubscribe(pool, req, res);
    return html(res, 'Página no encontrada', '', 404);
  } catch (err) {
    console.error('newsletter error:', err);
    return sub === 'alta' ? res.status(500).json({ ok: false }) : html(res, 'Algo ha fallado', '<p>Inténtalo de nuevo en unos minutos.</p>', 500);
  }
}

/** Limpieza: las altas sin confirmar se borran a los 30 días. */
export const purgeRequests = (pool) => pool.query(`DELETE FROM newsletter_requests WHERE created_at < now() - interval '30 days'`);
