// api/_lib/newsletter/adminUi.js - /admin/emails: envíos y automatización, plantillas y estadísticas de la newsletter.
import { INTERESTED, INTERESTED_LABEL } from './interested.js';
import { mailConfigured, mailFrom, sendMail } from '../mail.js';
import { ADMIN_TRACKING, CAN_RECEIVE, COURSE_TRACKING, FAREWELL_SINCE, guideLink, TEST_ID, campaignEmail, cleanEmail, firstName, oneLine, unsubUrl, UNSUB_REASONS, viewCopy } from './core.js';
import { makeCalendarAdmin, upcoming } from './calendarUi.js';
import { fillYear, nextYearly } from './schedule.js';
import { madrid } from './auto.js';
import { FAMILIES, fillOnce } from './once.js';
import { BOUNCES, REJECTED, bounceState, collectBounces } from './bounces.js';
import { getConfig } from './config.js';
import { guideStats } from './guide.js';
import { guideCsv, makeGuideVisitsView } from './guideVisits.js';
import { makeWebTrailView } from './webTrail.js';
import { parseContacts } from './importContacts.js';
import { fillVideo, videoFields } from './videoText.js';
import { PACE, campaignVideo, dispatch, hourlyCap, startCampaign, startSelected } from './campaigns.js';
import { ago, btn, head, readSort, sortHead, sortPick } from '../panel/layout.js';
import { EDITOR, autoVideo, cleanImage, cleanVideo, lockedImage, makeEditorAdmin, tplBack } from './editorUi.js';

const BACK = '/admin/emails', TPL = '/admin/emails/templates', CAL = '/admin/emails/calendar', PAGE = 25;
const AUDIENCES = { all: 'Todos los suscriptores', curso: 'Solo la lista de espera del curso' };
const audienceName = (a) => a === 'sel' ? 'Personas elegidas' : a === 'sin_guia' ? 'Quien no ha pedido la guía en la web' : AUDIENCES[a];
const KINDS = { cola: 'Emails de cada pocos días', video1: 'Vídeo nuevo: el día que se publica', video2: 'Vídeo nuevo: al día siguiente', guia1: 'Guía: al confirmar el alta', guia2: 'Guía: a los dos días', unica: 'Versión del email del canal' };
const ORIGIN = { cola: 'automático', video1: 'vídeo nuevo', video2: 'vídeo, 2.º aviso', guia1: 'guía', guia2: 'guía, invitación', unica: 'automático a los nuevos' };
const STATUS = { draft: 'borrador', sending: 'enviando', paused: 'parado', sent: 'enviado' };

/** Marcar todas, contar las marcadas y pedir confirmación si se actúa sobre toda la búsqueda. */
export const TEMPLATES_JS = `(function(){var f=document.getElementById('bulk');if(!f)return;var all=document.getElementById('all'),box=[].slice.call(document.querySelectorAll('input[type=checkbox][name=ids]')),sel=f.elements.scope,o=sel.options[0];
function up(){var n=box.filter(function(b){return b.checked}).length;o.textContent='Marcadas ('+n+')';if(all){all.checked=n>0&&n===box.length;all.indeterminate=n>0&&n<box.length}}
if(all)all.addEventListener('change',function(){box.forEach(function(b){b.checked=all.checked});up()});box.forEach(function(b){b.addEventListener('change',function(){sel.value='sel';up()})});
var btn=[].slice.call(f.querySelectorAll('button'));btn.forEach(function(x){x.dataset.t=x.textContent});
function reset(){delete f.dataset.ok;btn.forEach(function(x){x.style.display='';x.textContent=x.dataset.t})}
sel.addEventListener('change',reset);box.forEach(function(b){b.addEventListener('change',reset)});if(all)all.addEventListener('change',function(){sel.value='sel';reset()});
f.addEventListener('submit',function(e){var b=e.submitter;if(sel.value==='all'&&b&&!f.dataset.ok){e.preventDefault();btn.forEach(function(x){if(x!==b)x.style.display='none'});b.textContent='Confirmar: '+b.dataset.t.toLowerCase()+' '+sel.options[1].textContent.toLowerCase();f.dataset.ok='1'}});up()})();`;

/** Listas con buscador, filtros y marcado sin recargar: una barra [data-list=id de la tabla] y filas con data-row="|estado|origen|". Lo marcado se conserva al filtrar. Se busca en todo el texto de la fila, o solo en data-find si la fila lo trae. Las filas que oculta el filtro de una columna (data-off, ver tableTools en panel/layout.js) tampoco cuentan. */
export const LIST_JS = `(function(){[].forEach.call(document.querySelectorAll('[data-list]'),function(bar){var t=document.getElementById(bar.dataset.list);if(!t)return;
var rows=[].slice.call(t.querySelectorAll('tr[data-row]')),find=bar.querySelector('input[type=search]'),sel=[].slice.call(bar.querySelectorAll('select')),out=bar.querySelector('[data-count]'),go=bar.querySelector('[data-many]');
var txt=rows.map(function(r){return (r.dataset.find||r.textContent).toLowerCase()}),box=function(r){return r.querySelector('input[name=ids]')};
function seen(r){return r.style.display!=='none'&&!r.hasAttribute('data-off')}
function up(){var n=0,hid=0,vis=0;rows.forEach(function(r){var b=box(r),s=seen(r);if(s)vis++;if(b&&b.checked){n++;if(!s)hid++}});
if(out)out.textContent=vis+' de '+rows.length+(go?' · '+n+(n===1?' marcada':' marcadas')+(hid?' ('+hid+' fuera de este filtro)':''):'');
if(go){go.disabled=!n;delete go.dataset.ok;go.textContent=!n?go.dataset.zero:n===1?go.dataset.one:go.dataset.many.replace('{n}',n)}}
function filter(){var q=find.value.trim().toLowerCase();rows.forEach(function(r,i){r.style.display=(!q||txt[i].indexOf(q)>=0)&&sel.every(function(s){return !s.value||r.dataset.row.indexOf('|'+s.value+'|')>=0})?'':'none'});up()}
find.addEventListener('input',filter);find.addEventListener('keydown',function(e){if(e.key==='Enter')e.preventDefault()});sel.forEach(function(s){s.addEventListener('change',filter)});t.addEventListener('change',up);t.addEventListener('cc:list',up);
[].forEach.call(bar.querySelectorAll('[data-mark]'),function(b){b.addEventListener('click',function(){var m=b.dataset.mark,on=m!=='none';rows.forEach(function(r){var x=box(r);if(x&&(!on||(seen(r)&&(m==='all'||r.dataset.row.indexOf('|'+m+'|')>=0))))x.checked=on});up()})});
if(go)go.form.addEventListener('submit',function(e){if(e.submitter!==go)return;if(go.dataset.ask&&!go.dataset.ok){e.preventDefault();go.dataset.ok='1';var k=go.dataset.again?rows.filter(function(r){var x=box(r);return x&&x.checked&&r.dataset.row.indexOf('|rep|')>=0}).length:0;go.textContent='Confirmar: '+go.textContent.toLowerCase()+(k?' ('+(k===1?go.dataset.againOne:go.dataset.again.replace('{n}',k))+')':'');return}if(go.form.dataset.sent)e.preventDefault();go.form.dataset.sent='1';setTimeout(function(){go.disabled=true},0)});
filter()})})();`;

/** «Leer» abre el email en una ventana dentro de la página, sin perder el sitio, los filtros ni lo marcado. Con Ctrl o el botón central sigue abriéndose aparte. */
/** Lo que el lector dice de un email ya enviado, según si se guardó su copia (g) o se monta de nuevo (r), y si no llegó (f). */
const LINKS_NOTE = 'Los enlaces son de prueba: pulsarlos no cuenta ni le da de baja.';
const KEPT_NOTE = `Es la copia guardada de lo que se le envió. ${LINKS_NOTE}`;
const REBUILT_NOTE = `De este envío no se guardó copia: es el email montado de nuevo con su nombre y con el texto y la imagen que se enviaron. ${LINKS_NOTE}`;
export const SENT_NOTES = { g: KEPT_NOTE, r: REBUILT_NOTE, fg: `No le llegó: su correo lo rechazó. ${KEPT_NOTE}`, fr: `No le llegó. Este es el email que se le intentó enviar, montado de nuevo con su nombre. ${LINKS_NOTE}` };
export const READ_JS = `(function(){var NOTES=${JSON.stringify(SENT_NOTES)},SEL='a[href^="/admin/emails/preview"]',d,links,at,frame,title,mark,pos,note;
function box(){return links[at].closest('tr')&&links[at].closest('tr').querySelector('input[name=ids]')}
function show(i){at=i;var a=links[i],r=a.closest('tr'),b=r&&r.querySelector('b'),f=document.createElement('iframe');f.setAttribute('sandbox','allow-popups allow-popups-to-escape-sandbox');f.title='Email';f.src=a.getAttribute('href');frame.replaceChildren(f);
title.textContent=a.dataset.title||(b?b.textContent:'Email');var nt=NOTES[a.dataset.k]||'';note.textContent=nt;note.hidden=!nt;pos.textContent=links.length>1?(i+1)+' de '+links.length:'';d.querySelector('[data-go="-1"]').disabled=i===0;d.querySelector('[data-go="1"]').disabled=i===links.length-1;
[].forEach.call(d.querySelectorAll('[data-go]'),function(x){x.hidden=links.length<2});var c=box();mark.parentNode.hidden=!c;if(c)mark.checked=c.checked}
function build(){d=document.createElement('dialog');d.className='read';d.innerHTML='<header><b></b><span class="mut"></span><button type="button" class="sec" data-x>Cerrar</button></header><p class="hint" hidden></p><div class="mail"></div><footer><button type="button" class="sec" data-go="-1">Anterior</button><label><input type="checkbox">Marcar</label><button type="button" class="sec" data-go="1">Siguiente</button></footer>';document.body.appendChild(d);
frame=d.querySelector('.mail');note=d.querySelector('.hint');title=d.querySelector('b');pos=d.querySelector('span');mark=d.querySelector('input');
d.addEventListener('click',function(e){var g=e.target.closest('[data-go]');if(g)show(at+Number(g.dataset.go));else if(e.target===d||e.target.closest('[data-x]'))history.back()});
d.addEventListener('cancel',function(e){e.preventDefault();history.back()});d.addEventListener('keydown',function(e){var n=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;if(n&&links[at+n])show(at+n)});
mark.addEventListener('change',function(){var c=box();if(c){c.checked=mark.checked;c.dispatchEvent(new Event('change',{bubbles:true}))}})}
document.addEventListener('click',function(e){var a=e.target.closest(SEL);if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.button)return;e.preventDefault();if(!d)build();links=[].filter.call(document.querySelectorAll(SEL),function(x){return x.closest('table')===a.closest('table')&&x.offsetParent});show(links.indexOf(a));history.pushState({leer:1},'');d.showModal()});
window.addEventListener('popstate',function(){if(d&&d.open){d.close();frame.replaceChildren()}});
if(history.state&&history.state.leer)history.replaceState(null,'')})();`;

/** Refresca cada pocos segundos la cuenta del envío en marcha, sin tocar el resto de la página. */
export const SENDING_JS = `(function(){var box=document.getElementById('sending');if(!box)return;
function tick(){if(!box.querySelector('[data-live]'))return;setTimeout(function(){if(document.hidden)return tick();fetch('/admin/emails?parte=envio',{credentials:'same-origin'}).then(function(r){return r.text()}).then(function(h){var n=new DOMParser().parseFromString(h,'text/html').getElementById('sending');if(n)box.innerHTML=n.innerHTML}).catch(function(){}).then(tick)},5000)}tick()})();`;

