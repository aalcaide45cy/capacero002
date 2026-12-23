// api/_lib/newsletter/auto.js - Decide qué email automático toca hoy. Lo llama api/cron-sync.js varias veces al día.
import { mailConfigured } from '../mail.js';
import { campaignVideo, startCampaign } from './campaigns.js';
import { getConfig } from './config.js';
import { oneLine } from './core.js';
import { fillVideo, videoFields } from './videoText.js';

const TZ = 'Europe/Madrid';
// El aviso de un vídeo sale en cuanto se detecta, pero nunca de noche.
const DAY_START = 9, DAY_END = 22;
const VIDEO_WINDOW = 3; // días que se espera como mucho para avisar de un vídeo

export function madrid(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/** Plantilla aprobada del tipo pedido que menos se ha usado, para ir alternando. */
async function videoTemplate(pool, kind) {
  const { rows } = await pool.query(
    `SELECT t.* FROM email_templates t WHERE t.kind = $1 AND t.approved
     ORDER BY (SELECT max(auto_day) FROM email_campaigns c WHERE c.template_id = t.id) NULLS FIRST, t.position LIMIT 1`, [kind]);
  return rows[0];
}

/** Siguiente plantilla de la cola: aprobada, sin usar y con su vídeo todavía público. */
export async function nextTemplate(pool) {
  const { rows } = await pool.query(
    `SELECT t.* FROM email_templates t WHERE t.kind = 'cola' AND t.approved
       AND NOT EXISTS (SELECT 1 FROM email_campaigns c WHERE c.template_id = t.id AND c.kind = 'cola')
       AND (t.youtube_id IS NULL OR EXISTS (SELECT 1 FROM videos v WHERE v.youtube_id = t.youtube_id AND NOT v.hidden AND v.yt_public AND NOT v.is_scheduled))
       AND EXISTS (SELECT 1 FROM subscribers s WHERE s.status = 'active' AND s.consent_marketing AND (t.audience = 'all' OR t.audience = ANY(s.interests)))
     ORDER BY t.position LIMIT 1`);
  return rows[0];
}

/** Último día con envío automático que cuenta para el ritmo de la cola. */
export async function lastQueueDay(pool, cfg) {
  const { rows } = await pool.query(`SELECT to_char(max(auto_day), 'YYYY-MM-DD') AS day FROM email_campaigns WHERE auto_day IS NOT NULL AND ($1 OR kind = 'cola')`, [cfg.replace]);
  return rows[0].day;
}

async function choose(pool, cfg, { day, hour }) {
  const { rows: fresh } = await pool.query(
    `SELECT youtube_id FROM videos v WHERE NOT hidden AND yt_public AND NOT is_short AND NOT is_scheduled AND published_at <= now()
       AND published_at > $1::timestamptz AND published_at > now() - make_interval(days => $2::int)
       AND NOT EXISTS (SELECT 1 FROM email_campaigns c WHERE c.youtube_id = v.youtube_id AND c.kind = 'video1')
     ORDER BY published_at LIMIT 1`, [cfg.since, VIDEO_WINDOW]);
  if (fresh[0]) {
    const t = await videoTemplate(pool, 'video1');
    if (t) return { t, youtubeId: fresh[0].youtube_id };
  }
  if (hour < cfg.hour) return null;
  const { rows: second } = await pool.query(
    `SELECT a.youtube_id FROM email_campaigns a WHERE a.kind = 'video1' AND a.auto_day < $1::date AND a.auto_day >= $1::date - $2::int
       AND NOT EXISTS (SELECT 1 FROM email_campaigns b WHERE b.kind = 'video2' AND b.youtube_id = a.youtube_id) ORDER BY a.auto_day LIMIT 1`, [day, VIDEO_WINDOW]);
  if (second[0]) {
    const t = await videoTemplate(pool, 'video2');
    if (t) return { t, youtubeId: second[0].youtube_id };
  }
  const last = await lastQueueDay(pool, cfg);
  if (last && daysBetween(last, day) < cfg.every) return null;
  const t = await nextTemplate(pool);
  return t ? { t, youtubeId: t.youtube_id } : null;
}

export async function runAuto(pool, now = new Date()) {
  const cfg = await getConfig(pool);
  if (!cfg.on || !cfg.since || !mailConfigured()) return { skipped: 'desactivado' };
  const today = madrid(now);
  if (today.hour < DAY_START || today.hour >= DAY_END) return { skipped: 'hora' };
  let { rows: [c] } = await pool.query('SELECT id, status FROM email_campaigns WHERE auto_day = $1', [today.day]);
  if (c && c.status !== 'draft') return { skipped: 'ya hay uno hoy' };
  if (!c) {
    const pick = await choose(pool, cfg, today);
    if (!pick) return { skipped: 'nada pendiente' };
    const video = await campaignVideo(pool, pick.youtubeId);
    if (pick.youtubeId && !video) return { skipped: 'vídeo no disponible' };
    const f = video ? videoFields(video) : {};
    const isVideo = pick.t.kind !== 'cola';
    const fill = (s) => isVideo ? fillVideo(s, f) : s;
    // Los índices únicos impiden que dos ejecuciones a la vez creen el mismo email.
    ({ rows: [c] } = await pool.query(
      `INSERT INTO email_campaigns (subject, preheader, body, youtube_id, audience, kind, template_id, auto_day) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING id`,
      [oneLine(fill(pick.t.subject), 150), fill(pick.t.preheader), fill(pick.t.body), pick.youtubeId, pick.t.audience, pick.t.kind, pick.t.id, today.day]));
    if (!c) return { skipped: 'ya hay uno hoy' };
  }
  const total = await startCampaign(pool, c.id);
  // Sin destinatarios no se gasta la plantilla: se probará otro día.
  if (total === null) await pool.query(`DELETE FROM email_campaigns WHERE id = $1 AND status = 'draft'`, [c.id]);
  return { campaign: total === null ? null : c.id, total };
}
