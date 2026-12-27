// api/cron-sync.js - Busca vídeos nuevos del canal en YouTube y los guarda en Neon.
// Protegido con CRON_SECRET (cabecera Authorization: Bearer ...). Lo llaman los horarios de wrangler.jsonc (Cloudflare) y GitHub Actions.
import { getPool } from './_lib/db.js';
import { timingSafeCompare } from './_lib/auth.js';
import { runSync } from './_lib/sync.js';
import { releaseDueVideos } from './_lib/delay.js';
import { processDueNotifications } from './_lib/push.js';
import { dispatch } from './_lib/newsletter/campaigns.js';
import { runGuide } from './_lib/newsletter/guide.js';
import { runOnce } from './_lib/newsletter/once.js';
import { runAuto } from './_lib/newsletter/auto.js';
import { collectBounces } from './_lib/newsletter/bounces.js';
import { getConfig } from './_lib/newsletter/config.js';
import { purgeRequests } from './_lib/newsletter/handler.js';
import { backupIfDue } from './_lib/backup/run.js';
import { syncMembersIfDue } from './_lib/access/members.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const secret = process.env.CRON_SECRET;
  const auth = String(req.headers.authorization || '');
  if (!secret || !timingSafeCompare(auth, `Bearer ${secret}`)) {
    return res.status(401).json({ ok: false, error: 'unauthorized' });
  }
  const started = Date.now();
  try {
    // La copia de la base va en su propia llamada: Cloudflare limita las peticiones de cada una y las de Google Drive no deben quitárselas al resto.
    if (req.query?.tarea === 'copia') return res.status(200).json({ ok: true, copia: await backupIfDue(getPool()) });
    // El planificador llama cada hora; la frecuencia real la elige el administrador en el panel (Ajustes).
    const pool = getPool();
    // Miembros del canal: una vez al día (o en cuanto la última vez falló). Si hay fallo no se quita ningún acceso.
    const members = await syncMembersIfDue(pool, 20).catch(err => { console.error('members sync error:', err); return { error: 'fallo' }; });
    // Newsletter: va al final, para que un vídeo recién encontrado salga hoy. Usa el tiempo que quede de los 60 s de la función.
    const newsletter = async () => {
      // Antes de enviar se recogen los rebotes: a una dirección que no existe no se le insiste.
      const bounces = await collectBounces(pool).catch(err => { console.error('newsletter bounces error:', err); return null; });
      const guide = await runGuide(pool).catch(err => { console.error('newsletter guide error:', err); return null; });
      const auto = await runAuto(pool).catch(err => { console.error('newsletter auto error:', err); return null; });
      // Después del automático: quien ya recibe uno hoy espera a otro día.
      const once = await runOnce(pool).catch(err => { console.error('newsletter once error:', err); return null; });
      const sent = await dispatch(pool, Math.max(5000, 45000 - (Date.now() - started))).catch(err => { console.error('newsletter error:', err); return null; });
      return { bounces, guide, auto, once, sent };
    };
    const newsletterOn = await getConfig(pool).then(c => c.on).catch(() => false);
    await purgeRequests(pool).catch(err => console.error('newsletter purge error:', err));
    const { rows: cfg } = await pool.query(`SELECT value FROM settings WHERE key = 'sync_interval_minutes'`);
    // Con los emails automáticos activos se busca cada hora: el aviso tiene que salir el día de publicación.
    const interval = Math.min(Math.max(10, Number(cfg[0]?.value) || 360), newsletterOn ? 60 : Infinity);
    const { rows: last } = await pool.query(`SELECT extract(epoch FROM now() - max(started_at)) / 60 AS ago FROM sync_runs WHERE status = 'ok'`);
    if (last[0].ago !== null && Number(last[0].ago) < interval - 10) {
      // Aunque no toque buscar, cada hora se liberan los vídeos retenidos cuyo plazo ya venció.
      const released = await releaseDueVideos(pool).catch(err => { console.error('release error:', err); return null; });
      const notifications = await processDueNotifications(pool).catch(err => { console.error('push error:', err); return null; });
      return res.status(200).json({ ok: true, skipped: 'intervalo', intervalMinutes: interval, released, notifications, members, emails: await newsletter() });
    }
    // Si YouTube falla, los emails pendientes salen igualmente.
    const result = await runSync(pool, 'cron').catch(async (err) => { await newsletter(); throw err; });
    const notifications = await processDueNotifications(pool).catch(err => { console.error('push error:', err); return null; });
    return res.status(200).json({ ok: true, ...result, notifications, members, emails: await newsletter() });
  } catch (err) {
    console.error('cron-sync error:', err);
    return res.status(500).json({ ok: false, error: 'sync_failed' });
  }
}
