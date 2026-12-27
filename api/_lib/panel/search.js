// api/_lib/panel/search.js - /admin/buscar: el buscador general del panel. Encuentra pantallas por su nombre y, en la base de datos,
// suscriptores, vídeos, miembros, emails, campañas, colaboraciones, modelos y mensajes privados. Solo lee, y solo dentro del panel.
import { VIEW, head, icon } from './layout.js';

const MAX = 8, MIN = 2;
/** Pantallas y bloques del panel: [nombre, dirección, icono, otras palabras por las que se puede buscar]. */
export const SCREENS = [
  ['Inicio', '/admin', '', 'principal pendiente que hacer atajos'],
  ['Estadísticas', '/admin/stats', 'stats', 'cifras numeros visitas datos'],
  ['Camino a miembro', '/admin/camino', 'camino', 'embudo pulsaciones hacerme miembro conversion videos'],
  ['Campañas', '/admin/campaigns', 'campaigns', 'avisos ventana popup compositor'],
  ['Mensajes privados', '/admin/messages', 'messages', 'instagram tiktok facebook youtube copiar unirme enlace'],
  ['Newsletter', '/admin/emails', 'emails', 'emails correos envios enviados borradores'],
  ['Escribir un email', '/admin/emails/editor', 'emails', 'nuevo redactar editor correo'],
  ['Plantillas de email', '/admin/emails/templates', 'emails', 'plantilla aprobar cola'],
  ['Calendario de emails', '/admin/emails/calendar', 'calendar', 'dias hora tope pausas programados'],
  ['Estadísticas de los emails', '/admin/emails/stats', 'emails', 'aperturas abiertos clics bajas'],
  ['Enlace de la guía', '/admin/emails/guide', 'subscribers', 'guia pdf descargas regalo'],
  ['Qué hacen en la web', '/admin/emails/web', 'subscribers', 'recorrido paginas pulsaciones'],
  ['Suscriptores', '/admin/subscribers', 'subscribers', 'lista correos altas bajas apuntados'],
  ['Interesados en ser miembro', '/admin/subscribers?st=int', 'subscribers', 'pulsaron hazte miembro'],
  ['Miembros', '/admin/members', 'members', 'canal youtube altas bajas ingresos'],
  ['Niveles, precios y plazas', '/admin/members#niveles', 'members', 'nivel precio oferta cupo pagan'],
  ['Subir lista de miembros', '/admin/members#lista', 'members', 'studio archivo csv actualizar'],
  ['Vídeos', '/admin/videos', 'videos', 'video categoria ocultar retenidos'],
  ['Modelos', '/admin/models', 'models', 'makerworld disenos 3d'],
  ['Notificaciones push', '/admin/notifications', 'notifications', 'avisos dispositivos enviar'],
  ['Colaboraciones', '/admin/collaborations', 'collaborations', 'mensajes marcas contacto bandeja'],
  ['Ajustes', '/admin/settings', 'settings', 'configuracion retraso contrasena seguridad'],
  ['Copias de seguridad', '/admin/settings/backups', 'audit', 'copia backup drive base de datos'],
  ['Herramientas', '/admin/tools', 'tools', 'teleprompter editor acceso quien puede'],
  ['Historial de cambios', '/admin/audit', 'audit', 'auditoria registro quien hizo']
];

