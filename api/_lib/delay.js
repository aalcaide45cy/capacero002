// api/_lib/delay.js - Retraso de publicación de los vídeos nuevos (ajuste editable en el panel).
import { triggerDeploy } from './youtube.js';

export const DEFAULT_DELAY_DAYS = 10;
export const MAX_DELAY_DAYS = 365;

/** Días de retraso configurados (10 por defecto; 0 = los vídeos nuevos entran de inmediato). */
export async function getDelayDays(pool) {
  const { rows } = await pool.query(`SELECT value FROM settings WHERE key = 'new_video_delay_days'`);
  if (!rows[0]) return DEFAULT_DELAY_DAYS;
  const n = Number(rows[0].value);
  return Number.isInteger(n) && n >= 0 && n <= MAX_DELAY_DAYS ? n : DEFAULT_DELAY_DAYS;
}

/** Programa el aviso push de vídeos ya visibles en la web (solo si las notificaciones automáticas están activas). */
export async function queueNewVideoNotifications(pool, videos) {
  if (!videos.length) return 0;
  const { rows: s } = await pool.query(`SELECT key, value FROM settings WHERE key IN ('notifications_enabled','auto_notify_new_video')`);
  const flag = Object.fromEntries(s.map(r => [r.key, r.value === true || r.value === 'true']));
  if (!flag.notifications_enabled || !flag.auto_notify_new_video) return 0;
  for (const v of videos) {
    await pool.query(
      `INSERT INTO notifications (kind, title, body, url, status, scheduled_for, youtube_id)
       VALUES ('new_video', $1, $2, $3, 'scheduled', now() + interval '5 minutes', $4)`,
      ['Nuevo vídeo en Capa Cero 3D', v.title, `/video/${v.slug}`, v.youtube_id]
    );
  }
  return videos.length;
}

/**
 * Libera los vídeos retenidos cuyo plazo ya ha vencido: quita la retención, programa su aviso
 * y lanza un despliegue para que aparezcan en la web.
 */
export async function releaseDueVideos(pool) {
  const days = await getDelayDays(pool);
  const { rows } = await pool.query(
    `UPDATE videos SET delay_hold = false, updated_at = now()
     WHERE delay_hold AND published_at IS NOT NULL AND published_at <= now() - make_interval(days => $1::int)
     RETURNING youtube_id, slug, title, is_scheduled, hidden, yt_public`, [days]);
  if (!rows.length) return { released: 0, deployTriggered: false, notificationsQueued: 0 };
  const visible = rows.filter(v => !v.is_scheduled && !v.hidden && v.yt_public);
  const notificationsQueued = await queueNewVideoNotifications(pool, visible);
  const deployTriggered = await triggerDeploy();
  return { released: rows.length, deployTriggered, notificationsQueued };
}

/** Publica ya un único vídeo retenido, sin esperar al retraso ni tocar los demás. Devuelve null si no estaba retenido. */
export async function releaseVideo(pool, youtubeId) {
  const { rows } = await pool.query(
    `UPDATE videos SET delay_hold = false, updated_at = now()
     WHERE youtube_id = $1 AND delay_hold AND NOT hidden AND yt_public AND NOT is_scheduled
     RETURNING youtube_id, slug, title`, [youtubeId]);
  if (!rows.length) return null;
  const notificationsQueued = await queueNewVideoNotifications(pool, rows);
  const deployTriggered = await triggerDeploy();
  return { ...rows[0], deployTriggered, notificationsQueued };
}
