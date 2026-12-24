// api/_lib/newsletter/campaigns.js - Envío de campañas por tandas. Lo llaman el panel (/admin/emails) y el cron.
import { mailConfigured, sendMail } from '../mail.js';
import { CAN_RECEIVE, MEMBERS_VIDEO, campaignEmail, unsubUrl, untrackUrl } from './core.js';
import { classifyBounce, retireIfDead } from './bounces.js';
import { getConfig } from './config.js';
import { isSponsored } from './videoText.js';

// IONOS admite 500 emails por hora y buzón: se deja margen para el correo normal.
export const HOURLY_LIMIT = 400;
const MAX_ATTEMPTS = 3;
export const audienceSql = `${CAN_RECEIVE} AND (c.audience = 'all' OR c.audience = ANY(s.interests))`;

export async function campaignVideo(pool, youtubeId) {
  if (!youtubeId) return null;
  if (youtubeId === MEMBERS_VIDEO.youtube_id) return MEMBERS_VIDEO;
  // El email enlaza a YouTube, así que no importa que la web todavía lo tenga retenido.
  const { rows } = await pool.query('SELECT youtube_id, title, description FROM videos WHERE youtube_id = $1 AND NOT hidden AND yt_public AND NOT is_scheduled', [youtubeId]);
  return rows[0] ? { ...rows[0], sponsored: isSponsored(rows[0].description) } : null;
}

/** Pasa un borrador a envío y fija sus destinatarios en una sola operación. Devuelve cuántos son, o null si no era un borrador. */
export async function startCampaign(pool, id) {
  const { rows } = await pool.query(
    `WITH c AS (UPDATE email_campaigns SET status = 'sending', started_at = now(), last_error = NULL WHERE id = $1 AND status = 'draft'
                  AND EXISTS (SELECT 1 FROM subscribers s WHERE ${CAN_RECEIVE} AND (email_campaigns.audience = 'all' OR email_campaigns.audience = ANY(s.interests)))
                RETURNING id, audience),
          d AS (INSERT INTO email_deliveries (campaign_id, subscriber_id) SELECT c.id, s.id FROM c JOIN subscribers s ON ${audienceSql} RETURNING 1)
     SELECT (SELECT count(*)::int FROM c) started, (SELECT count(*)::int FROM d) total`, [id]);
  return rows[0].started ? rows[0].total : null;
}

/** Envía una plantilla solo a las personas elegidas. No la gasta de la cola. Devuelve cuántas son, o null si ninguna puede recibirla. */
export async function startSelected(pool, m, ids) {
  const { rows: [r] } = await pool.query(
    `WITH p AS (SELECT s.id FROM subscribers s WHERE s.id = ANY($1::bigint[]) AND ${CAN_RECEIVE}),
          c AS (INSERT INTO email_campaigns (subject, preheader, body, youtube_id, image, template_id, audience, status, started_at)
                SELECT $2, $3, $4, $5, $6, $7, 'sel', 'sending', now() WHERE EXISTS (SELECT 1 FROM p) RETURNING id),
          d AS (INSERT INTO email_deliveries (campaign_id, subscriber_id) SELECT c.id, p.id FROM c, p RETURNING 1)
     SELECT (SELECT count(*)::int FROM d) total`, [ids, m.subject, m.preheader, m.body, m.youtube_id, m.image, m.template_id]);
  return r.total || null;
}

/** ¿Se sabe con certeza que el mensaje no salió y conviene reintentar? */
const retryable = (err) => (err.responseCode >= 400 && err.responseCode < 500) || ['EAUTH', 'EDNS', 'ECONNECTION'].includes(err.code) || err.command === 'CONN';

/** Envía lo pendiente hasta agotar el tiempo o el cupo por hora. */
export async function processCampaigns(pool, budgetMs = 20000) {
  if (!mailConfigured()) return { skipped: 'sin SMTP' };
  const end = Date.now() + budgetMs;
  // Si el servidor se cortó a mitad de un envío no se sabe si llegó: no se repite, para no mandar duplicados.
  await pool.query(`UPDATE email_deliveries SET status = 'failed', error = 'Envío interrumpido' WHERE status = 'sending' AND attempted_at < now() - interval '10 minutes'`);
  const { rows: campaigns } = await pool.query(`SELECT * FROM email_campaigns WHERE status = 'sending' ORDER BY started_at, id`);
  const { track, members } = await getConfig(pool);
  let sent = 0, failed = 0, stopped = null;
  for (const c of campaigns) {
    const video = await campaignVideo(pool, c.youtube_id);
    while (!stopped) {
      if (Date.now() > end) { stopped = 'tiempo'; break; }
      const { rows: q } = await pool.query(`SELECT count(*)::int n FROM email_deliveries WHERE status IN ('sent','sending') AND attempted_at > now() - interval '1 hour'`);
      if (q[0].n >= HOURLY_LIMIT) { stopped = 'cupo'; break; }
      const { rows } = await pool.query(
        `UPDATE email_deliveries d SET status = 'sending', attempts = attempts + 1, attempted_at = now() FROM subscribers s
         WHERE s.id = d.subscriber_id AND d.id = (SELECT id FROM email_deliveries WHERE campaign_id = $1 AND status = 'pending' ORDER BY attempts, id LIMIT 1 FOR UPDATE SKIP LOCKED)
         RETURNING d.id, d.attempts, s.id AS subscriber_id, s.email, s.first_name, s.tracking_ok, (${CAN_RECEIVE}) AS ok`, [c.id]);
      const d = rows[0];
      if (!d) break;
      const mark = (status, error = null) => pool.query('UPDATE email_deliveries SET status = $2, error = $3 WHERE id = $1', [d.id, status, error]);
      if (!d.ok) { await mark('skipped'); continue; } // se dio de baja mientras se enviaba
      const url = unsubUrl(d.subscriber_id), measured = track && d.tracking_ok;
      try {
        await sendMail({ to: d.email, ...campaignEmail(c, video, url, { name: d.first_name, delivery: measured ? d.id : null, untrack: measured ? untrackUrl(d.subscriber_id) : '', members: members && (c.kind !== 'manual' || c.template_id) }), headers: { 'List-Unsubscribe': `<${url}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } });
      } catch (err) {
        const msg = String(err.message || err).slice(0, 300);
        if (retryable(err)) {
          // Un fallo de conexión o de contraseña no es culpa del destinatario: se conserva y se para la tanda.
          const ownFault = !err.responseCode || err.code === 'EAUTH';
          await mark(!ownFault && d.attempts >= MAX_ATTEMPTS ? 'failed' : 'pending', msg);
          await pool.query('UPDATE email_campaigns SET last_error = $2 WHERE id = $1', [c.id, msg]);
          stopped = 'error';
        } else {
          await mark('failed', msg); failed++;
          await pool.query('UPDATE email_deliveries SET bounce = $2 WHERE id = $1', [d.id, classifyBounce(err.responseCode, msg)]);
          await retireIfDead(pool, d.subscriber_id);
        }
        continue;
      }
      await pool.query(`UPDATE email_deliveries SET status = 'sent', error = NULL, tracked = $2 WHERE id = $1`, [d.id, measured]);
      sent++;
    }
    await pool.query(
      `UPDATE email_campaigns SET status = 'sent', finished_at = now(), last_error = NULL WHERE id = $1 AND status = 'sending'
         AND NOT EXISTS (SELECT 1 FROM email_deliveries WHERE campaign_id = $1 AND status IN ('pending','sending'))`, [c.id]);
    if (stopped) break;
  }
  return { sent, failed, stopped };
}
