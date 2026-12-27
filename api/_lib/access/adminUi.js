// api/_lib/access/adminUi.js - Páginas y acciones del panel /admin para miembros, invitados y herramientas.
import { checkEmail } from '../../../src/utils/emailCheck.js';
import { syncMembers, importMembersCsv } from './members.js';
import { revokeLostAccess } from './core.js';
import { googleConfigured } from './google.js';
import { btn, head, kpis } from '../panel/layout.js';
import { YT_CUT, businessData, eur, listState, priceField, saveLevels } from './business.js';

const SLUG_RE = /^[a-z0-9-]{2,40}$/;
const MODES = { admin: 'Solo yo (administrador)', members: 'Miembros e invitados, según nivel', public: 'Pública (cualquiera)' };

/** h = { esc, fmtDate, num, flashBox, audit } (utilidades del panel, para no importar admin.js de forma circular). */
export function makeAccessAdmin(h) {
  const { esc, fmtDate, num, flashBox, audit } = h;
  const csrfInput = (ctx) => `<input type="hidden" name="csrf" value="${esc(ctx.session.csrf)}">`;

  async function pageMembers(pool, ctx) {
    const q = String(ctx.query.q || '').trim().slice(0, 80);
    const [oauth, counts, members, guests, users, tools, biz] = await Promise.all([
      pool.query('SELECT account_email, connected_at, last_sync_at, last_ok_at, last_error, last_counts, last_import_at, members_api, refresh_token_enc IS NOT NULL AS connected FROM access_oauth WHERE id = 1'),
      pool.query(`SELECT (SELECT count(*) FROM yt_members WHERE status = 'active')::int active, (SELECT count(*) FROM yt_members WHERE status = 'gone')::int gone,
                         (SELECT count(*) FROM site_users WHERE NOT is_owner)::int accounts,
                         (SELECT count(DISTINCT user_id) FROM site_sessions WHERE revoked_at IS NULL AND expires_at > now())::int sessions`),
      pool.query(`SELECT m.*, u.email AS web_email, u.last_login_at FROM yt_members m LEFT JOIN site_users u ON u.channel_id = m.channel_id
                   WHERE ($1 = '' OR m.display_name ILIKE '%' || $1 || '%' OR u.email ILIKE '%' || $1 || '%')
                   ORDER BY (m.status = 'active') DESC, m.member_since NULLS LAST, m.display_name LIMIT 500`, [q]),
      pool.query('SELECT * FROM access_guests WHERE revoked_at IS NULL ORDER BY created_at DESC'),
      pool.query(`SELECT u.id, u.email, u.name, u.channel_id, u.last_login_at, u.is_owner,
                         (SELECT count(*) FROM site_sessions s WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > now())::int sessions
                    FROM site_users u ORDER BY u.last_login_at DESC NULLS LAST LIMIT 100`),
      pool.query('SELECT slug, name, access, enabled FROM access_tools ORDER BY sort_order, slug'),
      businessData(pool)
    ]);
    const o = oauth.rows[0] || {};
    const mv = biz.moves, was = (n) => `el mes pasado: ${num(n)}`;
    const stale = biz.list?.stale ? `<div class="flash err">${biz.list.never ? 'Aún no has subido la lista de miembros' : `La lista de miembros es de hace ${num(biz.list.days)} días`}: las altas, las bajas y lo que pagan pueden no estar al día. <a href="#lista">Subirla ahora</a></div>` : '';
    const levels = `<div class="card scroll" id="niveles"><h2>Niveles</h2>
    ${biz.levels.length ? `<form method="post" action="/admin/members/prices">${csrfInput(ctx)}
    <table class="rows" data-nosort><tr><th>Nivel</th><th class="num">Miembros</th><th>Precio al mes</th><th>Plazas</th><th class="num">Pagan al mes</th></tr>
    ${biz.levels.map((l) => `<tr><td><b>${esc(l.name)}</b></td><td class="num" data-l="Miembros">${num(l.members)}</td>
      <td data-l="Precio al mes"><input type="hidden" name="level" value="${esc(l.level_id)}"><input name="price" inputmode="decimal" maxlength="8" value="${priceField(l.price_cents)}" placeholder="sin precio" aria-label="Precio al mes de ${esc(l.name)}" style="width:110px"> €</td>
      <td data-l="Plazas"><input name="seats" inputmode="numeric" maxlength="6" value="${l.seats ?? ''}" placeholder="sin límite" aria-label="Plazas de ${esc(l.name)}" style="width:110px">${l.seats ? ` <span class="${l.used >= l.seats ? 'bad' : 'mut'}" style="white-space:nowrap">${num(l.used)} de ${num(l.seats)}</span>` : ''}</td>
      <td class="num" data-l="Pagan al mes">${l.price_cents == null ? '<span class="mut">—</span>' : eur(l.price_cents * l.members)}</td></tr>`).join('')}
    ${biz.other ? `<tr><td class="mut">Con un nivel que no reconozco</td><td class="num" data-l="Miembros">${num(biz.other)}</td><td></td><td></td><td class="num mut">—</td></tr>` : ''}
    <tr><td><b>Total</b></td><td class="num" data-l="Miembros"><b>${num(mv.active)}</b></td><td></td><td></td><td class="num" data-l="Pagan al mes"><b>${eur(biz.gross)}</b></td></tr></table>
    <p style="margin:14px 0 0"><button>Guardar precios y plazas</button></p></form>
    <p class="mut" style="margin:12px 0 0">YouTube no dice el precio de cada nivel: escríbelo tú y cámbialo si lo cambias allí. Lo que pagan es una estimación: YouTube se queda alrededor del ${Math.round(YT_CUT * 100)} %, así que te llegan unos <b>${eur(biz.net)}</b> al mes, antes de impuestos. En iPhone el precio es más alto y no se tiene en cuenta. <b>Plazas</b> es para un nivel con cupo, como una oferta para los 100 primeros: cuentan todos los que han entrado en ese nivel, sigan o no.${biz.unpriced ? ` Hay ${num(biz.unpriced)} ${biz.unpriced === 1 ? 'miembro sin precio' : 'miembros sin precio'}: el total se queda corto.` : ''}</p>`
    : '<p class="mut" style="margin:0">Los niveles aparecen al conectar el canal y pulsar «Sincronizar ahora».</p>'}</div>`;
    const c = counts.rows[0];
    const openTools = tools.rows.filter(t => t.access === 'members' && t.enabled);
    const nameOf = Object.fromEntries(tools.rows.map(t => [t.slug, t.name]));
    const configured = googleConfigured();
    const csv35 = o.last_import_at && (Date.now() - new Date(o.last_import_at)) > 35 * 864e5;
    const connection = `${o.connected ? `<details class="card" id="conexion"><summary>Conexión con el canal de YouTube <small>${o.last_error ? '<span class="bad">la última sincronización falló</span>' : 'conectado'}</small></summary>` : '<div class="card" id="conexion"><h2>Conexión con el canal de YouTube</h2>'}
    ${o.connected
      ? `<p>Conectado con <b>${esc(o.account_email || 'cuenta de Google')}</b> desde ${fmtDate(o.connected_at)}.</p>
         <p class="mut">Última sincronización: ${fmtDate(o.last_sync_at)} · ${o.last_error ? `<span class="bad">${esc(o.last_error)}</span>` : '<span class="ok">correcta</span>'}${o.members_api === 'forbidden' ? ' (niveles de membresía)' : o.last_counts && o.last_counts.source !== 'csv' ? ` · ${num(o.last_counts.members)} miembros, ${num(o.last_counts.gone)} bajas, ${num(o.last_counts.revoked?.sessions)} sesiones retiradas` : ''}</p>
         ${o.members_api === 'forbidden' ? '<p class="mut">YouTube no permite a este canal leer la lista de miembros de forma automática (Google solo da ese acceso a mano). Los niveles sí se sincronizan solos; la lista de miembros se actualiza subiendo el archivo de Studio aquí abajo.</p>' : ''}`
      : '<p class="mut">Aún no está conectado: sin esto no se puede saber quién es miembro.</p>'}
    <div class="acts left" style="margin-top:12px"><a href="/api/auth/connect"${o.connected ? '' : ' class="main"'}>${o.connected ? 'Volver a conectar el canal' : 'Conectar canal de YouTube'}</a>
    ${o.connected ? `<form method="post" action="/admin/members/sync">${csrfInput(ctx)}<button>Sincronizar ahora</button></form>` : ''}</div>
    <p class="mut" style="margin:12px 0 0">La sincronización se hace sola cada día y retira el acceso a quien ya no sea miembro.</p>${o.connected ? '</details>' : '</div>'}`;
    return `${head('Miembros', { sub: 'Quién es miembro del canal, de qué nivel y cuánto pagan. El acceso a las herramientas de la web va plegado al final.', actions: `${btn('Subir lista de miembros', { open: 'lista', ic: 'plus' })}${btn('Invitar a alguien', { open: 'invitar', sec: true })}` })}${flashBox(ctx.query)}
  ${configured ? '' : '<div class="flash err">Falta conectar el inicio de sesión con Google: mientras tanto nadie puede entrar con su cuenta y las herramientas siguen abiertas. En Cloudflare se llama <code>GOOGLE_CLIENT_ID</code> y <code>GOOGLE_CLIENT_SECRET</code>.</div>'}
  ${stale}
  ${kpis([
    ['Miembros activos', num(mv.active), `${num(c.gone)} ${c.gone === 1 ? 'baja' : 'bajas'} desde el principio`, '#miembros'],
    ['Altas este mes', num(mv.joined), was(mv.joined_prev), '/admin/camino'],
    ['Bajas este mes', num(mv.gone), was(mv.gone_prev)],
    ['Pagan al mes', eur(biz.gross), `te llegan unos ${eur(biz.net)}`, '#niveles']
  ])}
  ${levels}
  ${o.connected ? '' : connection}
  <div class="card scroll" id="miembros"><h2>Miembros del canal</h2><form method="get" action="/admin/members" class="filters" style="margin-top:0"><input type="search" name="q" placeholder="Buscar por nombre o email" aria-label="Buscar" value="${esc(q)}"><button class="sec">Buscar</button>${q ? '<a href="/admin/members">Quitar filtro</a>' : ''}</form>
    <table class="rows"><tr><th>Miembro</th><th>Nivel</th><th>Desde</th><th>Estado</th><th>Cuenta en la web</th></tr>
    ${members.rows.map(m => `<tr><td><b>${esc(m.display_name || m.channel_id)}</b></td><td data-l="Nivel">${esc(m.highest_level_name || '—')}</td><td data-l="Desde">${m.member_since ? fmtDate(m.member_since).split(',')[0] : '—'}</td>
      <td>${m.status === 'active' ? '<span class="tag ok">Activo</span>' : `<span class="tag bad">Baja</span><div class="mut">${fmtDate(m.gone_at)}</div>`}</td>
      <td class="mut">${m.web_email ? `${esc(m.web_email)}<div>último acceso ${fmtDate(m.last_login_at)}</div>` : 'aún no ha entrado'}</td></tr>`).join('') || `<tr><td colspan="5" class="mut">${o.connected ? 'Sin resultados.' : 'Conecta el canal para ver los miembros.'}</td></tr>`}</table></div>
  <details class="card" id="lista"><summary>Subir lista de miembros <small>${o.last_import_at ? `última: ${fmtDate(o.last_import_at)}${csv35 ? ', hace más de un mes' : ''}` : 'aún no has subido ninguna'}</small></summary>
    <p class="mut">En YouTube Studio: <b>Ingresos → Miembros del canal → Ver los miembros de tu canal</b> y pulsa el icono de descarga (↓). Sube aquí ese archivo, tal cual se descarga. La lista sustituye a la anterior: quien ya no aparezca pierde el acceso. Hazlo cada semana o cada mes, o cuando haya altas.</p>
    ${csv35 ? '<p class="bad">La última subida es de hace más de un mes: conviene subirla de nuevo.</p>' : ''}
    <form class="form" method="post" action="/admin/members/import">${csrfInput(ctx)}
      <label>Archivo descargado de Studio</label><input type="file" accept=".csv,text/csv,text/plain" data-csv-file>
      <label>…o pega aquí su contenido</label><textarea name="csv" rows="3" required data-csv-text placeholder="Se rellena solo al elegir el archivo"></textarea>
      <p style="margin-top:12px"><button>Subir lista</button></p></form></details>
  <details class="card pop" id="invitar"><summary>Invitar a alguien (acceso manual)</summary><p class="mut">Entra con su cuenta de Google aunque no sea miembro. Solo las herramientas que marques.</p>
    <form class="form" method="post" action="/admin/guests/add">${csrfInput(ctx)}
      <div class="row"><div><label>Email de Google</label><input name="email" type="email" required maxlength="200"></div><div><label>Nota (opcional)</label><input name="note" maxlength="120"></div>
      <div><label>Caduca el (opcional)</label><input name="expires" type="date"></div></div>
      <div class="chk" style="margin-bottom:0"><input type="checkbox" name="all_tools" id="gall"><label for="gall" style="margin:0;color:inherit">Todas las herramientas en modo «Miembros e invitados»</label></div>
      <div class="row" style="margin:6px 0 12px">${openTools.map(t => `<label style="display:flex;align-items:center;margin:4px 0;color:var(--text)"><input type="checkbox" name="tool" value="${esc(t.slug)}">${esc(t.name)}</label>`).join('')}</div>
      <button>Dar acceso</button></form></details>
  <h2 style="margin:26px 0 12px;font-size:15px;color:var(--mut)">Acceso a las herramientas de la web</h2>
  <details class="card scroll" id="invitados"><summary>Invitados <small>${guests.rows.length ? num(guests.rows.length) : 'ninguno'}</small></summary>${guests.rows.length ? `<table class="rows"><tr><th>Invitado</th><th>Herramientas</th><th>Caduca</th><th></th></tr>${guests.rows.map(g => `<tr><td><b>${esc(g.email)}</b><div class="mut">${esc(g.note || '')}</div></td>
      <td data-l="Herramientas">${g.all_tools ? 'Todas' : esc((g.tool_slugs || []).map(s => nameOf[s] || s).join(', ') || '—')}</td><td data-l="Caduca">${g.expires_at ? fmtDate(g.expires_at) : 'nunca'}${g.expires_at && new Date(g.expires_at) < new Date() ? ' <span class="bad">(caducado)</span>' : ''}</td>
      <td><div class="acts"><form method="post" action="/admin/guests/revoke">${csrfInput(ctx)}<input type="hidden" name="id" value="${g.id}"><button class="del">Quitar acceso</button></form></div></td></tr>`).join('')}</table>` : '<p class="mut" style="margin:0">No has invitado a nadie. Un invitado entra con su cuenta de Google aunque no sea miembro.</p>'}</details>
  <details class="card scroll" id="cuentas"><summary>Cuentas que han entrado en la web <small>${num(c.accounts)} sin contarte a ti · ${num(c.sessions)} con sesión abierta</small></summary>
    <table class="rows"><tr><th>Cuenta</th><th>Último acceso</th><th>Sesiones</th><th></th></tr>
    ${users.rows.map(u => `<tr><td>${esc(u.email)}${u.is_owner ? ' <span class="mut">(tú)</span>' : ''}<div class="mut">${esc(u.name || '')}</div></td><td data-l="Último acceso">${fmtDate(u.last_login_at)}</td><td data-l="Sesiones">${u.sessions}</td>
      <td>${u.sessions && !u.is_owner ? `<div class="acts"><form method="post" action="/admin/users/revoke">${csrfInput(ctx)}<input type="hidden" name="id" value="${u.id}"><button>Cerrar sesiones</button></form></div>` : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="mut">Nadie ha entrado todavía.</td></tr>'}</table></details>
  ${o.connected ? connection : ''}`;
  }

  async function pageTools(pool, ctx) {
    const [tools, levels, lt, edit] = await Promise.all([
      pool.query('SELECT * FROM access_tools ORDER BY sort_order, slug'),
      pool.query('SELECT * FROM access_levels WHERE active ORDER BY sort_order, name'),
      pool.query('SELECT level_id, tool_slug FROM access_level_tools'),
      ctx.query.edit ? pool.query('SELECT * FROM access_tools WHERE slug = $1', [String(ctx.query.edit)]) : { rows: [] }
    ]);
    const open = tools.rows.filter(t => t.access === 'members');
    const on = new Set(lt.rows.map(r => `${r.level_id}|${r.tool_slug}`));
    const t = edit.rows[0] || { slug: '', name: '', description: '', path: '/', enabled: true, access: 'admin', sort_order: (tools.rows.length ? Math.max(...tools.rows.map(x => x.sort_order)) + 10 : 10) };
    const modes = (sel) => Object.entries(MODES).map(([k, l]) => `<option value="${k}"${sel === k ? ' selected' : ''}>${l}</option>`).join('');
    return `${head('Herramientas', { sub: 'Quién puede usar cada herramienta de la web: solo tú, los miembros según su nivel o cualquiera.', back: ['/admin/settings', 'Ajustes'], actions: btn('Añadir herramienta', { open: 'nueva', ic: 'plus' }) })}${flashBox(ctx.query)}
  <details class="card pop" id="nueva"${edit.rows[0] ? ' open' : ''}><summary>${edit.rows[0] ? `Editar «${esc(t.name)}»` : 'Añadir una herramienta'}</summary>
    <form class="form" method="post" action="/admin/tools/save">${csrfInput(ctx)}<input type="hidden" name="editing" value="${edit.rows[0] ? '1' : ''}">
      <div class="row"><div><label>Identificador (a-z, 0-9, guiones)</label><input name="slug" required pattern="[a-z0-9\\-]{2,40}" value="${esc(t.slug)}" ${edit.rows[0] ? 'readonly' : ''}></div><div><label>Nombre</label><input name="name" required maxlength="80" value="${esc(t.name)}"></div>
      <div><label>Ruta en la web</label><input name="path" required maxlength="120" value="${esc(t.path)}"></div><div><label>Orden</label><input name="sort_order" type="number" value="${esc(t.sort_order)}"></div></div>
      <label>Descripción</label><input name="description" maxlength="200" value="${esc(t.description)}">
      <div class="chk"><input type="checkbox" name="enabled" id="te" ${t.enabled ? 'checked' : ''}><label for="te" style="margin:0;color:inherit">Activa</label></div>
      <label>Quién puede usarla</label><select name="access">${modes(t.access)}</select>
      <p><button>Guardar</button> ${edit.rows[0] ? '<a href="/admin/tools" style="color:var(--mut);margin-left:10px">cancelar</a>' : ''}</p></form>
    <p class="mut">Aquí solo se decide quién puede usar cada herramienta. Para proteger una <b>nueva</b> hay que prepararla antes en el código de la web: pídeselo a Claude y dile este mismo identificador.</p></details>
  <div class="card scroll"><h2>Quién puede usar cada una</h2><table class="rows"><tr><th>Herramienta</th><th>Ruta</th><th>Quién puede usarla</th><th></th></tr>
    ${tools.rows.map(x => `<tr><td><b>${esc(x.name)}</b> ${x.enabled ? '' : '<span class="tag bad">Desactivada</span>'}<div class="mut">${esc(x.description)}</div></td><td data-l="Ruta"><code style="white-space:nowrap">${esc(x.path)}</code></td>
      <td><form method="post" action="/admin/tools/mode" class="acts left" style="flex-wrap:nowrap">${csrfInput(ctx)}<input type="hidden" name="slug" value="${esc(x.slug)}"><select name="access" aria-label="Quién puede usar ${esc(x.name)}" style="height:34px;padding:0 8px;font-size:13px;min-width:150px">${modes(x.access)}</select><button>Cambiar</button></form></td>
      <td><div class="acts"><a href="/admin/tools?edit=${esc(x.slug)}#nueva">Editar</a>
        <form method="post" action="/admin/tools/delete">${csrfInput(ctx)}<input type="hidden" name="slug" value="${esc(x.slug)}"><button class="del">Quitar</button></form></div></td></tr>`).join('')}</table></div>
  <div class="card scroll"><h2>Qué herramienta incluye cada nivel</h2><p class="mut">Marca lo que puede usar cada nivel de membresía. «Cualquier miembro» se suma a lo del nivel. Los niveles aparecen al sincronizar con YouTube. Solo aparecen las herramientas puestas en modo «Miembros e invitados» (se elige en la lista de arriba).</p>${open.length ? '' : '<p class="mut" style="margin-bottom:0"><b>Ninguna herramienta está en modo «Miembros e invitados».</b> Cámbialo en la lista de arriba para poder asignarlas por nivel.</p>'}
    ${open.length ? `<form method="post" action="/admin/tools/matrix">${csrfInput(ctx)}
    <table data-nosort><tr><th>Nivel</th>${open.map(x => `<th>${esc(x.name)}${x.enabled ? '' : '<div class="bad">desactivada</div>'}</th>`).join('')}</tr>
    ${levels.rows.map(l => `<tr><td><b>${esc(l.name)}</b></td>${open.map(x => `<td><input type="checkbox" name="lt" value="${esc(l.level_id)}|${esc(x.slug)}" ${on.has(`${l.level_id}|${x.slug}`) ? 'checked' : ''}></td>`).join('')}</tr>`).join('')}</table>
    <p style="margin-top:14px"><button>Guardar permisos</button></p></form>` : ''}</div>`;
  }

  const actions = {
    async 'members/sync'(pool, ctx) {
      const r = await syncMembers(pool);
      await audit(pool, ctx.session, 'members_sync', r, ctx.ip);
      if (r.error) return ['/admin/members', 'e', `No se pudo sincronizar: ${r.error}`];
      if (r.skipped) return ['/admin/members', 'e', 'Primero conecta el canal de YouTube.'];
      if (r.csvOnly) return ['/admin/members', 'm', `Niveles actualizados (${r.levels}). La lista de miembros no se puede leer automáticamente: súbela con el archivo de Studio.`];
      return ['/admin/members', 'm', `Sincronizado: ${r.members} miembros, ${r.gone} bajas, ${r.revoked.sessions} sesiones retiradas.`];
    },
    async 'members/prices'(pool, ctx) {
      const r = await saveLevels(pool, ctx.body.level, ctx.body.price, ctx.body.seats);
      if (r.error) return ['/admin/members', 'e', r.error];
      if (r.saved) await audit(pool, ctx.session, 'level_prices', { changed: r.saved }, ctx.ip);
      return ['/admin/members', 'm', r.saved ? 'Guardado.' : 'No has cambiado nada.'];
    },
    async 'members/import'(pool, ctx) {
      const text = String(ctx.body.csv || '');
      if (!text.trim()) return ['/admin/members', 'e', 'Elige el archivo que has descargado de Studio.'];
      if (text.length > 2_000_000) return ['/admin/members', 'e', 'El archivo es demasiado grande.'];
      const r = await importMembersCsv(pool, text);
      await audit(pool, ctx.session, 'members_import', r.error ? { error: r.error } : { members: r.members, gone: r.gone, sessions: r.revoked.sessions, unknownLevels: r.unknownLevels }, ctx.ip);
      if (r.error) return ['/admin/members', 'e', r.error];
      return ['/admin/members', 'm', `Lista subida: ${r.members} miembros activos, ${r.gone} bajas, ${r.revoked.sessions} sesiones retiradas.${r.unknownLevels.length ? ` Niveles que no reconozco (pulsa «Sincronizar ahora» para traer los niveles y vuelve a subirla): ${r.unknownLevels.join(', ')}.` : ''}`];
    },
    async 'guests/add'(pool, ctx) {
      const email = String(ctx.body.email || '').trim().toLowerCase().slice(0, 200);
      if (!/^[a-z0-9][a-z0-9._%+'-]*@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) || checkEmail(email)?.sure) return ['/admin/members', 'e', 'Email no válido o mal escrito.'];
      const { rows: valid } = await pool.query('SELECT slug FROM access_tools WHERE access = \'members\'');
      const ok = new Set(valid.map(r => r.slug));
      const picked = [].concat(ctx.body.tool || []).map(String).filter(s => ok.has(s));
      const all = ctx.body.all_tools === 'on';
      if (!all && !picked.length) return ['/admin/members', 'e', 'Marca al menos una herramienta (o «todas»).'];
      const exp = /^\d{4}-\d{2}-\d{2}$/.test(String(ctx.body.expires || '')) ? new Date(`${ctx.body.expires}T23:59:59+01:00`) : null;
      const r = await pool.query(
        `INSERT INTO access_guests (email, note, tool_slugs, all_tools, expires_at) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (lower(email)) WHERE revoked_at IS NULL DO UPDATE
           SET note = EXCLUDED.note, tool_slugs = EXCLUDED.tool_slugs, all_tools = EXCLUDED.all_tools, expires_at = EXCLUDED.expires_at`,
        [email, String(ctx.body.note || '').slice(0, 120) || null, picked, all, exp]);
      await audit(pool, ctx.session, 'guest_saved', { email, all, tools: picked, rows: r.rowCount }, ctx.ip);
      await revokeLostAccess(pool);
      return ['/admin/members', 'm', `Acceso guardado para ${email}. Debe entrar con esa cuenta de Google.`];
    },
    async 'guests/revoke'(pool, ctx) {
      const r = await pool.query('UPDATE access_guests SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL RETURNING email', [parseInt(ctx.body.id, 10) || 0]);
      await audit(pool, ctx.session, 'guest_revoked', { email: r.rows[0]?.email }, ctx.ip);
      const rev = await revokeLostAccess(pool);
      return ['/admin/members', 'm', `Acceso retirado${rev.sessions ? ` y ${rev.sessions} sesión(es) cerrada(s)` : ''}.`];
    },
    async 'users/revoke'(pool, ctx) {
      const id = parseInt(ctx.body.id, 10) || 0;
      const r = await pool.query(`UPDATE site_sessions SET revoked_at = now(), revoked_reason = 'admin' WHERE user_id = $1 AND revoked_at IS NULL AND user_id IN (SELECT id FROM site_users WHERE NOT is_owner)`, [id]);
      await audit(pool, ctx.session, 'user_sessions_revoked', { id, sessions: r.rowCount }, ctx.ip);
      return ['/admin/members', 'm', `${r.rowCount} sesión(es) cerrada(s). Podrá volver a entrar si todavía tiene acceso.`];
    },
    async 'tools/matrix'(pool, ctx) {
      const [{ rows: lv }, { rows: tl }] = await Promise.all([pool.query('SELECT level_id FROM access_levels WHERE active'), pool.query(`SELECT slug FROM access_tools WHERE access = 'members'`)]);
      const levels = new Set(lv.map(r => r.level_id)), slugs = new Set(tl.map(r => r.slug));
      const pairs = [].concat(ctx.body.lt || []).map(v => { const i = String(v).lastIndexOf('|'); return [String(v).slice(0, i), String(v).slice(i + 1)]; })
        .filter(([l, s]) => levels.has(l) && slugs.has(s));
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('DELETE FROM access_level_tools WHERE level_id = ANY($1::text[])', [[...levels]]);
        for (const [l, s] of pairs) await client.query('INSERT INTO access_level_tools (level_id, tool_slug) VALUES ($1,$2) ON CONFLICT DO NOTHING', [l, s]);
        await client.query('COMMIT');
      } catch (err) { await client.query('ROLLBACK').catch(() => {}); throw err; } finally { client.release(); }
      await audit(pool, ctx.session, 'tool_matrix_saved', { pairs: pairs.length }, ctx.ip);
      const rev = await revokeLostAccess(pool);
      return ['/admin/tools', 'm', `Permisos guardados.${rev.sessions ? ` ${rev.sessions} sesión(es) sin acceso cerradas.` : ''}`];
    },
    async 'tools/save'(pool, ctx) {
      const b = ctx.body;
      const slug = String(b.slug || '').trim();
      const name = String(b.name || '').trim().slice(0, 80);
      const path = String(b.path || '').trim().slice(0, 120);
      if (!SLUG_RE.test(slug) || !name || !/^\/[A-Za-z0-9\-._~/]*$/.test(path)) return ['/admin/tools', 'e', 'Revisa el identificador, el nombre y la ruta (debe empezar por /).'];
      const vals = [slug, name, String(b.description || '').slice(0, 200), path, b.enabled === 'on', MODES[b.access] ? b.access : 'admin', parseInt(b.sort_order, 10) || 0];
      if (b.editing) await pool.query('UPDATE access_tools SET name=$2, description=$3, path=$4, enabled=$5, access=$6, sort_order=$7, updated_at=now() WHERE slug=$1', vals);
      else {
        const r = await pool.query('INSERT INTO access_tools (slug, name, description, path, enabled, access, sort_order) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (slug) DO NOTHING', vals);
        if (!r.rowCount) return ['/admin/tools', 'e', 'Ya existe una herramienta con ese identificador.'];
      }
      if (vals[5] !== 'members') await pool.query('DELETE FROM access_level_tools WHERE tool_slug = $1', [slug]);
      await audit(pool, ctx.session, 'tool_saved', { slug, enabled: vals[4], access: vals[5] }, ctx.ip);
      const rev = await revokeLostAccess(pool);
      return ['/admin/tools', 'm', `Herramienta guardada.${rev.sessions ? ` ${rev.sessions} sesión(es) sin acceso cerradas.` : ''}`];
    },
    async 'tools/mode'(pool, ctx) {
      const slug = String(ctx.body.slug || ''), access = String(ctx.body.access || '');
      if (!MODES[access]) return ['/admin/tools', 'e', 'Modo no válido.'];
      const r = await pool.query('UPDATE access_tools SET access = $2, updated_at = now() WHERE slug = $1', [slug, access]);
      if (!r.rowCount) return ['/admin/tools', 'e', 'Herramienta no encontrada.'];
      if (access !== 'members') await pool.query('DELETE FROM access_level_tools WHERE tool_slug = $1', [slug]);
      await audit(pool, ctx.session, 'tool_mode', { slug, access }, ctx.ip);
      const rev = await revokeLostAccess(pool);
      return ['/admin/tools', 'm', `«${slug}»: ${MODES[access]}.${access === 'members' ? ' Ahora asígnala a un nivel en la tabla de arriba.' : ''}${rev.sessions ? ` ${rev.sessions} sesión(es) sin acceso cerradas.` : ''}`];
    },
    async 'tools/delete'(pool, ctx) {
      const slug = String(ctx.body.slug || '');
      await pool.query('DELETE FROM access_tools WHERE slug = $1', [slug]);
      await audit(pool, ctx.session, 'tool_deleted', { slug }, ctx.ip);
      await revokeLostAccess(pool);
      return ['/admin/tools', 'm', 'Herramienta quitada del registro.'];
    }
  };

  /** Aviso para «Qué hacer» de Inicio cuando la lista de miembros se ha quedado vieja. */
  async function todo(pool) {
    const st = listState((await pool.query('SELECT last_import_at, last_ok_at, members_api FROM access_oauth WHERE id = 1')).rows[0]);
    if (!st?.stale) return null;
    return [st.never ? '<a href="/admin/members#lista">Sube la lista de miembros</a> de YouTube Studio: sin ella no se ven altas ni bajas.'
      : `<a href="/admin/members#lista">La lista de miembros</a> es de hace ${num(st.days)} días. Súbela de nuevo para ver las altas y las bajas.`, '/admin/members#lista', 'Subirla'];
  }

  /** Niveles con cupo para Inicio: una cifra por oferta y, si quedan pocas plazas o ninguna, un aviso para «Qué hacer». */
  async function offer(pool) {
    const offers = (await businessData(pool)).offers, HREF = '/admin/members#niveles';
    return {
      tiles: offers.map((o) => ['Plazas de la oferta', `${num(o.used)} de ${num(o.seats)}`, esc(o.name), HREF]),
      todo: offers.filter((o) => o.full || o.near).map((o) => [o.full
        ? `<a href="${HREF}">«${esc(o.name)}»</a> ya no tiene plazas: ${num(o.used)} de ${num(o.seats)}. Decide si cierras ese nivel en YouTube o amplías la oferta.`
        : `${o.left === 1 ? 'Queda 1 plaza' : `Quedan ${num(o.left)} plazas`} de <a href="${HREF}">«${esc(o.name)}»</a>: van ${num(o.used)} de ${num(o.seats)}.`, HREF, 'Ver niveles'])
    };
  }

  return { views: { members: pageMembers, tools: pageTools }, actions, todo, offer };
}

/** Script de la página de miembros: lee el CSV elegido y lo pone en el formulario (sin subir archivos binarios). */
export const MEMBERS_JS = `document.querySelectorAll('[data-csv-file]').forEach(function(i){i.onchange=function(){var f=i.files&&i.files[0];if(!f)return;var r=new FileReader();r.onload=function(){var t=i.form.querySelector('[data-csv-text]');t.value=r.result;};r.readAsText(f);};});`;

export const ACCESS_NAV = [['members', 'Miembros'], ['tools', 'Herramientas']];
