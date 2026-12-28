// api/_lib/newsletter/subscribersUi.js - /admin/subscribers: quién recibe los emails, con buscador, filtros y cambios en lote.
import { ADMIN_TRACKING, CAN_RECEIVE, COURSE_TRACKING, cleanEmail, looksMistyped, oneLine } from './core.js';
import { ago, btn, head, kpis, readSort, sortHead, sortPick } from '../panel/layout.js';
import { INTERESTED, INTERESTED_LABEL, whereOf } from './interested.js';
import { WALKS } from './webTrail.js';

// Punto junto al nombre según lo que ha mirado en la web (WALKS)
const WALK = { 1: ['#22c55e', 'Se dio un paseo por la web'], 2: ['#3b82f6', 'Curioseó más: 3 páginas o vídeos, o vio parte de un vídeo'] };
const dot = (level) => `<span aria-hidden="true" style="display:inline-block;flex:none;width:11px;height:11px;border-radius:50%;background:${WALK[level][0]}"></span>`;

const PAGE = 50, URL_BASE = '/admin/subscribers';
const STATES = { '': 'Todos', si: 'Reciben emails', no: 'No reciben', int: INTERESTED_LABEL, baja: 'Bajas y direcciones que fallan', falla: 'Solo direcciones que fallan' };
const OUT = { unsubscribed: 'Baja', bounced: 'No le llegan', invalid: 'Dirección mal escrita' };
// Se puede activar a quien ya aceptó, y a los del curso, que aceptaron al apuntarse. Nunca a quien se dio de baja: eso se deshace persona a persona, en su ficha.
const CAN_ENABLE = `s.status = 'active' AND (s.consent_marketing OR (s.source LIKE 'lista-espera-curso%' AND s.unsubscribed_at IS NULL AND NOT EXISTS (SELECT 1 FROM newsletter_bajas b WHERE b.subscriber_id = s.id)))`;

// Por qué se puede ordenar la lista (?orden=clave, o -clave al revés). Sin elegir nada, primero quien se apuntó hace menos.
const SORTS = { persona: 'lower(s.email)', pais: `nullif(lower(s.country), '')`, origen: 'lower(s.source)', alta: 's.created_at', estado: `(CASE WHEN s.status <> 'active' THEN 2 WHEN ${CAN_RECEIVE} THEN 0 ELSE 1 END)` };
const NOWHERE = '-'; // en el filtro de país, quien no lo tiene
// Contadores de la cabecera (?dias=N, 0 = todo). El 1 es hoy, desde las 0:00 de Madrid, y es lo que sale sin elegir nada.
const PERIODS = [[1, 'Hoy', 'hoy'], [7, '7 días', 'últimos 7 días'], [15, '15 días', 'últimos 15 días'], [30, '1 mes', 'último mes'], [90, '3 meses', 'últimos 3 meses'], [180, '6 meses', 'últimos 6 meses'], [365, '1 año', 'último año'], [0, 'Todo', 'desde el principio']];
/** Emails que han salido, emails que alguien ha abierto y guías que han salido en esos días. Un email cuenta como abierto una sola vez en el periodo, aunque se enviara antes; pulsar un enlace también es abrirlo. */
export async function mailCounts(pool, days) {
  const since = (c) => `($1 = 0 OR ${c} >= ((now() AT TIME ZONE 'Europe/Madrid')::date - ($1::int - 1))::timestamp AT TIME ZONE 'Europe/Madrid')`;
  const { rows: [r] } = await pool.query(
    `SELECT count(*)::int sent, count(*) FILTER (WHERE c.kind = 'guia1' OR t.audience = 'sin_guia')::int guides,
       (SELECT count(DISTINCT e.delivery_id)::int FROM email_events e WHERE e.type IN ('open','click') AND ${since('e.at')}) opened
     FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id LEFT JOIN email_templates t ON t.id = c.template_id WHERE d.status = 'sent' AND ${since('d.attempted_at')}`, [days]);
  return r;
}
const USUAL = '-alta', SORT_COLS = [['persona', 'Persona'], ['pais', 'País'], ['origen', 'Origen'], ['alta', 'Se apuntó'], ['estado', 'Estado']];

