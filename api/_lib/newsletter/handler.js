// api/_lib/newsletter/handler.js - Rutas públicas de la newsletter: alta, confirmación y baja.
// Se sirve desde api/admin.js (p=newsletter/...) para no añadir otra función de Vercel (límite de 12).
import { hmac, randomToken, sha256 } from '../adminSecurity.js';
import { mailConfigured, sendMail } from '../mail.js';
import { INTERESTS, SITE, cleanEmail, confirmEmail, esc, oneLine, readUnsubToken } from './core.js';

const ORIGINS = /^https:\/\/((www\.)?capacero3d\.com|capacero002b[a-z0-9-]*\.vercel\.app)$/;
const clientIp = (req) => String(req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'desconocida';

function html(res, title, body, status = 200) {
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  res.status(status).setHeader('Content-Type', 'text/html; charset=utf-8').send(
    `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)} · Capa Cero 3D</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#09090b;color:#f4f4f5;font:16px/1.5 system-ui,sans-serif;padding:20px;box-sizing:border-box}main{max-width:440px;background:#18181b;border:1px solid #27272a;border-radius:16px;padding:28px}h1{font-size:20px;margin:0 0 10px}p{color:#a1a1aa}a{color:#38bdf8}button{background:#0ea5e9;color:#04121c;font:inherit;font-weight:600;border:0;padding:11px 18px;border-radius:10px;cursor:pointer}</style></head><body><main><h1>${esc(title)}</h1>${body}<p><a href="/">Ir a la web</a></p></main></body></html>`);
}

async function subscribe(pool, req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const origin = String(req.headers.origin || '');
  if (!ORIGINS.test(origin)) return res.status(403).json({ ok: false });
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
  if (!b || typeof b !== 'object') return res.status(400).json({ ok: false });
  if (b.website) return res.status(200).json({ ok: true }); // campo trampa: solo lo rellenan los bots
  const email = cleanEmail(b.email);
  if (!email || b.consent !== true) return res.status(400).json({ ok: false, error: 'datos' });
  if (!mailConfigured()) return res.status(503).json({ ok: false, error: 'correo' });

  const ipHash = hmac(clientIp(req), 'newsletter-ip');
  const { rows: recent } = await pool.query(
    `SELECT count(*) FILTER (WHERE ip_hash = $1 AND created_at > now() - interval '1 hour')::int by_ip,
            count(*) FILTER (WHERE lower(email) = $2 AND created_at > now() - interval '1 day')::int by_email
     FROM newsletter_requests WHERE created_at > now() - interval '1 day' AND (ip_hash = $1 OR lower(email) = $2)`, [ipHash, email]);
  if (recent[0].by_ip >= 5) return res.status(429).json({ ok: false, error: 'limite' });
  // Tope por dirección para que nadie use el formulario para llenar el buzón de otro. La respuesta no lo revela.
  if (recent[0].by_email >= 3) return res.status(200).json({ ok: true });

  const interests = INTERESTS.filter(i => Array.isArray(b.interests) && b.interests.includes(i));
  const token = randomToken(32);
  const { rows } = await pool.query(
    `INSERT INTO newsletter_requests (email, first_name, interests, source, token_hash, ip_hash) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [email, oneLine(b.name, 80) || null, interests, oneLine(b.source, 60) || 'web', sha256(token), ipHash]);
  const base = origin === 'https://capacero3d.com' ? SITE : origin;
  try {
    await sendMail({ to: email, ...confirmEmail(`${base}/newsletter/confirmar?t=${token}`, { course: interests.includes('curso') }) });
  } catch (err) {
    console.error('newsletter confirm mail error:', err.message);
    await pool.query('DELETE FROM newsletter_requests WHERE id = $1', [rows[0].id]);
    return res.status(502).json({ ok: false, error: 'correo' });
  }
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
  if (req.method !== 'POST') return html(res, 'Confirma tu suscripción', `<p>Vas a recibir las novedades de Capa Cero 3D en <b>${esc(r.email)}</b>.</p>${tokenForm('confirmar', token, 'Confirmar')}`);
  await pool.query(
    `WITH req AS (UPDATE newsletter_requests SET confirmed_at = now() WHERE id = $1 AND confirmed_at IS NULL RETURNING *)
     INSERT INTO subscribers (email, first_name, interests, source, status, consent_marketing, consent_note, consent_at)
     SELECT email, first_name, interests, source, 'active', true, 'Formulario web con confirmación por email', now() FROM req
     ON CONFLICT (lower(email)) DO UPDATE SET status = 'active', consent_marketing = true, consent_note = EXCLUDED.consent_note, consent_at = now(), unsubscribed_at = NULL,
       first_name = coalesce(subscribers.first_name, EXCLUDED.first_name),
       interests = ARRAY(SELECT DISTINCT unnest(subscribers.interests || EXCLUDED.interests))`, [r.id]);
  return html(res, '¡Listo, ya estás dentro!', '<p>Te escribiremos cuando haya novedades. Puedes darte de baja desde cualquier email.</p>');
}

async function unsubscribe(pool, req, res) {
  const token = tokenOf(req);
  const id = readUnsubToken(token);
  if (!id) return html(res, 'Enlace no válido', '<p>Usa el enlace «Darme de baja» que aparece al final de cualquiera de nuestros emails.</p>', 404);
  if (req.method !== 'POST') return html(res, 'Darte de baja', `<p>Dejarás de recibir nuestros emails.</p>${tokenForm('baja', token, 'Darme de baja')}`);
  await pool.query(`UPDATE subscribers SET status = 'unsubscribed', consent_marketing = false, unsubscribed_at = now() WHERE id = $1 AND status <> 'unsubscribed'`, [id]);
  return html(res, 'Baja hecha', '<p>No recibirás más emails. Puedes volver a apuntarte cuando quieras.</p>');
}

export async function newsletterHandler(req, res, route, { pool }) {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const sub = route.replace(/^newsletter\/?/, '');
  try {
    if (sub === 'alta') return await subscribe(pool, req, res);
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
