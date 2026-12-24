// api/_lib/newsletter/schedule.js - Qué email de la cola toca cada día. Lo usan el envío automático (auto.js) y el calendario del panel, para que nunca digan cosas distintas.
import { CAN_RECEIVE, MEMBERS_VIDEO } from './core.js';

export const addDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
/** 1 = lunes … 7 = domingo. */
export const weekday = (day) => new Date(`${day}T12:00:00Z`).getUTCDay() || 7;
export const isPaused = (cfg, day) => cfg.pauses.some(p => p.from <= day && day <= p.to);

/** Días de bienvenida: quien pide la guía recibe la guía, a los dos días la invitación, y después ya los emails normales. Así nadie recibe dos el mismo día. */
export const WELCOME_DAYS = 2;
/** A quién llega un email: `audience` y `day` son expresiones SQL; sin día (envíos a mano) no se mira la bienvenida. */
export const reaches = (audience, day) => `${CAN_RECEIVE} AND (${audience} = 'all' OR ${audience} = ANY(s.interests) OR (${audience} = 'sin_guia' AND s.guide_at IS NULL))
  AND (${day} IS NULL OR s.guide_at IS NULL OR (s.guide_at AT TIME ZONE 'Europe/Madrid')::date + ${WELCOME_DAYS} < ${day})`;

/** Años de una felicitación: {año} es el del envío y {año_nuevo}, el siguiente. Lo que va entre {solo 2026} y {/solo} sale solo si se envía ese año. */
export const fillYear = (text, day) => String(text).replace(/\{solo (\d{4})\}([\s\S]*?)\{\/solo\}/g, (_, y, t) => y === day.slice(0, 4) ? t : '').replaceAll('{año_nuevo}', Number(day.slice(0, 4)) + 1).replaceAll('{año}', day.slice(0, 4));
/** Próxima vez que toca una felicitación ('MM-DD'), contando hoy. */
export const nextYearly = (md, today) => `${Number(today.slice(0, 4)) + (md < today.slice(5) ? 1 : 0)}-${md}`;
/** Felicitación que toca ese día, si no se ha quitado a mano. Manda sobre todo lo demás: pausas, lo fijado, los vídeos y la cola. */
export const greetingOn = (plan, day) => plan.skips.has(day) ? undefined : plan.greetings?.get(day.slice(5));

/** Lo ya enviado y lo puesto a mano en el calendario, desde `day`. */
export async function loadPlan(pool, cfg, day) {
  const [{ rows: rows }, { rows: [last] }, { rows: sent }, { rows: yearly }] = await Promise.all([
    pool.query(`SELECT to_char(p.day, 'YYYY-MM-DD') AS day, p.template_id, t.subject, t.topic, t.approved FROM email_plan p LEFT JOIN email_templates t ON t.id = p.template_id
                WHERE p.day > $1::date - 60 AND (p.template_id IS NULL OR (p.day >= $1::date AND NOT t.discarded)) ORDER BY p.day`, [day]),
    pool.query(`SELECT to_char(max(auto_day), 'YYYY-MM-DD') AS day FROM email_campaigns WHERE auto_day IS NOT NULL AND ($1 OR kind = 'cola')`, [cfg.replace]),
    // Los enviados solo a personas elegidas (pruebas) no cuentan para el tope.
    pool.query(`SELECT to_char(d, 'YYYY-MM-DD') AS day FROM (SELECT coalesce(auto_day, (started_at AT TIME ZONE 'Europe/Madrid')::date) d FROM email_campaigns WHERE status <> 'draft' AND audience <> 'sel') x WHERE d > $1::date - 7`, [day]),
    pool.query(`SELECT id, yearly, subject, topic, approved FROM email_templates WHERE yearly IS NOT NULL AND approved AND NOT discarded`)
  ]);
  return {
    pins: new Map(rows.filter(r => r.template_id).map(r => [r.day, { id: r.template_id, subject: r.subject, topic: r.topic, approved: r.approved }])),
    skips: new Set(rows.filter(r => !r.template_id).map(r => r.day)),
    greetings: new Map(yearly.map(({ yearly: md, ...t }) => [md, { ...t, yearly: md }])),
    last: last.day, sent: sent.map(r => r.day)
  };
}

