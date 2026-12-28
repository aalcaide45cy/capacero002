// api/_lib/newsletter/webTrail.js - Qué hace en la web quien se apunta a la newsletter: páginas, vídeos y botones, desde que envía sus datos.
// Lo manda src/utils/webTrail.js, solo con permiso de cookies. Se borra con la baja, o a los 30 días si no confirma el alta.
import { kpis } from '../panel/layout.js';
import { deviceOf, visitId } from './guideVisits.js';

const KINDS = { page: 'Entró en', video: 'Abrió el vídeo', play: 'Empezó a ver', progress: 'Va por el', done: 'Terminó de ver', search: 'Usó el buscador', click: 'Pulsó', leave: 'Salió o cambió de pestaña' };
const MAX_STEPS = 3000; // por alta, para que nadie llene la tabla
const GAP = 30 * 60; // segundos sin hacer nada a partir de los cuales es otra visita
const JOIN = 'Hacerme miembro%';

/** Une el alta recién pedida con el recorrido que empieza en ese navegador. */
export async function openTrail(pool, req, id, requestId) {
  if (!visitId(id)) return;
  const { device, os } = deviceOf(req.headers['user-agent']);
  await pool.query('INSERT INTO web_trails (id, request_id, device, os) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING', [id, requestId, device, os]);
}

/** Al confirmar, el recorrido pasa al suscriptor y ya no se borra con su petición. */
export const confirmTrail = (pool, requestId, subscriberId) => pool.query('UPDATE web_trails SET subscriber_id = $2, request_id = NULL WHERE request_id = $1', [requestId, subscriberId]);

const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);
export function cleanSteps(raw) {
  return (Array.isArray(raw) ? raw.slice(0, 60) : []).filter(s => s && Object.hasOwn(KINDS, String(s.kind))).map((s, n) => ({
    n, kind: s.kind, label: s.kind === 'search' ? '' : clean(s.label, 120), path: clean(s.path, 200), ago: Math.max(0, Math.min(3600000, Number(s.ago) || 0))
  }));
}

/** Guarda los pasos que manda el navegador. Un recorrido que no existe (baja, alta caducada o inventado) no guarda nada. */
export async function saveSteps(pool, b) {
  const id = visitId(b.trail), steps = cleanSteps(b.steps);
  if (!id || !steps.length) return false;
  await pool.query(
    `INSERT INTO web_steps (trail, at, kind, label, path)
     SELECT t.id, now() - x.ago * interval '1 millisecond', x.kind, x.label, x.path
     FROM web_trails t, jsonb_to_recordset($2::jsonb) x(kind text, label text, path text, ago float8, n int)
     WHERE t.id = $1 AND (SELECT count(*) FROM web_steps WHERE trail = $1) < ${MAX_STEPS} ORDER BY x.n`, [id, JSON.stringify(steps)]);
  return true;
}

// ---------- Panel ----------
/**
 * Quién se ha dado un paseo por la web: level 1, miró algo más que la guía y la página donde se apuntó; level 2, vio 3 páginas o vídeos distintos o al menos la cuarta parte de un vídeo.
 * No cuentan la guía, la política de privacidad, irse ni cerrar ventanas. Quien no llega a eso no sale.
 */
export const WALKS = `SELECT subscriber_id, CASE WHEN places >= 3 OR watched THEN 2 ELSE 1 END level FROM (
    SELECT t.subscriber_id, count(DISTINCT s.path) places, bool_or(s.kind IN ('progress', 'done')) watched, bool_or(NOT (s.kind = 'page' AND s.id = (SELECT min(f.id) FROM web_steps f WHERE f.trail = s.trail))) moved
    FROM web_steps s JOIN web_trails t ON t.id = s.trail
    WHERE t.subscriber_id IS NOT NULL AND s.kind <> 'leave' AND NOT (s.kind = 'click' AND s.label ~* '^(cerrar|close|×|✕)') AND s.path !~ '^/(guia|politica-privacidad)(/|$)'
    GROUP BY 1) x WHERE moved`;
/** Cada paso con su persona (p) y los segundos desde el anterior. El tiempo tras salir no cuenta. */
const STEPS = `SELECT s.*, coalesce('s' || t.subscriber_id, 'r' || t.request_id) p, extract(epoch FROM s.at - lag(s.at) OVER w) gap, lag(s.kind) OVER w prev
  FROM web_steps s JOIN web_trails t ON t.id = s.trail WINDOW w AS (PARTITION BY coalesce('s' || t.subscriber_id, 'r' || t.request_id) ORDER BY s.at, s.id)`;