export const plain = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Lo que se busca: una línea, sin espacios de sobra, 80 caracteres como mucho. */
export const cleanQuery = (v) => String(Array.isArray(v) ? v[0] : v ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
/** Pantallas cuyo nombre o palabras contienen todas las palabras escritas (sin acentos ni mayúsculas). Las que coinciden en el nombre, antes. */
export function findScreens(q) {
  const words = plain(q).split(' ').filter(Boolean);
  if (!words.length) return [];
  const hit = (text) => words.every((w) => text.includes(w));
  const byName = SCREENS.filter(([name]) => hit(plain(name)));
  return [...byName, ...SCREENS.filter((s) => !byName.includes(s) && hit(plain(`${s[0]} ${s[3]}`)))];
}
/** Para ILIKE: el texto tal cual, sin que % o _ hagan de comodín. */
export const likeOf = (q) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;

/** Lo que hay en la base de datos con ese texto. Cada grupo: { title, icon, more, items: [{ label, note, href, view }] }. Una tabla que falte no rompe la búsqueda. */
export async function findData(pool, q) {
  if (q.length < MIN) return [];
  const like = likeOf(q), enc = encodeURIComponent(q);
  const run = (sql) => pool.query(sql, [like]).then((r) => r.rows, () => []);
  const STATE = { unsubscribed: 'de baja', bounced: 'no le llegan', invalid: 'dirección mal escrita' };
  const [subs, videos, members, sent, templates, camps, collabs, models, dms] = await Promise.all([
    run(`SELECT id, email, first_name, status FROM subscribers WHERE email ILIKE $1 OR first_name ILIKE $1 ORDER BY created_at DESC LIMIT ${MAX + 1}`),
    run(`SELECT slug, title, hidden FROM videos WHERE title ILIKE $1 OR youtube_id ILIKE $1 ORDER BY published_at DESC NULLS LAST LIMIT ${MAX + 1}`),
    run(`SELECT display_name, highest_level_name, status FROM yt_members WHERE display_name ILIKE $1 ORDER BY (status = 'active') DESC, display_name LIMIT ${MAX + 1}`),
    run(`SELECT id, subject, started_at FROM email_campaigns WHERE subject ILIKE $1 AND started_at IS NOT NULL ORDER BY started_at DESC LIMIT ${MAX + 1}`),
    run(`SELECT id, subject FROM email_templates WHERE subject ILIKE $1 ORDER BY id LIMIT ${MAX + 1}`),
    run(`SELECT id, name, active FROM web_campaigns WHERE name ILIKE $1 AND deleted_at IS NULL ORDER BY id DESC LIMIT ${MAX + 1}`),
    run(`SELECT name, email, status, kind FROM collaborations WHERE name ILIKE $1 OR email ILIKE $1 ORDER BY created_at DESC LIMIT ${MAX + 1}`),
    run(`SELECT id, name FROM models WHERE name ILIKE $1 ORDER BY sort_order, id LIMIT ${MAX + 1}`),
    run(`SELECT title FROM dm_messages WHERE title ILIKE $1 AND deleted_at IS NULL ORDER BY position LIMIT ${MAX + 1}`)
  ]);
  const group = (title, ic, rows, more, item) => rows.length ? { title, icon: ic, more: rows.length > MAX ? more : '', items: rows.slice(0, MAX).map(item) } : null;
  return [
    group('Suscriptores', 'subscribers', subs, `/admin/subscribers?q=${enc}&dias=0`, (s) => ({ label: s.email, note: [s.first_name, STATE[s.status]].filter(Boolean).join(' · '), href: `/admin/emails/stats?persona=${s.id}` })),
    group('Vídeos', 'videos', videos, `/admin/videos?q=${enc}`, (v) => ({ label: v.title, note: v.hidden ? 'oculto' : '', href: `/admin/videos?q=${encodeURIComponent(v.title)}` })),
    group('Miembros', 'members', members, `/admin/members?q=${enc}`, (m) => ({ label: m.display_name, note: [m.highest_level_name, m.status === 'gone' ? 'baja' : ''].filter(Boolean).join(' · '), href: `/admin/members?q=${encodeURIComponent(m.display_name)}#miembros` })),
    group('Emails enviados', 'emails', sent, '/admin/emails#enviados', (c) => ({ label: c.subject, note: 'Cómo fue', href: `/admin/emails/stats?id=${c.id}` })),
    group('Plantillas de email', 'emails', templates, `/admin/emails/templates?q=${enc}`, (t) => ({ label: t.subject, note: '', href: `/admin/emails/templates?q=${encodeURIComponent(t.subject)}` })),
    group('Campañas', 'campaigns', camps, '/admin/campaigns', (c) => ({ label: c.name, note: c.active ? 'activa' : 'apagada', href: `/admin/campaigns/editor?id=${c.id}` })),
    group('Colaboraciones', 'collaborations', collabs, '/admin/collaborations', (c) => ({ label: c.name, note: [c.email, c.kind].filter(Boolean).join(' · '), href: `/admin/collaborations?s=${c.status}` })),
    group('Modelos', 'models', models, '/admin/models', (m) => ({ label: m.name, note: '', href: `/admin/models?edit=${m.id}` })),
    group('Mensajes privados', 'messages', dms, '/admin/messages', (m) => ({ label: m.title, note: '', href: '/admin/messages' }))
  ].filter(Boolean);
}

/** El formulario del menú y de la propia pantalla. */
export const searchForm = (esc, q = '', big = false) => `<form class="find${big ? ' big' : ''}" method="get" action="/admin/buscar" role="search"><input type="search" name="q" value="${esc(q)}" maxlength="80" placeholder="Buscar en el panel" aria-label="Buscar en el panel"${big ? ' autofocus' : ''} autocomplete="off">${big ? '<button class="sec">Buscar</button>' : ''}</form>`;

/** h = { esc, num } (utilidades del panel, para no importar admin.js de forma circular). */
export function makeSearchAdmin({ esc, num }) {
  const tile = (ic, { label, note, href, view }) => `<a href="${esc(href)}"${view ? ` ${VIEW}` : ''}>${icon(ic)}<span>${esc(label)}${note ? `<small>${esc(note)}</small>` : ''}</span></a>`;
  async function page(pool, ctx) {
    const q = cleanQuery(ctx.query.q);
    const screens = findScreens(q), groups = q ? await findData(pool, q) : [];
    const total = screens.length + groups.reduce((a, g) => a + g.items.length, 0);
    const sub = !q ? 'Escribe un nombre, un correo, el título de un vídeo o el nombre de una pantalla.' : total ? `${num(total)} ${total === 1 ? 'resultado' : 'resultados'} para «${esc(q)}».` : '';
    return `${head('Buscar', { sub })}${searchForm(esc, q, true)}
  ${q && !total ? `<div class="card"><p style="margin:0">No hay nada con «${esc(q)}». ${q.length < MIN ? 'Escribe al menos dos letras.' : 'Prueba con menos letras o con otra palabra: se busca en pantallas, suscriptores, vídeos, miembros, emails, campañas, colaboraciones, modelos y mensajes privados.'}</p></div>` : ''}
  ${screens.length ? `<div class="card" data-loose><h2>Pantallas</h2><div class="quick">${screens.map(([name, href, ic]) => tile(ic, { label: name, href })).join('')}</div></div>` : ''}
  ${groups.map((g) => `<div class="card" data-loose><h2>${g.title}</h2><div class="quick">${g.items.map((it) => tile(g.icon, it)).join('')}</div>
    ${g.more ? `<p class="mut" style="margin:12px 0 0">Hay más. <a href="${esc(g.more)}">Verlos todos en ${g.title}</a></p>` : ''}</div>`).join('')}`;
  }
  return { views: { buscar: page } };
}