export function makeSubscribersAdmin({ esc, fmtDate, num, flashBox, audit }) {
  function readFilter(src = {}) {
    const sort = readSort(src.orden, Object.keys(SORTS), USUAL);
    const f = { q: oneLine(src.q, 80), st: src.st in STATES ? src.st : '', o: oneLine(src.o, 60), pais: oneLine(src.pais, 60), orden: sort.value, sort, dias: PERIODS.some(([d]) => String(d) === String(src.dias)) ? Number(src.dias) : 1 };
    const params = [], where = ['true'];
    if (f.q) { params.push(`%${f.q.replace(/[\\%_]/g, '\\$&')}%`); where.push(`(s.email ILIKE $1 OR concat_ws(' ', s.first_name, s.last_name) ILIKE $1)`); }
    if (f.o) { params.push(f.o); where.push(`s.source = $${params.length}`); }
    if (f.pais === NOWHERE) where.push(`coalesce(s.country, '') = ''`);
    else if (f.pais) { params.push(f.pais); where.push(`s.country = $${params.length}`); }
    if (f.st === 'si') where.push(CAN_RECEIVE);
    if (f.st === 'no') where.push(`s.status = 'active' AND NOT (${CAN_RECEIVE})`);
    if (f.st === 'baja') where.push(`s.status <> 'active'`);
    if (f.st === 'falla') where.push(`s.status = 'bounced'`);
    if (f.st === 'int') where.push(`s.id IN (SELECT i.subscriber_id FROM (${INTERESTED}) i)`);
    return { ...f, params, where: where.join(' AND ') };
  }
  const dias = (f) => f.dias === 1 ? '' : String(f.dias); // «0» (todo) también va en la dirección
  const listUrl = (f, pg, orden = f.orden) => { const u = new URLSearchParams(Object.entries({ q: f.q, st: f.st, o: f.o, pais: f.pais, orden: orden === USUAL ? '' : orden, dias: dias(f), pg: pg > 1 ? pg : '' }).filter(([, v]) => v)); return `${URL_BASE}${u.size ? `?${u}` : ''}`; };

  async function page(pool, ctx) {
    const f = readFilter(ctx.query);
    const [{ rows: [t] }, { rows: [{ n: found }] }, { rows: sources }, { rows: countries }, mails] = await Promise.all([
      pool.query(`SELECT count(*)::int total, count(*) FILTER (WHERE ${CAN_RECEIVE})::int yes, count(*) FILTER (WHERE s.status = 'active' AND NOT (${CAN_RECEIVE}))::int no, count(*) FILTER (WHERE s.status <> 'active')::int out, count(*) FILTER (WHERE s.status = 'bounced')::int dead,
        (SELECT count(*)::int FROM (${INTERESTED}) i JOIN subscribers s ON s.id = i.subscriber_id WHERE ${CAN_RECEIVE}) keen FROM subscribers s`),
      pool.query(`SELECT count(*)::int n FROM subscribers s WHERE ${f.where}`, f.params),
      pool.query('SELECT source, count(*)::int n FROM subscribers GROUP BY 1 ORDER BY n DESC'),
      pool.query(`SELECT coalesce(country, '') country, count(*)::int n FROM subscribers GROUP BY 1 ORDER BY n DESC, 1`),
      mailCounts(pool, f.dias)
    ]);
    const pages = Math.max(1, Math.ceil(found / PAGE)), pg = Math.min(pages, Math.max(1, parseInt(ctx.query.pg, 10) || 1));
    const { rows } = await pool.query(`SELECT s.*, (${CAN_RECEIVE}) gets, (${CAN_ENABLE}) can, i.last_at keen_at, i.by_email, i.by_web, w.level walk, l.at mail_at, l.subject mail_subject, l.n mail_n FROM subscribers s LEFT JOIN (${INTERESTED}) i ON i.subscriber_id = s.id LEFT JOIN (${WALKS}) w ON w.subscriber_id = s.id
      LEFT JOIN LATERAL (SELECT d.attempted_at at, coalesce(d.sent_subject, c.subject) subject, (count(*) OVER ())::int n FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE d.subscriber_id = s.id AND d.status = 'sent' ORDER BY d.attempted_at DESC LIMIT 1) l ON true WHERE ${f.where} ORDER BY ${SORTS[f.sort.key]} ${f.sort.dir < 0 ? 'DESC' : 'ASC'} NULLS LAST, s.created_at DESC, s.id DESC LIMIT ${PAGE} OFFSET ${(pg - 1) * PAGE}`, f.params);
    const csrf = `<input type="hidden" name="csrf" value="${esc(ctx.session.csrf)}">`;
    const keep = csrf + Object.entries({ q: f.q, st: f.st, o: f.o, pais: f.pais, orden: f.orden, dias: dias(f), pg }).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join('');
    const opt = (v, l, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(l)}</option>`;
    const period = PERIODS.find(([d]) => d === f.dias)[2];
    const state = (r) => r.status !== 'active' ? `<span class="tag">${OUT[r.status] || esc(r.status)}</span>` : r.gets ? '<span class="tag ok">Recibe emails</span>' : `<span class="tag">No recibe</span>${r.can ? '' : '<div class="mut">sin permiso</div>'}`;
    const one = (r, act, label, cls = '') => `<form method="post" action="${URL_BASE}/receive">${keep}<input type="hidden" name="scope" value="sel"><input type="hidden" name="ids" value="${r.id}"><button name="act" value="${act}"${cls}>${label}</button></form>`;
    return `${head('Suscriptores', { sub: 'Quién está apuntado a tus emails. Desactivar no es dar de baja: puedes volver a activar a esa persona cuando quieras. Para darla de baja o de alta, entra en su ficha.', actions: `${f.st === 'int' && t.keen ? btn('Enviarles un email', { href: '/admin/emails/templates?para=int', ic: 'emails' }) : ''}${btn('Añadir suscriptor', { open: 'nuevo', ic: 'plus', sec: f.st === 'int' && t.keen > 0 })}${btn('Descargar la lista', { href: `${URL_BASE}/export`, sec: true })}` })}${flashBox(ctx.query)}
  <details class="card pop" id="nuevo"><summary>Añadir un suscriptor</summary><form class="form" method="post" action="${URL_BASE}/add">${csrf}
    <div class="row"><div><label>Email</label><input name="email" type="email" required></div><div><label>Nombre</label><input name="first_name" maxlength="80"></div><div><label>Origen</label><input name="source" value="manual" maxlength="60"></div></div>
    <div class="chk"><input type="checkbox" name="consent" id="c"><label for="c" style="margin:0;color:inherit">Ha dado su consentimiento para recibir emails</label></div><button>Añadir</button></form></details>
  ${kpis([['Total', num(t.total)], ['Reciben emails', num(t.yes)], ['No reciben', num(t.no)], ['Bajas y fallidos', num(t.out)], ['Interesados en ser miembro', num(t.keen), 'han pulsado «Hazte miembro»', `${URL_BASE}?st=int`]])}
  <div class="acts left" role="group" aria-label="Periodo de los contadores" style="margin:0 0 12px">${PERIODS.map(([d, l]) => `<a href="${esc(listUrl({ ...f, dias: d }, pg))}"${d === f.dias ? ' class="main" aria-current="true"' : ''}>${l}</a>`).join('')}</div>
  ${kpis([['Emails enviados', num(mails.sent), period], ['Emails abiertos', num(mails.opened), period], ['Guías enviadas', num(mails.guides), period]])}
  ${t.dead ? `<details class="card"><summary style="cursor:pointer;font-weight:650">Eliminar ${t.dead === 1 ? 'la dirección que falla' : `las ${num(t.dead)} direcciones que fallan`}…</summary>
    <p class="mut">Rechazaron un email y ya no se les envía. Se borran con su historial y no se puede deshacer. Tampoco volverán a entrar si importas la lista. <a style="color:var(--acc)" href="${URL_BASE}?st=falla">Ver cuáles son</a></p>
    <form method="post" action="${URL_BASE}/purge">${csrf}<input type="hidden" name="expect" value="${t.dead}"><button class="danger">Eliminar</button></form></details>` : ''}
  <form method="get" action="${URL_BASE}" class="filters"><input type="search" name="q" value="${esc(f.q)}" placeholder="Buscar por email o nombre" aria-label="Buscar">
    <select name="st" aria-label="Estado">${Object.entries(STATES).map(([k, l]) => opt(k, l, k === f.st)).join('')}</select>
    <select name="o" aria-label="Origen">${opt('', 'Todos los orígenes', !f.o)}${sources.map(s => opt(s.source, `${s.source} (${s.n})`, s.source === f.o)).join('')}</select>
    <select name="pais" aria-label="País">${opt('', 'Todos los países', !f.pais)}${countries.map(c => opt(c.country || NOWHERE, `${c.country || 'Sin dato'} (${c.n})`, (c.country || NOWHERE) === f.pais)).join('')}</select>
    ${sortPick(f.sort, SORT_COLS)}<input type="hidden" name="dias" value="${dias(f)}"><button class="sec">Buscar</button>${f.q || f.st || f.o || f.pais || f.orden ? `<a class="btn sec" href="${esc(listUrl(readFilter({ dias: f.dias }), 1))}">Quitar filtros</a>` : ''}</form>
  <form method="post" action="${URL_BASE}/receive" id="bulk" class="acts bulk">${keep}<input type="hidden" name="expect" value="${found}">
    <select name="scope" aria-label="A cuáles"><option value="sel">Marcadas</option><option value="all">Las ${num(found)} de esta búsqueda</option></select>
    <button name="act" value="on" class="go">Activar</button><button name="act" value="off">Desactivar</button></form>
  <div class="card scroll"><div style="display:flex;flex-wrap:wrap;gap:6px 20px;margin:0 0 6px">${Object.entries(WALK).map(([k, [, l]]) => `<span style="display:inline-flex;align-items:center;gap:8px">${dot(k)}${l}</span>`).join('')}</div>
  <p class="mut" style="margin:0 0 12px">Sin punto: solo la guía o el email, o no se sabe (no aceptó las cookies o se apuntó antes del 26/12/2026).</p><table class="rows" data-server><tr><th class="pick"><input type="checkbox" id="all" aria-label="Marcar todas las de esta página"></th>${SORT_COLS.map(([key, label]) => sortHead(label, key, f.sort, (o) => listUrl(f, 1, o), { desc: key === 'alta', pick: { pais: 'pais', origen: 'o', estado: 'st' }[key] })).join('')}<th></th></tr>
  ${rows.map(r => `<tr><td class="pick"><input type="checkbox" name="ids" value="${r.id}" form="bulk" aria-label="Marcar ${esc(r.email)}"></td>
    <td>${r.walk ? `<a href="/admin/emails/web?persona=${r.id}" title="${WALK[r.walk][1]}. Ver lo que hizo" aria-label="${WALK[r.walk][1]}. Ver lo que hizo" style="display:inline-block;margin-right:8px;text-decoration:none">${dot(r.walk)}</a>` : ''}<a href="/admin/emails/stats?persona=${r.id}">${esc(r.email)}</a><div class="mut">${esc([r.first_name, r.last_name].filter(Boolean).join(' '))}</div>${r.mail_at ? `<div class="mut">Último email ${ago(r.mail_at)}: «${esc(r.mail_subject)}»</div><a href="/admin/emails/stats?persona=${r.id}#recibidos">Ver ${r.mail_n === 1 ? 'el email enviado' : `los ${num(r.mail_n)} emails enviados`}</a>` : '<div class="mut">Sin emails todavía</div>'}</td>
    <td class="mut" data-l="País">${esc(r.country || '—')}</td><td class="mut" data-l="Origen">${esc(r.source)}</td><td class="mut" data-l="Se apuntó" style="white-space:nowrap">${fmtDate(r.created_at)}</td><td>${state(r)}${r.keen_at ? `<div class="tags"><span class="tag warn" title="Pulsó «Hazte miembro» ${whereOf(r)}">Interesado</span></div><div class="mut">pulsó el ${fmtDate(r.keen_at).split(',')[0]}</div>` : ''}</td>
    <td><div class="acts"><a href="/admin/emails/stats?persona=${r.id}#editar">Editar</a>${r.gets ? one(r, 'off', 'Desactivar') : r.can ? one(r, 'on', 'Activar', ' class="go"') : ''}</div></td></tr>`).join('') || '<tr><td colspan="7" class="mut">Sin resultados.</td></tr>'}
  </table>${pages > 1 ? `<div class="acts pager">${pg > 1 ? `<a href="${esc(listUrl(f, pg - 1))}">Anterior</a>` : ''}<span class="mut">Página ${pg} de ${pages}</span>${pg < pages ? `<a href="${esc(listUrl(f, pg + 1))}">Siguiente</a>` : ''}</div>` : ''}</div>
  <p class="mut">«Descargar la lista» baja un archivo para hoja de cálculo, solo con quienes reciben emails.</p>`;
  }

  const back = (b) => listUrl(readFilter(b), parseInt(b.pg, 10) || 1);
  const actions = {
    /** Activa o desactiva a las marcadas o a todas las de la búsqueda. */
    async 'subscribers/receive'(pool, ctx) {
      const b = ctx.body, f = readFilter(b), to = back(b), all = b.scope === 'all', on = b.act === 'on';
      const ids = [].concat(b.ids || []).map(v => parseInt(v, 10)).filter(v => v > 0);
      if (!on && b.act !== 'off') return [to, 'e', 'Elige qué hacer.'];
      if (!all && !ids.length) return [to, 'e', 'Marca al menos una persona.'];
      const scope = all ? f.where : 's.id = ANY($1::bigint[])', params = all ? f.params : [ids];
      const { rows: [{ n }] } = await pool.query(`SELECT count(*)::int n FROM subscribers s WHERE ${scope}`, params);
      if (all && n !== Number(b.expect)) return [to, 'e', 'La lista ha cambiado desde que la abriste. Revísala y vuelve a pulsar.'];
      const course = `s.source LIKE 'lista-espera-curso%'`;
      const { rowCount } = on
        // A los del curso se les anota de dónde viene el permiso, sin inventar una fecha de aceptación en la web.
        ? await pool.query(`UPDATE subscribers s SET receives = true, consent_marketing = true,
            consent_note = CASE WHEN s.consent_marketing THEN s.consent_note ELSE '${COURSE_TRACKING}. Activado en el panel.' || coalesce(' ' || s.consent_note, '') END,
            interests = CASE WHEN ${course} AND NOT 'curso' = ANY(s.interests) THEN s.interests || '{curso}'::text[] ELSE s.interests END
            WHERE ${scope} AND ${CAN_ENABLE}`, params)
        : await pool.query(`UPDATE subscribers s SET receives = false WHERE ${scope} AND s.status = 'active'`, params);
      await audit(pool, ctx.session, on ? 'subscribers_on' : 'subscribers_off', { n: rowCount, ...(all ? { q: f.q, st: f.st, o: f.o, pais: f.pais } : { ids: ids.slice(0, 100) }) }, ctx.ip);
      const skipped = n - rowCount, s = rowCount === 1 ? '' : 's';
      return [to, 'm', `${rowCount} persona${s} ${on ? 'activada' : 'desactivada'}${s}.${skipped ? ` ${skipped} sin cambiar: ${on ? 'se dieron de baja, su dirección falla o no han dado permiso' : 'ya estaban de baja o su dirección falla'}.` : ''}`];
    },
    /** Elimina de una vez a quienes rechazaron un email. Solo queda la huella de la dirección, para no volver a importarla. */
    async 'subscribers/purge'(pool, ctx) {
      const { rows: [r] } = await pool.query(
        `WITH dead AS (SELECT id, email FROM subscribers WHERE status = 'bounced' AND (SELECT count(*) FROM subscribers WHERE status = 'bounced') = $1),
         keep AS (INSERT INTO newsletter_rechazadas (email_hash) SELECT encode(sha256(convert_to(lower(email), 'UTF8')), 'hex') FROM dead ON CONFLICT DO NOTHING),
         gone AS (DELETE FROM subscribers s USING dead WHERE s.id = dead.id RETURNING s.id)
         SELECT count(*)::int n FROM gone`, [parseInt(ctx.body.expect, 10) || 0]);
      if (!r.n) return [URL_BASE, 'e', 'La lista ha cambiado desde que la abriste. Revísala y vuelve a pulsar.'];
      await audit(pool, ctx.session, 'subscribers_purged', { n: r.n }, ctx.ip);
      return [URL_BASE, 'm', r.n === 1 ? '1 dirección eliminada.' : `${r.n} direcciones eliminadas.`];
    },
    /** Corrige los datos de una persona, también si está de baja. No toca su permiso, su baja ni su historial. */
    async 'subscribers/edit'(pool, ctx) {
      const id = parseInt(ctx.body.id, 10) || 0, to = `/admin/emails/stats?persona=${id}`;
      const { rows: [s] } = await pool.query('SELECT email, status FROM subscribers WHERE id = $1', [id]);
      if (!s) return [URL_BASE, 'e', 'Esa persona no existe.'];
      const email = cleanEmail(ctx.body.email), changed = email !== s.email.toLowerCase();
      if (!email || (changed && looksMistyped(email))) return [to, 'e', 'Ese email no está bien escrito. No se ha guardado nada.'];
      const text = (v, max) => oneLine(v, max) || null;
      try {
        // Una dirección corregida deja de contar como fallida, pero queda desactivada: activarla es otra decisión.
        await pool.query(`UPDATE subscribers SET email = CASE WHEN $6 THEN $2 ELSE email END, first_name = $3, last_name = $4, country = $5,
            receives = CASE WHEN $6 AND status IN ('invalid','bounced') THEN false ELSE receives END, status = CASE WHEN $6 AND status IN ('invalid','bounced') THEN 'active' ELSE status END
          WHERE id = $1`, [id, email, text(ctx.body.first_name, 80), text(ctx.body.last_name, 120), text(ctx.body.country, 60), changed]);
      } catch (err) {
        if (err.code === '23505') return [to, 'e', 'Ese email ya es de otra persona de la lista. No se ha guardado nada.'];
        throw err;
      }
      await audit(pool, ctx.session, 'subscriber_edited', { id, email: changed }, ctx.ip);
      return [to, 'm', changed && ['invalid', 'bounced'].includes(s.status) ? 'Guardado. Sigue sin recibir emails: actívala en Suscriptores cuando quieras.' : 'Guardado.'];
    },
    async 'subscribers/status'(pool, ctx) {
      const id = parseInt(ctx.body.id, 10) || 0, to = `/admin/emails/stats?persona=${id}`;
      if (ctx.body.status === 'active') {
        // Decisión del administrador, de una en una y sin email de confirmación. La baja sigue en el historial, con la fecha en que se deshizo.
        const { rowCount } = await pool.query(
          `WITH old AS (SELECT id, unsubscribed_at FROM subscribers WHERE id = $1 AND status = 'unsubscribed' FOR UPDATE),
           s AS (UPDATE subscribers s SET status = 'active', receives = true, consent_marketing = true, unsubscribed_at = NULL,
             consent_note = 'Reactivado por el administrador el ' || to_char(now() AT TIME ZONE 'Europe/Madrid', 'DD/MM/YYYY') || '.' || coalesce(' ' || s.consent_note, ''),
             tracking_ok = coalesce(s.tracking_note, '') NOT LIKE 'Retirado%', tracking_note = coalesce(s.tracking_note, $2) FROM old WHERE s.id = old.id RETURNING s.id),
           last AS (UPDATE newsletter_bajas SET reactivated_at = now() WHERE id = (SELECT b.id FROM newsletter_bajas b JOIN old ON old.id = b.subscriber_id WHERE b.reactivated_at IS NULL ORDER BY b.at DESC, b.id DESC LIMIT 1) RETURNING id),
           -- Las bajas hechas desde el panel no tenían fila propia
           add AS (INSERT INTO newsletter_bajas (subscriber_id, at, reactivated_at) SELECT id, coalesce(unsubscribed_at, now()), now() FROM old WHERE NOT EXISTS (SELECT 1 FROM last))
           SELECT id FROM s`, [id, ADMIN_TRACKING]);
        if (!rowCount) return [to, 'e', 'Esa persona no está de baja.'];
        await audit(pool, ctx.session, 'subscriber_status', { id, status: 'active' }, ctx.ip);
        return [to, 'm', 'Hecho. Vuelve a recibir emails.'];
      }
      if (ctx.body.status !== 'unsubscribed') return [to, 'e', 'Elige qué hacer.'];
      await pool.query(`WITH u AS (UPDATE subscribers SET status = 'unsubscribed', consent_marketing = false, tracking_ok = false, visit = NULL, unsubscribed_at = now() WHERE id = $1 AND status = 'active' RETURNING id)
        DELETE FROM web_trails t USING u WHERE t.subscriber_id = u.id`, [id]);
      await audit(pool, ctx.session, 'subscriber_status', { id, status: 'unsubscribed' }, ctx.ip);
      return [to, 'm', 'Dado de baja.'];
    }
  };
  return { views: { subscribers: page }, actions };
}