const PEOPLE = `SELECT DISTINCT ON (1) coalesce('s' || t.subscriber_id, 'r' || t.request_id) p, t.subscriber_id, t.request_id, coalesce(u.email, r.email) email, coalesce(u.first_name, r.first_name) first_name, t.device, t.os, t.at
  FROM web_trails t LEFT JOIN subscribers u ON u.id = t.subscriber_id LEFT JOIN newsletter_requests r ON r.id = t.request_id ORDER BY 1, t.at`;
const when = (c, f = 'DD/MM/YYYY HH24:MI') => `to_char(${c} AT TIME ZONE 'Europe/Madrid', '${f}')`;

export function duration(sec) {
  const s = Math.round(sec || 0), m = Math.round(s / 60);
  return s < 60 ? `${s} s` : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** Los pasos de una persona, partidos en visitas. Salir y seguir en unos segundos es pasar de una página a otra: no se enseña. */
export function toVisits(steps) {
  const visits = [];
  steps.forEach((s, i) => {
    if (!i || s.gap > GAP) visits.push({ day: s.day, seconds: 0, steps: [] });
    const v = visits.at(-1), next = steps[i + 1];
    if (v.steps.length && s.prev !== 'leave') v.seconds += Number(s.gap);
    if (s.kind === 'leave' && next && next.gap < 10) return;
    v.steps.push(s);
  });
  return visits;
}

export function makeWebTrailView({ esc, num, top, sheet, listBar, row }) {
  const URL_BASE = '/admin/emails/web';
  const pageName = (s) => s.path === '/' ? 'Portada' : s.path.startsWith('/guia') ? 'Página de la guía' : s.path.startsWith('/politica') ? 'Política de privacidad' : s.label.replace(/\s*[|·-]\s*Capa ?Cero.*$/i, '') || s.path;
  const what = (s) => s.kind === 'leave' ? `<span class="mut">${KINDS.leave}</span>` : s.kind === 'search' ? KINDS.search : s.kind === 'page' ? `${KINDS.page} <b>${esc(pageName(s))}</b>` : `${KINDS[s.kind]} <b>${esc(s.label)}</b>`;
  const key = (r) => r.subscriber_id ? `persona=${r.subscriber_id}` : `alta=${r.request_id}`;

  async function person(pool, p) {
    const { rows: [who] } = await pool.query(`SELECT * FROM (${PEOPLE}) x WHERE p = $1`, [p]);
    if (!who) return `${sheet('Qué ha hecho en la web', [URL_BASE, 'Qué hacen en la web'])}<div class="card"><p>De esta persona no hay datos de la web. O se apuntó antes de empezar a guardarlos, o se ha dado de baja.</p></div>`;
    const { rows } = await pool.query(`SELECT *, ${when('at', 'DD/MM/YYYY')} "day", ${when('at', 'HH24:MI:SS')} "time" FROM (SELECT * FROM (${STEPS}) x WHERE p = $1 ORDER BY at DESC, id DESC LIMIT 2000) y ORDER BY at, id`, [p]);
    const visits = toVisits(rows).reverse();
    return `${sheet(esc(who.email), [URL_BASE, 'Qué hacen en la web'])}
  <p>${who.first_name ? `${esc(who.first_name)} · ` : ''}${who.subscriber_id ? `<a href="/admin/emails/stats?persona=${who.subscriber_id}">Ver su ficha y sus emails</a>` : 'Todavía no ha confirmado el email'}${who.device ? ` · ${esc([who.device, who.os].filter(Boolean).join(', '))}` : ''}</p>
  ${visits.map((v, i) => `<div class="card scroll" data-loose><h2>Visita ${visits.length - i} · ${v.day} <span class="mut">${duration(v.seconds)}</span></h2><table data-nosort><tr><th>Hora</th><th>Qué hizo</th></tr>${v.steps.map(s => `<tr><td>${s.time}</td><td>${what(s)}</td></tr>`).join('')}</table></div>`).join('') || '<div class="card"><p>Se apuntó, pero no aceptó las cookies: no se guarda lo que hace.</p></div>'}`;
  }

  return async function pageWeb(pool, ctx) {
    const id = parseInt(ctx.query.persona || ctx.query.alta, 10);
    if (id) return person(pool, `${ctx.query.persona ? 's' : 'r'}${id}`);
    const topOf = (kind) => pool.query(`SELECT label, count(*)::int n, count(DISTINCT p)::int people FROM (${STEPS}) x WHERE kind = $1 GROUP BY 1 ORDER BY people DESC, n DESC, 1 LIMIT 30`, [kind]);
    const [{ rows: people }, videos, clicks] = await Promise.all([
      pool.query(`WITH s AS (${STEPS}), k AS (SELECT p, count(*) FILTER (WHERE gap IS NULL OR gap > ${GAP})::int visits, coalesce(sum(gap) FILTER (WHERE gap <= ${GAP} AND prev <> 'leave'), 0)::float8 seconds, count(DISTINCT label) FILTER (WHERE kind IN ('video', 'play'))::int videos,
          count(*) FILTER (WHERE kind = 'click')::int clicks, coalesce(bool_or(kind = 'click' AND label LIKE '${JOIN}'), false) joined, max(at) last FROM s GROUP BY p)
        SELECT x.*, k.*, x.p, ${when('x.at')} d, ${when('k.last')} seen FROM (${PEOPLE}) x LEFT JOIN k ON k.p = x.p ORDER BY coalesce(k.last, x.at) DESC LIMIT 1000`),
      topOf('video'), topOf('click')
    ]);
    const list = (title, first, rows) => `<div class="card scroll"><h2>${title}</h2><table><tr><th>${first}</th><th>Personas</th><th>Veces</th></tr>${rows.map(r => `<tr><td>${esc(r.label)}</td><td>${num(r.people)}</td><td>${num(r.n)}</td></tr>`).join('') || '<tr><td colspan="3" class="mut">Todavía no hay datos.</td></tr>'}</table></div>`;
    const seen = people.filter(p => p.visits);
    return `${top(URL_BASE, 'Qué ven y qué tocan en la web los que se apuntan, desde que dejan su nombre y su email.')}
  ${kpis([['Se han apuntado', num(people.length)], ['Se ve lo que hacen', num(seen.length), 'Aceptaron las cookies'], ['Abrieron algún vídeo', num(seen.filter(p => p.videos).length)], ['Pulsaron «Hacerme miembro»', num(seen.filter(p => p.joined).length)]])}
  <div class="card scroll"><h2>Persona a persona</h2><p class="mut">Solo en el navegador donde se apuntó. Lo que hace dentro de YouTube no se puede saber.</p>
  ${listBar('recorridos', 'Buscar por email o nombre', [['Qué hizo', 'Todos', { video: 'Abrieron un vídeo', miembro: 'Pulsaron «Hacerme miembro»', vuelve: 'Volvieron otro día o más tarde', sin: 'Sin datos de la web' }]])}
  <table class="rows" id="recorridos"><tr><th>Persona</th><th>Se apuntó</th><th>Última vez</th><th>Visitas</th><th>Tiempo</th><th>Vídeos</th><th>Botones</th><th>«Hacerme miembro»</th></tr>
  ${people.map(p => `<tr${row(p.videos && 'video', p.joined && 'miembro', p.visits > 1 && 'vuelve', !p.visits && 'sin')}><td>${esc(p.email)}<div class="mut">${esc([p.first_name, !p.subscriber_id && 'sin confirmar'].filter(Boolean).join(' · '))}</div>${p.visits ? `<a class="btn sec" style="margin-top:6px" href="${URL_BASE}?${key(p)}">Ver lo que hizo</a>` : ''}</td><td data-l="Se apuntó">${p.d}</td>${p.visits
    ? `<td data-l="Última vez">${p.seen}</td><td data-l="Visitas">${num(p.visits)}</td><td data-l="Tiempo" data-s="${Math.round(p.seconds)}">${duration(p.seconds)}</td><td data-l="Vídeos">${num(p.videos)}</td><td data-l="Botones">${num(p.clicks)}</td><td data-l="«Hacerme miembro»">${p.joined ? 'Sí' : 'No'}</td>`
    : `<td class="mut">No aceptó las cookies</td>${'<td></td>'.repeat(5)}`}</tr>`).join('') || '<tr><td colspan="8" class="mut">Todavía no se ha apuntado nadie desde que se guarda.</td></tr>'}</table></div>
  ${list('Vídeos que más abren', 'Vídeo', videos.rows)}${list('Botones que más tocan', 'Botón', clicks.rows)}`;
  };
}
