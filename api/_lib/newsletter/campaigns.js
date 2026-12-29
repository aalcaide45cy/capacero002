// api/_lib/newsletter/campaigns.js - Envío de los emails, siempre de uno en uno y con una pausa entre ellos. Lo ponen en marcha el panel (/admin/emails) y el cron.
import { mailConfigured, sendMail } from '../mail.js';
import { CAN_RECEIVE, MEMBERS_VIDEO, campaignEmail, unsubUrl } from './core.js';
import { classifyBounce, retireIfDead } from './bounces.js';
import { getConfig } from './config.js';
import { reaches } from './schedule.js';
import { isSponsored } from './videoText.js';

// Lo que admite IONOS por hora según los días del buzón: 50 los días 0 a 7, 100 hasta el 14, 400 hasta el 30 y 500 después.
// No se sabe desde cuándo cuenta: el 24/12/2026 todavía cortaba a los 50, así que se cuenta desde ese día, que es lo más tarde que pudo empezar.
// Los envíos grandes dejan sitio a la guía, y los dos a los emails de confirmación, que salen al momento y sin pasar por aquí.
const MAILBOX_DAY_0 = Date.parse('2026-12-24T23:59:59Z');
const TIERS = [[31, { hourly: 430, guideHourly: 465 }], [15, { hourly: 340, guideHourly: 370 }], [8, { hourly: 70, guideHourly: 85 }], [-Infinity, { hourly: 30, guideHourly: 40 }]];
/** Topes por hora que tocan en una fecha. Suben solos, siempre por debajo de los de IONOS. */
export const hourlyCaps = (at = Date.now()) => TIERS.find(([days]) => (at - MAILBOX_DAY_0) / 86400000 >= days)[1];

