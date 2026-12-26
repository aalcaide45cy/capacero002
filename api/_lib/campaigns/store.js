// api/_lib/campaigns/store.js - Campañas de la web: recuentos y rutas públicas (/avisos/*). El panel está en adminUi.js y el diseño, en src/campaign.
import { cleanDesign, cleanRules } from '../../../src/campaign/model.js';
import { isBot } from '../messages/join.js';
import { ORIGINS } from '../origins.js';

export const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm' };
export const campaignId = (v) => (/^[1-9]\d{0,14}$/.test(String(v ?? '')) ? String(v) : null);
const TODAY = `(now() AT TIME ZONE 'Europe/Madrid')::date`;
/** Activa y dentro de sus fechas (hora de Madrid). */
export const LIVE = `c.active AND c.deleted_at IS NULL AND (c.starts_on IS NULL OR c.starts_on <= ${TODAY}) AND (c.ends_on IS NULL OR c.ends_on >= ${TODAY})`;

/** Suma uno. Solo de campañas que existen. */
export const countStep = (pool, id, step, device = '') => pool.query(
  `INSERT INTO web_campaign_stats (campaign_id, day, step, device, n) SELECT id, ${TODAY}, $2, $3, 1 FROM web_campaigns WHERE id = $1
   ON CONFLICT (campaign_id, day, step, device) DO UPDATE SET n = web_campaign_stats.n + 1`, [id, step, device === 'd' || device === 'm' ? device : '']);

/** La ventana de la guía que sale cuando no hay campaña: encendida o apagada en el ordenador (d) y en el móvil (m). */
export const GUIDE_KEY = 'guide_popup';
export async function guideSwitch(pool) {
  const { rows: [r] } = await pool.query('SELECT value FROM settings WHERE key = $1', [GUIDE_KEY]);
  return { d: r?.value?.d !== false, m: r?.value?.m !== false };
}

const readRow = (r) => ({ id: String(r.id), design: cleanDesign(r.design), rules: cleanRules(r.rules) });

async function live(pool, res) {
  const [{ rows }, guide] = await Promise.all([
    pool.query(`SELECT c.id, c.design, c.rules FROM web_campaigns c WHERE ${LIVE} ORDER BY c.activated_at DESC NULLS LAST, c.id DESC LIMIT 20`), guideSwitch(pool)
  ]);
  // Un minuto en la caché de Cloudflare: es lo que tarda en notarse un cambio, y así cada visita no despierta la base de datos.
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
  return res.status(200).json({ list: rows.map(readRow), guide });
}

/** Foto o vídeo subido. El nombre nunca se reutiliza, así que se puede guardar para siempre. Safari pide los vídeos por trozos (Range). */
async function file(pool, req, res, name) {
  const [, id, ext] = /^([a-f0-9]{24})\.(\w{3,4})$/.exec(name) || [];
  const { rows: [f] } = id && Object.hasOwn(MIME, ext) ? await pool.query('SELECT bytes, ext FROM web_campaign_media WHERE id = $1 AND ext = $2', [id, ext]) : { rows: [] };
  if (!f) return res.status(404).setHeader('Content-Type', 'text/plain; charset=utf-8').send('No existe');
  res.setHeader('Content-Type', MIME[f.ext]);
  res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('Accept-Ranges', 'bytes');
  const size = f.bytes.length, m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
  if (m && (m[1] || m[2])) {
    const from = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])), to = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (from > to) return res.status(416).setHeader('Content-Range', `bytes */${size}`).end();
    res.setHeader('Content-Range', `bytes ${from}-${to}/${size}`);
    res.setHeader('Content-Length', to - from + 1);
    return res.status(206).send(f.bytes.subarray(from, to + 1));
  }
  res.setHeader('Content-Length', size);
  return res.status(200).send(f.bytes);
}

async function count(pool, req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  if (!ORIGINS.test(String(req.headers.origin || ''))) return res.status(403).end();
  const { id, step, device } = (req.body && typeof req.body === 'object' && req.body) || {};
  if (!campaignId(id) || !['view', 'click', 'close'].includes(step)) return res.status(400).end();
  if (!isBot(req.headers['user-agent'])) await countStep(pool, campaignId(id), step, device);
  return res.status(204).end();
}

export async function campaignsHandler(req, res, route, { pool }) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const sub = route.replace(/^avisos\/?/, '');
  try {
    if (sub === 'cuenta') return await count(pool, req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).end();
    if (sub === 'activos') return await live(pool, res);
    if (sub.startsWith('m/')) return await file(pool, req, res, sub.slice(2));
    return res.status(404).json({ ok: false });
  } catch (err) {
    console.error('campaigns error:', err);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(500).json({ ok: false });
  }
}
