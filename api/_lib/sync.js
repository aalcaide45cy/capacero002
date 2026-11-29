// api/_lib/sync.js - Sincronización de vídeos del canal con Neon (la usan el cron y el panel /admin).
import { getDelayDays, queueNewVideoNotifications, releaseDueVideos } from './delay.js';
import { fetchCandidatesApi, fetchCandidatesRss, generateSlug, triggerDeploy } from './youtube.js';

export async function runSync(pool, source = 'cron') {
  const { rows: runRows } = await pool.query(`INSERT INTO sync_runs (source) VALUES ($1) RETURNING id`, [source]);
  const runId = runRows[0].id;
  try {
    const apiKey = process.env.YOUTUBE_API_KEY;
    const candidates = apiKey ? await fetchCandidatesApi(apiKey) : await fetchCandidatesRss();

    const { rows: known } = await pool.query('SELECT youtube_id, slug FROM videos');
    const knownIds = new Set(known.map(r => r.youtube_id));
    const usedSlugs = new Set(known.map(r => r.slug));

    // Solo se consideran vídeos posteriores al más reciente conocido menos 1 día, para no reabrir Shorts antiguos descartados.
    const { rows: lastRows } = await pool.query('SELECT max(published_at) AS last FROM videos');
    const cutoff = lastRows[0].last ? new Date(new Date(lastRows[0].last).getTime() - 86400000) : new Date(0);

    // Retraso configurable: el vídeo nuevo entra retenido y no se muestra hasta pasados N días desde su publicación en YouTube.
    const delayDays = await getDelayDays(pool);
    let added = 0;
    const newVideos = [];
    for (const v of candidates) {
      if (knownIds.has(v.id) || v.isShort) continue;
      if (v.publishedAt && new Date(v.publishedAt) < cutoff) continue;
      let slug = generateSlug(v.title);
      const base = slug;
      for (let n = 2; usedSlugs.has(slug); n++) slug = `${base}-${n}`;
      usedSlugs.add(slug);
      const r = await pool.query(
        `INSERT INTO videos (youtube_id, slug, title, description, published_at, duration, views, likes, comments, is_scheduled, scheduled_date, source, delay_hold)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'youtube',$12) ON CONFLICT (youtube_id) DO NOTHING`,
        [v.id, slug, v.title, v.description, v.publishedAt, v.duration, v.views, v.likes, v.comments, v.isScheduled, v.isScheduled ? v.publishedAt : null, delayDays > 0]
      );
      if (r.rowCount) { added++; newVideos.push({ id: v.id, slug, title: v.title, isScheduled: v.isScheduled, held: delayDays > 0 }); }
    }

    // Refrescar estadísticas de los vídeos ya conocidos cuando hay datos de la API.
    let updated = 0;
    for (const v of candidates) {
      if (!knownIds.has(v.id) || !apiKey) continue;
      const r = await pool.query(
        `UPDATE videos SET views = GREATEST(views, $2), likes = GREATEST(likes, $3), comments = GREATEST(comments, $4),
           is_scheduled = $5, updated_at = now() WHERE youtube_id = $1`,
        [v.id, v.views, v.likes, v.comments, v.isScheduled]
      );
      updated += r.rowCount;
    }

    // Un vídeo nuevo visible requiere regenerar su página: lanzar un despliegue en Vercel.
    // Los retenidos no aparecen todavía; se liberan (con su despliegue y aviso) cuando vence el plazo.
    const immediate = newVideos.filter(v => !v.held);
    let deployTriggered = immediate.length > 0 ? await triggerDeploy() : false;

    // Aviso push automático (se envía unos minutos después, cuando la página ya está publicada).
    const notified = await queueNewVideoNotifications(pool, immediate.filter(v => !v.isScheduled).map(v => ({ youtube_id: v.id, slug: v.slug, title: v.title })));

    // Liberar los retenidos cuyo plazo ya venció (p. ej. si se acortó el plazo en el panel).
    const rel = await releaseDueVideos(pool);
    deployTriggered = deployTriggered || rel.deployTriggered;

    await pool.query(`UPDATE sync_runs SET status='ok', finished_at=now(), new_videos=$2, updated_videos=$3 WHERE id=$1`, [runId, added, updated]);
    return { new: added, newIds: newVideos.map(v => v.id), updated, method: apiKey ? 'youtube_api' : 'rss', deployTriggered, notificationsQueued: notified + rel.notificationsQueued, held: newVideos.length - immediate.length, released: rel.released };
  } catch (err) {
    await pool.query(`UPDATE sync_runs SET status='error', finished_at=now(), error=$2 WHERE id=$1`, [runId, String(err.message).slice(0, 500)]).catch(() => {});
    throw err;
  }
}