/** Pausa entre un email y el siguiente. `hourly` y `guideHourly` solo se escriben en las pruebas. */
export const PACE = { gapMs: 5000, hourly: null, guideHourly: null };
export const hourlyCap = (guide = false) => { const k = guide ? 'guideHourly' : 'hourly'; return PACE[k] ?? hourlyCaps()[k]; };
const RETRY_MS = 10 * 60000; // espera tras un «inténtalo más tarde» del servidor
const MAX_ATTEMPTS = 10;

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
                  AND EXISTS (SELECT 1 FROM subscribers s WHERE ${reaches('email_campaigns.audience', 'email_campaigns.auto_day')})
                RETURNING id, audience, auto_day),
          d AS (INSERT INTO email_deliveries (campaign_id, subscriber_id) SELECT c.id, s.id FROM c JOIN subscribers s ON ${reaches('c.audience', 'c.auto_day')} RETURNING 1)
     SELECT (SELECT count(*)::int FROM c) started, (SELECT count(*)::int FROM d) total`, [id]);
  return rows[0].started ? rows[0].total : null;
}

/** Envía una plantilla solo a las personas elegidas. No la gasta de la cola. Quien ya la tiene pendiente de salir no la recibe dos veces. Devuelve cuántas son, o null si ninguna puede recibirla. */
export async function startSelected(pool, m, ids) {
  const { rows: [r] } = await pool.query(
    `WITH p AS (SELECT s.id FROM subscribers s WHERE s.id = ANY($1::bigint[]) AND ${CAN_RECEIVE}
                AND NOT EXISTS (SELECT 1 FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE d.subscriber_id = s.id AND d.status IN ('pending','sending') AND c.status IN ('sending','paused') AND c.template_id = $7 AND c.audience = 'sel')),
          c AS (INSERT INTO email_campaigns (subject, preheader, body, youtube_id, image, template_id, audience, status, started_at)
                SELECT $2, $3, $4, $5, $6, $7, 'sel', 'sending', now() WHERE EXISTS (SELECT 1 FROM p) RETURNING id),
          d AS (INSERT INTO email_deliveries (campaign_id, subscriber_id) SELECT c.id, p.id FROM c, p RETURNING 1)
     SELECT (SELECT count(*)::int FROM d) total`, [ids, m.subject, m.preheader, m.body, m.youtube_id, m.image, m.template_id]);
  return r.total || null;
}

/** ¿Se sabe con certeza que el mensaje no salió y conviene reintentar? */
const retryable = (err) => (err.responseCode >= 400 && err.responseCode < 500) || ['EAUTH', 'EDNS', 'ECONNECTION'].includes(err.code) || err.command === 'CONN';

const finish = (pool) => pool.query(
  `UPDATE email_campaigns c SET status = 'sent', finished_at = now(), last_error = NULL WHERE status = 'sending'
     AND NOT EXISTS (SELECT 1 FROM email_deliveries WHERE campaign_id = c.id AND status IN ('pending','sending'))`);

/** Turno para enviar, común a todos los envíos y servidores. Se reserva un minuto por si el servidor se corta, y al soltarlo empieza la pausa. */
const takeTurn = async (pool) => (await pool.query(
  `INSERT INTO settings (key, value, updated_at) VALUES ('newsletter_turn', '{}', clock_timestamp() + interval '1 minute')
   ON CONFLICT (key) DO UPDATE SET updated_at = EXCLUDED.updated_at WHERE settings.updated_at <= clock_timestamp() - make_interval(secs => $1) RETURNING 1`, [PACE.gapMs / 1000])).rowCount === 1;
const releaseTurn = (pool) => pool.query(`UPDATE settings SET updated_at = clock_timestamp() WHERE key = 'newsletter_turn'`);

/** Envía un solo email, el siguiente que toque. `wait`: milisegundos hasta el próximo, o null si no queda nada que hacer ahora. */
export async function sendNext(pool) {
  if (!mailConfigured()) return { wait: null, skipped: 'sin SMTP' };
  // Si el servidor se cortó a mitad de un envío no se sabe si llegó: no se repite, para no mandar duplicados.
  await pool.query(`UPDATE email_deliveries SET status = 'failed', error = 'Envío interrumpido' WHERE status = 'sending' AND attempted_at < now() - interval '10 minutes'`);
  await finish(pool);
  const { rows: [c] } = await pool.query(
    `SELECT * FROM email_campaigns c WHERE status = 'sending' AND EXISTS (SELECT 1 FROM email_deliveries WHERE campaign_id = c.id AND status = 'pending') ORDER BY kind = 'guia1' DESC, started_at, id LIMIT 1`); // la guía se adelanta: quien acaba de confirmar la está esperando
  if (!c) return { wait: null };
  // Cupo por hora: si está lleno, se espera a que caduque el intento que lo libera.
  const { rows: [full] } = await pool.query(
    `SELECT extract(epoch FROM attempted_at + interval '1 hour' - now())::float8 AS secs FROM email_deliveries WHERE attempted_at > now() - interval '1 hour' ORDER BY attempted_at DESC OFFSET $1 LIMIT 1`, [hourlyCap(c.kind === 'guia1') - 1]);
  if (full) return { wait: Math.ceil(full.secs * 1000) + 1000, stopped: 'cupo' };
  if (!await takeTurn(pool)) return { wait: PACE.gapMs };
  try {
    return await deliver(pool, c);
  } finally {
    await releaseTurn(pool);
  }
}

async function deliver(pool, c) {
  const [video, { track, members }] = await Promise.all([campaignVideo(pool, c.youtube_id), getConfig(pool)]);
  // Se vuelve a mirar el estado: pueden haber pulsado «Parar» hace un instante.
  const { rows: [d] } = await pool.query(
    `UPDATE email_deliveries d SET status = 'sending', attempts = attempts + 1, attempted_at = now() FROM subscribers s
     WHERE s.id = d.subscriber_id AND d.id = (SELECT id FROM email_deliveries WHERE campaign_id = $1 AND status = 'pending' AND EXISTS (SELECT 1 FROM email_campaigns WHERE id = $1 AND status = 'sending') ORDER BY attempts, id LIMIT 1 FOR UPDATE SKIP LOCKED)
     RETURNING d.id, d.attempts, s.id AS subscriber_id, s.email, s.first_name, s.tracking_ok, (${CAN_RECEIVE}) AS ok`, [c.id]);
  if (!d) return { wait: PACE.gapMs };
  const mark = (status, error = null) => pool.query('UPDATE email_deliveries SET status = $2, error = $3 WHERE id = $1', [d.id, status, error]);
  if (!d.ok) { await mark('skipped'); await finish(pool); return { wait: PACE.gapMs }; } // se dio de baja mientras se enviaba
  const url = unsubUrl(d.subscriber_id), measured = track && d.tracking_ok;
  const mail = campaignEmail(c, video, url, { name: d.first_name, delivery: measured ? d.id : null, members: members && (c.kind !== 'manual' || c.template_id) });
  try {
    await sendMail({ to: d.email, ...mail, headers: { 'List-Unsubscribe': `<${url}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } });
  } catch (err) {
    const msg = String(err.message || err).slice(0, 300);
    if (retryable(err)) {
      // Un fallo de conexión o de contraseña no es culpa del destinatario: se conserva sin contar los intentos. Con la contraseña mal se espera a la próxima tarea programada, para no insistir.
      const ownFault = !err.responseCode || err.code === 'EAUTH' || err.command === 'CONN', quota = /limit exceeded/i.test(msg); // el cupo del buzón tampoco es culpa suya
      await mark(!ownFault && !quota && d.attempts >= MAX_ATTEMPTS ? 'failed' : 'pending', msg);
      await pool.query('UPDATE email_campaigns SET last_error = $2 WHERE id = $1', [c.id, msg]);
      return { wait: err.code === 'EAUTH' ? null : RETRY_MS, stopped: 'error' };
    }
    await mark('failed', msg);
    // Solo cuenta como rechazo de la dirección si lo ha dicho el servidor de correo.
    if (err.responseCode) {
      await pool.query('UPDATE email_deliveries SET bounce = $2 WHERE id = $1', [d.id, classifyBounce(err.responseCode, msg)]);
      await retireIfDead(pool, d.subscriber_id);
    }
    await finish(pool);
    return { wait: PACE.gapMs, failed: 1 };
  }
  await pool.query(`UPDATE email_deliveries SET status = 'sent', error = NULL, tracked = $2 WHERE id = $1`, [d.id, measured]);
  // La copia de lo que salió se guarda aparte: si falla, el email ya está enviado y anotado, y solo falta la copia.
  await pool.query('UPDATE email_deliveries SET sent_subject = $2, sent_html = $3 WHERE id = $1', [d.id, mail.subject, mail.html]).catch(err => console.error('newsletter copy error:', err.message));
  await pool.query('UPDATE email_campaigns SET last_error = NULL WHERE id = $1 AND last_error IS NOT NULL', [c.id]);
  await finish(pool);
  return { wait: PACE.gapMs, sent: 1 };
}

