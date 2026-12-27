// api/_lib/panel/statsHome.js - /admin/stats: la portada de las estadísticas. La cifra clave de cada apartado, todas con el mismo periodo,
// y el enlace a su pantalla completa. No mide nada nuevo: lee lo que ya guarda cada apartado.
import { VIEW, head, kpis } from './layout.js';
import { mailCounts } from '../newsletter/subscribersUi.js';
import { CAN_RECEIVE } from '../newsletter/core.js';

/** Los mismos periodos que en Suscriptores (?dias=N, 0 = todo). El 1 es hoy, desde las 0:00 de Madrid. Sin elegir nada, 7 días. */
export const STATS_PERIODS = [[1, 'Hoy', 'de hoy'], [7, '7 días', 'de los últimos 7 días'], [15, '15 días', 'de los últimos 15 días'], [30, '1 mes', 'del último mes'], [90, '3 meses', 'de los últimos 3 meses'],
  [180, '6 meses', 'de los últimos 6 meses'], [365, '1 año', 'del último año'], [0, 'Todo', 'desde el principio']];
const USUAL = 7, URL_BASE = '/admin/stats';
export const readPeriod = (v) => STATS_PERIODS.some(([d]) => String(d) === String(v)) ? Number(v) : USUAL;

const TODAY = `(now() AT TIME ZONE 'Europe/Madrid')::date`;
/** Dentro del periodo, para una columna con hora y para una que solo guarda el día. */
const since = (c) => `($1 = 0 OR ${c} >= (${TODAY} - ($1::int - 1))::timestamp AT TIME ZONE 'Europe/Madrid')`;
const sinceDay = (c) => `($1 = 0 OR ${c} > ${TODAY} - $1::int)`;
const JOINED = 'coalesce(m.member_since, m.first_seen_at)';

/** Las cifras de cada apartado para `days` días. Un apartado cuya tabla falte o falle queda en null y la portada sale igual. */
export async function statsData(pool, days) {
  const one = (sql) => pool.query(sql, [days]).then((r) => r.rows[0], () => null);
  const [web, subs, mail, clicks, guide, trail, joinLinks, joinMails, members, camp, yt, push] = await Promise.all([
    one(`SELECT count(*)::int visits, count(DISTINCT v.visitor_id)::int people FROM visits v WHERE ${since('v.ts')}`),
    one(`SELECT count(*) FILTER (WHERE ${since('s.created_at')})::int joined, count(*) FILTER (WHERE s.status = 'unsubscribed' AND s.unsubscribed_at IS NOT NULL AND ${since('s.unsubscribed_at')})::int gone,
           count(*) FILTER (WHERE ${CAN_RECEIVE})::int now FROM subscribers s`),
    mailCounts(pool, days).catch(() => null),
    one(`SELECT count(*)::int n FROM email_events e WHERE e.type = 'click' AND ${since('e.at')}`),
    one(`SELECT count(*)::int visits, count(g.sent_at)::int sent, count(g.confirmed_at)::int confirmed, count(g.downloaded_at)::int downloaded FROM guide_visits g WHERE ${since('g.at')}`),
    one(`SELECT count(DISTINCT w.trail)::int people, count(*)::int steps FROM web_steps w WHERE ${since('w.at')}`),
    one(`SELECT coalesce(sum(j.clicks), 0)::int n FROM join_clicks j WHERE ${sinceDay('j.day')}`),
    one(`SELECT count(*)::int n FROM email_events e WHERE e.type = 'click' AND e.url LIKE '%/join' AND ${since('e.at')}`),
    one(`SELECT count(*) FILTER (WHERE ${since(JOINED)})::int joined, count(*) FILTER (WHERE m.status = 'active')::int now FROM yt_members m`),
    one(`SELECT coalesce(sum(c.n) FILTER (WHERE c.step = 'view'), 0)::int views, coalesce(sum(c.n) FILTER (WHERE c.step = 'click'), 0)::int clicks,
           coalesce(sum(c.n) FILTER (WHERE c.step = 'total'), 0)::int signups FROM web_campaign_stats c WHERE ${sinceDay('c.day')}`),
    pool.query('SELECT coalesce(sum(views), 0) v, coalesce(sum(likes), 0) l, coalesce(sum(comments), 0) c FROM videos WHERE NOT hidden AND yt_public').then((r) => r.rows[0], () => null),
    pool.query(`SELECT count(*) FILTER (WHERE status = 'active')::int n FROM push_subscriptions`).then((r) => r.rows[0], () => null)
  ]);
  return { days, web, subs, mail: mail && { ...mail, clicks: clicks?.n ?? 0 }, guide, trail, join: joinLinks || joinMails ? { clicks: (joinLinks?.n || 0) + (joinMails?.n || 0) } : null, members, camp, yt, push };
}

