// api/_lib/panel/memberPath.js - /admin/camino: los pasos que van de visitar la web a hacerse miembro del canal, juntos en una pantalla.
// No mide nada nuevo: lee lo que ya guardan las visitas, la newsletter, el enlace /unirme y la lista de miembros.
import { VIEW, head, kpis } from './layout.js';
import { INTERESTED } from '../newsletter/interested.js';
import { CAN_RECEIVE } from '../newsletter/core.js';

export const PATH_PERIODS = [7, 30, 90];
const USUAL = 30, WEEKS = 8, URL_BASE = '/admin/camino';
/** Los que se apuntan ellos mismos en la web: ni los importados de la lista del curso ni los añadidos a mano. */
const SIGNED_UP = `s.source NOT LIKE 'lista-espera-curso%' AND s.source <> 'manual'`;
/** El botón «Hazte miembro» de un email: va directo a YouTube, así que no pasa por /unirme. */
const JOIN_CLICK = `e.type = 'click' AND e.url LIKE '%/join'`;
const TODAY = `(now() AT TIME ZONE 'Europe/Madrid')::date`;
const DAY = (c) => `(${c} AT TIME ZONE 'Europe/Madrid')::date`;
/** b.cur: primer instante del periodo ($1 días, hoy incluido) · b.prev: primer instante de los $1 días anteriores. */
const B = `(SELECT d today, (d - ($1::int - 1))::timestamp AT TIME ZONE 'Europe/Madrid' cur, (d - (2 * $1::int - 1))::timestamp AT TIME ZONE 'Europe/Madrid' prev FROM (SELECT ${TODAY} d) x) b`;
const pair = (col, what = '*') => `count(${what}) FILTER (WHERE ${col} >= b.cur)::int cur, count(${what}) FILTER (WHERE ${col} < b.cur)::int prev`;
/** De dónde puede venir una pulsación, en el orden en que se enseña. `otro` solo sale si tiene alguna. */
export const ORIGINS = [['web', 'Botones de la web'], ['email', 'Emails'], ['ig', 'Instagram'], ['fb', 'Facebook'], ['tiktok', 'TikTok'], ['yt', 'YouTube'], ['otro', 'Sin red']];

export const readDays = (v) => PATH_PERIODS.includes(Number(v)) ? Number(v) : USUAL;

/** Cómo va una cifra frente al periodo anterior, en una línea. */
export function delta(cur, prev) {
  const d = Number(cur) - Number(prev), n = Math.abs(d).toLocaleString('es-ES');
  if (!d) return 'Igual que antes';
  return `<span class="${d > 0 ? 'ok' : 'bad'}">${d > 0 ? '▲' : '▼'} ${n} ${d > 0 ? 'más' : 'menos'}</span> · antes ${Number(prev).toLocaleString('es-ES')}`;
}