export function makeNewsletterAdmin({ esc, fmtDate, num, flashBox, audit }) {
  const field = (ctx, id) => `<input type="hidden" name="csrf" value="${esc(ctx.session.csrf)}">${id ? `<input type="hidden" name="id" value="${id}">` : ''}`;
  const getCampaign = async (pool, id) => (await pool.query('SELECT * FROM email_campaigns WHERE id = $1', [parseInt(id, 10) || 0])).rows[0];

  const tabs = (on) => `<div class="tabs">${[[BACK, 'Envíos'], [CAL, 'Calendario'], [TPL, 'Plantillas'], [`${BACK}/stats`, 'Estadísticas'], [`${BACK}/guide`, 'Enlace de la guía'], [`${BACK}/web`, 'Qué hacen en la web']].map(([h, l]) => `<a href="${h}"${h === on ? ' class="on" aria-current="page"' : ''}>${l}</a>`).join('')}</div>`;
  /** Cabecera de las seis pestañas: siempre «Newsletter», y la pestaña marcada dice en cuál estás. */
  const top = (on, sub = '', actions = '') => `${head('Newsletter', { sub, actions })}${tabs(on)}`;
  /** Cabecera de una ficha (un email, una persona, una plantilla): su nombre y la vuelta a la lista de la que sale. */
  const sheet = (title, back, sub = '') => head(title, { back, sub });
  /**
   * Botón que abre en el lector el email que salió hacia una persona (un envío). Si se guardó su copia, es esa; si no, se monta de nuevo.
   * En los dos casos con enlaces de prueba: mirarlo no cuenta como apertura ni clic de nadie, ni su enlace de baja da de baja a nadie.
   */
  const seeSent = (r, title, label = 'Ver el email') => `<a href="/admin/emails/preview?envio=${r.id}" data-title="${esc(title)}" data-k="${r.status === 'failed' ? 'f' : ''}${r.kept ? 'g' : 'r'}">${label}</a>`;
  /** Con un decimal: en captación lo normal es menos del 5 %. */
  const rate = (a, b) => b ? `${(a * 100 / b).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %` : '—';
  const pct = (a, b) => b ? `${Math.round(a * 100 / b)} %` : '—';

  async function autoCard(pool, ctx, ready) {
    const cfg = await getConfig(pool);
    const [{ next, queue, week }, { rows: [k] }] = await Promise.all([upcoming(pool, cfg), pool.query(
      `SELECT count(*) FILTER (WHERE kind = 'video1' AND approved)::int v1, count(*) FILTER (WHERE kind = 'video2' AND approved)::int v2 FROM email_templates`)]);
    const missing = [cfg.v1 && !k.v1 && 'la del primer aviso', cfg.v1 && cfg.v2 && !k.v2 && 'la del segundo aviso'].filter(Boolean);
    return `<div class="card" id="automatico"><h2>Envío automático: ${cfg.on ? '<span class="ok">activado</span>' : 'apagado'}</h2>
    <p>${next ? `Próximo email: <b>${esc(next.t.subject)}</b>${cfg.on ? `, el ${next.day.split('-').reverse().join('/')} a partir de las ${cfg.time}.` : '. Saldrá cuando lo actives.'}` : 'No quedan plantillas aprobadas por enviar.'} <span class="mut">Enviados en los últimos 7 días: ${num(week)} de ${cfg.max}. En cola: ${num(queue)}.</span></p>
    ${missing.length ? `<p class="mut">Para avisar de los vídeos nuevos falta aprobar ${missing.join(' y ')} en <a style="color:var(--acc)" href="${TPL}">Plantillas</a>.</p>` : ''}
    <p><a style="color:var(--acc)" href="${CAL}">Ver el calendario y cambiar los días, la hora y las pausas</a></p>
    <form method="post" action="/admin/emails/auto-switch">${field(ctx)}<input type="hidden" name="on" value="${cfg.on ? '' : '1'}">${cfg.on ? '<button class="danger">Apagar el envío automático</button>'
      : ready ? '<button>Activar el envío automático</button> <span class="mut">Escribirá a tus suscriptores sin volver a preguntarte.</span>' : '<span class="mut">Se podrá activar cuando el buzón esté conectado.</span>'}</form></div>`;
  }

  /** Barra de las listas que filtra LIST_JS. filters: [[nombre accesible, 'Todos', { valor: texto }]] */
  const listBar = (id, placeholder, filters, extra = '') => `<div class="filters" data-list="${id}"><input type="search" placeholder="${placeholder}" aria-label="Buscar">${filters.map(([label, any, opts, on]) => `<select aria-label="${label}"><option value="">${any}</option>${Object.entries(opts).map(([v, l]) => `<option value="${esc(v)}"${v === on ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`).join('')}${extra}<span class="mut" data-count></span></div>`;
  const row = (...tags) => ` data-row="|${esc(tags.filter(Boolean).join('|'))}|"`;

  /** Lo que tarda en salir una tanda, contando la pausa y el tope por hora. */
  function eta(n) {
    const secs = Math.max(n * (PACE.gapMs / 1000 + 1), Math.floor((n - 1) / hourlyCap()) * 3600), m = Math.ceil(secs / 60);
    return secs < 60 ? 'menos de un minuto' : m === 1 ? '1 minuto' : m < 90 ? `unos ${m} minutos` : `unas ${Math.round(m / 60)} horas`;
  }

  /** Envíos en marcha, parados o recién terminados, con su cuenta. */
  async function sendingCard(pool, ctx) {
    const { rows } = await pool.query(
      `SELECT c.id, c.subject, c.status, c.last_error, count(d.id)::int total, count(d.id) FILTER (WHERE d.status = 'sent')::int sent, count(d.id) FILTER (WHERE d.status = 'failed')::int failed, count(d.id) FILTER (WHERE d.status IN ('pending','sending'))::int left_n
       FROM email_campaigns c JOIN email_deliveries d ON d.campaign_id = c.id WHERE c.status IN ('sending','paused') OR (c.status = 'sent' AND c.finished_at > now() - interval '10 minutes') GROUP BY c.id ORDER BY c.started_at, c.id`);
    const btn = (r, act, label, cls) => `<form method="post" action="/admin/emails/${act}">${field(ctx, r.id)}<button${cls ? ` class="${cls}"` : ''}>${label}</button></form>`;
    return `<div id="sending" data-loose>${rows.map(r => `<div class="card"${r.status === 'sending' ? ' data-live' : ''}><h2>${{ sending: 'Enviando', paused: 'Parado', sent: 'Terminado' }[r.status]}: ${esc(r.subject)}</h2>
      <progress max="${r.total}" value="${r.total - r.left_n}" style="width:100%"></progress>
      <p><b>${num(r.sent)} de ${num(r.total)}</b> enviados${r.failed ? `, ${num(r.failed)} no llegaron` : ''}.${r.status === 'sending' ? ` Queda ${eta(r.left_n)}. <span class="mut">Salen de uno en uno. Puedes cerrar esta página.</span>` : r.status === 'paused' ? ` Quedan ${num(r.left_n)} sin enviar.` : ''}</p>
      ${r.last_error && r.status !== 'sent' ? `<p class="bad">El servidor de correo ha dado un error: ${esc(r.last_error)}. Se reintenta solo.</p>` : ''}
      ${r.status === 'sent' ? '' : `<div class="acts" style="justify-content:flex-start">${r.status === 'sending' ? btn(r, 'stop', 'Parar', 'del') : `${btn(r, 'resume', 'Seguir enviando', 'go')}${btn(r, 'cancel', 'No enviar el resto', 'del')}`}</div>`}</div>`).join('')}</div>`;
  }

  async function pageEmails(pool, ctx) {
    if (ctx.query.parte === 'envio') return sendingCard(pool, ctx);
    const [aud, list] = await Promise.all([
      pool.query(`SELECT count(*)::int "all", count(*) FILTER (WHERE 'curso' = ANY(interests))::int curso FROM subscribers s WHERE ${CAN_RECEIVE}`),
      pool.query(`SELECT c.*, count(d.id)::int total, count(d.id) FILTER (WHERE d.status = 'sent')::int sent, count(d.id) FILTER (WHERE d.status = 'failed')::int failed, count(d.id) FILTER (WHERE d.status IN ('pending','sending'))::int left_n
                  FROM email_campaigns c LEFT JOIN email_deliveries d ON d.campaign_id = c.id GROUP BY c.id ORDER BY c.id DESC LIMIT 500`),
    ]);
    const n = aud.rows[0], ready = mailConfigured();
    const [auto, sending] = await Promise.all([autoCard(pool, ctx, ready), sendingCard(pool, ctx)]);
    return `${top(BACK, 'Lo que está saliendo, lo ya enviado y tus borradores.', btn('Escribir un email', { href: EDITOR, ic: 'plus' }))}${flashBox(ctx.query)}
  ${ready ? '' : '<div class="flash err">Falta conectar el buzón desde el que salen los emails. Mientras tanto puedes preparar borradores. En Cloudflare se llama <code>SMTP_USER</code> y <code>SMTP_PASS</code>.</div>'}
  ${sending}
  <div class="grid"><a class="card" href="/admin/subscribers"><div class="mut">Pueden recibir emails</div><div class="big">${num(n.all)}</div></a><div class="card"><div class="mut">Esperan el curso</div><div class="big">${num(n.curso)}</div></div>
    <div class="card"><div class="mut">Remitente</div><div style="margin-top:8px;word-break:break-all">${ready ? esc(mailFrom().address) : '—'}</div></div></div>
  ${auto}
  <div class="card scroll" id="enviados"><h2>Enviados y borradores</h2>${listBar('mails', 'Buscar por asunto', [['Estado', 'Todos los estados', { draft: 'Borradores', sending: 'Enviando', paused: 'Parados', sent: 'Enviados' }], ['Tipo', 'Todos los tipos', { manual: 'Escritos por mí', sel: 'A personas elegidas', cola: 'Automáticos', video: 'Vídeo nuevo' }]],
      `<form method="post" action="/admin/emails/delete" id="drafts">${field(ctx)}<button type="button" class="sec" data-mark="all">Marcar borradores</button> <button type="button" class="sec" data-mark="none">Quitar marcas</button> <button class="danger" data-ask="1" data-zero="Borrar borradores" data-one="Borrar 1 borrador" data-many="Borrar {n} borradores">Borrar borradores</button></form>`)}
  <table class="rows" id="mails"><tr><th class="pick"></th><th>Email</th><th>Estado</th><th></th></tr>
  ${list.rows.map(r => `<tr${row(r.status, r.audience === 'sel' ? 'sel' : r.kind, r.kind.startsWith('video') && 'video')}><td class="pick">${r.status === 'draft' ? `<input type="checkbox" name="ids" value="${r.id}" form="drafts" aria-label="Marcar ${esc(r.subject)}">` : ''}</td><td><b>${esc(r.subject)}</b><div class="mut">${ORIGIN[r.kind] ? `${ORIGIN[r.kind]} · ` : ''}${audienceName(r.audience)} · ${fmtDate(r.finished_at || r.started_at || r.updated_at)}</div></td>
    <td>${STATUS[r.status]}${r.status === 'draft' ? '' : `<div class="mut">${num(r.sent)} de ${num(r.total)} enviados${r.failed ? `, ${num(r.failed)} fallidos` : ''}</div>`}${r.last_error ? `<div class="bad">${esc(r.last_error)}</div>` : ''}</td>
    <td><div class="acts"><a href="/admin/emails/preview?id=${r.id}" target="_blank" rel="noopener">Ver</a>${r.status === 'draft' ? `<a href="${EDITOR}?id=${r.id}">Editar</a>
      <form method="post" action="/admin/emails/test">${field(ctx, r.id)}<button>Enviarme una prueba</button></form>
      <form method="post" action="/admin/emails/delete">${field(ctx, r.id)}<button class="del">Borrar</button></form>` : `<a href="/admin/emails/stats?id=${r.id}">Estadísticas</a>`}</div>
    ${r.status === 'draft' ? `<details style="margin-top:10px;text-align:right"><summary class="mut" style="cursor:pointer">Enviar a ${num(n[r.audience])} persona${n[r.audience] === 1 ? '' : 's'}…</summary><p class="mut">Salen de uno en uno, en ${eta(n[r.audience])}. Puedes pararlo.</p><form method="post" action="/admin/emails/send">${field(ctx, r.id)}<button>Enviar ahora</button></form></details>` : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="mut">Todavía no hay emails.</td></tr>'}
  </table></div>
  <details class="card" id="importar"><summary>Importar contactos</summary><p class="mut">Abre tu Excel, selecciona las filas con la cabecera, copia y pega aquí. Solo se guardan nombre, email y país. Quien ya se dio de baja no vuelve a entrar.</p>
  <form method="post" action="/admin/emails/import">${field(ctx)}<label for="ic">Filas copiadas</label><textarea id="ic" name="rows" rows="5" required></textarea>
    <label for="is">De dónde salen y qué aceptaron</label><input id="is" name="note" required maxlength="200" value="Formulario del curso (2026): aceptaron recibir información y recursos gratuitos">
    <div class="chk"><input type="checkbox" name="curso" id="iu" checked><label for="iu" style="margin:0;color:inherit">Se apuntaron a la lista del curso</label></div>
    <div class="chk"><input type="checkbox" name="ok" id="io" required><label for="io" style="margin:0;color:inherit">Quiero enviarles la newsletter</label></div><button>Importar</button></form></details>`;
  }

  // ---------- Filtros de plantillas: los usan la lista y las acciones en lote ----------
  const STATES = { '': 'Todas', no: 'Sin aprobar', si: 'Aprobadas', enviada: 'Ya enviadas', fuera: 'Descartadas' };
  // Por qué se puede ordenar la lista (?orden=clave, o -clave al revés). Sin elegir nada, el orden de la cola.
  const TPL_SORTS = { email: 'lower(t.subject)', estado: '(CASE WHEN t.discarded THEN 2 WHEN t.approved THEN 0 ELSE 1 END)' };
  const TPL_COLS = [['email', 'Email'], ['estado', 'Estado']];
  function readFilter(src = {}) {
    const sort = readSort(src.orden, Object.keys(TPL_SORTS));
    const f = { q: oneLine(src.q, 80), st: src.st in STATES ? src.st : '', topic: oneLine(src.topic, 40), orden: sort.value, sort, para: src.para === 'int' ? 'int' : '' };
    const params = [], where = [f.st === 'fuera' ? 't.discarded' : 'NOT t.discarded'];
    if (f.q) { params.push(`%${f.q.replace(/[\\%_]/g, '\\$&')}%`); where.push(`(t.subject ILIKE $${params.length} OR t.preheader ILIKE $${params.length} OR t.body ILIKE $${params.length})`); }
    if (f.topic) { params.push(f.topic); where.push(`t.topic = $${params.length}`); }
    if (f.st === 'no') where.push('NOT t.approved');
    if (f.st === 'si') where.push('t.approved');
    if (f.st === 'enviada') where.push('EXISTS (SELECT 1 FROM email_campaigns c WHERE c.template_id = t.id AND c.kind <> \'manual\')');
    return { ...f, params, where: where.join(' AND ') };
  }
  const tplUrl = (f, extra = {}) => { const u = new URLSearchParams(Object.entries({ q: f.q, st: f.st, topic: f.topic, orden: f.orden, para: f.para, ...extra }).filter(([, v]) => v && v !== 1)); return `${TPL}${u.size ? `?${u}` : ''}`; };
  const filterFields = (f, pg) => Object.entries({ q: f.q, st: f.st, topic: f.topic, orden: f.orden, para: f.para, pg }).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join('');

  async function pageTemplates(pool, ctx) {
    if (ctx.query.enviar) return pageSendTo(pool, ctx);
    const f = readFilter(ctx.query);
    const [{ rows: [tot] }, { rows: [{ n: found }] }, { rows: topics }] = await Promise.all([
      pool.query('SELECT count(*) FILTER (WHERE NOT discarded)::int n, count(*) FILTER (WHERE approved)::int ok, count(*) FILTER (WHERE discarded)::int out FROM email_templates'),
      pool.query(`SELECT count(*)::int n FROM email_templates t WHERE ${f.where}`, f.params),
      pool.query(`SELECT topic, count(*)::int n FROM email_templates WHERE topic <> '' AND NOT discarded GROUP BY 1 ORDER BY 1`)
    ]);
    const pages = Math.max(1, Math.ceil(found / PAGE)), pg = Math.min(pages, Math.max(1, parseInt(ctx.query.pg, 10) || 1));
    const { rows } = await pool.query(`SELECT t.*, (SELECT to_char(max(auto_day), 'DD/MM/YYYY') FROM email_campaigns c WHERE c.template_id = t.id) used,
      EXISTS (SELECT 1 FROM email_campaigns c WHERE c.template_id = t.id AND c.kind = 'cola' AND (t.requeued_at IS NULL OR c.created_at > t.requeued_at)) spent FROM email_templates t WHERE ${f.where}
      ORDER BY ${f.sort.key ? `${TPL_SORTS[f.sort.key]} ${f.sort.dir < 0 ? 'DESC' : 'ASC'}, ` : ''}(t.kind <> 'unica'), (t.kind = 'cola'), t.kind, t.position LIMIT ${PAGE} OFFSET ${(pg - 1) * PAGE}`, f.params);
    const versions = rows.some(t => t.family) ? new Map((await familyStats(pool)).map(v => [v.id, v])) : new Map(), live = [...versions.values()].filter(v => v.approved).length;
    const out = f.st === 'fuera';
    const opt = (v, l, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(l)}</option>`;
    return `${top(TPL, `${num(tot.n)} plantillas, ${num(tot.ok)} aprobadas${tot.out ? `, ${num(tot.out)} descartadas` : ''}. Una plantilla sin aprobar nunca sale sola.`)}${flashBox(ctx.query)}
  ${f.para ? `<div class="flash">Elige el email para los interesados en ser miembro y pulsa <b>«Enviar a los interesados»</b>. Saldrán ya marcados y podrás revisarlos antes de enviar. <a href="${TPL}">Cancelar</a></div>` : ''}
  <form method="get" action="${TPL}" class="filters"><input type="search" name="q" value="${esc(f.q)}" placeholder="Buscar en el asunto o el texto" aria-label="Buscar">
    <select name="st" aria-label="Estado">${Object.entries(STATES).map(([k, l]) => opt(k, l, k === f.st)).join('')}</select>
    <select name="topic" aria-label="Tema">${opt('', 'Todos los temas', !f.topic)}${topics.map(t => opt(t.topic, `${t.topic} (${t.n})`, t.topic === f.topic)).join('')}</select>
    ${sortPick(f.sort, TPL_COLS)}${f.para ? `<input type="hidden" name="para" value="${f.para}">` : ''}<button class="sec">Buscar</button>${f.q || f.st || f.topic || f.orden ? `<a class="btn sec" href="${esc(tplUrl({ para: f.para }))}">Quitar filtros</a>` : ''}</form>
  <form method="post" action="/admin/emails/template-bulk" id="bulk" class="acts bulk">${field(ctx)}${filterFields(f, pg)}<input type="hidden" name="expect" value="${found}">
    <select name="scope" aria-label="A cuáles"><option value="sel" data-label="Marcadas">Marcadas</option><option value="all">Las ${num(found)} de esta búsqueda</option></select>
    ${out ? '<button name="act" value="back" class="go">Recuperar</button>' : '<button name="act" value="on" class="go">Aprobar</button><button name="act" value="off">Quitar aprobación</button><button name="act" value="out" class="del">Descartar</button>'}</form>
  <div class="card scroll"><table class="rows" data-server><tr><th class="pick"><input type="checkbox" id="all" aria-label="Marcar todas las de esta página"></th>${TPL_COLS.map(([key, label]) => sortHead(label, key, f.sort, (o) => tplUrl({ ...f, orden: o }), { pick: key === 'estado' ? 'st' : '' })).join('')}<th></th></tr>
  ${rows.map(t => `<tr><td class="pick"><input type="checkbox" name="ids" value="${t.id}" form="bulk" aria-label="Marcar ${esc(t.subject)}"></td><td><b>${esc(t.subject)}</b><div class="mut">${t.yearly ? `Felicitación: sale sola cada ${t.yearly.split('-').reverse().join('/')}` : t.kind === 'cola' ? `n.º ${t.position}${t.topic ? ` · ${esc(t.topic)}` : ''}` : KINDS[t.kind]}${t.audience === 'curso' ? ' · solo lista del curso' : t.audience === 'sin_guia' ? ' · solo quien no la ha pedido en la web' : ''}</div></td>
    <td>${t.discarded ? '<span class="tag">Descartada</span>' : t.kind === 'unica' ? `<span class="tag${t.approved ? ' ok' : ''}">${t.approved ? 'Automática' : 'Solo a mano'}</span><div class="mut">${t.approved ? `${live > 1 ? `A una de cada ${num(live)} altas nuevas` : 'A todas las altas nuevas'}, a los ${t.auto_days} días` : 'No sale sola'}</div><div class="mut">${((v) => v?.sent ? `Enviada ${num(v.sent)} · Abierta ${num(v.opened)} · Suscribirme ${num(v.subbed)}` : 'Sin enviar todavía')(versions.get(t.id))} · <a href="${BACK}/stats#canal">comparar</a></div>` : t.approved ? '<span class="tag ok">Aprobada</span>' : '<span class="tag">Sin aprobar</span>'}${t.used ? `<div class="mut">${t.kind === 'cola' ? 'enviada' : 'último uso'} ${esc(t.used)}${t.kind === 'cola' && !t.spent && !t.yearly ? ', otra vez en la cola' : ''}</div>` : ''}</td>
    <td><div class="acts wrap"><a href="/admin/emails/preview?t=${t.id}" target="_blank" rel="noopener">Leer</a><a href="${EDITOR}?tpl=${t.id}&amp;back=${encodeURIComponent(tplUrl(f, { pg }))}">Editar</a>${t.kind === 'unica' ? '' : `<a href="${EDITOR}?t=${t.id}" title="Abre el editor con este email ya escrito, como borrador nuevo. La plantilla no cambia.">Usar en un email</a>`}
      <form method="post" action="/admin/emails/template-test">${field(ctx, t.id)}${filterFields(f, pg)}<button>Enviarme una prueba</button></form>
      <a href="${TPL}?enviar=${t.id}${f.para ? '&marca=int' : ''}"${f.para ? ' class="main"' : ''}>${f.para ? 'Enviar a los interesados' : 'Enviar a quien elija'}</a>
      ${t.spent && !t.discarded && !t.yearly ? `<form method="post" action="/admin/emails/template-requeue">${field(ctx, t.id)}${filterFields(f, pg)}<button>Volver a la cola</button></form>` : ''}
      ${t.discarded ? '' : `<form method="post" action="/admin/emails/template-approve">${field(ctx, t.id)}${filterFields(f, pg)}<input type="hidden" name="on" value="${t.approved ? '' : '1'}"><button${t.approved ? '' : ' class="go"'}>${t.kind === 'unica' ? (t.approved ? 'No enviar sola a los nuevos' : 'Enviar sola a los nuevos') : t.approved ? 'Quitar aprobación' : 'Aprobar'}</button></form>`}</div></td></tr>`).join('') || '<tr><td colspan="4" class="mut">No hay plantillas con ese filtro.</td></tr>'}
  </table>${pages > 1 ? `<div class="acts pager">${pg > 2 ? `<a href="${esc(tplUrl(f))}">Primera</a>` : ''}${pg > 1 ? `<a href="${esc(tplUrl(f, { pg: pg - 1 }))}">Anterior</a>` : ''}<span class="mut">Página ${pg} de ${pages}</span>${pg < pages ? `<a href="${esc(tplUrl(f, { pg: pg + 1 }))}">Siguiente</a>` : ''}${pg < pages - 1 ? `<a href="${esc(tplUrl(f, { pg: pages }))}">Última</a>` : ''}</div>` : ''}</div>`;
  }

  async function pageSendTo(pool, ctx) {
    const t = await getTemplate(pool, ctx.query.enviar);
    if (!t) return `${top(TPL)}<p>Esa plantilla no existe.</p>`;
    const { rows } = await pool.query(
      `SELECT s.id, s.email, s.first_name, s.source, coalesce(x.sent, 0)::int sent, coalesce(x.opened, 0)::int opened, x.got, coalesce(x.times, 0)::int times, x.other, x.other_subject, h.list, i.last_at keen_at,
         EXISTS (SELECT 1 FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE d.subscriber_id = s.id AND c.template_id = $1 AND d.status IN ('pending','sending')) coming
       FROM subscribers s LEFT JOIN (${INTERESTED}) i ON i.subscriber_id = s.id LEFT JOIN (
         SELECT d.subscriber_id, count(DISTINCT d.id) sent, count(DISTINCT e.delivery_id) opened, max(d.attempted_at) FILTER (WHERE c.template_id = $1) got, count(DISTINCT d.id) FILTER (WHERE c.template_id = $1) times,
           max(d.attempted_at) FILTER (WHERE v.family = $2 AND v.id <> $1) other, (array_agg(v.subject ORDER BY d.attempted_at DESC) FILTER (WHERE v.family = $2 AND v.id <> $1))[1] other_subject
         FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id LEFT JOIN email_templates v ON v.id = c.template_id LEFT JOIN email_events e ON e.delivery_id = d.id AND e.type IN ('open','click') WHERE d.status = 'sent' GROUP BY 1) x ON x.subscriber_id = s.id
       LEFT JOIN LATERAL (SELECT json_agg(json_build_object('at', l.at, 'subject', l.subject, 'opened', l.opened) ORDER BY l.at DESC) list FROM (
         SELECT d.attempted_at at, coalesce(d.sent_subject, c.subject) subject, EXISTS (SELECT 1 FROM email_events e WHERE e.delivery_id = d.id AND e.type IN ('open','click')) opened
         FROM email_deliveries d JOIN email_campaigns c ON c.id = d.campaign_id WHERE d.subscriber_id = s.id AND d.status = 'sent' ORDER BY d.attempted_at DESC LIMIT 10) l) h ON true
       WHERE ${CAN_RECEIVE} ORDER BY lower(s.email) LIMIT 5000`, [t.id, t.family]);
    const sources = Object.fromEntries([...new Set(rows.map(s => s.source))].sort().map(v => [`o:${v}`, v]));
    const fam = Boolean(t.family), fresh = (s) => !s.got && !s.other && !s.coming, left = rows.filter(fresh).length;
    const keen = ctx.query.marca === 'int' && rows.some(s => s.keen_at); // se llega desde «Interesados»: salen ya marcados y solo se ven ellos
    const past = (s) => [s.coming && '<div>Este va de camino</div>', s.got && `<div class="warn">Este ya lo recibió ${ago(s.got)}${s.times > 1 ? ` (${num(s.times)} veces)` : ''}</div>`, s.other && `<div class="warn">Recibió otra versión ${ago(s.other)}: «${esc(s.other_subject)}»</div>`,
      s.list && `<details><summary>Último email: ${ago(s.list[0].at)}. Ver qué le has enviado</summary><ul>${s.list.map(l => `<li>${esc(l.subject)}<div class="mut">${ago(l.at)}, ${fmtDate(l.at)}${l.opened ? ' · lo abrió' : ''}</div></li>`).join('')}</ul>${s.sent > s.list.length ? `<div>Se ven los ${num(s.list.length)} últimos de ${num(s.sent)}.</div>` : ''}</details>`].filter(Boolean).join('');
    return `${sheet(esc(t.subject), [TPL, 'Plantillas'])}${flashBox(ctx.query)}
  <p class="mut">Marca a quién quieres enviárselo. Sale ahora, de uno en uno y solo a esas personas. No cambia la cola ni los envíos automáticos. Si alguien ya lo recibió, lo verás en su línea. <a href="/admin/emails/preview?t=${t.id}" target="_blank" rel="noopener">Leer el email</a></p>
  ${keen ? '<div class="flash">Ya están marcados quienes han pulsado «Hazte miembro». Puede que alguno ya sea miembro: YouTube no lo dice. Para ver a todos, cambia el filtro «Interés».</div>' : ''}
  <form method="post" action="/admin/emails/send-to" id="send">${field(ctx, t.id)}
    ${listBar('to', 'Buscar por email o nombre', [['Origen', 'Todos los orígenes', sources], ['Este email', 'Lo recibió o no', { falta: fam ? 'No ha recibido ninguna versión' : 'Aún no recibió este email', ya: 'Ya recibió este email', ...(fam ? { otra: 'Recibió otra versión' } : {}) }], ['Actividad', 'Cualquier actividad', { abre: 'Abre los emails', noabre: 'Recibe y no abre', nuevo: 'Nunca ha recibido ninguno' }], ['Interés', 'Cualquier interés', { int: INTERESTED_LABEL }, keen ? 'int' : '']],
      `${left ? `<button type="button" class="sec" data-mark="falta">Marcar a quien no lo ha recibido (${num(left)})</button>` : ''}<button type="button" class="sec" data-mark="all">Marcar los que se ven</button><button type="button" class="sec" data-mark="none">Quitar marcas</button><button id="go" data-ask="1" data-again-one="1 ya lo ha recibido" data-again="{n} ya lo han recibido" data-zero="Marca a quién enviarlo" data-one="Enviar a 1 persona" data-many="Enviar a {n} personas">Enviar</button><a href="${TPL}">Volver</a>`)}
    <div class="card scroll"><table class="rows" id="to"><tr><th class="pick"></th><th>Persona</th><th>Origen</th><th>Emails</th></tr>
    ${rows.map(s => `<tr data-find="${esc(`${s.email} ${s.first_name || ''}`)}"${row(`o:${s.source}`, fresh(s) && 'falta', s.got && 'ya', s.other && 'otra', (s.got || s.other) && 'rep', s.opened ? 'abre' : s.sent ? 'noabre' : 'nuevo', s.keen_at && 'int')}><td class="pick"><input type="checkbox" name="ids" value="${s.id}" id="p${s.id}"${keen && s.keen_at ? ' checked' : ''}></td><td><label for="p${s.id}" style="margin:0;color:inherit">${esc(s.email)} <span class="mut">${esc(s.first_name || '')}</span></label></td><td class="mut">${esc(s.source)}</td>
      <td class="mut">${s.sent ? `Recibidos: ${num(s.sent)} · Abiertos: ${num(s.opened)}` : 'ninguno todavía'}${past(s)}${s.keen_at ? `<div>Pulsó «Hazte miembro» el ${fmtDate(s.keen_at).split(',')[0]}</div>` : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="mut">Nadie recibe emails todavía. Actívalo en Suscriptores.</td></tr>'}</table></div></form>
    <p class="mut">Solo salen las personas que tienes activadas en <a href="/admin/subscribers">Suscriptores</a>.</p>`;
  }

  // Una fila por envío, con sus aperturas, clics y baja. Pulsar un enlace cuenta como abierto aunque el correo bloquee la imagen.
  const DELIVERIES = `SELECT d.id, d.campaign_id, d.subscriber_id, d.status, d.attempted_at, d.error, d.bounce, d.tracked, (d.sent_html IS NOT NULL) AS kept,
      count(e.id) FILTER (WHERE e.type = 'open')::int opens, count(e.id) FILTER (WHERE e.type = 'click')::int clicks,
      min(e.at) FILTER (WHERE e.type IN ('open','click')) first_at, coalesce(bool_or(e.type = 'unsub'), false) unsub
    FROM email_deliveries d LEFT JOIN email_events e ON e.delivery_id = d.id WHERE d.status IN ('sent','failed') GROUP BY d.id`;
  const SUMS = `count(*) FILTER (WHERE x.status = 'sent')::int sent, count(*) FILTER (WHERE x.tracked AND x.status = 'sent')::int measured, count(*) FILTER (WHERE x.first_at IS NOT NULL)::int opened, count(*) FILTER (WHERE x.clicks > 0)::int clicked,
      count(*) FILTER (WHERE x.unsub)::int unsub, count(*) FILTER (WHERE x.status = 'failed')::int failed, count(*) FILTER (WHERE x.bounce = 'spam')::int spam`;
  /** Cada versión de un email con versiones: enviados solos y a mano, aperturas y pulsaciones en «Suscribirme». */
  const familyStats = async (pool) => (await pool.query(
    `SELECT t.id, t.family, t.subject, t.approved, t.discarded, ${SUMS}, count(*) FILTER (WHERE x.status = 'sent' AND x.kind = 'unica')::int alone, count(*) FILTER (WHERE x.subbed)::int subbed
     FROM email_templates t LEFT JOIN (SELECT y.*, c.template_id, c.kind, EXISTS (SELECT 1 FROM email_events e WHERE e.delivery_id = y.id AND e.type = 'click' AND e.url LIKE '%sub_confirmation%') subbed
       FROM (${DELIVERIES}) y JOIN email_campaigns c ON c.id = y.campaign_id) x ON x.template_id = t.id
     WHERE t.family IS NOT NULL GROUP BY t.id ORDER BY t.family, t.position`)).rows;
  const ENOUGH = 100; // enviados de cada versión antes de decir que se pueden comparar
  function familyCards(list) {
    return Object.entries(FAMILIES).map(([key, name]) => {
      const rows = list.filter(v => v.family === key && (!v.discarded || v.sent)), live = rows.filter(v => !v.discarded);
      if (!live.length) return '';
      const ready = live.every(v => v.measured >= ENOUGH);
      return `<div class="card scroll" id="${key}"><h2>${name}: qué versión gusta más</h2><p>${ready ? 'Ya puedes compararlas. Si la diferencia es pequeña, puede ser casualidad.' : `<b>Todavía es pronto para elegir una.</b> Espera a que cada versión tenga al menos ${ENOUGH} emails medidos: con pocos, la diferencia puede ser casualidad.`}</p>
  <table data-nosort><tr><th>Versión</th><th>Enviados</th><th>Abiertos</th><th>Pulsaron «Suscribirme»</th><th>Bajas</th></tr>${rows.map(v => `<tr><td><a href="/admin/emails/preview?t=${v.id}" data-title="${esc(v.subject)}">${esc(v.subject)}</a>${v.discarded ? '<div class="mut">retirada</div>' : v.approved ? '' : '<div class="mut">solo a mano</div>'}</td><td>${num(v.sent)}<div class="mut">Automáticos: ${num(v.alone)} · A mano: ${num(v.sent - v.alone)}</div></td><td>${num(v.opened)} <span class="mut">${pct(v.opened, v.measured)}</span></td><td>${num(v.subbed)} <span class="mut">${pct(v.subbed, v.measured)}</span></td><td>${num(v.unsub)}</td></tr>`).join('')}</table>
  <p class="mut">El asunto se nota en los abiertos; el texto, en quién pulsa. YouTube no dice quién acaba suscribiéndose.</p></div>`;
    }).join('');
  }
  const why = (r) => r.status !== 'failed' ? '' : BOUNCES[r.bounce] || 'No se pudo enviar';
  const personUrl = (id) => `${BACK}/stats?persona=${id}`;
  const NOTE = '<p class="mut">Aperturas y clics se miden a todos menos a quien pidió que no, y los porcentajes se calculan sobre los emails medidos. Las aperturas son aproximadas: algunos correos cargan las imágenes solos y otros las bloquean. Los clics son más fiables.</p><p class="mut">Ningún servicio de correo dice si alguien borró un email o lo marcó como spam. Aquí sí ves los que rechazó el servidor del destinatario.</p>';

  const signupCounts = (pool, days) => pool.query(
    `SELECT place, hook, ${['view', 'open', 'fill', 'sent', 'confirm', 'close', 'total'].map(k => `coalesce(sum(n) FILTER (WHERE step = '${k}'), 0)::int "${k}"`).join(', ')}
     FROM newsletter_stats WHERE $1 = 0 OR day > (now() AT TIME ZONE 'Europe/Madrid')::date - $1::int GROUP BY place, hook`, [days]);

  /** Captación en la web: del «lo ve» al «se apunta», por sitio y por frase. Los porcentajes son sobre las veces que se ve. */
  function signupCards(rows, days) {
    const STEPS = ['view', 'open', 'fill', 'sent', 'confirm', 'close', 'total'];
    const sum = (place) => rows.filter(r => r.place === place).reduce((t, r) => { for (const k of STEPS) t[k] += r[k]; return t; }, Object.fromEntries(STEPS.map(k => [k, 0])));
    const cell = (r, k) => `<td>${num(r[k])} <span class="mut">${rate(r[k], r.view)}</span></td>`;
    const total = rows.reduce((t, r) => t + r.total, 0);
    const hooks = rows.filter(r => r.hook).sort((a, b) => b.confirm - a.confirm || b.total - a.total || b.open / (b.view || 1) - a.open / (a.view || 1) || b.view - a.view);
    return `<div class="card scroll" id="captacion"><h2>Cómo se apunta la gente en la web</h2>
  <p>${[[0, 'Todo'], [7, '7 días'], [30, '30 días'], [90, '90 días']].map(([d, l]) => d === days ? `<b>${l}</b>` : `<a href="${BACK}/stats?dias=${d}#captacion">${l}</a>`).join(' · ')}</p>
  <table><tr><th>Dónde</th><th>La ven</th><th>La abren</th><th>Empiezan a escribir</th><th>Envían el formulario</th><th>Confirman</th><th>La cierran</th></tr>
  ${[['linea', 'Línea del buscador'], ['ventana', 'Ventana'], ['campana', 'Campañas'], ['enlace', 'Enlace de la guía (YouTube)']].map(([k, l]) => { const r = sum(k); return `<tr><td>${l}</td><td>${num(r.view)}</td>${['open', 'fill', 'sent', 'confirm', 'close'].map(s => cell(r, s)).join('')}</tr>`; }).join('')}</table>
  <p>Altas confirmadas en total: <b>${num(total)}</b></p>
  <p class="mut">La tabla solo cuenta a quien aceptó las cookies, sin guardar quién es. El total incluye a todos. Quien pulsa el enlace de la guía se ve entero en <a href="${BACK}/guide">Enlace de la guía</a>.</p></div>
  <div class="card scroll"><h2>Por frase</h2><p class="mut">Con pocas visitas, el porcentaje engaña: compara frases cuando cada una se haya visto al menos 100 veces.</p>
  ${listBar('hooks', 'Buscar frase', [['Vistas', 'Todas', { muchas: 'Vistas 100 veces o más', pocas: 'Vistas menos de 100' }], ['Altas', 'Con y sin altas', { si: 'Con altas', no: 'Sin altas' }]])}<table id="hooks"><tr><th>Frase</th><th>La ven</th><th>La abren</th><th>Envían</th><th>Confirman</th><th>Altas en total</th></tr>
  ${hooks.map(r => `<tr${row(r.view >= 100 ? 'muchas' : 'pocas', r.total ? 'si' : 'no')}><td>${esc(r.hook)}</td><td>${num(r.view)}</td>${['open', 'sent', 'confirm'].map(s => cell(r, s)).join('')}<td>${num(r.total)}</td></tr>`).join('') || '<tr><td colspan="6" class="mut">Todavía no hay datos.</td></tr>'}</table></div>`;
  }

  const guideCard = (g) => `<div class="card scroll" id="guia"><h2>La guía</h2><table data-nosort><tr><th>Paso</th><th>Personas</th></tr>
  ${[['Les llegó la guía', g.sent, g.sent], ['Abrieron ese email', g.opened, g.sent], ['La descargaron', g.got, g.sent], ['Recibieron la invitación al Taller', g.invited, g.sent], ['Abrieron la invitación', g.invite_opened, g.invited], ['Fueron a ver los niveles', g.levels, g.invited]].map(([l, n, of], i) => `<tr><td>${l}</td><td>${num(n)}${i ? ` <span class="mut">${pct(n, of)}</span>` : ''}</td></tr>`).join('')}</table>
  <p>Descargas en total: <b>${num(g.downloads)}</b> <span class="mut">Incluye a quien la descarga varias veces, a quien la abre desde un email reenviado y a los filtros de correo que visitan los enlaces.</span></p></div>`;

  async function pageStats(pool, ctx) {
    if (ctx.query.id) return campaignStats(pool, ctx);
    if (ctx.query.persona) return personStats(pool, ctx);
    const days = [7, 30, 90].includes(Number(ctx.query.dias)) ? Number(ctx.query.dias) : 0;
    const [{ rows: [t] }, { rows: byMail }, { rows: people }, { rows: links }, { rows: hours }, { rows: reasons }, { rows: comments }, { rows: bounces }, { rows: signup }, box, g, family] = await Promise.all([
      pool.query(`SELECT ${SUMS} FROM (${DELIVERIES}) x`),
      pool.query(`SELECT c.id, c.subject, c.kind, c.started_at, ${SUMS} FROM (${DELIVERIES}) x JOIN email_campaigns c ON c.id = x.campaign_id GROUP BY c.id ORDER BY c.started_at DESC LIMIT 1000`),
      pool.query(`SELECT s.id, s.email, s.first_name, s.status, max(x.first_at) last_at, ${SUMS} FROM (${DELIVERIES}) x JOIN subscribers s ON s.id = x.subscriber_id GROUP BY s.id ORDER BY clicked DESC, opened DESC, s.id LIMIT 3000`),
      pool.query(`SELECT url, count(*)::int n, count(DISTINCT delivery_id)::int people FROM email_events WHERE type = 'click' GROUP BY url ORDER BY n DESC LIMIT 20`),
      pool.query(`SELECT extract(hour FROM first_at AT TIME ZONE 'Europe/Madrid')::int h, count(*)::int n FROM (${DELIVERIES}) x WHERE first_at IS NOT NULL GROUP BY 1 ORDER BY n DESC, h LIMIT 5`),
      pool.query('SELECT reason, count(*)::int n FROM newsletter_bajas GROUP BY reason ORDER BY reason IS NULL, n DESC'),
      pool.query('SELECT b.reason, b.comment, b.at, s.email FROM newsletter_bajas b JOIN subscribers s ON s.id = b.subscriber_id WHERE b.comment IS NOT NULL ORDER BY b.at DESC LIMIT 100'),
      pool.query(`SELECT x.status, x.bounce, count(*)::int n FROM (${DELIVERIES}) x WHERE x.status = 'failed' GROUP BY 1, 2 ORDER BY n DESC`),
      signupCounts(pool, days),
      bounceState(pool),
      guideStats(pool, guideLink()),
      familyStats(pool)
    ]);
    return `${top(`${BACK}/stats`, 'Aperturas, clics y bajas de los emails, y cómo se apunta la gente en la web.')}${flashBox(ctx.query)}
  <div class="grid">${[['Enviados', num(t.sent)], ['Medidos', num(t.measured)], ['Abiertos', `${num(t.opened)} · ${pct(t.opened, t.measured)}`], ['Con clic', `${num(t.clicked)} · ${pct(t.clicked, t.measured)}`], ['Bajas', num(t.unsub)], ['No llegaron', num(t.failed)], ['Por spam', num(t.spam)]].map(([l, v]) => `<div class="card"><div class="mut">${l}</div><div class="big">${v}</div></div>`).join('')}</div>${NOTE}
  ${familyCards(family)}
  ${signupCards(signup, days)}
  ${guideCard(g)}
  <div class="card scroll"><h2>Por email</h2>${listBar('bymail', 'Buscar por asunto', [['Tipo', 'Todos los tipos', { manual: 'Manuales', cola: 'Automáticos', video: 'Vídeo nuevo', guia: 'Guía', unica: 'Automático a los nuevos' }], ['Resultado', 'Todos', { abierto: 'Con aperturas', cero: 'Sin aperturas', clic: 'Con clics', baja: 'Con bajas', fallo: 'Con fallos' }]])}<table id="bymail"><tr><th>Email</th><th>Enviados</th><th>Abiertos</th><th>Clic</th><th>Bajas</th><th>No llegaron</th></tr>
  ${byMail.map(r => `<tr${row(r.kind.replace(/\d$/, ''), r.opened ? 'abierto' : 'cero', r.clicked && 'clic', r.unsub && 'baja', r.failed && 'fallo')}><td><a href="/admin/emails/stats?id=${r.id}">${esc(r.subject)}</a><div class="mut">${ORIGIN[r.kind] || 'manual'} · ${fmtDate(r.started_at)}</div></td><td>${num(r.sent)}</td><td>${num(r.opened)} <span class="mut">${pct(r.opened, r.measured)}</span></td><td>${num(r.clicked)} <span class="mut">${pct(r.clicked, r.measured)}</span></td><td>${num(r.unsub)}</td><td>${num(r.failed)}${r.spam ? `<div class="mut">${num(r.spam)} por spam</div>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="mut">Todavía no se ha enviado ninguno.</td></tr>'}</table></div>
  <div class="card scroll"><h2>Por persona</h2><p><a style="color:var(--acc)" href="/admin/emails/export">Descargar todos los datos (para hoja de cálculo)</a></p>${listBar('people', 'Buscar por email o nombre', [['Resultado', 'Todas', { abierto: 'Abren', cero: 'No abren', clic: 'Pulsan enlaces', fallo: 'No les llega', baja: 'Se dieron de baja' }]])}<table id="people"><tr><th>Persona</th><th>Enviados</th><th>Abiertos</th><th>Con clic</th><th>No llegaron</th><th>Última vez</th></tr>
  ${people.map(r => `<tr${row(r.opened ? 'abierto' : 'cero', r.clicked && 'clic', r.failed && 'fallo', r.status === 'unsubscribed' && 'baja')}><td><a href="${personUrl(r.id)}">${esc(r.email)}</a><div class="mut">${esc(r.first_name || '')}${r.status === 'active' ? '' : ` ${r.status === 'unsubscribed' ? 'baja' : 'no llega'}`}</div></td><td>${num(r.sent)}</td><td>${r.opened ? num(r.opened) : `<span class="mut">${r.measured ? 'ninguno' : 'sin medir'}</span>`}</td><td>${r.measured ? num(r.clicked) : '—'}</td><td>${num(r.failed)}</td><td>${r.last_at ? fmtDate(r.last_at) : '—'}</td></tr>`).join('') || '<tr><td colspan="6" class="mut">Sin datos.</td></tr>'}</table></div>
  <div class="card scroll"><h2>Por qué no llegaron</h2><table><tr><th>Motivo</th><th>Emails</th></tr>${bounces.map(r => `<tr><td>${esc(why(r))}</td><td>${num(r.n)}</td></tr>`).join('') || '<tr><td colspan="2" class="mut">Ninguno ha fallado.</td></tr>'}</table>
  <p class="mut">Los avisos de rebote se leen solos en el buzón durante los 7 días siguientes a cada envío. ${box.error ? `<span class="bad">La última lectura falló: ${esc(box.error)}</span>` : box.at ? `Última lectura: ${fmtDate(box.at)}.` : 'Todavía no se ha leído.'}${box.unknown ? ` Avisos que no se han podido interpretar: ${num(box.unknown)}.` : ''}</p>
  <form method="post" action="/admin/emails/bounces">${field(ctx)}<button class="sec">Leer ahora</button></form></div>
  <div class="card scroll"><h2>Motivos de baja</h2><table><tr><th>Motivo</th><th>Personas</th></tr>${reasons.map(r => `<tr><td>${esc(UNSUB_REASONS[r.reason] || 'Sin motivo')}</td><td>${num(r.n)}</td></tr>`).join('') || '<tr><td colspan="2" class="mut">Nadie se ha dado de baja.</td></tr>'}</table>
  ${comments.length ? `<table><tr><th>Comentario</th><th>Persona</th></tr>${comments.map(r => `<tr><td>${esc(r.comment)}<div class="mut">${esc(UNSUB_REASONS[r.reason] || 'Sin motivo')}</div></td><td>${esc(r.email)}<div class="mut">${fmtDate(r.at)}</div></td></tr>`).join('')}</table>` : ''}</div>
  <div class="card scroll"><h2>Enlaces más pulsados</h2><table><tr><th>Enlace</th><th>Clics</th><th>Personas</th></tr>${links.map(r => `<tr><td style="word-break:break-all">${esc(r.url)}</td><td>${num(r.n)}</td><td>${num(r.people)}</td></tr>`).join('') || '<tr><td colspan="3" class="mut">Sin clics.</td></tr>'}</table>
  ${hours.length ? `<p>Horas en las que más se abren: ${hours.map(h => `${h.h}:00 (${num(h.n)})`).join(', ')}.</p>` : ''}</div>`;
  }

  const opened = (r) => r.first_at ? `<span class="ok">sí</span> <span class="mut">${fmtDate(r.first_at)}${r.opens > 1 ? `, ${num(r.opens)} veces` : ''}</span>` : r.status === 'failed' ? '—' : r.tracked ? 'no' : '<span class="mut">sin medir</span>';
  const outcome = (r) => r.status === 'failed' ? `<span class="bad">no llegó</span><div>${esc(why(r))}</div><div class="mut">${esc(r.error || '')}</div>` : r.unsub ? 'se dio de baja' : 'enviado';

  /** Todo lo que se sabe de una persona, email a email. */
  async function personStats(pool, ctx) {
    const { rows: [s] } = await pool.query('SELECT * FROM subscribers WHERE id = $1', [parseInt(ctx.query.persona, 10) || 0]);
    if (!s) return `${top(`${BACK}/stats`)}<p>Esa persona no existe.</p>`;
    const [{ rows }, { rows: links }, { rows: outs }] = await Promise.all([
      pool.query(`SELECT x.*, c.subject FROM (${DELIVERIES}) x JOIN email_campaigns c ON c.id = x.campaign_id WHERE x.subscriber_id = $1 ORDER BY x.attempted_at DESC LIMIT 500`, [s.id]),
      pool.query(`SELECT e.delivery_id, e.url, count(*)::int n, min(e.at) first_at FROM email_events e JOIN email_deliveries d ON d.id = e.delivery_id WHERE d.subscriber_id = $1 AND e.type = 'click' GROUP BY 1, 2 ORDER BY first_at`, [s.id]),
      pool.query('SELECT reason, comment, at, reactivated_at FROM newsletter_bajas WHERE subscriber_id = $1 ORDER BY at DESC', [s.id])
    ]);
    const n = (f) => rows.filter(f).length, sent = n(r => r.status === 'sent'), measured = n(r => r.tracked && r.status === 'sent');
    const state = s.status === 'unsubscribed' ? 'de baja' : s.status === 'bounced' ? 'no le llegan, ya no se le envía' : s.status === 'invalid' ? 'dirección mal escrita' : !s.consent_marketing ? 'no recibe emails (sin activar)' : s.receives ? 'recibe emails' : 'no recibe emails (desactivado en el panel)';
    return `${sheet(esc(s.email), ['/admin/subscribers', 'Suscriptores'])}${flashBox(ctx.query)}
  <p>${s.first_name ? `${esc(s.first_name)} · ` : ''}${state}${s.consent_at ? ` · alta ${fmtDate(s.consent_at)}` : ''} · ${s.tracking_ok ? 'se mide si abre y pulsa' : 'no se mide'}${s.tracking_note && (s.tracking_ok || /^Retirado/.test(s.tracking_note)) ? ` <span class="mut">(${esc(s.tracking_note)}${s.tracking_at ? `, ${fmtDate(s.tracking_at)}` : ''})</span>` : ''}</p>
  <p>${num(sent)} enviados · ${num(n(r => r.first_at))} abiertos (${pct(n(r => r.first_at), measured)}) · ${num(n(r => r.clicks))} con clic (${pct(n(r => r.clicks), measured)}) · ${num(n(r => r.status === 'failed'))} no llegaron</p><p><a href="${BACK}/web?persona=${s.id}">Ver lo que ha hecho en la web</a></p>${s.status === 'unsubscribed' ? `<form method="post" action="/admin/subscribers/status" style="margin:0 0 16px">${field(ctx, s.id)}<button name="status" value="active">Volver a dar de alta</button></form>` : ''}${NOTE}
  <div class="card scroll" id="recibidos"><h2>Emails que le has enviado</h2><table><tr><th>Email</th><th>¿Lo abrió?</th><th>Qué pulsó</th><th>Resultado</th></tr>${rows.map(r => `<tr><td><a href="${BACK}/stats?id=${r.campaign_id}">${esc(r.subject)}</a><div class="mut">${ago(r.attempted_at)}, ${fmtDate(r.attempted_at)} · ${seeSent(r, r.subject, 'ver el email')}</div></td>
    <td>${opened(r)}</td><td style="word-break:break-all">${links.filter(l => l.delivery_id === r.id).map(l => `${esc(l.url)}<div class="mut">${fmtDate(l.first_at)}${l.n > 1 ? `, ${num(l.n)} veces` : ''}</div>`).join('') || '—'}</td><td>${outcome(r)}</td></tr>`).join('') || '<tr><td colspan="4" class="mut">Todavía no se le ha enviado ninguno.</td></tr>'}</table></div>
  ${outs.length ? `<div class="card scroll"><h2>Bajas</h2><table><tr><th>Cuándo</th><th>Motivo</th></tr>${outs.map(b => `<tr><td>${fmtDate(b.at)}</td><td>${esc(UNSUB_REASONS[b.reason] || 'Sin motivo')}${b.comment ? `<div class="mut">${esc(b.comment)}</div>` : ''}${b.reactivated_at ? `<div class="mut">Reactivado por el administrador el ${fmtDate(b.reactivated_at)}</div>` : ''}</td></tr>`).join('')}</table></div>` : ''}
  <div class="card" id="editar"><h2>Editar datos</h2><form method="post" action="/admin/subscribers/edit">${field(ctx, s.id)}
    <div class="row"><div><label for="xe">Email</label><input id="xe" name="email" type="email" required maxlength="200" value="${esc(s.email)}"></div><div><label for="xn">Nombre</label><input id="xn" name="first_name" maxlength="80" value="${esc(s.first_name || '')}"></div>
    <div><label for="xl">Apellidos</label><input id="xl" name="last_name" maxlength="120" value="${esc(s.last_name || '')}"></div><div><label for="xc">País</label><input id="xc" name="country" maxlength="60" value="${esc(s.country || '')}"></div></div>
    <p><button>Guardar</button></p></form><p class="mut">Editar no activa a nadie ni cambia su permiso o su historial.</p></div>
  ${s.status === 'active' ? `<details><summary class="mut" style="cursor:pointer">Dar de baja a esta persona…</summary><p class="mut">Dejará de recibir emails. Podrás volver a darla de alta aquí mismo. Para una pausa, desactívala en <a href="/admin/subscribers">Suscriptores</a>.</p><form method="post" action="/admin/subscribers/status">${field(ctx, s.id)}<input type="hidden" name="status" value="unsubscribed"><button class="danger">Dar de baja</button></form></details>` : ''}`;
  }

  async function campaignStats(pool, ctx) {
    const c = await getCampaign(pool, ctx.query.id);
    if (!c) return `${top(`${BACK}/stats`)}<p>Ese email no existe.</p>`;
    const { rows } = await pool.query(`SELECT x.*, s.email, s.first_name FROM (${DELIVERIES}) x JOIN subscribers s ON s.id = x.subscriber_id WHERE x.campaign_id = $1 ORDER BY (x.clicks > 0) DESC, (x.first_at IS NOT NULL) DESC, x.first_at, s.email LIMIT 2000`, [c.id]);
    const n = (f) => rows.filter(f).length, sent = n(r => r.status === 'sent'), measured = n(r => r.tracked && r.status === 'sent');
    return `${sheet(esc(c.subject), [`${BACK}/stats`, 'Estadísticas de emails'])}
  <p>${num(sent)} enviados · ${num(measured)} medidos · ${num(n(r => r.first_at))} abiertos (${pct(n(r => r.first_at), measured)}) · ${num(n(r => r.clicks))} con clic (${pct(n(r => r.clicks), measured)}) · ${num(n(r => r.unsub))} bajas · ${num(n(r => r.status === 'failed'))} no llegaron (${num(n(r => r.bounce === 'spam'))} por spam)</p>${NOTE}
  <div class="card scroll">${listBar('who', 'Buscar por email o nombre', [['Resultado', 'Todas', { abierto: 'Lo abrieron', cero: 'No lo abrieron', clic: 'Pulsaron un enlace', fallo: 'No les llegó', baja: 'Se dieron de baja' }]])}<table class="rows" id="who"><tr><th>Persona</th><th>¿Lo abrió?</th><th>Clics</th><th>Resultado</th><th></th></tr>${rows.map(r => `<tr${row(r.status === 'failed' ? 'fallo' : r.first_at ? 'abierto' : 'cero', r.clicks && 'clic', r.unsub && 'baja')} data-find="${esc(`${r.email} ${r.first_name || ''}`)}"><td><a href="${personUrl(r.subscriber_id)}">${esc(r.email)}</a><div class="mut">${esc(r.first_name || '')}</div></td>
    <td data-l="¿Lo abrió?">${opened(r)}</td><td data-l="Clics">${r.tracked && r.status === 'sent' ? num(r.clicks) : '—'}</td><td data-l="Resultado">${outcome(r)}</td><td><div class="acts">${seeSent(r, r.email)}</div></td></tr>`).join('') || '<tr><td colspan="5" class="mut">Sin envíos.</td></tr>'}</table></div>`;
  }

  async function exportStats(pool, ctx, res) {
    const { rows } = await pool.query(`SELECT c.id email_id, c.subject, c.kind, s.email, s.first_name, x.status, x.bounce, x.error, x.attempted_at, x.tracked, x.first_at, x.opens, x.clicks, x.unsub FROM (${DELIVERIES}) x JOIN email_campaigns c ON c.id = x.campaign_id JOIN subscribers s ON s.id = x.subscriber_id ORDER BY x.id`);
    const cell = (v) => { let t = v instanceof Date ? v.toISOString() : String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
    const cols = ['email_id', 'subject', 'kind', 'email', 'first_name', 'status', 'bounce', 'error', 'attempted_at', 'tracked', 'first_at', 'opens', 'clicks', 'unsub'];
    await audit(pool, ctx.session, 'email_stats_exported', { rows: rows.length }, ctx.ip);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="emails.csv"');
    return res.status(200).send('\ufeff' + [cols.join(','), ...rows.map(r => cols.map(k => cell(r[k])).join(','))].join('\n'));
  }

  async function exportGuide(pool, ctx, res) {
    const { n, csv } = await guideCsv(pool);
    await audit(pool, ctx.session, 'guide_visits_exported', { rows: n }, ctx.ip);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="enlace-guia.csv"');
    return res.status(200).send(csv);
  }

  const getTemplate = async (pool, id) => (await pool.query('SELECT * FROM email_templates WHERE id = $1', [parseInt(id, 10) || 0])).rows[0];
  /** Las de vídeo nuevo se rellenan con el último vídeo publicado. */
  async function fillTemplate(pool, t) {
    let id = t.youtube_id;
    const isVideo = t.kind.startsWith('video');
    if (isVideo) id = (await pool.query(`SELECT youtube_id FROM videos WHERE NOT hidden AND yt_public AND NOT is_short AND NOT is_scheduled ORDER BY published_at DESC NULLS LAST LIMIT 1`)).rows[0]?.youtube_id;
    const video = await campaignVideo(pool, id);
    if (t.kind === 'unica') t = { ...t, ...(await fillOnce(pool, t)) };
    const fill = (s) => isVideo && video ? fillVideo(s, videoFields(video)) : t.yearly ? fillYear(s, nextYearly(t.yearly, madrid().day)) : s;
    return { video, mail: { subject: oneLine(fill(t.subject), 150), preheader: fill(t.preheader), body: fill(t.body), image: t.image, youtube_id: id || null, template_id: t.id } };
  }
  async function renderTemplate(pool, t) {
    const { mail, video } = await fillTemplate(pool, t);
    return campaignEmail(mail, video, unsubUrl(TEST_ID), { name: 'Alfonso', delivery: TEST_ID, members: (await getConfig(pool)).members });
  }

  const result = (r, total) => r.skipped ? ['e', 'El correo no está configurado.']
    : r.queued !== undefined ? ['m', total === 1 ? 'Enviando. Sale ahora mismo.' : `En marcha: ${num(total)} personas, de uno en uno. Tardará ${eta(total)}.`]
    : r.stopped === 'error' ? ['e', `Enviados ${r.sent}. El servidor de correo ha dado un error; el resto queda en cola y se reintentará solo.`]
      : ['m', `Enviados ${r.sent}${r.failed ? `, ${r.failed} fallidos` : ''}.${r.stopped ? ' El resto queda en cola y saldrá solo.' : ''}`];

  const backTo = (b) => tplUrl(readFilter(b), { pg: Math.max(1, parseInt(b.pg, 10) || 1) });

  const actions = {
    async 'emails/bounces'(pool) {
      const to = `${BACK}/stats`;
      try {
        const r = await collectBounces(pool, { force: true });
        return r.skipped ? [to, 'e', 'El correo no está configurado.'] : [to, 'm', `Buzón leído: ${r.bounced} emails que no llegaron.`];
      } catch (err) { console.error('newsletter bounces error:', err); return [to, 'e', 'No se ha podido leer el buzón.']; }
    },
    async 'emails/template-save'(pool, ctx) {
      const b = ctx.body, back = backTo(b), subject = oneLine(b.subject, 150), body = String(b.body || '').replace(/\r\n?/g, '\n').trim().slice(0, 20000); // el navegador envía los saltos de línea como \r\n
      if (!subject || !body) return [back, 'e', 'Falta el asunto o el mensaje.'];
      if (b.from !== 'editor') {
        await pool.query('UPDATE email_templates SET subject = $2, preheader = $3, body = $4, updated_at = now() WHERE id = $1', [parseInt(b.id, 10) || 0, subject, oneLine(b.preheader, 150), body]);
        await audit(pool, ctx.session, 'email_template_saved', { id: b.id }, ctx.ip);
        return [back, 'm', 'Plantilla guardada.'];
      }
      // Desde el editor se guardan también la imagen de arriba y el vídeo, salvo donde van con el tipo de plantilla.
      const t = await getTemplate(pool, b.id), list = tplBack(b.back);
      if (!t) return [list, 'e', 'Esa plantilla no existe.'];
      const here = `${EDITOR}?tpl=${t.id}&back=${encodeURIComponent(list)}`;
      if (!subject || !body) return [here, 'e', 'Falta el asunto o el mensaje.'];
      await pool.query('UPDATE email_templates SET subject = $2, preheader = $3, body = $4, image = $5, youtube_id = $6, updated_at = now() WHERE id = $1',
        [t.id, subject, oneLine(b.preheader, 150), body, lockedImage(t) ? t.image : cleanImage(b.image), autoVideo(t) ? t.youtube_id : cleanVideo(b.youtube_id)]);
      await audit(pool, ctx.session, 'email_template_saved', { id: t.id }, ctx.ip);
      if (b.then !== 'test') return [here, 'm', 'Plantilla guardada.'];
      const [, kind, msg] = await actions['emails/template-test'](pool, { ...ctx, body: { id: t.id } });
      return [here, kind, kind === 'm' ? `Plantilla guardada. ${msg}` : `Plantilla guardada, pero ${msg.charAt(0).toLowerCase()}${msg.slice(1)}`];
    },
    async 'emails/template-approve'(pool, ctx) {
      const on = ctx.body.on === '1';
      await pool.query('UPDATE email_templates SET approved = $2, updated_at = now() WHERE id = $1 AND NOT discarded', [parseInt(ctx.body.id, 10) || 0, on]);
      await audit(pool, ctx.session, 'email_template_approved', { id: ctx.body.id, on }, ctx.ip);
      const once = (await getTemplate(pool, ctx.body.id))?.kind === 'unica';
      return [backTo(ctx.body), 'm', once ? (on ? 'Hecho. Saldrá sola a los nuevos.' : 'Hecho. Ya no sale sola; puedes enviarla tú.') : on ? 'Plantilla aprobada.' : 'Aprobación quitada.'];
    },
    async 'emails/template-requeue'(pool, ctx) {
      const { rowCount } = await pool.query(`UPDATE email_templates t SET requeued_at = now(), updated_at = now() WHERE t.id = $1 AND t.kind = 'cola' AND t.yearly IS NULL AND NOT t.discarded AND EXISTS (SELECT 1 FROM email_campaigns c WHERE c.template_id = t.id AND c.kind = 'cola')`, [parseInt(ctx.body.id, 10) || 0]);
      if (rowCount) await audit(pool, ctx.session, 'email_template_requeued', { id: ctx.body.id }, ctx.ip);
      return [backTo(ctx.body), rowCount ? 'm' : 'e', rowCount ? 'Vuelve a estar en la cola, al final.' : 'Esa plantilla todavía no se ha enviado.'];
    },
    /** Envía una plantilla, aprobada o no, solo a las personas marcadas. */
    async 'emails/send-to'(pool, ctx) {
      const t = await getTemplate(pool, ctx.body.id);
      if (!t) return [TPL, 'e', 'Esa plantilla no existe.'];
      const to = `${TPL}?enviar=${t.id}`, ids = [].concat(ctx.body.ids || []).map(v => parseInt(v, 10)).filter(v => v > 0);
      if (!mailConfigured()) return [to, 'e', 'El correo no está configurado.'];
      if (!ids.length) return [to, 'e', 'Marca al menos una persona.'];
      const { mail, video } = await fillTemplate(pool, t);
      if (mail.youtube_id && !video) return [to, 'e', 'El vídeo de esta plantilla ya no es público.'];
      const total = await startSelected(pool, mail, ids);
      if (!total) return [to, 'e', 'Ninguna de esas personas puede recibir emails, o ya lo tienen pendiente de salir.'];
      await audit(pool, ctx.session, 'email_sent', { template: t.id, total }, ctx.ip);
      return [BACK, ...result(await dispatch(pool, 35000), total)];
    },
    async 'emails/template-test'(pool, ctx) {
      const t = await getTemplate(pool, ctx.body.id);
      if (!t) return [TPL, 'e', 'Esa plantilla no existe.'];
      try {
        const mail = await renderTemplate(pool, t);
        await sendMail({ to: ctx.session.email, ...mail, subject: `[Prueba] ${mail.subject}` });
      } catch (err) { return [backTo(ctx.body), 'e', `No se pudo enviar la prueba: ${err.message}`]; }
      return [backTo(ctx.body), 'm', `Prueba enviada a ${ctx.session.email}.`];
    },
    /** Aprobar, desaprobar, descartar o recuperar varias a la vez: las marcadas o todas las del filtro. */
    async 'emails/template-bulk'(pool, ctx) {
      const b = ctx.body, f = readFilter(b), back = backTo(b), all = b.scope === 'all';
      const SET = { on: 'approved = true', off: 'approved = false', out: 'approved = false, discarded = true', back: 'discarded = false' }[b.act];
      const ids = [].concat(b.ids || []).map(v => parseInt(v, 10)).filter(v => v > 0);
      if (!SET) return [back, 'e', 'Elige qué hacer.'];
      if (!all && !ids.length) return [back, 'e', 'Marca al menos una plantilla.'];
      if (all) {
        const { rows: [{ n }] } = await pool.query(`SELECT count(*)::int n FROM email_templates t WHERE ${f.where}`, f.params);
        if (n !== Number(b.expect)) return [back, 'e', 'La lista ha cambiado desde que la abriste. Revísala y vuelve a pulsar.'];
      }
      const { rowCount } = await pool.query(`UPDATE email_templates t SET ${SET}, updated_at = now() WHERE ${all ? f.where : `t.id = ANY($1::bigint[])${b.act === 'on' ? ' AND NOT t.discarded' : ''}`}`, all ? f.params : [ids]);
      await audit(pool, ctx.session, 'email_templates_bulk', { act: b.act, n: rowCount, ...(all ? { q: f.q, st: f.st, topic: f.topic } : { ids: ids.slice(0, 100) }) }, ctx.ip);
      const one = rowCount === 1, word = { on: 'aprobada', off: 'sin aprobar', out: 'descartada', back: 'recuperada' }[b.act];
      return [back, 'm', `${rowCount} plantilla${one ? '' : 's'} ${word}${one || b.act === 'off' ? '' : 's'}.`];
    },
    async 'emails/import'(pool, ctx) {
      if (ctx.body.ok !== 'on') return [BACK, 'e', 'Marca la casilla para importar.'];
      const { contacts, bad } = parseContacts(ctx.body.rows, { cleanEmail, firstName });
      if (!contacts.length) return [BACK, 'e', 'No he encontrado ningún email en lo que has pegado.'];
      const note = `Importado desde el panel. ${oneLine(ctx.body.note, 200)}`, interests = ctx.body.curso === 'on' ? ['curso'] : [];
      let done = 0;
      for (const c of contacts) {
        // Las bajas y las direcciones que no existen se respetan. El consentimiento ya guardado tampoco se pisa.
        const r = await pool.query(
          `INSERT INTO subscribers (email, first_name, country, interests, source, status, consent_marketing, consent_note, consent_at, tracking_ok, tracking_note)
           SELECT $1::text,$2,$3,$4::text[],'importado','active',true,$5,now(),true,$6 WHERE NOT ${REJECTED('$1::text')}
           ON CONFLICT (lower(email)) DO UPDATE SET consent_marketing = true, first_name = coalesce(subscribers.first_name, EXCLUDED.first_name), country = coalesce(subscribers.country, EXCLUDED.country),
             interests = ARRAY(SELECT DISTINCT unnest(subscribers.interests || EXCLUDED.interests)),
             consent_note = CASE WHEN subscribers.consent_marketing THEN subscribers.consent_note ELSE EXCLUDED.consent_note END,
             consent_at = CASE WHEN subscribers.consent_marketing THEN subscribers.consent_at ELSE EXCLUDED.consent_at END,
             tracking_ok = subscribers.tracking_ok OR (subscribers.tracking_at IS NULL AND subscribers.tracking_note IS NULL),
             tracking_note = CASE WHEN subscribers.tracking_at IS NULL THEN coalesce(subscribers.tracking_note, EXCLUDED.tracking_note) ELSE subscribers.tracking_note END
           WHERE subscribers.status = 'active' AND subscribers.unsubscribed_at IS NULL AND (subscribers.consent_marketing OR NOT EXISTS (SELECT 1 FROM newsletter_bajas b WHERE b.subscriber_id = subscribers.id))`, [c.email, c.name, c.country, interests, note, interests.length ? COURSE_TRACKING : ADMIN_TRACKING]);
        done += r.rowCount;
      }
      await audit(pool, ctx.session, 'subscribers_imported', { done, skipped: contacts.length - done, bad: bad.length }, ctx.ip);
      return [BACK, 'm', `${done} contactos listos.${contacts.length > done ? ` ${contacts.length - done} se habían dado de baja o su dirección falla, y se respetan.` : ''}${bad.length ? ` Emails mal escritos, sin importar: ${bad.slice(0, 5).join(', ')}` : ''}`];
    },
    async 'emails/save'(pool, ctx) {
      const b = ctx.body, id = parseInt(b.id, 10) || 0;
      const subject = oneLine(b.subject, 150), body = String(b.body || '').replace(/\r\n?/g, '\n').trim().slice(0, 20000); // el navegador envía los saltos de línea como \r\n
      if (!subject || !body) return [BACK, 'e', 'Falta el asunto o el mensaje.'];
      const vals = [subject, oneLine(b.preheader, 150), body, cleanVideo(b.youtube_id), b.audience in AUDIENCES ? b.audience : 'all', cleanImage(b.image)];
      const { rows: [saved] } = id
        ? await pool.query(`UPDATE email_campaigns SET subject=$1, preheader=$2, body=$3, youtube_id=$4, audience=$5, image=$6, updated_at=now() WHERE id=$7 AND status='draft' RETURNING id`, [...vals, id])
        : await pool.query(`INSERT INTO email_campaigns (subject, preheader, body, youtube_id, audience, image) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`, vals);
      if (!saved) return [BACK, 'e', 'Ese email ya se envió y no se puede cambiar.'];
      await audit(pool, ctx.session, 'email_saved', { id: saved.id, subject }, ctx.ip);
      const here = `${EDITOR}?id=${saved.id}`;
      if (b.then !== 'test') return [here, 'm', 'Borrador guardado. Para enviarlo, vuelve a Envíos.'];
      const [, kind, msg] = await actions['emails/test'](pool, { ...ctx, body: { id: saved.id } });
      return [here, kind, kind === 'm' ? `Borrador guardado. ${msg}` : `Borrador guardado, pero ${msg.charAt(0).toLowerCase()}${msg.slice(1)}`];
    },
    async 'emails/delete'(pool, ctx) {
      const ids = [].concat(ctx.body.id || ctx.body.ids || []).map(v => parseInt(v, 10)).filter(v => v > 0);
      const { rowCount } = await pool.query(`DELETE FROM email_campaigns WHERE id = ANY($1::bigint[]) AND status = 'draft'`, [ids]);
      if (rowCount) await audit(pool, ctx.session, 'email_deleted', { ids: ids.slice(0, 100) }, ctx.ip);
      return [BACK, rowCount ? 'm' : 'e', rowCount === 1 ? 'Borrador borrado.' : rowCount ? `${rowCount} borradores borrados.` : 'Solo se pueden borrar los borradores.'];
    },
    async 'emails/test'(pool, ctx) {
      const c = await getCampaign(pool, ctx.body.id);
      if (!c) return [BACK, 'e', 'Ese email no existe.'];
      try {
        const mail = campaignEmail(c, await campaignVideo(pool, c.youtube_id), unsubUrl(TEST_ID), { name: 'Alfonso', delivery: TEST_ID });
        await sendMail({ to: ctx.session.email, ...mail, subject: `[Prueba] ${mail.subject}` });
      } catch (err) { return [BACK, 'e', `No se pudo enviar la prueba: ${err.message}`]; }
      return [BACK, 'm', `Prueba enviada a ${ctx.session.email}.`];
    },
    async 'emails/send'(pool, ctx) {
      if (!mailConfigured()) return [BACK, 'e', 'El correo no está configurado.'];
      const id = parseInt(ctx.body.id, 10) || 0;
      const total = await startCampaign(pool, id);
      if (total === null) return [BACK, 'e', 'Ese email ya se envió o no tiene destinatarios.'];
      await audit(pool, ctx.session, 'email_sent', { id, total }, ctx.ip);
      return [BACK, ...result(await dispatch(pool, 35000), total)];
    },
    async 'emails/stop'(pool, ctx) {
      const { rowCount } = await pool.query(`UPDATE email_campaigns SET status = 'paused' WHERE id = $1 AND status = 'sending'`, [parseInt(ctx.body.id, 10) || 0]);
      if (rowCount) await audit(pool, ctx.session, 'email_stopped', { id: ctx.body.id }, ctx.ip);
      return [BACK, rowCount ? 'm' : 'e', rowCount ? 'Parado. No sale ninguno más.' : 'Ese envío ya había terminado.'];
    },
    async 'emails/resume'(pool, ctx) {
      const { rows: [c] } = await pool.query(`UPDATE email_campaigns c SET status = 'sending' WHERE id = $1 AND status = 'paused' RETURNING (SELECT count(*)::int FROM email_deliveries WHERE campaign_id = c.id AND status = 'pending') n`, [parseInt(ctx.body.id, 10) || 0]);
      if (!c) return [BACK, 'e', 'Ese envío no está parado.'];
      await audit(pool, ctx.session, 'email_resumed', { id: ctx.body.id }, ctx.ip);
      return [BACK, ...result(await dispatch(pool, 35000), c.n)];
    },
    async 'emails/cancel'(pool, ctx) {
      const { rows: [{ n }] } = await pool.query(
        `WITH c AS (UPDATE email_campaigns SET status = 'sent', finished_at = now(), last_error = NULL WHERE id = $1 AND status = 'paused' RETURNING id),
              d AS (UPDATE email_deliveries d SET status = 'skipped', error = 'Cancelado en el panel' FROM c WHERE d.campaign_id = c.id AND d.status = 'pending' RETURNING 1)
         SELECT count(*)::int n FROM d`, [parseInt(ctx.body.id, 10) || 0]);
      if (n) await audit(pool, ctx.session, 'email_cancelled', { id: ctx.body.id, n }, ctx.ip);
      return [BACK, n ? 'm' : 'e', n ? `Hecho. ${num(n)} se quedan sin enviar.` : 'Ese envío no está parado.'];
    }
  };

  /** Vista previa en pestaña aparte: necesita su propia CSP (estilos en línea y la miniatura de YouTube). */
  const framed = (res, html) => {
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src https:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'");
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    return res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(html.replace('<head>', '<head><base target="_blank">'));
  };

  /** El email que salió hacia una persona: su copia guardada o, en los envíos anteriores a guardarla, montado de nuevo con su nombre. */
  async function sentPreview(pool, req, res) {
    const { rows: [d] } = await pool.query(`SELECT d.campaign_id, d.tracked, d.attempted_at, d.sent_html, s.first_name FROM email_deliveries d JOIN subscribers s ON s.id = d.subscriber_id WHERE d.id = $1 AND d.status IN ('sent','failed')`, [parseInt(req.query.envio, 10) || 0]);
    if (!d) return res.status(404).send('No encontrado');
    if (d.sent_html) return framed(res, viewCopy(d.sent_html));
    const c = await getCampaign(pool, d.campaign_id);
    return framed(res, campaignEmail(c, await campaignVideo(pool, c.youtube_id), unsubUrl(TEST_ID), { name: d.first_name, delivery: d.tracked ? TEST_ID : null, farewell: new Date(d.attempted_at) >= FAREWELL_SINCE, members: (c.kind !== 'manual' || c.template_id) && (await getConfig(pool)).members }).html);
  }

  async function preview(pool, req, res) {
    if (req.query.envio) return sentPreview(pool, req, res);
    const t = req.query.t ? await getTemplate(pool, req.query.t) : null;
    const c = t ? null : await getCampaign(pool, req.query.id);
    if (!t && !c) return res.status(404).send('No encontrado');
    const mail = t ? await renderTemplate(pool, t) : campaignEmail(c, await campaignVideo(pool, c.youtube_id), unsubUrl(TEST_ID), { name: 'Alfonso', delivery: TEST_ID, members: (c.kind !== 'manual' || c.template_id) && (await getConfig(pool)).members });
    return framed(res, mail.html);
  }

  const calendar = makeCalendarAdmin({ esc, num, flashBox, audit, top, field });
  const editor = makeEditorAdmin({ esc, num, flashBox, field, getCampaign, getTemplate, fillTemplate, renderTemplate, framed, AUDIENCES, CAN_RECEIVE });
  return { render: editor.render, views: { emails: pageEmails, 'emails/editor': editor.view, 'emails/templates': pageTemplates, 'emails/stats': pageStats, 'emails/guide': makeGuideVisitsView({ esc, num, rate, top, listBar, row }), 'emails/web': makeWebTrailView({ esc, num, top, sheet, listBar, row }), ...calendar.views }, actions: { ...actions, ...calendar.actions }, preview, exportStats, exportGuide };
}
