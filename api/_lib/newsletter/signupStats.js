import { LINE_HOOKS, SIGNUP_PLACES, SIGNUP_STEPS } from '../../../src/utils/newsletterCopy.js';

const PLACES = Object.values(SIGNUP_PLACES);
const FROM_WEB = [...SIGNUP_STEPS, 'close'];
export const placeOf = (source) => SIGNUP_PLACES[source] || 'otro';

/** Suma uno a cada recuento del día. */
export const addCounts = (pool, items) => pool.query(
  `INSERT INTO newsletter_stats (day, place, step, hook, n)
   SELECT (now() AT TIME ZONE 'Europe/Madrid')::date, x.place, x.step, x.hook, 1 FROM jsonb_to_recordset($1::jsonb) x(place text, step text, hook text)
   ON CONFLICT (day, place, step, hook) DO UPDATE SET n = newsletter_stats.n + 1`, [JSON.stringify(items)]);

/** Lo que manda el navegador: solo pasos y frases conocidos, y cada paso una vez por envío. */
export function cleanCounts(raw) {
  const out = new Map();
  for (const r of Array.isArray(raw) ? raw.slice(0, 20) : []) {
    if (!PLACES.includes(r?.place) || !FROM_WEB.includes(r.step)) continue;
    out.set(`${r.place} ${r.step}`, { place: r.place, step: r.step, hook: r.place === 'linea' && LINE_HOOKS.includes(r.hook) ? r.hook : '' });
  }
  return [...out.values()];
}
