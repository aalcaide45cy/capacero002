// api/_lib/newsletter/auto.js - Decide qué email automático toca hoy. Lo llama api/cron-sync.js varias veces al día.
import { mailConfigured } from '../mail.js';
import { campaignVideo, startCampaign } from './campaigns.js';
import { getConfig } from './config.js';
import { oneLine, youtubeUrl } from './core.js';
import { fillYear, greetingOn, isPaused, loadPlan, queueBlock, queueList, sendableTemplate, sentInWeek, weekday } from './schedule.js';
import { fillVideo, isSponsored, videoFields } from './videoText.js';

const TZ = 'Europe/Madrid';
export const DAY_END = '22:00'; // un vídeo detectado más tarde se avisa al día siguiente, nunca de noche
const VIDEO_WINDOW = 8; // días que puede esperar un vídeo si el tope semanal está lleno
const MAX_EXTRA = 5; // vídeos que se añaden como mucho al principal

export function madrid(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** Plantilla aprobada del tipo pedido que menos se ha usado, para ir alternando. */
async function videoTemplate(pool, kind) {
  const { rows } = await pool.query(
    `SELECT t.* FROM email_templates t WHERE t.kind = $1 AND t.approved
     ORDER BY (SELECT max(auto_day) FROM email_campaigns c WHERE c.template_id = t.id) NULLS FIRST, t.position LIMIT 1`, [kind]);
  return rows[0];
}

/** Siguiente plantilla de la cola, o undefined. */
export async function nextTemplate(pool, day = madrid().day) {
  const [t] = await queueList(pool, { day, people: true, limit: 1 });
  return t && sendableTemplate(pool, t.id);
}

/** Vídeos nuevos que aún no han salido en ningún email, del más reciente al más antiguo. */
async function freshVideos(pool, cfg) {
  const { rows } = await pool.query(
    `SELECT youtube_id, title, description FROM videos v WHERE NOT hidden AND yt_public AND NOT is_short AND NOT is_scheduled AND published_at <= now()
       AND published_at > $1::timestamptz AND published_at > now() - make_interval(days => $2::int)
       AND NOT EXISTS (SELECT 1 FROM email_campaigns c WHERE c.kind = 'video1' AND (c.youtube_id = v.youtube_id OR v.youtube_id = ANY(c.extra_videos)))
     ORDER BY published_at DESC LIMIT ${MAX_EXTRA + 1}`, [cfg.since, VIDEO_WINDOW]);
  return rows;
}

/** Añade debajo del vídeo principal los demás que han salido. */
export function withExtras(body, extras) {
  if (!extras.length) return body;
  const block = `También es nuevo:\n\n${extras.map(v => `- [${videoFields(v).titulo}](${youtubeUrl(v.youtube_id)})${isSponsored(v.description) ? ' (publicidad)' : ''}`).join('\n')}`;
  return /^\{video\}$/m.test(body) ? body.replace(/^\{video\}$/m, (m) => `${m}\n\n${block}`) : `${body}\n\n{video}\n\n${block}`;
}

/** Qué toca hoy. Las felicitaciones mandan siempre, también en pausa; luego va lo fijado a mano en el calendario; después los vídeos nuevos y, si no hay, la cola. */
async function choose(pool, cfg, { day }) {
  const plan = await loadPlan(pool, cfg, day), greeting = greetingOn(plan, day);
  const g = greeting && await sendableTemplate(pool, greeting.id);
  if (g) return { t: { ...g, ...Object.fromEntries(['subject', 'preheader', 'body'].map(k => [k, fillYear(g[k], day)])) }, youtubeId: g.youtube_id };
  if (isPaused(cfg, day)) return { skipped: 'pausa' };
  const pinned = plan.pins.has(day) && await sendableTemplate(pool, plan.pins.get(day).id);
  if (pinned) return { t: pinned, youtubeId: pinned.youtube_id };
  if (sentInWeek(plan, day) >= cfg.max) return { skipped: 'tope semanal' };
  if (cfg.videoAny || cfg.days.includes(weekday(day))) {
    const fresh = cfg.v1 ? await freshVideos(pool, cfg) : [];
    if (fresh[0]) {
      const t = await videoTemplate(pool, 'video1');
      if (t) return { t, youtubeId: fresh[0].youtube_id, extras: fresh.slice(1) };
    }
    // El segundo aviso solo vale en su día: si hay otro vídeo o el tope está lleno, no sale.
    const { rows: second } = cfg.v2 ? await pool.query(
      `SELECT a.youtube_id FROM email_campaigns a WHERE a.kind = 'video1' AND a.auto_day = $1::date - $2::int
         AND NOT EXISTS (SELECT 1 FROM email_campaigns b WHERE b.kind = 'video2' AND b.youtube_id = a.youtube_id) LIMIT 1`, [day, cfg.v2days]) : { rows: [] };
    if (second[0]) {
      const t = await videoTemplate(pool, 'video2');
      if (t) return { t, youtubeId: second[0].youtube_id };
    }
  }
  const t = queueBlock(cfg, plan, day) ? null : await nextTemplate(pool, day);
  return t ? { t, youtubeId: t.youtube_id } : { skipped: 'nada pendiente' };
}

export async function runAuto(pool, now = new Date()) {
  const cfg = await getConfig(pool);
  if (!cfg.on || !cfg.since || !mailConfigured()) return { skipped: 'desactivado' };
  const today = madrid(now);
  if (today.time < cfg.time || today.time >= DAY_END) return { skipped: 'hora' };
  let { rows: [c] } = await pool.query('SELECT id, status FROM email_campaigns WHERE auto_day = $1', [today.day]);
  if (c && c.status !== 'draft') return { skipped: 'ya hay uno hoy' };
  if (!c) {
    const pick = await choose(pool, cfg, today);
    if (pick.skipped) return pick;
    const video = await campaignVideo(pool, pick.youtubeId);
    if (pick.youtubeId && !video) return { skipped: 'vídeo no disponible' };
    const f = video ? videoFields(video) : {};
    const extras = pick.extras || [];
    const isVideo = pick.t.kind !== 'cola';
    const fill = (s) => isVideo ? fillVideo(s, f) : s;
    // Los índices únicos impiden que dos ejecuciones a la vez creen el mismo email.
    ({ rows: [c] } = await pool.query(
      `INSERT INTO email_campaigns (subject, preheader, body, youtube_id, audience, kind, template_id, auto_day, extra_videos, image) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING RETURNING id`,
      [oneLine(fill(pick.t.subject), 150), fill(pick.t.preheader), withExtras(fill(pick.t.body), extras), pick.youtubeId, pick.t.audience, pick.t.kind, pick.t.id, today.day, extras.map(v => v.youtube_id), pick.t.image]));
    if (!c) return { skipped: 'ya hay uno hoy' };
  }
  const total = await startCampaign(pool, c.id);
  // Sin destinatarios no se gasta la plantilla: se probará otro día.
  if (total === null) await pool.query(`DELETE FROM email_campaigns WHERE id = $1 AND status = 'draft'`, [c.id]);
  return { campaign: total === null ? null : c.id, total };
}