/** Todas las cifras de la pantalla para un periodo de `days` días. */
export async function pathData(pool, days) {
  const one = (sql) => pool.query(sql, [days]).then((r) => r.rows[0]);
  const [visits, signups, openers, mailClicks, links, members, gone, mails, weeks, list, keen, videos] = await Promise.all([
    one(`SELECT ${pair('v.ts')} FROM visits v, ${B} WHERE v.ts >= b.prev`),
    one(`SELECT ${pair('s.created_at')} FROM subscribers s, ${B} WHERE s.created_at >= b.prev AND ${SIGNED_UP}`),
    one(`SELECT ${pair('e.at', 'DISTINCT d.subscriber_id')} FROM email_events e JOIN email_deliveries d ON d.id = e.delivery_id, ${B} WHERE e.type IN ('open','click') AND e.at >= b.prev`),
    one(`SELECT ${pair('e.at')} FROM email_events e, ${B} WHERE ${JOIN_CLICK} AND e.at >= b.prev`),
    pool.query(`SELECT j.network, coalesce(sum(j.clicks) FILTER (WHERE j.day > b.today - $1::int), 0)::int cur, coalesce(sum(j.clicks) FILTER (WHERE j.day <= b.today - $1::int), 0)::int prev
                FROM join_clicks j, ${B} WHERE j.day > b.today - 2 * $1::int GROUP BY 1`, [days]).then((r) => r.rows),
    one(`SELECT ${pair('coalesce(m.member_since, m.first_seen_at)')} FROM yt_members m, ${B} WHERE coalesce(m.member_since, m.first_seen_at) >= b.prev`),
    one(`SELECT ${pair('m.gone_at')} FROM yt_members m, ${B} WHERE m.status = 'gone' AND m.gone_at >= b.prev`),
    pool.query(`SELECT c.id, c.subject, c.started_at, count(*)::int clicks, count(DISTINCT d.subscriber_id)::int people
                FROM email_events e JOIN email_deliveries d ON d.id = e.delivery_id JOIN email_campaigns c ON c.id = d.campaign_id, ${B}
                WHERE ${JOIN_CLICK} AND e.at >= b.cur GROUP BY c.id ORDER BY people DESC, clicks DESC, c.id DESC LIMIT 10`, [days]).then((r) => r.rows),
    pool.query(`SELECT w.d, to_char(w.d, 'DD/MM/YY') label,
        (SELECT count(*)::int FROM visits v WHERE ${DAY('v.ts')} >= w.d AND ${DAY('v.ts')} < w.d + 7) visits,
        (SELECT count(*)::int FROM subscribers s WHERE ${DAY('s.created_at')} >= w.d AND ${DAY('s.created_at')} < w.d + 7 AND ${SIGNED_UP}) signups,
        (SELECT coalesce(sum(j.clicks), 0)::int FROM join_clicks j WHERE j.day >= w.d AND j.day < w.d + 7)
          + (SELECT count(*)::int FROM email_events e WHERE ${JOIN_CLICK} AND ${DAY('e.at')} >= w.d AND ${DAY('e.at')} < w.d + 7) clicks,
        (SELECT count(*)::int FROM yt_members m WHERE ${DAY('coalesce(m.member_since, m.first_seen_at)')} >= w.d AND ${DAY('coalesce(m.member_since, m.first_seen_at)')} < w.d + 7) members
      FROM (SELECT date_trunc('week', ${TODAY})::date - 7 * g d FROM generate_series(0, ${WEEKS - 1}) g) w ORDER BY w.d DESC`).then((r) => r.rows),
    pool.query(`SELECT CASE WHEN members_api = 'forbidden' THEN last_import_at ELSE greatest(last_import_at, last_ok_at) END at, (SELECT count(*)::int FROM yt_members WHERE status = 'active') active FROM access_oauth WHERE id = 1`).then((r) => r.rows[0] || null, () => null),
    pool.query(`SELECT count(*)::int n, count(*) FILTER (WHERE i.last_at >= b.cur)::int cur FROM (${INTERESTED}) i JOIN subscribers s ON s.id = i.subscriber_id, ${B} WHERE ${CAN_RECEIVE}`, [days]).then((r) => r.rows[0]),
    // Si la tabla aún no existe (migración sin pasar), la pantalla sale igual, sin este bloque.
    pool.query(`SELECT j.video, v.title, v.slug, sum(j.clicks)::int clicks, coalesce(sum(j.clicks) FILTER (WHERE j.place = 'bajo'), 0)::int bajo,
                  coalesce(sum(j.clicks) FILTER (WHERE j.place = 'cabecera'), 0)::int cabecera
                FROM join_video_clicks j LEFT JOIN videos v ON v.youtube_id = j.video, ${B}
                WHERE j.day > b.today - $1::int GROUP BY j.video, v.title, v.slug ORDER BY clicks DESC, v.title LIMIT 20`, [days]).then((r) => r.rows, () => [])
  ]);
  const by = Object.fromEntries(links.map((r) => [r.network, r]));
  by.email = mailClicks;
  const origins = ORIGINS.map(([key, label]) => ({ key, label, cur: by[key]?.cur || 0, prev: by[key]?.prev || 0 })).filter((o) => o.key !== 'otro' || o.cur || o.prev);
  const clicks = { cur: origins.reduce((a, o) => a + o.cur, 0), prev: origins.reduce((a, o) => a + o.prev, 0) };
  return { days, visits, signups, openers, clicks, members, gone, origins, mails, weeks, list, keen, videos };
}

/**
 * Los cuatro pasos del camino en los últimos `days` días frente a los anteriores, para Inicio: { visits, signups, clicks, members }, cada uno { cur, prev }.
 * Un paso cuya tabla falte queda en null y los demás salen igual.
 */
