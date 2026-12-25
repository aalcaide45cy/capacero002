// api/_lib/newsletter/calendarUi.js - /admin/emails/calendar: qué email sale cada día y los ajustes del envío automático.
import { mailConfigured } from '../mail.js';
import { DAY_END, madrid } from './auto.js';
import { getConfig, saveConfig } from './config.js';
import { oneLine } from './core.js';
import { addDays, daysBetween, greetingOn, isPaused, loadPlan, project, queueBlock, queueList, sentInWeek, weekday } from './schedule.js';

const CAL = '/admin/emails/calendar', TPL = '/admin/emails/templates', PICKS = 20, MAX_AHEAD = 3660;
const WEEK = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const ORIGIN = { manual: 'escrito a mano', cola: 'automático', video1: 'vídeo nuevo', video2: 'vídeo, 2.º aviso' };
const BLOCKS = { 'tope semanal': 'Se ha llegado al máximo de emails de esa semana.', 'quitado a mano': 'Has quitado el email de este día.', 'día de la semana': 'Este día de la semana está desmarcado en los ajustes.', ritmo: 'Todavía no han pasado los días que has puesto entre emails.', 'hay uno fijado cerca': 'Hay un email fijado en los días siguientes.' };
const isDay = (d) => /^\d{4}-\d\d-\d\d$/.test(String(d)) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const es = (d) => d.split('-').reverse().join('/');
const longDay = (d) => `${WEEK[weekday(d) - 1]} ${Number(d.slice(8))} de ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
const calUrl = (o = {}) => { const u = new URLSearchParams(Object.entries(o).filter(([, v]) => v)); return `${CAL}${u.size ? `?${u}` : ''}`; };

/** Arrastrar un email a otro día. Sin ratón, cada día se abre con un toque y se mueve con el selector de fecha. */
export const CALENDAR_JS = `(function(){var f=document.getElementById('mover');if(!f)return;var id='';
document.addEventListener('dragstart',function(e){var a=e.target.closest&&e.target.closest('[data-t]');if(!a)return;id=a.dataset.t;f.elements.from.value=a.closest('[data-day]').dataset.day;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',id)});
[].forEach.call(document.querySelectorAll('[data-day][data-drop]'),function(d){d.addEventListener('dragover',function(e){if(id){e.preventDefault();d.classList.add('over')}});d.addEventListener('dragleave',function(){d.classList.remove('over')});
d.addEventListener('drop',function(e){e.preventDefault();d.classList.remove('over');if(!id||d.dataset.day===f.elements.from.value)return;f.elements.template.value=id;f.elements.day.value=d.dataset.day;f.submit()})});document.addEventListener('dragend',function(){id=''})})();`;

/** Primer día en el que todavía puede salir un email automático. */
export async function firstDay(pool, cfg) {
  const { day, time } = madrid();
  const { rowCount } = await pool.query('SELECT 1 FROM email_campaigns WHERE auto_day = $1', [day]);
  return rowCount || time >= DAY_END ? addDays(day, 1) : day;
}

/** El próximo email de la cola con los ajustes de ahora, y cuántos han salido esta semana. */
export async function upcoming(pool, cfg) {
  const { day } = madrid(), [plan, queue, from] = await Promise.all([loadPlan(pool, cfg, day), queueList(pool, { day }), firstDay(pool, cfg)]);
  return { next: project(cfg, plan, queue, from, addDays(from, 400))[0], queue: queue.length, week: sentInWeek(plan, day) };
}

export function makeCalendarAdmin({ esc, num, flashBox, audit, top, field }) {
  const opt = (v, l, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(l)}</option>`;
  const check = (name, id, on, label, value = 'on') => `<div class="chk"><input type="checkbox" name="${name}" id="${id}" value="${value}"${on ? ' checked' : ''}><label for="${id}" style="margin:0;color:inherit">${label}</label></div>`;

  function settingsCard(ctx, cfg) {
    return `<div class="card" id="ajustes"><h2>Cuándo se envían</h2><form method="post" action="/admin/emails/auto">${field(ctx)}
      <div class="row"><div><label for="ae">Un email cada (días)</label><input id="ae" name="every" type="number" min="1" max="60" value="${cfg.every}"></div>
      <div><label for="ah">Hora de Madrid</label><input id="ah" name="time" type="time" min="09:00" max="21:30" value="${cfg.time}"></div>
      <div><label for="am">Máximo de emails en 7 días</label><input id="am" name="max" type="number" min="1" max="7" value="${cfg.max}"></div></div>
      <label>Días en los que puede salir</label><div class="days">${WEEK.map((d, i) => check('days', `d${i + 1}`, cfg.days.includes(i + 1), d, i + 1)).join('')}</div>
      <h3>Avisos de vídeo nuevo</h3>
      ${check('v1', 'av1', cfg.v1, 'Avisar el día que se publica')}
      ${check('v2', 'av2', cfg.v2, 'Mandar un segundo aviso')}
      <div class="row"><div><label for="avd">Días entre el primer aviso y el segundo</label><input id="avd" name="v2days" type="number" min="1" max="14" value="${cfg.v2days}"></div><div></div></div>
      ${check('videoAny', 'ava', cfg.videoAny, 'Avisar del vídeo aunque ese día de la semana esté desmarcado')}
      ${check('replace', 'ar', cfg.replace, 'El aviso de un vídeo cuenta como el email de esos días')}
      <h3>En todos</h3>
      ${check('track', 'at', cfg.track, 'Medir quién abre y quién pulsa')}
      ${check('members', 'ab', cfg.members, 'Añadir al final un recuadro «Hazte miembro»')}
      <p><button>Guardar ajustes</button></p></form></div>
    <div class="card"><h2>Pausas</h2><p class="mut">Entre esas fechas no sale ningún email automático, tampoco de vídeos. Las felicitaciones de cada año sí salen.</p>
      ${cfg.pauses.map(p => `<form method="post" action="/admin/emails/pause-del" class="acts" style="justify-content:flex-start;margin:8px 0">${field(ctx)}<input type="hidden" name="from" value="${p.from}"><input type="hidden" name="to" value="${p.to}"><span>Del ${es(p.from)} al ${es(p.to)}</span><button>Quitar pausa</button></form>`).join('')}
      <form method="post" action="/admin/emails/pause-add">${field(ctx)}<div class="row"><div><label for="pf">Desde</label><input id="pf" type="date" name="from" min="${madrid().day}" required></div><div><label for="pt">Hasta</label><input id="pt" type="date" name="to" min="${madrid().day}" required></div></div><p><button class="sec">Añadir pausa</button></p></form></div>`;
  }

  /** Ficha de un día: el email que sale, lo que se puede hacer con él y un buscador para poner otro. */
  async function dayCard(pool, ctx, { cfg, plan, day, first, entry, sent, keep }) {
    const past = day < first, hidden = `${field(ctx)}<input type="hidden" name="todas" value="${esc(keep.todas || '')}">`, back = esc(calUrl(keep));
    const head = `<div class="card" id="dia"><h2>${longDay(day)}</h2>`;
    const sentList = sent.map(c => `<p><b>${esc(c.subject)}</b> <span class="mut">${ORIGIN[c.kind]}</span></p><div class="acts" style="justify-content:flex-start"><a href="/admin/emails/stats?id=${c.id}">Estadísticas</a><a href="/admin/emails/preview?id=${c.id}" target="_blank" rel="noopener">Leer</a></div>`).join('');
    if (past) return `${head}${sentList || '<p class="mut">Ese día no salió ningún email.</p>'}<p><a href="${back}">Cerrar</a></p></div>`;
    if (isPaused(cfg, day) && !entry && !plan.skips.has(day)) return `${head}${sentList}<p>Este día está en pausa: no sale nada. Quita la pausa en los ajustes de abajo.</p><p><a href="${back}">Cerrar</a></p></div>`;
    const act = (action, label, extra = '', cls = '') => `<form method="post" action="/admin/emails/${action}">${hidden}<input type="hidden" name="day" value="${day}">${extra}<button${cls ? ` class="${cls}"` : ''}>${label}</button></form>`;
    const t = entry?.t;
    const now = entry?.greeting
      ? `<p><b>${esc(t.subject)}</b> <span class="tag ok">Felicitación</span></p><p class="mut">Sale sola todos los años este día, aunque haya una pausa.</p>
        <div class="acts" style="justify-content:flex-start"><a href="/admin/emails/preview?t=${t.id}" target="_blank" rel="noopener">Leer</a><a href="${TPL}?edit=${t.id}">Editar</a>${act('plan-skip', 'No enviar nada este día', '', 'del')}</div>`
      : t
      ? `<p><b>${esc(t.subject)}</b> <span class="mut">${esc(t.topic || '')}</span>${entry.pinned ? ' <span class="tag ok">Fijado</span>' : ''}${t.approved ? '' : ' <span class="tag">Sin aprobar: no saldrá</span>'}</p>
        <div class="acts" style="justify-content:flex-start"><a href="/admin/emails/preview?t=${t.id}" target="_blank" rel="noopener">Leer</a><a href="${TPL}?edit=${t.id}">Editar</a>
          ${entry.pinned ? act('plan-clear', 'Soltar') : act('plan-pin', 'Fijar este día', `<input type="hidden" name="template" value="${t.id}">`, 'go')}
          ${act('plan-skip', 'No enviar nada este día', '', 'del')}
          ${t.approved ? act('plan-out', 'Sacar de la cola', `<input type="hidden" name="template" value="${t.id}">`, 'del') : ''}</div>
        <form method="post" action="/admin/emails/plan-pin" class="filters">${hidden}<input type="hidden" name="template" value="${t.id}"><input type="hidden" name="from" value="${day}"><label for="mv" style="margin:0">Mover al</label><input id="mv" type="date" name="day" min="${first}" required style="flex:0 1 180px"><button class="sec">Mover</button></form>`
      : `<p class="mut">No sale ningún email. ${BLOCKS[queueBlock(cfg, plan, day)] || 'No quedan plantillas en la cola.'}</p>${plan.skips.has(day) ? `<div class="acts" style="justify-content:flex-start">${act('plan-clear', 'Volver a permitir este día', '', 'go')}</div>` : ''}`;
    if (entry?.greeting) return `${head}${sentList}${now}<p><a href="${back}">Cerrar</a></p></div>`;
    const q = oneLine(ctx.query.q, 80), topic = oneLine(ctx.query.topic, 40), params = [q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : null, topic || null];
    const [{ rows: found }, { rows: topics }] = await Promise.all([
      pool.query(`SELECT t.id, t.subject, t.topic, t.approved, count(*) OVER ()::int total, (SELECT to_char(max(p.day), 'YYYY-MM-DD') FROM email_plan p WHERE p.template_id = t.id AND p.day >= current_date) pinned,
          EXISTS (SELECT 1 FROM email_campaigns c WHERE c.template_id = t.id AND c.kind = 'cola') used FROM email_templates t
        WHERE t.kind = 'cola' AND t.yearly IS NULL AND NOT t.discarded AND ($1::text IS NULL OR t.subject ILIKE $1 OR t.preheader ILIKE $1 OR t.body ILIKE $1) AND ($2::text IS NULL OR t.topic = $2) ORDER BY used, t.position LIMIT ${PICKS}`, params),
      pool.query(`SELECT topic, count(*)::int n FROM email_templates WHERE kind = 'cola' AND yearly IS NULL AND topic <> '' AND NOT discarded GROUP BY 1 ORDER BY 1`)
    ]);
    return `${head}${sentList}${now}
      <details${q || topic || !t ? ' open' : ''}><summary style="cursor:pointer;margin:14px 0"><b>${t ? 'Cambiar por otra plantilla' : 'Poner un email este día'}</b></summary>
      <form method="get" action="${CAL}#dia" class="filters">${Object.entries({ ...keep, dia: day }).filter(([, v]) => v).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join('')}<input type="search" name="q" value="${esc(q)}" placeholder="Buscar en el asunto o el texto" aria-label="Buscar">
        <select name="topic" aria-label="Tema">${opt('', 'Todos los temas', !topic)}${topics.map(x => opt(x.topic, `${x.topic} (${x.n})`, x.topic === topic)).join('')}</select><button class="sec">Buscar</button></form>
      <div class="scroll"><table class="rows"><tr><th>Email</th><th></th></tr>${found.map(x => `<tr><td><b>${esc(x.subject)}</b><div class="mut">${[esc(x.topic), x.approved ? '' : 'sin aprobar', x.used ? 'ya enviada' : '', x.pinned ? `fijada el ${es(x.pinned)}` : ''].filter(Boolean).join(' · ')}</div></td>
        <td><div class="acts"><a href="/admin/emails/preview?t=${x.id}" target="_blank" rel="noopener">Leer</a>${act('plan-pin', 'Poner este día', `<input type="hidden" name="template" value="${x.id}">`, 'go')}</div></td></tr>`).join('') || '<tr><td colspan="2" class="mut">Sin resultados.</td></tr>'}</table></div>
      ${found[0]?.total > PICKS ? `<p class="mut">Se ven ${PICKS} de ${num(found[0].total)}. Usa el buscador para encontrar otra.</p>` : ''}</details><p><a href="${back}">Cerrar</a></p></div>`;
  }

  async function page(pool, ctx) {
    const cfg = await getConfig(pool), today = madrid().day;
    const dia = isDay(ctx.query.dia) ? ctx.query.dia : null;
    const limit = addDays(today, MAX_AHEAD).slice(0, 7);
    let month = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(ctx.query.mes)) ? ctx.query.mes : (dia || today).slice(0, 7);
    if (month > limit) month = limit;
    const start = `${month}-01`, end = addDays(addDays(start, 32).slice(0, 8) + '01', -1), grid = addDays(start, 1 - weekday(start)), gridEnd = addDays(end, 7 - weekday(end));
    const [plan, approved, pendingAll, first, { rows: sent }] = await Promise.all([
      loadPlan(pool, cfg, today), queueList(pool, { day: today }), queueList(pool, { day: today, all: true }), firstDay(pool, cfg),
      pool.query(`SELECT * FROM (SELECT id, subject, kind, to_char(coalesce(auto_day, (started_at AT TIME ZONE 'Europe/Madrid')::date), 'YYYY-MM-DD') AS day FROM email_campaigns WHERE status <> 'draft' AND audience <> 'sel') x WHERE day BETWEEN $1 AND $2 ORDER BY id`, [grid, gridEnd])
    ]);
    // Sin nada aprobado se enseña cómo quedaría aprobándolo todo: un calendario vacío no dice nada.
    const todas = ctx.query.todas === '1' || (!approved.length && !plan.pins.size && ctx.query.todas !== '0');
    const queue = todas ? pendingAll : approved, all = project(cfg, plan, queue, first, gridEnd > addDays(first, 1) ? gridEnd : addDays(first, 1));
    const byDay = new Map(all.map(e => [e.day, e])), keep = { mes: month === today.slice(0, 7) ? '' : month, todas: ctx.query.todas === '1' || ctx.query.todas === '0' ? ctx.query.todas : '' };
    const last = queue.length ? project(cfg, plan, queue, first, addDays(first, MAX_AHEAD)).at(-1)?.day : null;
    const missing = pendingAll.length - approved.length;
    const cells = [];
    for (let day = grid; day <= gridEnd; day = addDays(day, 1)) {
      const e = byDay.get(day), done = sent.filter(c => c.day === day), off = day < first, pause = isPaused(cfg, day), url = esc(`${calUrl({ ...keep, dia: day })}#dia`);
      const items = done.map(c => `<a class="ev done" href="${url}">${esc(c.subject)}</a>`).join('') + (e ? `<a class="ev${e.pinned || e.greeting ? ' pin' : ''}${e.t.approved ? '' : ' no'}" ${e.greeting ? 'draggable="false"' : `draggable="true" data-t="${e.t.id}"`} href="${url}">${esc(e.t.subject)}</a>` : '');
      const note = pause && !e ? 'En pausa' : plan.skips.has(day) && day >= first ? 'Sin envío' : '';
      cells.push(`<div class="day${day.slice(0, 7) !== month ? ' out' : ''}${day === today ? ' today' : ''}${pause && !e ? ' paused' : ''}${day === dia ? ' sel' : ''}${items || note ? '' : ' empty'}" data-day="${day}"${off || pause || e?.greeting ? '' : ' data-drop'}><a class="n" href="${url}" aria-label="${longDay(day)}">${Number(day.slice(8))}<span> ${WEEK[weekday(day) - 1].toLowerCase()}</span></a>${items}${note ? `<span class="mut">${note}</span>` : ''}</div>`);
    }
    const move = (n) => { const d = new Date(`${month}-15T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
    const card = dia ? await dayCard(pool, ctx, { cfg, plan: { ...plan, last: [plan.last, ...all.filter(e => e.day < dia).map(e => e.day)].filter(Boolean).sort().at(-1), sent: [...plan.sent, ...all.filter(e => e.day < dia).map(e => e.day)] }, day: dia, first, entry: byDay.get(dia) || project(cfg, plan, queue, first, dia).find(e => e.day === dia), sent: sent.filter(c => c.day === dia), keep }) : '';
    return `${top(CAL, 'Qué email sale cada día. Arrastra uno para moverlo, o pulsa un día para cambiarlo.')}${flashBox(ctx.query)}
  ${cfg.on ? '' : '<div class="flash err">El envío automático está apagado: no sale nada hasta que lo actives en <a href="/admin/emails">Envíos</a>. Esto es lo que saldría.</div>'}
  <p class="mut">${todas ? `Se ve cómo quedaría con todas aprobadas. Ahora hay ${num(approved.length)} aprobadas y ${num(missing)} sin aprobar, que no saldrán.` : `Salen ${num(approved.length)} plantillas aprobadas.${missing ? ` Faltan ${num(missing)} por aprobar.` : ''}`}${last ? ` Hay emails hasta el ${es(last)}.` : ''} Los vídeos nuevos entran el día que salen y empujan lo demás.</p>
  <div class="acts" style="justify-content:flex-start;margin-bottom:14px"><a href="${esc(calUrl({ ...keep, mes: move(-1) }))}" aria-label="Mes anterior">‹</a><b style="min-width:150px;text-align:center">${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}</b><a href="${esc(calUrl({ ...keep, mes: move(1) }))}" aria-label="Mes siguiente">›</a>
    <a href="${esc(calUrl({ todas: keep.todas }))}">Hoy</a>${todas ? (approved.length || plan.pins.size ? `<a href="${esc(calUrl({ ...keep, todas: '0' }))}">Ver solo las aprobadas</a>` : '') : missing ? `<a href="${esc(calUrl({ ...keep, todas: '1' }))}">Ver también sin aprobar</a>` : ''}${missing ? `<a href="${TPL}?st=no">Aprobar plantillas</a>` : ''}<a href="#ajustes">Ajustes</a>
    <form method="get" action="${CAL}#dia" style="align-items:center;gap:8px">${keep.todas ? `<input type="hidden" name="todas" value="${esc(keep.todas)}">` : ''}<input type="date" name="dia" aria-label="Día" min="${today}" required style="width:auto;height:34px;padding:0 10px;font-size:13px"><button>Abrir día</button></form></div>
  ${card}
  <div class="cal"><div class="wd">${WEEK.map(d => `<span>${d.slice(0, 3)}</span>`).join('')}</div><div class="days7">${cells.join('')}</div></div>
  <p class="mut">Arrastra un email a otro día para moverlo, o pulsa un día para cambiarlo, quitarlo o poner otro.</p>
  <form method="post" action="/admin/emails/plan-pin" id="mover">${field(ctx)}<input type="hidden" name="todas" value="${esc(keep.todas)}"><input type="hidden" name="mes" value="${month}"><input type="hidden" name="template"><input type="hidden" name="from"><input type="hidden" name="day"></form>
  ${settingsCard(ctx, cfg)}`;
  }

  const n = (v, min, max, d) => Math.min(max, Math.max(min, parseInt(v, 10) || d));
  const intId = (v) => parseInt(v, 10) || 0;
  /** Vuelve al día tocado; al arrastrar, al mes que se estaba viendo. */
  const to = (b, day) => b.mes ? calUrl({ mes: /^\d{4}-\d\d$/.test(b.mes) ? b.mes : '', todas: b.todas === '1' ? '1' : '' }) : calUrl({ dia: day, todas: b.todas === '1' ? '1' : '' });
  const queueTemplate = async (pool, id) => (await pool.query(`SELECT id, subject, approved, yearly FROM email_templates WHERE id = $1 AND kind = 'cola' AND NOT discarded`, [intId(id)])).rows[0];
  async function badDay(pool, cfg, day, skip = false) {
    if (!isDay(day)) return 'Elige una fecha.';
    if (day < await firstDay(pool, cfg)) return 'Ese día ya ha pasado o ya ha salido un email.';
    if (day > addDays(madrid().day, MAX_AHEAD)) return 'Esa fecha está demasiado lejos.';
    if (skip) return null;
    if (greetingOn(await loadPlan(pool, cfg, day), day)) return 'Ese día sale una felicitación. Quítala antes si quieres poner otro email.';
    return isPaused(cfg, day) ? 'Ese día está en pausa.' : null;
  }

  const actions = {
    async 'emails/auto'(pool, ctx) {
      const b = ctx.body, days = [...new Set([].concat(b.days || []).map(Number))].filter(d => d >= 1 && d <= 7).sort();
      if (!days.length) return [`${CAL}`, 'e', 'Marca al menos un día de la semana. No se ha guardado nada.'];
      const cfg = await saveConfig(pool, { every: n(b.every, 1, 60, 3), time: /^(09|1\d|2[01]):[0-5]\d$/.test(String(b.time)) ? b.time : '18:30', max: n(b.max, 1, 7, 3), days,
        ...Object.fromEntries(['v1', 'v2', 'videoAny', 'replace', 'track', 'members'].map(k => [k, b[k] === 'on'])), v2days: n(b.v2days, 1, 14, 1) });
      await audit(pool, ctx.session, 'email_auto_settings', cfg, ctx.ip);
      return [CAL, 'm', 'Ajustes guardados. El calendario ya los tiene en cuenta.'];
    },
    async 'emails/auto-switch'(pool, ctx) {
      const on = ctx.body.on === '1', back = '/admin/emails';
      if (on && !mailConfigured()) return [back, 'e', 'El correo no está configurado.'];
      // Al activar cuenta desde ahora: los vídeos que ya estaban publicados no generan aviso.
      await saveConfig(pool, on ? { on, since: new Date().toISOString() } : { on });
      await audit(pool, ctx.session, on ? 'email_auto_on' : 'email_auto_off', {}, ctx.ip);
      return [back, 'm', on ? 'Envío automático activado.' : 'Envío automático apagado.'];
    },
    async 'emails/pause-add'(pool, ctx) {
      const { from, to: until } = ctx.body, today = madrid().day;
      if (!isDay(from) || !isDay(until) || from > until || until < today) return [CAL, 'e', 'Revisa las fechas de la pausa.'];
      const cfg = await getConfig(pool);
      await saveConfig(pool, { pauses: [...cfg.pauses.filter(p => p.to >= today && !(p.from === from && p.to === until)), { from, to: until }].sort((a, b) => a.from.localeCompare(b.from)).slice(0, 50) });
      const { rowCount } = await pool.query('DELETE FROM email_plan WHERE template_id IS NOT NULL AND day BETWEEN $1 AND $2', [from, until]);
      await audit(pool, ctx.session, 'email_pause_added', { from, to: until }, ctx.ip);
      return [CAL, 'm', `Pausa puesta: ${daysBetween(from, until) + 1} días sin emails automáticos.${rowCount ? ' Los que tenías fijados en esas fechas vuelven a la cola.' : ''}`];
    },
    async 'emails/pause-del'(pool, ctx) {
      const cfg = await getConfig(pool);
      await saveConfig(pool, { pauses: cfg.pauses.filter(p => !(p.from === ctx.body.from && p.to === ctx.body.to)) });
      await audit(pool, ctx.session, 'email_pause_removed', { from: ctx.body.from, to: ctx.body.to }, ctx.ip);
      return [CAL, 'm', 'Pausa quitada.'];
    },
    /** Pone una plantilla en un día. Si viene de otro (`from`) y el nuevo ya tenía una fijada, se intercambian. */
    async 'emails/plan-pin'(pool, ctx) {
      const b = ctx.body, cfg = await getConfig(pool), t = await queueTemplate(pool, b.template), back = to(b, isDay(b.from) ? b.from : isDay(b.day) ? b.day : '');
      if (!t) return [back, 'e', 'Esa plantilla no existe o está descartada.'];
      if (t.yearly) return [back, 'e', 'Las felicitaciones salen solas en su día. No se pueden mover.'];
      const bad = await badDay(pool, cfg, b.day);
      if (bad) return [back, 'e', bad];
      const swap = isDay(b.from) && b.from !== b.day && !await badDay(pool, cfg, b.from) ? b.from : null;
      const db = await pool.connect();
      try {
        await db.query('BEGIN');
        const { rows: [old] } = await db.query('DELETE FROM email_plan WHERE day = $1 RETURNING template_id', [b.day]);
        await db.query('DELETE FROM email_plan WHERE template_id = $1 AND day >= $2', [t.id, madrid().day]);
        await db.query('INSERT INTO email_plan (day, template_id) VALUES ($1, $2)', [b.day, t.id]);
        if (swap && old?.template_id && old.template_id !== t.id) await db.query('INSERT INTO email_plan (day, template_id) VALUES ($1, $2) ON CONFLICT (day) DO UPDATE SET template_id = EXCLUDED.template_id', [swap, old.template_id]);
        await db.query('UPDATE email_templates SET approved = true, updated_at = now() WHERE id = $1 AND NOT approved', [t.id]);
        await db.query('COMMIT');
      } catch (err) { await db.query('ROLLBACK').catch(() => {}); throw err; } finally { db.release(); }
      await audit(pool, ctx.session, 'email_plan_pin', { template: t.id, day: b.day }, ctx.ip);
      return [to(b, b.day), 'm', `«${t.subject}» saldrá el ${es(b.day)}.${t.approved ? '' : ' Queda aprobada.'}`];
    },
    async 'emails/plan-skip'(pool, ctx) {
      const b = ctx.body, bad = await badDay(pool, await getConfig(pool), b.day, true);
      if (bad) return [to(b, isDay(b.day) ? b.day : ''), 'e', bad];
      await pool.query('INSERT INTO email_plan (day) VALUES ($1) ON CONFLICT (day) DO UPDATE SET template_id = NULL', [b.day]);
      await audit(pool, ctx.session, 'email_plan_skip', { day: b.day }, ctx.ip);
      return [to(b, b.day), 'm', 'Ese día no sale nada. El email pasa al siguiente turno.'];
    },
    async 'emails/plan-clear'(pool, ctx) {
      const b = ctx.body, { rows: [r] } = isDay(b.day) ? await pool.query('DELETE FROM email_plan WHERE day = $1 RETURNING template_id', [b.day]) : { rows: [] };
      if (r) await audit(pool, ctx.session, 'email_plan_clear', { day: b.day }, ctx.ip);
      return [to(b, isDay(b.day) ? b.day : ''), r ? 'm' : 'e', !r ? 'Ese día no tenía cambios.' : r.template_id ? 'Suelto: vuelve a su sitio en la cola.' : 'Ese día vuelve a contar.'];
    },
    /** La plantilla deja de salir sola: sin aprobar y sin fecha. */
    async 'emails/plan-out'(pool, ctx) {
      const b = ctx.body, t = await queueTemplate(pool, b.template);
      if (!t) return [to(b, isDay(b.day) ? b.day : ''), 'e', 'Esa plantilla no existe.'];
      await pool.query(`WITH p AS (DELETE FROM email_plan WHERE template_id = $1) UPDATE email_templates SET approved = false, updated_at = now() WHERE id = $1`, [t.id]);
      await audit(pool, ctx.session, 'email_template_approved', { id: t.id, on: false }, ctx.ip);
      return [to(b, isDay(b.day) ? b.day : ''), 'm', `«${t.subject}» sale de la cola y queda sin aprobar.`];
    }
  };
  return { views: { 'emails/calendar': page }, actions };
}
