// api/_lib/newsletter/guideVisits.js - Quién pulsa el enlace de la guía (/guia?v=ID_DEL_VIDEO, o /guia?r=RED en los mensajes privados) y hasta dónde llega. Sin IP. La visita solo se une a una persona si se apunta, y mientras siga suscrita (apartado 5 de la política de privacidad).
import { GUIDE_LINK_SOURCE, GUIDE_SOURCE } from '../../../src/utils/newsletterCopy.js';
import { CAMPAIGN_SOURCE } from '../../../src/campaign/model.js';
import { JOIN_URL } from '../access/core.js';
import { NETWORKS, isBot } from '../messages/join.js';
import { GUIDE_URL } from './core.js';

const STEPS = ['view', 'fill', 'sent'];
const PER_MINUTE = 300; // tope para que un robot no llene la tabla
export const visitId = (v) => /^[a-f0-9]{32}$/.test(String(v || '')) ? String(v) : null;

export function deviceOf(ua) {
  const s = String(ua || '');
  const tablet = /ipad|tablet|playbook|silk/i.test(s) || (/android/i.test(s) && !/mobi/i.test(s));
  return {
    device: tablet ? 'Tablet' : /mobi|iphone|ipod|android/i.test(s) ? 'Móvil' : 'Ordenador',
    os: /iphone|ipad|ipod/i.test(s) ? 'iPhone o iPad' : /android/i.test(s) ? 'Android' : /windows/i.test(s) ? 'Windows' : /mac os/i.test(s) ? 'Mac' : /linux|cros/i.test(s) ? 'Linux' : '',
    browser: /instagram/i.test(s) ? 'Instagram' : /tiktok|musical_ly|bytedance/i.test(s) ? 'TikTok' : /fban|fbav/i.test(s) ? 'Facebook' : /edg/i.test(s) ? 'Edge' : /opr\/|opera/i.test(s) ? 'Opera' : /samsungbrowser/i.test(s) ? 'Samsung' : /firefox|fxios/i.test(s) ? 'Firefox'
      : /; wv\)/i.test(s) || (/iphone|ipad/i.test(s) && !/safari/i.test(s)) ? 'Dentro de una app' : /chrome|crios/i.test(s) ? 'Chrome' : /safari/i.test(s) ? 'Safari' : ''
  };
}
/** De dónde llega, solo por la dirección de la web anterior. Muchas apps no la dicen. */
export function originOf(ref) {
  let host = '';
  try { host = new URL(String(ref)).hostname.replace(/^(www|m|l|lm|out)\./, ''); } catch { return ''; }
  const known = { 'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'com.google.android.youtube': 'YouTube', 'instagram.com': 'Instagram', 'tiktok.com': 'TikTok', 'facebook.com': 'Facebook', 'capacero3d.com': 'La propia web' };
  return known[host] || (/(^|\.)google\.[a-z.]+$/.test(host) ? 'Google' : host.slice(0, 60));
}

/** Lugar aproximado que da Cloudflare. La IP no se guarda. */
const place = (v) => { try { return decodeURIComponent(String(v || '')).replace(/[\r\n\t<>]/g, ' ').trim().slice(0, 80); } catch { return ''; } };
export function placeOfVisit(headers) {
  const c = String(headers['x-geo-country'] || headers['cf-ipcountry'] || '').toUpperCase();
  return { country: /^[A-Z]{2}$/.test(c) && c !== 'XX' ? c : '', region: place(headers['x-geo-region']), city: place(headers['x-geo-city']) };
}

/** Apunta que se ha abierto la página o que se ha llegado a un paso. Se puede repetir: cada paso cuenta una vez por visita. */
export async function markVisit(pool, req, { id, video, net, ref }, step) {
  const key = visitId(id), h = req.headers, ua = h['user-agent'];
  if (!key || !STEPS.includes(step) || isBot(ua)) return;
  const { device, os, browser } = deviceOf(ua), { country, region, city } = placeOfVisit(h);
  const lang = /^[a-z]{2,3}(-[a-z]{2})?(?=[,;\s]|$)/i.exec(String(h['accept-language'] || ''))?.[0].toLowerCase() || '';
  await pool.query(
    `INSERT INTO guide_visits (id, video, country, region, city, lang, device, os, browser, origin, net, filled_at, sent_at)
     SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, CASE WHEN $12 THEN now() END, CASE WHEN $13 THEN now() END
     WHERE EXISTS (SELECT 1 FROM guide_visits WHERE id = $1) OR (SELECT count(*) FROM guide_visits WHERE at > now() - interval '1 minute') < ${PER_MINUTE}
     ON CONFLICT (id) DO UPDATE SET filled_at = coalesce(guide_visits.filled_at, EXCLUDED.filled_at), sent_at = coalesce(guide_visits.sent_at, EXCLUDED.sent_at)`,
    [key, /^[\w-]{11}$/.test(String(video || '')) ? String(video) : '', country, region, city, lang, device, os, browser, originOf(ref), Object.hasOwn(NETWORKS, String(net)) ? net : '', step !== 'view', step === 'sent']);
}

export const confirmVisit = (pool, id) => pool.query('UPDATE guide_visits SET confirmed_at = coalesce(confirmed_at, now()) WHERE id = $1', [id]);

/** Lo que hace después desde los emails: abrirlos, descargar la guía o ir a los niveles. Un clic cuenta también como abierto. Solo de quien se puede medir. */
export const laterVisit = (pool, delivery, { got = false, levels = false } = {}) => pool.query(
  `UPDATE guide_visits g SET opened_at = coalesce(g.opened_at, now()), downloaded_at = coalesce(g.downloaded_at, CASE WHEN $2 THEN now() END), levels_at = coalesce(g.levels_at, CASE WHEN $3 THEN now() END)
   FROM email_deliveries d JOIN subscribers s ON s.id = d.subscriber_id AND s.tracking_ok
   WHERE d.id = $1 AND g.id = s.visit AND (g.opened_at IS NULL OR ($2 AND g.downloaded_at IS NULL) OR ($3 AND g.levels_at IS NULL))`, [delivery, got, levels]);

// ---------- Panel ----------
const LATAM = ['AR', 'BO', 'BR', 'CL', 'CO', 'CR', 'CU', 'DO', 'EC', 'GT', 'HN', 'MX', 'NI', 'PA', 'PE', 'PR', 'PY', 'SV', 'UY', 'VE'];
const NAMES = new Intl.DisplayNames(['es'], { type: 'region' });
export const countryName = (c) => { try { return c ? NAMES.of(c) || c : 'Sin dato'; } catch { return 'Sin dato'; } };
const LANGS = new Intl.DisplayNames(['es'], { type: 'language' });
const langName = (l) => { try { return l ? LANGS.of(l) : 'Sin dato'; } catch { return l; } };
const cityName = (v) => [v.city, v.region !== v.city && v.region].filter(Boolean).join(', ') || (v.country ? `${countryName(v.country)}, sin localidad` : 'Sin dato');
const flag = (c) => /^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map(l => 127397 + l.charCodeAt(0))) + ' ' : '';
const PERIODS = [[1, 'Hoy'], [7, '7 días'], [30, '30 días'], [90, '90 días'], [0, 'Todo']];
const LOCAL = `(v.at AT TIME ZONE 'Europe/Madrid')`;
const COUNTS = ['count(*)::int n', ...Object.entries({ fill: 'filled_at', sent: 'sent_at', confirm: 'confirmed_at', got: 'downloaded_at', levels: 'levels_at' }).map(([k, c]) => `count(v.${c})::int ${k}`)].join(', ');
const COLS = [['n', 'Pulsan'], ['fill', 'Empiezan a escribir'], ['sent', 'Envían sus datos'], ['confirm', 'Confirman'], ['got', 'Descargan'], ['levels', 'Van a «Hazte miembro»']];
const WEEK = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/** Quien dejó sus datos al pedir la guía y lo que ha hecho con sus emails. El vídeo y el lugar salen de su visita, que se une a su alta mientras siga suscrito. */
export const guidePeople = async (pool) => (await pool.query(
  `WITH people AS (
     SELECT s.id, s.email, s.first_name, s.source, s.consent_at at, true confirmed, s.status, s.visit FROM subscribers s WHERE s.source = ANY($1)
     UNION ALL
     SELECT DISTINCT ON (lower(r.email)) NULL, r.email, r.first_name, r.source, r.created_at, false, NULL, r.visit FROM newsletter_requests r
     WHERE r.source = ANY($1) AND r.confirmed_at IS NULL AND NOT EXISTS (SELECT 1 FROM subscribers s WHERE lower(s.email) = lower(r.email))
     ORDER BY 1, 5 DESC)
   SELECT p.*, to_char(p.at AT TIME ZONE 'Europe/Madrid', 'DD/MM/YYYY HH24:MI') d, coalesce(m.sent, 0)::int sent, coalesce(m.opened, 0)::int opened, coalesce(e.clicks, 0)::int clicks, e.got, e.levels, g.country, g.city, g.region, g.video, g.net, y.title
   FROM people p
   LEFT JOIN guide_visits g ON g.id = p.visit
   LEFT JOIN videos y ON y.youtube_id = g.video
   LEFT JOIN LATERAL (SELECT count(*) FILTER (WHERE d.status = 'sent') sent, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM email_events x WHERE x.delivery_id = d.id AND x.type IN ('open', 'click'))) opened FROM email_deliveries d WHERE d.subscriber_id = p.id) m ON true
   LEFT JOIN LATERAL (SELECT count(*) clicks, bool_or(starts_with(x.url, $2)) got, bool_or(x.url = $3) levels FROM email_deliveries d JOIN email_events x ON x.delivery_id = d.id AND x.type = 'click' WHERE d.subscriber_id = p.id) e ON true
   ORDER BY p.at DESC LIMIT 1000`, [[GUIDE_LINK_SOURCE, GUIDE_SOURCE, CAMPAIGN_SOURCE], `${GUIDE_URL}?`, JOIN_URL])).rows;

