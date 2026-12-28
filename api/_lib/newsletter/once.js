// api/_lib/newsletter/once.js - Plantillas «unica»: un mismo email en varias versiones (`family`). A quien se apunta en la web desde `auto_since`
// le llega sola una de las encendidas (approved) a los `auto_days` días, repartidas por igual para compararlas. A mano se envían como cualquier otra, también repetidas.
// También la cifra {suscriptores} de sus textos: los suscriptores del canal de YouTube, redondeados hacia abajo.
import { mailConfigured } from '../mail.js';
import { fetchSubscriberCount } from '../youtube.js';
import { DAY_END, madrid } from './auto.js';
import { getConfig } from './config.js';
import { CAN_RECEIVE } from './core.js';
import { isPaused, weekday } from './schedule.js';

/** Nombre de cada email con versiones, para el panel. */
export const FAMILIES = { canal: 'Email del canal de YouTube' };

const MARK = '{suscriptores}', KEY = 'yt_subscribers', FRESH_MS = 3600000;

/** La centena por debajo, para que «más de N» sea siempre verdad: 3.530 → 3.500, y 3.500 justos → 3.400. Null si no llega a 100. */
export const roundDown = (n) => { const r = Math.floor((n - 1) / 100) * 100; return r >= 100 ? r : null; };
const dots = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');