export async function glance(pool, days = 7) {
  const one = (sql) => pool.query(sql, [days]).then((r) => r.rows[0], () => null);
  const [visits, signups, mails, links, members] = await Promise.all([
    one(`SELECT ${pair('v.ts')} FROM visits v, ${B} WHERE v.ts >= b.prev`),
    one(`SELECT ${pair('s.created_at')} FROM subscribers s, ${B} WHERE s.created_at >= b.prev AND ${SIGNED_UP}`),
    one(`SELECT ${pair('e.at')} FROM email_events e, ${B} WHERE ${JOIN_CLICK} AND e.at >= b.prev`),
    one(`SELECT coalesce(sum(j.clicks) FILTER (WHERE j.day > b.today - $1::int), 0)::int cur, coalesce(sum(j.clicks) FILTER (WHERE j.day <= b.today - $1::int), 0)::int prev
         FROM join_clicks j, ${B} WHERE j.day > b.today - 2 * $1::int`),
    one(`SELECT ${pair('coalesce(m.member_since, m.first_seen_at)')} FROM yt_members m, ${B} WHERE coalesce(m.member_since, m.first_seen_at) >= b.prev`)
  ]);
  const clicks = mails || links ? { cur: (mails?.cur || 0) + (links?.cur || 0), prev: (mails?.prev || 0) + (links?.prev || 0) } : null;
  return { visits, signups, clicks, members };
}