export const sentInWeek = (plan, day) => plan.sent.filter(d => d > addDays(day, -7)).length;

/** Motivo por el que ese día no toca email de la cola, o null si toca. */
export function queueBlock(cfg, plan, day) {
  if (sentInWeek(plan, day) >= cfg.max) return 'tope semanal';
  if (plan.skips.has(day)) return 'quitado a mano';
  if (!cfg.days.includes(weekday(day))) return 'día de la semana';
  // Un día quitado a mano cuenta como turno gastado: el siguiente email no se adelanta.
  const last = [plan.last, ...plan.skips].filter(d => d && d < day).sort().at(-1);
  if (last && daysBetween(last, day) < cfg.every) return 'ritmo';
  if ([...plan.pins.keys()].some(p => p > day && daysBetween(day, p) < cfg.every)) return 'hay uno fijado cerca';
  for (let i = 1; i < cfg.every; i++) if (greetingOn(plan, addDays(day, i))) return 'hay uno fijado cerca';
  return null;
}

/** Reparte la cola entre los días que tocan. Devuelve [{ day, t, pinned, greeting }]. */
export function project(cfg, plan, queue, from, to) {
  const state = { ...plan, sent: [...plan.sent] }, left = [...queue], out = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const greeting = greetingOn(state, day);
    if (!greeting && isPaused(cfg, day)) continue;
    const pin = !greeting && state.pins.get(day), t = greeting ? { ...greeting, subject: fillYear(greeting.subject, day) } : pin || (left.length && !queueBlock(cfg, state, day) ? left.shift() : null);
    if (!t) continue;
    out.push({ day, t, pinned: Boolean(pin), greeting: Boolean(greeting) });
    state.last = day; state.sent.push(day);
  }
  return out;
}

const SENDABLE = `NOT t.discarded AND (t.youtube_id IS NULL OR t.youtube_id = $1 OR EXISTS (SELECT 1 FROM videos v WHERE v.youtube_id = t.youtube_id AND NOT v.hidden AND v.yt_public AND NOT v.is_scheduled))`;

/** Plantillas de la cola en su orden: sin usar, con su vídeo público y sin fecha fijada. Las felicitaciones no entran. `all`: también las que faltan por aprobar. `people`: solo si alguien puede recibirla. */
export async function queueList(pool, { day, all = false, people = false, limit = 5000 }) {
  const { rows } = await pool.query(
    `SELECT t.id, t.subject, t.topic, t.approved FROM email_templates t WHERE t.kind = 'cola' AND t.yearly IS NULL AND ($2 OR t.approved) AND ${SENDABLE}
       AND NOT EXISTS (SELECT 1 FROM email_campaigns c WHERE c.template_id = t.id AND c.kind = 'cola' AND (t.requeued_at IS NULL OR c.created_at > t.requeued_at))
       AND NOT EXISTS (SELECT 1 FROM email_plan p WHERE p.template_id = t.id AND p.day >= $3::date)
       AND (NOT $4 OR EXISTS (SELECT 1 FROM subscribers s WHERE ${reaches('t.audience', '$3::date')}))
     ORDER BY t.requeued_at NULLS FIRST, t.position LIMIT $5`, [MEMBERS_VIDEO.youtube_id, all, day, people, limit]);
  return rows;
}

/** La plantilla completa, si todavía se puede enviar. */
export async function sendableTemplate(pool, id) {
  return (await pool.query(`SELECT t.* FROM email_templates t WHERE t.id = $2 AND t.kind = 'cola' AND t.approved AND ${SENDABLE}`, [MEMBERS_VIDEO.youtube_id, id])).rows[0];
}