/** Suscriptores del canal ahora. Se pregunta a YouTube como mucho una vez por hora; si falla, vale la última cifra conocida. */
export async function channelSubscribers(pool, load = fetchSubscriberCount) {
  const { rows: [saved] } = await pool.query('SELECT value, updated_at FROM settings WHERE key = $1', [KEY]);
  const known = Number(saved?.value) || null;
  if (known && Date.now() - new Date(saved.updated_at) < FRESH_MS) return known;
  const now = await load().catch(err => { console.error('youtube subscribers error:', err.message); return null; });
  if (!now) return known;
  await pool.query(`INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [KEY, JSON.stringify(now)]);
  return now;
}

/** Pone la cifra donde el texto diga {suscriptores}. Sin cifra, se quita la frase entera. */
export function fillSubscribers(text, count) {
  const n = count ? roundDown(count) : null;
  if (n) return String(text).replaceAll(MARK, dots(n));
  return String(text).replace(/[^.!?\n]*\{suscriptores\}[^.!?\n]*[.!?]*[ \t]*/g, '').replace(/\n{3,}/g, '\n\n').trim();
}

/** Asunto, vista previa y mensaje de una plantilla «unica» con la cifra puesta. */
export async function fillOnce(pool, t) {
  const parts = ['subject', 'preheader', 'body'];
  const count = parts.some(k => String(t[k]).includes(MARK)) ? await channelSubscribers(pool) : null;
  return Object.fromEntries(parts.map(k => [k, fillSubscribers(t[k], count)]));
}

/**
 * Reparte personas entre versiones: cada una va a la que menos lleva asignadas y, si empatan, a una al azar.
 * `counts`: Map de id de versión a cuántas lleva. Devuelve un Map de id de versión a personas.
 */
export function share(ids, versions, counts = new Map(), random = Math.random) {
  const n = new Map(versions.map(v => [v, counts.get(v) || 0])), out = new Map(versions.map(v => [v, []]));
  for (const id of ids) {
    const least = Math.min(...n.values()), tied = versions.filter(v => n.get(v) === least), v = tied[Math.floor(random() * tied.length)];
    out.get(v).push(id); n.set(v, least + 1);
  }
  return out;
}

/** Suma personas al envío automático de esa versión (uno por versión, que va creciendo). Quien ya tiene asignada una versión se queda fuera. Devuelve cuántas entran. */
async function enqueueOnce(pool, t, ids) {
  if (!ids.length) return 0;
  const m = await fillOnce(pool, t);
  const { rowCount } = await pool.query(
    `WITH p AS (INSERT INTO email_once (family, subscriber_id, template_id) SELECT $7, s.id, $2 FROM subscribers s WHERE s.id = ANY($1::bigint[]) AND ${CAN_RECEIVE} ON CONFLICT DO NOTHING RETURNING subscriber_id),
          c AS (INSERT INTO email_campaigns (kind, subject, preheader, body, image, template_id, audience, status, started_at)
                SELECT 'unica', $3, $4, $5, $6, $2, 'sel', 'sending', now() WHERE EXISTS (SELECT 1 FROM p)
                ON CONFLICT (template_id) WHERE kind = 'unica' DO UPDATE SET subject = EXCLUDED.subject, preheader = EXCLUDED.preheader, body = EXCLUDED.body, image = EXCLUDED.image,
                  status = CASE WHEN email_campaigns.status = 'paused' THEN 'paused' ELSE 'sending' END RETURNING id)
     INSERT INTO email_deliveries (campaign_id, subscriber_id) SELECT c.id, p.subscriber_id FROM c, p ON CONFLICT DO NOTHING RETURNING 1`, [ids, t.id, m.subject, m.preheader, m.body, t.image, t.family]);
  return rowCount;
}

/**
 * Envía una versión a quien le toca hoy, a la hora de los demás envíos y con sus mismas pausas, días y tope semanal (por persona).
 * Si ese día ya recibe otro email, o hay pausa, sale el siguiente día posible. A quien ya recibió alguna versión, también a mano, no le llega.
 */
export async function runOnce(pool, now = new Date()) {
  // Quien entra justo cuando termina el envío anterior podría quedarse sin salir: aquí se retoma.
  await pool.query(`UPDATE email_campaigns c SET status = 'sending' WHERE kind = 'unica' AND status = 'sent' AND EXISTS (SELECT 1 FROM email_deliveries WHERE campaign_id = c.id AND status = 'pending')`);
  const cfg = await getConfig(pool), { day, time } = madrid(now);
  if (!cfg.on || !mailConfigured() || time < cfg.time || time >= DAY_END || isPaused(cfg, day) || !cfg.days.includes(weekday(day))) return { invited: 0 };
  if ((await pool.query('SELECT 1 FROM email_plan WHERE day = $1::date AND template_id IS NULL', [day])).rowCount) return { invited: 0 }; // «No enviar nada este día»
  const { rows: list } = await pool.query(`SELECT * FROM email_templates WHERE kind = 'unica' AND approved AND NOT discarded AND auto_days IS NOT NULL AND auto_since IS NOT NULL AND family IS NOT NULL ORDER BY position`);
  let invited = 0;
  for (const family of new Set(list.map(t => t.family))) {
    const versions = list.filter(t => t.family === family), [t] = versions;
    const { rows } = await pool.query(
      `SELECT s.id FROM subscribers s WHERE ${CAN_RECEIVE} AND s.guide_at IS NOT NULL AND s.consent_at >= $2 AND (s.consent_at AT TIME ZONE 'Europe/Madrid')::date + $3::int <= $1::date
         AND NOT EXISTS (SELECT 1 FROM email_once o WHERE o.family = $4 AND o.subscriber_id = s.id)
         AND NOT EXISTS (SELECT 1 FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id JOIN email_templates v ON v.id = c.template_id WHERE d.subscriber_id = s.id AND v.family = $4 AND d.status IN ('pending','sending','sent'))
         AND NOT EXISTS (SELECT 1 FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE d.subscriber_id = s.id AND (d.status IN ('pending','sending') OR c.auto_day = $1::date OR (d.attempted_at AT TIME ZONE 'Europe/Madrid')::date = $1::date))
         AND (SELECT count(*) FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE d.subscriber_id = s.id AND d.status = 'sent' AND c.audience <> 'sel' AND (d.attempted_at AT TIME ZONE 'Europe/Madrid')::date > $1::date - 7) < $5`,
      [day, t.auto_since, t.auto_days, family, cfg.max]);
    if (!rows.length) continue;
    const { rows: had } = await pool.query('SELECT template_id, count(*)::int n FROM email_once WHERE family = $1 GROUP BY 1', [family]);
    const parts = share(rows.map(r => r.id), versions.map(v => v.id), new Map(had.map(r => [r.template_id, r.n])));
    for (const v of versions) invited += await enqueueOnce(pool, v, parts.get(v.id));
  }
  return { invited };
}
