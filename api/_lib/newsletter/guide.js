// api/_lib/newsletter/guide.js - Guía en PDF a cambio del email. «guia1» la entrega al confirmar el alta y «guia2» invita al Taller dos días después.
// Los textos son plantillas (/admin/emails/templates, tema «Guía»). Cada una tiene un solo envío, al que se va sumando la gente.
import { mailConfigured } from '../mail.js';
import { getConfig } from './config.js';
import { CAN_RECEIVE } from './core.js';
import { DAY_END, madrid } from './auto.js';
import { WELCOME_DAYS } from './schedule.js';

const LATE_DAYS = 7; // si el envío automático estuvo apagado, pasado este tiempo ya no se invita

/** Pone la guía o la invitación en la cola de envío de esas personas. La guía se repite a quien vuelve a pedirla; la invitación, nunca. Sin plantilla aprobada no hace nada. Devuelve cuántas son. */
export async function enqueue(pool, kind, ids) {
  if (!ids.length) return 0;
  const { rowCount } = await pool.query(
    `WITH c AS (
       INSERT INTO email_campaigns (kind, subject, preheader, body, image, template_id, audience, status, started_at)
       SELECT kind, subject, preheader, body, image, id, 'sel', 'sending', now() FROM email_templates WHERE kind = $1 AND approved AND NOT discarded ORDER BY position LIMIT 1
       ON CONFLICT (kind) WHERE kind IN ('guia1','guia2') DO UPDATE SET subject = EXCLUDED.subject, preheader = EXCLUDED.preheader, body = EXCLUDED.body, image = EXCLUDED.image, template_id = EXCLUDED.template_id,
         status = CASE WHEN email_campaigns.status = 'paused' THEN 'paused' ELSE 'sending' END
       RETURNING id)
     INSERT INTO email_deliveries (campaign_id, subscriber_id) SELECT c.id, p.id FROM c, unnest($2::bigint[]) p(id)
     ON CONFLICT (campaign_id, subscriber_id) DO UPDATE SET status = 'pending', attempts = 0, error = NULL, bounce = NULL WHERE $1 = 'guia1' AND email_deliveries.status NOT IN ('pending','sending')
     RETURNING 1`, [kind, ids]);
  return rowCount;
}

/** Invita al Taller a quien recibió la guía hace dos días, a la hora de los demás envíos. No depende de las pausas del calendario: es parte de la bienvenida. */
export async function runGuide(pool, now = new Date()) {
  // Un alta que entra justo cuando termina el envío anterior podría quedarse sin salir: aquí se retoma.
  await pool.query(`UPDATE email_campaigns c SET status = 'sending' WHERE kind IN ('guia1','guia2') AND status = 'sent' AND EXISTS (SELECT 1 FROM email_deliveries WHERE campaign_id = c.id AND status = 'pending')`);
  const cfg = await getConfig(pool), { day, time } = madrid(now);
  if (!cfg.on || !mailConfigured() || time < cfg.time || time >= DAY_END) return { invited: 0 };
  const { rows } = await pool.query(
    `SELECT s.id FROM subscribers s WHERE ${CAN_RECEIVE} AND (s.guide_at AT TIME ZONE 'Europe/Madrid')::date BETWEEN $1::date - $2::int AND $1::date - $3::int
       AND EXISTS (SELECT 1 FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE d.subscriber_id = s.id AND c.kind = 'guia1' AND d.status = 'sent')
       AND NOT EXISTS (SELECT 1 FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE d.subscriber_id = s.id AND c.kind = 'guia2')`, [day, LATE_DAYS, WELCOME_DAYS]);
  return { invited: await enqueue(pool, 'guia2', rows.map(r => r.id)) };
}

/** Lo que ha pasado con la guía: a cuántas personas les llegó, cuántas la abren y la descargan, y cuántas miran después los niveles. */
export async function guideStats(pool, guideUrl) {
  const { rows: [r] } = await pool.query(
    `WITH d AS (SELECT d.id, d.subscriber_id, d.tracked, c.kind FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id LEFT JOIN email_templates t ON t.id = c.template_id
                WHERE d.status = 'sent' AND (c.kind IN ('guia1','guia2') OR t.audience = 'sin_guia')),
          e AS (SELECT d.*, bool_or(e.type IN ('open','click')) opened, bool_or(e.type = 'click' AND e.url = $1) got, bool_or(e.type = 'click' AND e.url LIKE '%/join') levels FROM d LEFT JOIN email_events e ON e.delivery_id = d.id GROUP BY d.id, d.subscriber_id, d.tracked, d.kind)
     SELECT count(DISTINCT subscriber_id) FILTER (WHERE kind <> 'guia2')::int sent, count(DISTINCT subscriber_id) FILTER (WHERE kind <> 'guia2' AND opened)::int opened, count(DISTINCT subscriber_id) FILTER (WHERE got)::int got,
       count(*) FILTER (WHERE kind = 'guia2')::int invited, count(*) FILTER (WHERE kind = 'guia2' AND opened)::int invite_opened, count(*) FILTER (WHERE kind = 'guia2' AND levels)::int levels,
       (SELECT coalesce(sum(n), 0)::int FROM newsletter_stats WHERE place = 'guia' AND step = 'download') downloads FROM e`, [guideUrl]);
  return r;
}