/** h = { esc, num, fmtDay } (utilidades del panel, para no importar admin.js de forma circular). */
export function makeStatsAdmin({ esc, num, fmtDay }) {
  /** Un apartado: título, sus cifras [[etiqueta, valor]] y los enlaces a su pantalla completa [[texto, dirección, se abre en el visor]]. */
  const block = (id, title, figs, links) => `<div class="card" id="${id}"><h2>${title}</h2>
    ${figs ? `<div class="figs">${figs.map(([l, v]) => `<div><b>${num(v)}</b><span class="mut">${l}</span></div>`).join('')}</div>` : '<p class="mut" style="margin:0">Todavía no hay datos.</p>'}
    <div class="acts left" style="margin-top:14px">${links.map(([l, href, view]) => `<a href="${href}"${view ? ` ${VIEW} data-title="${esc(view)}"` : ''}>${l}</a>`).join('')}</div></div>`;

  async function page(pool, ctx) {
    const days = readPeriod(ctx.query.dias), d = await statsData(pool, days), label = STATS_PERIODS.find(([p]) => p === days)[2];
    const [top, vis] = await Promise.all([
      pool.query('SELECT title, slug, views, likes, comments FROM videos WHERE NOT hidden AND yt_public ORDER BY views DESC LIMIT 10'),
      pool.query(`SELECT date_trunc('day', ts) d, count(*) c, count(DISTINCT visitor_id) u FROM visits WHERE ts > now() - interval '14 days' GROUP BY 1 ORDER BY 1 DESC`)
    ]);
    return `${head('Estadísticas', { sub: `La cifra clave de cada apartado, todas ${label}. Para el detalle, entra en cada uno.` })}
  <div class="acts left" role="group" aria-label="Periodo" style="margin:0 0 12px">${STATS_PERIODS.map(([p, l]) => `<a href="${URL_BASE}${p === USUAL ? '' : `?dias=${p}`}"${p === days ? ' class="main" aria-current="true"' : ''}>${l}</a>`).join('')}</div>
  <div class="cols">
  ${block('web', 'La web', d.web && [['Visitas', d.web.visits], ['Visitantes distintos', d.web.people]], [['Panel completo de la web', '/estadisticas', 'Panel completo de la web']])}
  ${block('miembros', 'Camino a miembro', (d.join || d.members) && [['Pulsan «Hacerme miembro»', d.join?.clicks || 0], ['Miembros nuevos', d.members?.joined || 0], ['Miembros ahora', d.members?.now || 0]], [['Camino a miembro', '/admin/camino'], ['Por red social', '/admin/messages#pulsaciones']])}
  ${block('suscriptores', 'Suscriptores', d.subs && [['Se apuntan', d.subs.joined], ['Se dan de baja', d.subs.gone], ['Reciben emails ahora', d.subs.now]], [['Suscriptores', '/admin/subscribers']])}
  ${block('emails', 'Emails', d.mail && [['Enviados', d.mail.sent], ['Abiertos', d.mail.opened], ['Clics', d.mail.clicks]], [['Estadísticas de los emails', '/admin/emails/stats']])}
  ${block('guia', 'Enlace de la guía', d.guide && [['Abren el enlace', d.guide.visits], ['Dejan su correo', d.guide.sent], ['Confirman', d.guide.confirmed], ['Descargan la guía', d.guide.downloaded]], [['Enlace de la guía', '/admin/emails/guide']])}
  ${block('campanas', 'Campañas de la web', d.camp && [['Veces vistas', d.camp.views], ['Pulsaciones', d.camp.clicks], ['Se apuntan', d.camp.signups]], [['Campañas', '/admin/campaigns']])}
  ${block('recorrido', 'Qué hacen en la web', d.trail && [['Personas', d.trail.people], ['Páginas y pulsaciones', d.trail.steps]], [['Qué hacen en la web', '/admin/emails/web']])}
  </div>
  <div class="card" id="canal"><h2>El canal, desde el principio</h2>
  ${kpis([d.yt && ['Visualizaciones', num(d.yt.v), 'en YouTube'], d.yt && ['Me gusta', num(d.yt.l)], d.yt && ['Comentarios', num(d.yt.c)], d.push && ['Avisos push', num(d.push.n), 'dispositivos activos', '/admin/notifications']]).replace('class="grid"', 'class="grid" style="margin:0"')}</div>
  <div class="card scroll"><h2>Vídeos más vistos</h2><table><tr><th>Vídeo</th><th class="num">Vistas</th><th class="num">Me gusta</th><th class="num">Comentarios</th></tr>
  ${top.rows.map((x) => `<tr><td><a class="t" href="/video/${esc(x.slug)}" ${VIEW}>${esc(x.title)}</a></td><td class="num">${num(x.views)}</td><td class="num">${num(x.likes)}</td><td class="num">${num(x.comments)}</td></tr>`).join('')}</table></div>
  <div class="card scroll"><h2>Visitas a la web (14 días)</h2><table><tr><th>Día</th><th class="num">Visitas</th><th class="num">Visitantes</th></tr>${vis.rows.map((x) => `<tr><td data-s="${new Date(x.d).getTime()}">${fmtDay(x.d)}</td><td class="num">${num(x.c)}</td><td class="num">${num(x.u)}</td></tr>`).join('') || '<tr><td colspan="3" class="mut">Todavía no hay visitas registradas.</td></tr>'}</table></div>`;
  }
  return { views: { stats: page } };
}
