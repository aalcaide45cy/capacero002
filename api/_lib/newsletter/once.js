// api/_lib/newsletter/once.js - Plantillas «unica»: cada persona las recibe una sola vez. Las envía el administrador a quien aún no las tiene
// y, si están encendidas (approved), salen solas a los `auto_days` días a quien se apunta en la web desde `auto_since`.
// También la cifra {suscriptores} de sus textos: los suscriptores del canal de YouTube, redondeados hacia abajo.
import { mailConfigured } from '../mail.js';
import { fetchSubscriberCount } from '../youtube.js';
import { DAY_END, madrid } from './auto.js';
import { getConfig } from './config.js';
import { CAN_RECEIVE } from './core.js';
import { isPaused, weekday } from './schedule.js';

/** SQL: ese envío le llegó, está de camino o se cortó a mitad y no se sabe. Lo rechazado y lo cancelado no cuentan: no lo ha recibido. */
const taken = (d) => `(${d}.status IN ('pending','sending','sent') OR (${d}.status = 'failed' AND ${d}.error = 'Envío interrumpido'))`;
/** SQL: la persona ya tiene esa plantilla. Los dos son expresiones SQL. */
export const alreadyHas = (subscriber, template) => `EXISTS (SELECT 1 FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE d.subscriber_id = ${subscriber} AND c.template_id = ${template} AND ${taken('d')})`;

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

/** Suma personas al envío de esa plantilla. Quien ya la tiene o no puede recibir emails se queda fuera. Devuelve cuántas entran. */
export async function enqueueOnce(pool, t, ids) {
  if (!ids.length) return 0;
  const m = await fillOnce(pool, t);
  const { rowCount } = await pool.query(
    `WITH p AS (SELECT s.id FROM subscribers s WHERE s.id = ANY($1::bigint[]) AND ${CAN_RECEIVE} AND NOT ${alreadyHas('s.id', '$2')}),
          c AS (INSERT INTO email_campaigns (kind, subject, preheader, body, image, template_id, audience, status, started_at)
                SELECT 'unica', $3, $4, $5, $6, $2, 'sel', 'sending', now() WHERE EXISTS (SELECT 1 FROM p)
                ON CONFLICT (template_id) WHERE kind = 'unica' DO UPDATE SET subject = EXCLUDED.subject, preheader = EXCLUDED.preheader, body = EXCLUDED.body, image = EXCLUDED.image,
                  status = CASE WHEN email_campaigns.status = 'paused' THEN 'paused' ELSE 'sending' END RETURNING id)
     INSERT INTO email_deliveries (campaign_id, subscriber_id) SELECT c.id, p.id FROM c, p
     ON CONFLICT (campaign_id, subscriber_id) DO UPDATE SET status = 'pending', attempts = 0, error = NULL, bounce = NULL WHERE NOT ${taken('email_deliveries')}
     RETURNING 1`, [ids, t.id, m.subject, m.preheader, m.body, t.image]);
  return rowCount;
}

/**
 * Envía las encendidas a quien le toca hoy, a la hora de los demás envíos y con sus mismas pausas, días y tope semanal (por persona).
 * Si ese día ya recibe otro email, o hay pausa, sale el siguiente día posible. Lo cancelado o rechazado no se reintenta solo.
 */
export async function runOnce(pool, now = new Date()) {
  // Quien entra justo cuando termina el envío anterior podría quedarse sin salir: aquí se retoma.
  await pool.query(`UPDATE email_campaigns c SET status = 'sending' WHERE kind = 'unica' AND status = 'sent' AND EXISTS (SELECT 1 FROM email_deliveries WHERE campaign_id = c.id AND status = 'pending')`);
  const cfg = await getConfig(pool), { day, time } = madrid(now);
  if (!cfg.on || !mailConfigured() || time < cfg.time || time >= DAY_END || isPaused(cfg, day) || !cfg.days.includes(weekday(day))) return { invited: 0 };
  if ((await pool.query('SELECT 1 FROM email_plan WHERE day = $1::date AND template_id IS NULL', [day])).rowCount) return { invited: 0 }; // «No enviar nada este día»
  const { rows: list } = await pool.query(`SELECT * FROM email_templates WHERE kind = 'unica' AND approved AND NOT discarded AND auto_days IS NOT NULL AND auto_since IS NOT NULL ORDER BY position`);
  let invited = 0;
  for (const t of list) { // de una en una: quien recibe la primera hoy ya no recibe la segunda
    const { rows } = await pool.query(
      `SELECT s.id FROM subscribers s WHERE ${CAN_RECEIVE} AND s.guide_at IS NOT NULL AND s.consent_at >= $2 AND (s.consent_at AT TIME ZONE 'Europe/Madrid')::date + $3::int <= $1::date
         AND NOT EXISTS (SELECT 1 FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE d.subscriber_id = s.id AND c.template_id = $4)
         AND NOT EXISTS (SELECT 1 FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE d.subscriber_id = s.id AND (d.status IN ('pending','sending') OR c.auto_day = $1::date OR (d.attempted_at AT TIME ZONE 'Europe/Madrid')::date = $1::date))
         AND (SELECT count(*) FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE d.subscriber_id = s.id AND d.status = 'sent' AND c.audience <> 'sel' AND (d.attempted_at AT TIME ZONE 'Europe/Madrid')::date > $1::date - 7) < $5`,
      [day, t.auto_since, t.auto_days, t.id, cfg.max]);
    invited += await enqueueOnce(pool, t, rows.map(r => r.id));
  }
  return { invited };
}