/** h = { esc, num, fmtDate } (utilidades del panel, para no importar admin.js de forma circular). */
export function makeMemberPathAdmin({ esc, num, fmtDate }) {
  async function page(pool, ctx) {
    const days = readDays(ctx.query.dias), d = await pathData(pool, days);
    const step = (n, label, v, href) => [`${n}. ${label}`, num(v.cur), delta(v.cur, v.prev), href];
    return `${head('Camino a miembro', { sub: `De visitar la web a hacerse miembro, paso a paso. Cada cifra son los últimos ${days} días; «antes» son los ${days} días anteriores.` })}
  <div class="acts left" role="group" aria-label="Periodo" style="margin:0 0 12px">${PATH_PERIODS.map((p) => `<a href="${URL_BASE}${p === USUAL ? '' : `?dias=${p}`}"${p === days ? ' class="main" aria-current="true"' : ''}>${p} días</a>`).join('')}</div>
  ${kpis([
    step(1, 'Visitan la web', d.visits, '/admin/stats'),
    step(2, 'Se apuntan', d.signups, '/admin/subscribers'),
    step(3, 'Abren un email', d.openers, '/admin/emails/stats'),
    step(4, 'Pulsan «Hacerme miembro»', d.clicks, '#origen'),
    step(5, 'Miembros nuevos', d.members, '/admin/members')
  ])}
  <div class="card" id="interesados"><h2>Interesados</h2>
    ${d.keen.n ? `<p style="margin:0 0 12px"><b>${num(d.keen.n)} ${d.keen.n === 1 ? 'persona de tu lista ha pulsado' : 'personas de tu lista han pulsado'} «Hazte miembro»</b>${d.keen.cur ? `, ${num(d.keen.cur)} en estos ${days} días` : ''}. Son las que más cerca están de serlo.</p>
    <div class="acts left"><a class="main" href="/admin/emails/templates?para=int">Enviarles un email</a><a href="/admin/subscribers?st=int">Ver quiénes son</a></div>`
    : '<p class="mut" style="margin:0">Todavía nadie de tu lista ha pulsado «Hazte miembro». Aquí saldrán en cuanto alguien lo haga, para escribirles solo a ellos.</p>'}</div>
  <div class="card scroll" id="origen"><h2>De dónde vienen las pulsaciones</h2>
    <table class="rows"><tr><th>Origen</th><th class="num">Últimos ${days} días</th><th class="num">Los ${days} anteriores</th></tr>
    ${d.origins.map((o) => `<tr><td><b>${o.label}</b></td><td class="num" data-l="Últimos ${days} días">${num(o.cur)}</td><td class="num mut" data-l="Los ${days} anteriores">${num(o.prev)}</td></tr>`).join('')}</table>
    <p class="mut" style="margin:10px 0 0">Los enlaces de cada red se copian en <a href="/admin/messages">Mensajes privados</a>.</p></div>
  <div class="card scroll" id="videos"><h2>Vídeos que más pulsaciones traen</h2>
    ${d.videos.length ? `<table class="rows"><tr><th>Vídeo</th><th class="num">Bajo el vídeo</th><th class="num">Arriba</th><th class="num">Pulsaciones</th></tr>
    ${d.videos.map((v) => `<tr><td>${v.slug ? `<a class="t" href="/video/${esc(v.slug)}" ${VIEW}>${esc(v.title)}</a>` : `<span class="mut">Vídeo que ya no está en la web (${esc(v.video)})</span>`}</td><td class="num" data-l="Bajo el vídeo">${num(v.bajo)}</td><td class="num" data-l="Arriba">${num(v.cabecera)}</td><td class="num" data-l="Pulsaciones"><b>${num(v.clicks)}</b></td></tr>`).join('')}</table>
    <p class="mut" style="margin:10px 0 0">Son los botones «Hacerme miembro» de la web: el grande bajo el reproductor y el pequeño de arriba.</p>`
    : `<p class="mut" style="margin:0">Nadie ha pulsado «Hacerme miembro» bajo un vídeo en estos ${days} días. El vídeo se apunta desde finales de diciembre de 2026; de las pulsaciones anteriores solo se sabe que fueron en la web.</p>`}</div>
  <div class="card scroll" id="emails"><h2>Emails que más pulsaciones traen</h2>
    ${d.mails.length ? `<table class="rows"><tr><th>Email</th><th>Enviado</th><th class="num">Personas</th><th class="num">Pulsaciones</th></tr>
    ${d.mails.map((m) => `<tr><td><a class="t" href="/admin/emails/stats?id=${m.id}">${esc(m.subject)}</a></td><td class="mut" data-l="Enviado" style="white-space:nowrap">${fmtDate(m.started_at)}</td><td class="num" data-l="Personas">${num(m.people)}</td><td class="num" data-l="Pulsaciones">${num(m.clicks)}</td></tr>`).join('')}</table>`
    : `<p class="mut" style="margin:0">Nadie ha pulsado «Hazte miembro» en un email en estos ${days} días.</p>`}</div>
  <div class="card scroll" id="semanas"><h2>Semana a semana</h2>
    <table class="rows" data-nosort><tr><th>Semana del</th><th class="num">Visitas</th><th class="num">Se apuntan</th><th class="num">Pulsaciones</th><th class="num">Miembros nuevos</th></tr>
    ${d.weeks.map((w, i) => `<tr><td>${w.label}${i ? '' : ' <span class="tag">en curso</span>'}</td><td class="num" data-l="Visitas">${num(w.visits)}</td><td class="num" data-l="Se apuntan">${num(w.signups)}</td><td class="num" data-l="Pulsaciones">${num(w.clicks)}</td><td class="num" data-l="Miembros nuevos">${num(w.members)}</td></tr>`).join('')}</table></div>
  <details class="card" id="como"><summary>Cómo se cuenta cada paso</summary>
    <p><b>Visitan la web</b>: todas las visitas, también las tuyas.</p>
    <p><b>Se apuntan</b>: quien deja su correo en la web y lo confirma. No cuentan los importados ni los añadidos a mano.</p>
    <p><b>Abren un email</b>: personas distintas que abren o pulsan algún email. Solo se sabe de quien dio permiso para medirlo.</p>
    <p><b>Pulsan «Hacerme miembro»</b>: veces que se pulsa, no personas. YouTube no dice quién termina pagando.</p>
    <p><b>Vídeos</b>: bajo qué vídeo de la web se pulsa el botón. Solo es un recuento por día, sin ningún dato de quien pulsa.</p>
    <p style="margin-bottom:0"><b>Miembros nuevos</b>: salen de la lista de miembros${d.list?.at ? `, actualizada el ${fmtDate(d.list.at)}` : ', que aún no se ha subido'}. Si entró alguien después, no aparece hasta <a href="/admin/members#lista">subirla de nuevo</a>.${d.gone.cur ? ` En estos ${days} días ha habido ${num(d.gone.cur)} ${d.gone.cur === 1 ? 'baja' : 'bajas'}.` : ''}</p></details>`;
  }
  return { views: { camino: page } };
}