export function makeGuideVisitsView({ esc, num, rate, top, listBar, row }) {
  const URL_BASE = '/admin/emails/guide';
  // key: por qué se ordena la primera columna cuando su texto no sirve (los días de la semana)
  const table = (title, first, rows, label, note = '', key = null) => `<div class="card scroll"><h2>${title}</h2>${note && `<p class="mut">${note}</p>`}<table><tr><th>${first}</th>${COLS.map(([, l]) => `<th>${l}</th>`).join('')}</tr>
  ${rows.map(r => `<tr><td${key ? ` data-s="${esc(key(r))}"` : ''}>${label(r)}</td>${COLS.map(([k], i) => `<td>${num(r[k])}${i ? ` <span class="mut">${rate(r[k], r.n)}</span>` : ''}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${COLS.length + 1}" class="mut">Todavía no hay datos.</td></tr>`}</table></div>`;

  return async function pageGuide(pool, ctx) {
    const days = PERIODS.some(([d]) => String(d) === String(ctx.query.dias)) ? Number(ctx.query.dias) : 30;
    const where = `($1 = 0 OR ${LOCAL}::date > (now() AT TIME ZONE 'Europe/Madrid')::date - $1::int)`;
    const by = (expr, order = 'n DESC, k') => pool.query(`SELECT ${expr} k, ${COUNTS} FROM guide_visits v WHERE ${where} GROUP BY 1 ORDER BY ${order}`, [days]);
    const [{ rows: [t] }, { rows: zones }, { rows: countries }, { rows: cities }, { rows: videos }, { rows: nets }, { rows: byDay }, { rows: byHour }, { rows: byWeek }, { rows: devices }, { rows: browsers }, { rows: langs }, { rows: origins }, { rows: last }, people] = await Promise.all([
      pool.query(`SELECT ${COUNTS} FROM guide_visits v WHERE ${where}`, [days]),
      by(`CASE WHEN v.country = 'ES' THEN 'España' WHEN v.country IN (${LATAM.map(c => `'${c}'`).join(',')}) THEN 'Latinoamérica' WHEN v.country = '' THEN 'Sin dato' ELSE 'Resto del mundo' END`),
      by('v.country'),
      pool.query(`SELECT v.city k, v.city, v.region, v.country, ${COUNTS} FROM guide_visits v WHERE ${where} GROUP BY 1, 2, 3, 4 ORDER BY n DESC, k LIMIT 300`, [days]),
      pool.query(`SELECT v.video k, max(y.title) title, ${COUNTS} FROM guide_visits v LEFT JOIN videos y ON y.youtube_id = v.video WHERE ${where} GROUP BY 1 ORDER BY n DESC, k LIMIT 300`, [days]),
      pool.query(`SELECT v.net k, ${COUNTS} FROM guide_visits v WHERE ${where} AND v.net <> '' GROUP BY 1 ORDER BY n DESC, k`, [days]),
      by(`to_char(${LOCAL}, 'YYYY-MM-DD')`, 'k DESC'),
      by(`extract(hour FROM ${LOCAL})::int`, 'k'),
      by(`extract(isodow FROM ${LOCAL})::int`, 'k'),
      by(`v.device || CASE WHEN v.os = '' THEN '' ELSE ' · ' || v.os END`),
      by('v.browser'),
      by('v.lang'),
      by('v.origin'),
      pool.query(`SELECT to_char(${LOCAL}, 'DD/MM/YYYY') d, to_char(${LOCAL}, 'HH24:MI') h, v.*, y.title FROM guide_visits v LEFT JOIN videos y ON y.youtube_id = v.video WHERE ${where} ORDER BY v.at DESC LIMIT 500`, [days]),
      guidePeople(pool)
    ]);
    const videoName = (id, title) => id ? `<a href="https://www.youtube.com/watch?v=${esc(id)}" data-view="https://www.youtube-nocookie.com/embed/${esc(id)}?rel=0" target="_blank" rel="noopener">${esc(title || id)}</a>` : 'Sin vídeo indicado';
    const cameFrom = (v) => v.net ? `Mensaje de ${esc(NETWORKS[v.net] || v.net)}` : v.video ? videoName(v.video, v.title) : '';
    const reached = (v) => v.levels_at ? 'Fue a «Hazte miembro»' : v.downloaded_at ? 'Descargó la guía' : v.confirmed_at ? 'Confirmó' : v.sent_at ? 'Envió sus datos' : v.filled_at ? 'Empezó a escribir' : 'Solo la abrió';
    return `${top(URL_BASE, 'Quién pulsa capacero3d.com/guia, desde dónde y hasta dónde llega.')}
  <p>${PERIODS.map(([d, l]) => d === days ? `<b>${l}</b>` : `<a href="${URL_BASE}?dias=${d}">${l}</a>`).join(' · ')}</p>
  <div class="grid">${COLS.map(([k, l], i) => `<div class="card"><div class="mut">${l}</div><div class="big">${num(t[k])}${i ? ` · ${rate(t[k], t.n)}` : ''}</div></div>`).join('')}</div>
  <p class="mut">Cuenta cada vez que alguien abre capacero3d.com/guia. Solo se sabe quién es si deja sus datos. Si la misma persona la abre dos veces, son dos. Los porcentajes son sobre las veces que se pulsa. Las horas son de Madrid.</p>
  <p><a style="color:var(--acc)" href="/admin/emails/guide-export">Descargar todas las visitas (para hoja de cálculo)</a></p>
  <div class="card scroll"><h2>Qué hace cada persona</h2><p class="mut">Quien dejó sus datos para pedir la guía, desde el enlace, la ventana de la web o una campaña, sea cual sea el periodo. El vídeo y el lugar se ven si vino del enlace y sigue suscrito. Pulsa en el email para ver su ficha.</p>
  ${listBar('personas', 'Buscar por email o nombre', [['Origen', 'Todos los orígenes', { enlace: 'Desde el enlace', ventana: 'Desde la ventana', campana: 'Desde una campaña' }], ['Qué hizo', 'Todos', { pendiente: 'No ha confirmado', guia: 'Descargó la guía', noguia: 'Confirmó y no la descargó', niveles: 'Fue a «Hazte miembro»', baja: 'Se dio de baja' }]])}
  <table id="personas"><tr><th>Persona</th><th>Se apuntó</th><th>Desde</th><th>Vídeo o mensaje</th><th>Lugar</th><th>Confirmó</th><th>Emails abiertos</th><th>Clics</th><th>Descargó la guía</th><th>Fue a «Hazte miembro»</th></tr>
  ${people.map(p => { const link = p.source === GUIDE_LINK_SOURCE, ad = p.source === CAMPAIGN_SOURCE, out = p.status === 'unsubscribed'; return `<tr${row(link ? 'enlace' : ad ? 'campana' : 'ventana', !p.confirmed && 'pendiente', p.got && 'guia', p.confirmed && !p.got && 'noguia', p.levels && 'niveles', out && 'baja')}><td>${p.id ? `<a href="/admin/emails/stats?persona=${p.id}">${esc(p.email)}</a>` : esc(p.email)}${p.first_name ? `<br><span class="mut">${esc(p.first_name)}</span>` : ''}</td><td>${p.d}</td><td>${link ? 'Enlace' : ad ? 'Campaña' : 'Ventana'}</td><td>${cameFrom(p) || '—'}</td><td>${p.country || p.city ? `${flag(p.country)}${esc([p.city, countryName(p.country)].filter(Boolean).join(', '))}` : '—'}</td><td>${p.confirmed ? out ? 'Sí, y se dio de baja' : 'Sí' : 'No'}</td><td>${p.confirmed ? `${num(p.opened)} de ${num(p.sent)}` : '—'}</td><td>${p.confirmed ? num(p.clicks) : '—'}</td><td>${p.got ? 'Sí' : 'No'}</td><td>${p.levels ? 'Sí' : 'No'}</td></tr>`; }).join('') || '<tr><td colspan="10" class="mut">Todavía no hay nadie.</td></tr>'}</table></div>
  ${table('España, Latinoamérica y el resto', 'Zona', zones, r => esc(r.k))}
  ${table('Por país', 'País', countries, r => `${flag(r.k)}${esc(countryName(r.k))}`)}
  ${table('Por localidad', 'Localidad', cities, r => `${flag(r.country)}${esc(cityName(r))}`, 'Es aproximada: la calcula Cloudflare por la conexión, y con datos móviles puede ser otra ciudad.')}
  ${table('Por vídeo', 'Vídeo', videos, r => videoName(r.k, r.title), 'El vídeo se sabe por el código del enlace: capacero3d.com/guia?v=CÓDIGO.')}
  ${table('Por mensaje privado', 'Red', nets, r => esc(NETWORKS[r.k] || r.k), 'Los enlaces que mandas desde Mensajes privados.')}
  ${table('Por día', 'Día', byDay, r => esc(r.k.split('-').reverse().join('/')))}
  ${table('Por hora', 'Hora', byHour, r => `${String(r.k).padStart(2, '0')}:00`)}
  ${table('Por día de la semana', 'Día', byWeek, r => WEEK[r.k - 1], '', r => r.k)}
  ${table('Por dispositivo', 'Dispositivo', devices, r => esc(r.k))}
  ${table('Por navegador o app', 'Navegador', browsers, r => esc(r.k || 'Sin dato'))}
  ${table('Por idioma', 'Idioma del dispositivo', langs, r => esc(langName(r.k)))}
  ${table('De dónde vienen', 'Origen', origins, r => esc(r.k || 'No lo dice'), 'Las apps, incluida la de YouTube, muchas veces no lo dicen.')}
  <div class="card scroll"><h2>Una a una</h2>${listBar('visitas', 'Buscar vídeo, país, localidad o día', [['Paso', 'Todas', { abrio: 'Solo la abrieron', datos: 'Dejaron sus datos', descarga: 'Descargaron la guía', niveles: 'Fueron a «Hazte miembro»' }]])}
  <table id="visitas"><tr><th>Día</th><th>Hora</th><th>País</th><th>Localidad</th><th>Vídeo o mensaje</th><th>Dispositivo</th><th>Hasta dónde llegó</th></tr>
  ${last.map(v => `<tr${row(!v.filled_at && 'abrio', v.sent_at && 'datos', v.downloaded_at && 'descarga', v.levels_at && 'niveles')}><td>${v.d}</td><td>${v.h}</td><td>${flag(v.country)}${esc(countryName(v.country))}</td><td>${esc([v.city, v.region !== v.city && v.region].filter(Boolean).join(', ') || '—')}</td><td>${cameFrom(v) || 'Sin vídeo indicado'}</td><td>${esc([v.device, v.os, v.browser].filter(Boolean).join(' · '))}</td><td>${reached(v)}</td></tr>`).join('') || '<tr><td colspan="7" class="mut">Todavía no hay datos.</td></tr>'}</table>
  ${last.length === 500 ? '<p class="mut">Se muestran las 500 últimas. Las tablas de arriba las cuentan todas.</p>' : ''}</div>`;
  };
}

/** Todas las visitas, una por fila y sin límite, con la hora de Madrid de cada paso. */
export async function guideCsv(pool) {
  const when = (c) => `to_char(v.${c} AT TIME ZONE 'Europe/Madrid', 'YYYY-MM-DD HH24:MI:SS')`;
  const { rows } = await pool.query(
    `SELECT ${when('at')} pulsa, v.country, v.region, v.city, v.lang, v.device, v.os, v.browser, v.origin, v.video, v.net, y.title,
       ${when('filled_at')} escribe, ${when('sent_at')} envia, ${when('confirmed_at')} confirma, ${when('opened_at')} abre, ${when('downloaded_at')} descarga, ${when('levels_at')} niveles
     FROM guide_visits v LEFT JOIN videos y ON y.youtube_id = v.video ORDER BY v.at`);
  const cell = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`; return `"${t.replace(/"/g, '""')}"`; };
  const cols = { 'Pulsa el enlace': 'pulsa', 'País': r => r.country && countryName(r.country), 'Región': 'region', Localidad: 'city', Idioma: 'lang', Dispositivo: 'device', Sistema: 'os', Navegador: 'browser', Origen: 'origin', 'Código del vídeo': 'video', 'Vídeo': 'title', 'Mensaje privado': r => r.net && (NETWORKS[r.net] || r.net),
    'Empieza a escribir': 'escribe', 'Envía sus datos': 'envia', Confirma: 'confirma', 'Abre un email': 'abre', 'Descarga la guía': 'descarga', 'Va a Hazte miembro': 'niveles' };
  return { n: rows.length, csv: '\ufeff' + [Object.keys(cols).map(cell).join(';'), ...rows.map(r => Object.values(cols).map(c => cell(typeof c === 'function' ? c(r) : r[c])).join(';'))].join('\n') };
}
