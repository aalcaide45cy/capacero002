// api/_lib/access/adminUi.js - Páginas y acciones del panel /admin para miembros, invitados y herramientas.
import { syncMembers, importMembersCsv } from './members.js';
import { revokeLostAccess } from './core.js';
import { googleConfigured, redirectUri } from './google.js';
import { getDiscord, connectDiscord, refreshDiscord, botInviteUrl, discordRedirectUri } from './discord.js';

const SLUG_RE = /^[a-z0-9-]{2,40}$/;
const MODES = { admin: 'Solo yo (administrador)', members: 'Miembros e invitados, según nivel', public: 'Pública (cualquiera)' };

/** h = { esc, fmtDate, num, flashBox, audit } (utilidades del panel, para no importar admin.js de forma circular). */
export function makeAccessAdmin(h) {
  const { esc, fmtDate, num, flashBox, audit } = h;
  const csrfInput = (ctx) => `<input type="hidden" name="csrf" value="${esc(ctx.session.csrf)}">`;

  function discordCard(ctx, d, levels, count) {
    const tokenForm = (label) => `<form method="post" action="/admin/members/discord">${csrfInput(ctx)}<label>Token del bot</label>
      <input name="token" type="password" required autocomplete="off" maxlength="200"><p style="margin-top:12px"><button>${label}</button></p></form>`;
    const form = (action, label, cls = 'sec') => `<form class="inline" method="post" action="/admin/members/${action}">${csrfInput(ctx)}<button class="${cls}">${label}</button></form>`;
    if (!d?.bot_token_enc) return `<div class="card"><h2>Conexión con Discord</h2><p class="mut">Pega el token del bot. Se guarda cifrado.</p>${tokenForm('Conectar Discord')}</div>`;
    const err = d.last_error ? `<p class="bad">${esc(d.last_error)}</p>` : '';
    if (!d.guild_id) return `<div class="card"><h2>Conexión con Discord</h2>${err}<p>1. <a style="color:var(--acc)" href="${esc(botInviteUrl(d.client_id))}" target="_blank" rel="noopener">Añade el bot a tu servidor</a> y pulsa Autorizar.</p>
      <p>2. Vuelve aquí y pulsa ${form('discord-refresh', 'Ya lo he añadido', '')}</p><details><summary class="mut">Cambiar el token</summary>${tokenForm('Guardar')}</details></div>`;
    const ov = d.overrides || {};
    return `<div class="card"><h2>Conexión con Discord</h2>${err}<p>Conectado con <b>${esc(d.guild_name)}</b>. <span class="mut">Última comprobación: ${fmtDate(d.last_ok_at)} · ${num(count)} miembros han entrado con Discord</span></p>
      <form method="post" action="/admin/members/discord-roles">${csrfInput(ctx)}<div class="scroll"><table><tr><th>Rol en Discord</th><th>Nivel en la web</th></tr>
      ${d.roles.map(r => { const cur = r.id in ov ? ov[r.id] || '' : r.level_id || ''; return `<tr><td>${esc(r.name)}</td><td><select name="r_${esc(r.id)}"><option value="">Miembro, sin nivel concreto</option>${levels.map(l => `<option value="${esc(l.level_id)}"${l.level_id === cur ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select></td></tr>`; }).join('')}</table></div>
      <p style="margin-top:12px"><button class="sec">Guardar niveles</button></p></form>
      <p>${form('discord-refresh', 'Comprobar ahora')} ${form('discord-off', 'Desconectar', 'danger')}</p>
      <details><summary class="mut">Cambiar el token</summary>${tokenForm('Guardar')}</details>
      <p class="mut">Dirección de vuelta que debe estar en Discord: <code>${esc(discordRedirectUri(redirectUri(null)))}</code></p></div>`;
  }

  async function pageMembers(pool, ctx) {
    const q = String(ctx.query.q || '').trim().slice(0, 80);
    const [oauth, counts, members, guests, users, tools, discord, levels, dcount] = await Promise.all([
      pool.query('SELECT account_email, connected_at, last_sync_at, last_ok_at, last_error, last_counts, last_import_at, members_api, refresh_token_enc IS NOT NULL AS connected FROM access_oauth WHERE id = 1'),
      pool.query(`SELECT (SELECT count(*) FROM yt_members WHERE status = 'active')::int active, (SELECT count(*) FROM yt_members WHERE status = 'gone')::int gone,
                         (SELECT count(*) FROM site_users WHERE NOT is_owner)::int accounts,
                         (SELECT count(DISTINCT user_id) FROM site_sessions WHERE revoked_at IS NULL AND expires_at > now())::int sessions`),
      pool.query(`SELECT m.*, u.email AS web_email, u.last_login_at FROM yt_members m LEFT JOIN site_users u ON u.channel_id = m.channel_id
                   WHERE ($1 = '' OR m.display_name ILIKE '%' || $1 || '%' OR u.email ILIKE '%' || $1 || '%')
                   ORDER BY (m.status = 'active') DESC, m.member_since NULLS LAST, m.display_name LIMIT 500`, [q]),
      pool.query('SELECT * FROM access_guests WHERE revoked_at IS NULL ORDER BY created_at DESC'),
      pool.query(`SELECT u.id, u.email, u.name, u.channel_id, u.discord_id, u.last_login_at, u.is_owner,
                         (SELECT count(*) FROM site_sessions s WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > now())::int sessions
                    FROM site_users u ORDER BY u.last_login_at DESC NULLS LAST LIMIT 100`),
      pool.query('SELECT slug, name, access, enabled FROM access_tools ORDER BY sort_order, slug'),
      getDiscord(pool),
      pool.query(`SELECT level_id, name FROM access_levels WHERE active AND level_id <> '*' ORDER BY sort_order, name`),
      pool.query(`SELECT count(*)::int n FROM discord_members WHERE status = 'active'`)
    ]);
    const o = oauth.rows[0] || {};
    const c = counts.rows[0];
    const openTools = tools.rows.filter(t => t.access === 'members' && t.enabled);
    const nameOf = Object.fromEntries(tools.rows.map(t => [t.slug, t.name]));
    const configured = googleConfigured();
    return `<h1>Miembros y accesos</h1>${flashBox(ctx.query)}
  ${configured ? '' : '<div class="flash err">Faltan <code>GOOGLE_CLIENT_ID</code> y <code>GOOGLE_CLIENT_SECRET</code> en Vercel. Mientras no estén, el inicio de sesión con Google no funciona y las herramientas siguen abiertas.</div>'}
  <div class="card"><h2>Conexión con el canal de YouTube</h2>
    ${o.connected
      ? `<p>Conectado con <b>${esc(o.account_email || 'cuenta de Google')}</b> desde ${fmtDate(o.connected_at)}.</p>
         <p class="mut">Última sincronización: ${fmtDate(o.last_sync_at)} · ${o.last_error ? `<span class="bad">${esc(o.last_error)}</span>` : '<span class="ok">correcta</span>'}${o.members_api === 'forbidden' ? ' (niveles de membresía)' : o.last_counts && o.last_counts.source !== 'csv' ? ` · ${num(o.last_counts.members)} miembros, ${num(o.last_counts.gone)} bajas, ${num(o.last_counts.revoked?.sessions)} sesiones retiradas` : ''}</p>
         ${o.members_api === 'forbidden' ? '<p class="mut">YouTube no permite a este canal leer la lista de miembros de forma automática (Google solo da ese acceso a mano). Los niveles sí se sincronizan solos; la lista de miembros se actualiza subiendo el archivo de Studio aquí abajo.</p>' : ''}`
      : '<p class="mut">Aún no está conectado: sin esto no se puede saber quién es miembro.</p>'}
    <div class="row" style="margin-top:12px"><div><a href="/api/auth/connect"><button type="button" class="${o.connected ? 'sec' : ''}">${o.connected ? 'Volver a conectar el canal' : 'Conectar canal de YouTube'}</button></a></div>
    <div>${o.connected ? `<form method="post" action="/admin/members/sync">${csrfInput(ctx)}<button class="sec">Sincronizar ahora</button></form>` : ''}</div></div>
    <p class="mut" style="margin-top:12px">La sincronización se hace sola cada día y retira el acceso a quien ya no sea miembro.</p></div>
  ${discordCard(ctx, discord, levels.rows, dcount.rows[0].n)}
  <div class="card"><h2>Subir lista de miembros</h2>
    <p class="mut">En YouTube Studio: <b>Ingresos → Miembros del canal → Ver los miembros de tu canal</b> y pulsa el icono de descarga (↓). Sube aquí ese archivo CSV. La lista sustituye a la anterior: quien ya no aparezca pierde el acceso. Hazlo cada semana o cada mes, o cuando haya altas.</p>
    ${o.last_import_at ? `<p class="mut">Última subida: ${fmtDate(o.last_import_at)}${(Date.now() - new Date(o.last_import_at)) > 35 * 864e5 ? ' <span class="bad">(hace más de un mes: conviene subirla de nuevo)</span>' : ''}</p>` : '<p class="mut">Aún no has subido ninguna lista.</p>'}
    <form method="post" action="/admin/members/import">${csrfInput(ctx)}
      <label>Archivo CSV de Studio</label><input type="file" accept=".csv,text/csv,text/plain" data-csv-file>
      <label>…o pega aquí su contenido</label><textarea name="csv" rows="3" required data-csv-text placeholder="Se rellena solo al elegir el archivo"></textarea>
      <p style="margin-top:12px"><button>Subir lista</button></p></form></div>
  <div class="grid"><div class="card"><div class="mut">Miembros activos</div><div class="big">${num(c.active)}</div></div><div class="card"><div class="mut">Bajas</div><div class="big">${num(c.gone)}</div></div>
    <div class="card"><div class="mut">Cuentas que han entrado</div><div class="big">${num(c.accounts)}</div></div><div class="card"><div class="mut">Con sesión abierta</div><div class="big">${num(c.sessions)}</div></div></div>
  <div class="card"><h2>Invitados (acceso manual)</h2><p class="mut">Entran con su cuenta de Google aunque no sean miembros. Solo las herramientas que marques.</p>
    <form method="post" action="/admin/guests/add">${csrfInput(ctx)}
      <div class="row"><div><label>Email de Google</label><input name="email" type="email" required maxlength="200"></div><div><label>Nota (opcional)</label><input name="note" maxlength="120"></div>
      <div><label>Caduca el (opcional)</label><input name="expires" type="date"></div></div>
      <div class="chk" style="margin-bottom:0"><input type="checkbox" name="all_tools" id="gall"><label for="gall" style="margin:0;color:inherit">Todas las herramientas en modo «Miembros e invitados»</label></div>
      <div class="row" style="margin:6px 0 12px">${openTools.map(t => `<label style="display:flex;align-items:center;margin:4px 0;color:var(--text)"><input type="checkbox" name="tool" value="${esc(t.slug)}" style="width:auto;margin-right:8px">${esc(t.name)}</label>`).join('')}</div>
      <button>Dar acceso</button></form>
    ${guests.rows.length ? `<div class="scroll" style="margin-top:14px"><table><tr><th>Invitado</th><th>Herramientas</th><th>Caduca</th><th></th></tr>${guests.rows.map(g => `<tr><td><b>${esc(g.email)}</b><div class="mut">${esc(g.note || '')}</div></td>
      <td>${g.all_tools ? 'Todas' : esc((g.tool_slugs || []).map(s => nameOf[s] || s).join(', ') || '—')}</td><td>${g.expires_at ? fmtDate(g.expires_at) : 'nunca'}${g.expires_at && new Date(g.expires_at) < new Date() ? ' <span class="bad">(caducado)</span>' : ''}</td>
      <td><form class="inline" method="post" action="/admin/guests/revoke">${csrfInput(ctx)}<input type="hidden" name="id" value="${g.id}"><button class="danger">Quitar acceso</button></form></td></tr>`).join('')}</table></div>` : ''}</div>
  <div class="card scroll"><h2>Miembros del canal</h2><form method="get" action="/admin/members" style="margin-bottom:10px"><input name="q" placeholder="Buscar por nombre o email" value="${esc(q)}"></form>
    <table><tr><th>Miembro</th><th>Nivel</th><th>Desde</th><th>Estado</th><th>Cuenta en la web</th></tr>
    ${members.rows.map(m => `<tr><td>${esc(m.display_name || m.channel_id)}</td><td>${esc(m.highest_level_name || '—')}</td><td>${m.member_since ? fmtDate(m.member_since).split(',')[0] : '—'}</td>
      <td>${m.status === 'active' ? '<span class="ok">activo</span>' : `<span class="bad">baja</span><div class="mut">${fmtDate(m.gone_at)}</div>`}</td>
      <td class="mut">${m.web_email ? `${esc(m.web_email)}<div>último acceso ${fmtDate(m.last_login_at)}</div>` : 'aún no ha entrado'}</td></tr>`).join('') || `<tr><td colspan="5" class="mut">${o.connected ? 'Sin resultados.' : 'Conecta el canal para ver los miembros.'}</td></tr>`}</table></div>
  <div class="card scroll"><h2>Cuentas que han entrado en la web</h2>
    <table><tr><th>Cuenta</th><th>Último acceso</th><th>Sesiones</th><th></th></tr>
    ${users.rows.map(u => `<tr><td>${esc(u.email || 'Discord')}${u.is_owner ? ' <span class="mut">(tú)</span>' : ''}<div class="mut">${esc(u.name || '')}</div></td><td>${fmtDate(u.last_login_at)}</td><td>${u.sessions}</td>
      <td>${u.sessions && !u.is_owner ? `<form class="inline" method="post" action="/admin/users/revoke">${csrfInput(ctx)}<input type="hidden" name="id" value="${u.id}"><button class="sec">Cerrar sesiones</button></form>` : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="mut">Nadie ha entrado todavía.</td></tr>'}</table></div>`;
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
    return `<h1>Herramientas</h1>${flashBox(ctx.query)}
  <div class="card scroll"><h2>Qué herramienta incluye cada nivel</h2><p class="mut">Marca lo que puede usar cada nivel de membresía. «Cualquier miembro» se suma a lo del nivel. Los niveles aparecen al sincronizar con YouTube. Solo aparecen las herramientas puestas en modo «Miembros e invitados» (se elige en el registro de abajo).</p>${open.length ? '' : '<div class="flash err">Ninguna herramienta está en modo «Miembros e invitados». Cámbialo en el registro de abajo para poder asignarlas por nivel.</div>'}
    <form method="post" action="/admin/tools/matrix">${csrfInput(ctx)}
    <table><tr><th>Nivel</th>${open.map(x => `<th>${esc(x.name)}${x.enabled ? '' : '<div class="bad">desactivada</div>'}</th>`).join('')}</tr>
    ${levels.rows.map(l => `<tr><td><b>${esc(l.name)}</b></td>${open.map(x => `<td><input type="checkbox" name="lt" value="${esc(l.level_id)}|${esc(x.slug)}" ${on.has(`${l.level_id}|${x.slug}`) ? 'checked' : ''} style="width:18px;height:18px"></td>`).join('')}</tr>`).join('')}</table>
    <p style="margin-top:14px"><button>Guardar permisos</button></p></form></div>
  <div class="card scroll"><h2>Registro de herramientas</h2><table><tr><th>Herramienta</th><th>Ruta</th><th>Estado</th><th></th></tr>
    ${tools.rows.map(x => `<tr><td><b>${esc(x.name)}</b><div class="mut">${esc(x.slug)} · ${esc(x.description)}</div></td><td><code>${esc(x.path)}</code></td>
      <td>${x.enabled ? '<span class="ok">activa</span>' : '<span class="bad">desactivada</span>'}
        <form method="post" action="/admin/tools/mode" style="margin-top:6px">${csrfInput(ctx)}<input type="hidden" name="slug" value="${esc(x.slug)}"><select name="access" style="padding:6px 8px">${Object.entries(MODES).map(([k, l]) => `<option value="${k}"${x.access === k ? ' selected' : ''}>${l}</option>`).join('')}</select> <button class="sec" style="padding:6px 12px">Cambiar</button></form></td>
      <td style="white-space:nowrap"><a style="color:var(--acc)" href="/admin/tools?edit=${esc(x.slug)}">Editar</a>
        <form class="inline" method="post" action="/admin/tools/delete">${csrfInput(ctx)}<input type="hidden" name="slug" value="${esc(x.slug)}"><button class="danger">Quitar</button></form></td></tr>`).join('')}</table></div>
  <div class="card"><h2>${edit.rows[0] ? 'Editar herramienta' : 'Añadir herramienta'}</h2>
    <form method="post" action="/admin/tools/save">${csrfInput(ctx)}<input type="hidden" name="editing" value="${edit.rows[0] ? '1' : ''}">
      <div class="row"><div><label>Identificador (a-z, 0-9, guiones)</label><input name="slug" required pattern="[a-z0-9\\-]{2,40}" value="${esc(t.slug)}" ${edit.rows[0] ? 'readonly' : ''}></div><div><label>Nombre</label><input name="name" required maxlength="80" value="${esc(t.name)}"></div>
      <div><label>Ruta en la web</label><input name="path" required maxlength="120" value="${esc(t.path)}"></div><div><label>Orden</label><input name="sort_order" type="number" value="${esc(t.sort_order)}"></div></div>
      <label>Descripción</label><input name="description" maxlength="200" value="${esc(t.description)}">
      <div class="chk"><input type="checkbox" name="enabled" id="te" ${t.enabled ? 'checked' : ''}><label for="te" style="margin:0;color:inherit">Activa</label></div>
      <label>Quién puede usarla</label><select name="access">${Object.entries(MODES).map(([k, l]) => `<option value="${k}"${t.access === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <p><button>Guardar</button> ${edit.rows[0] ? '<a href="/admin/tools" style="color:var(--mut)">cancelar</a>' : ''}</p></form>
    <p class="mut">Para que una herramienta <b>nueva</b> quede protegida, su página debe envolverse con <code>ToolGate</code> con este mismo identificador (ver docs/acceso-miembros.md). Aquí solo se decide quién la puede usar.</p></div>`;
  }

  async function discordStep(pool, ctx, name, run) {
    let r;
    try { r = await run(); } catch (err) {
      r = { error: err.status === 401 ? 'Discord no acepta el token. Crea uno nuevo en el apartado Bot (Reset Token) y pégalo aquí.' : `Discord: ${err.message}` };
    }
    await audit(pool, ctx.session, name, r, ctx.ip);
    if (r.error) return ['/admin/members', 'e', r.error];
    if (r.skipped) return ['/admin/members', 'e', 'Primero pega el token del bot.'];
    if (r.needsInvite) return ['/admin/members', 'm', 'Token correcto. Ahora añade el bot a tu servidor con el enlace de abajo.'];
    return ['/admin/members', 'm', `Conectado con ${r.guild}: ${r.roles} roles de miembro encontrados.`];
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
    async 'members/import'(pool, ctx) {
      const text = String(ctx.body.csv || '');
      if (!text.trim()) return ['/admin/members', 'e', 'Elige el archivo CSV de Studio.'];
      if (text.length > 2_000_000) return ['/admin/members', 'e', 'El archivo es demasiado grande.'];
      const r = await importMembersCsv(pool, text);
      await audit(pool, ctx.session, 'members_import', r.error ? { error: r.error } : { members: r.members, gone: r.gone, sessions: r.revoked.sessions, unknownLevels: r.unknownLevels }, ctx.ip);
      if (r.error) return ['/admin/members', 'e', r.error];
      return ['/admin/members', 'm', `Lista subida: ${r.members} miembros activos, ${r.gone} bajas, ${r.revoked.sessions} sesiones retiradas.${r.unknownLevels.length ? ` Niveles que no reconozco (pulsa «Sincronizar ahora» para traer los niveles y vuelve a subirla): ${r.unknownLevels.join(', ')}.` : ''}`];
    },
    async 'members/discord'(pool, ctx) {
      const token = String(ctx.body.token || '').trim();
      if (!/^[\w-]{20,}\.[\w-]{4,}\.[\w-]{20,}$/.test(token)) return ['/admin/members', 'e', 'Eso no parece el token del bot. Cópialo entero desde Discord, en el apartado Bot.'];
      return discordStep(pool, ctx, 'discord_connected', () => connectDiscord(pool, token));
    },
    async 'members/discord-refresh'(pool, ctx) {
      return discordStep(pool, ctx, 'discord_refresh', () => refreshDiscord(pool));
    },
    async 'members/discord-roles'(pool, ctx) {
      const d = await getDiscord(pool);
      const { rows } = await pool.query(`SELECT level_id FROM access_levels WHERE active AND level_id <> '*'`);
      const valid = new Set(rows.map(r => r.level_id));
      const overrides = {};
      for (const r of d?.roles || []) {
        const v = String(ctx.body[`r_${r.id}`] || '');
        if ((v === '' || valid.has(v)) && v !== (r.level_id || '')) overrides[r.id] = v || null;
      }
      await pool.query('UPDATE access_discord SET overrides = $1::jsonb WHERE id = 1', [JSON.stringify(overrides)]);
      // Se recalcula el nivel de todos en la siguiente pasada del cron.
      await pool.query(`UPDATE discord_members SET checked_at = 'epoch' WHERE status = 'active'`);
      await audit(pool, ctx.session, 'discord_roles', { changed: Object.keys(overrides).length }, ctx.ip);
      return ['/admin/members', 'm', 'Niveles de Discord guardados. Se aplican al entrar y en la próxima comprobación.'];
    },
    async 'members/discord-off'(pool, ctx) {
      await pool.query('DELETE FROM access_discord WHERE id = 1');
      await pool.query(`UPDATE discord_members SET status = 'gone', gone_at = now() WHERE status = 'active'`);
      await audit(pool, ctx.session, 'discord_off', {}, ctx.ip);
      await revokeLostAccess(pool);
      return ['/admin/members', 'm', 'Discord desconectado. Quien entró con Discord ha perdido el acceso.'];
    },
    async 'guests/add'(pool, ctx) {
      const email = String(ctx.body.email || '').trim().toLowerCase().slice(0, 200);
      if (!/^[a-z0-9][a-z0-9._%+'-]*@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) return ['/admin/members', 'e', 'Email no válido.'];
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

  return { views: { members: pageMembers, tools: pageTools }, actions };
}

/** Script de la página de miembros: lee el CSV elegido y lo pone en el formulario (sin subir archivos binarios). */
export const MEMBERS_JS = `document.querySelectorAll('[data-csv-file]').forEach(function(i){i.onchange=function(){var f=i.files&&i.files[0];if(!f)return;var r=new FileReader();r.onload=function(){var t=i.form.querySelector('[data-csv-text]');t.value=r.result;};r.readAsText(f);};});`;

export const ACCESS_NAV = [['members', 'Miembros'], ['tools', 'Herramientas']];