let waker = null;
/** Cloudflare registra aquí su alarma (cloudflare/worker.js), que llama a sendNext de uno en uno aunque nadie tenga el panel abierto. */
export function setWaker(fn) { waker = fn; }

/** Avisa a la alarma, si la hay. Sin ella, lo pendiente sale con la tarea programada. */
export const wake = async () => { if (waker) await waker(); };

/** Pone en marcha lo pendiente: con alarma, vuelve al momento; sin ella (en local), envía aquí mismo hasta agotar el tiempo. */
export async function dispatch(pool, budgetMs) {
  if (!mailConfigured()) return { skipped: 'sin SMTP' };
  if (!waker) return processCampaigns(pool, budgetMs);
  const { rowCount } = await pool.query(`SELECT 1 FROM email_campaigns WHERE status = 'sending' LIMIT 1`);
  if (rowCount) await waker();
  return { queued: rowCount > 0 };
}

/** Envía de uno en uno, con la misma pausa, hasta agotar el tiempo. */
export async function processCampaigns(pool, budgetMs = 20000) {
  const end = Date.now() + budgetMs;
  let sent = 0, failed = 0;
  for (;;) {
    const r = await sendNext(pool);
    if (r.skipped) return { skipped: r.skipped };
    sent += r.sent || 0; failed += r.failed || 0;
    if (r.stopped || r.wait === null) return { sent, failed, stopped: r.stopped || null };
    if (Date.now() + r.wait > end) return { sent, failed, stopped: 'tiempo' };
    await new Promise((resolve) => { setTimeout(resolve, r.wait); });
  }
}
