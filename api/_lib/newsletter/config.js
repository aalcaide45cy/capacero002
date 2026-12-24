// api/_lib/newsletter/config.js - Ajustes de los envíos automáticos (se cambian en /admin/emails).
const KEY = 'newsletter_auto';
// on: envíos automáticos · since: solo avisa de vídeos publicados después de activarlos · every: días entre emails de la cola
// days: días de la semana permitidos (1 = lunes) · pauses: [{ from, to }] sin ningún envío automático · v1 y v2: primer y segundo aviso de un vídeo · v2days: días entre los dos · videoAny: los avisos de vídeo salen también en días no marcados
// time: hora de Madrid · max: tope de emails en 7 días, contando los manuales · replace: los emails de un vídeo ocupan el turno de la cola · track: medir aperturas y clics de quien lo aceptó · members: recuadro final sobre la membresía en los automáticos
export const DEFAULTS = { on: false, since: null, every: 3, time: '18:30', max: 3, replace: true, track: true, members: true, days: [1, 2, 3, 4, 5, 6, 7], pauses: [], v1: true, v2: true, v2days: 1, videoAny: true };

export async function getConfig(pool) {
  const { rows } = await pool.query('SELECT value FROM settings WHERE key = $1', [KEY]);
  return { ...DEFAULTS, ...(rows[0]?.value || {}) };
}
export async function saveConfig(pool, patch) {
  const next = { ...(await getConfig(pool)), ...patch };
  await pool.query(`INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [KEY, JSON.stringify(next)]);
  return next;
}
