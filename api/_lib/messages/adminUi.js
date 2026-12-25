// api/_lib/messages/adminUi.js - Página /admin/messages: mensajes privados listos para copiar y pegar en las redes.
// El nombre y la frase personal solo se usan en el navegador: no se envían ni se guardan.
import { GUIDE_PAGE, NETWORKS, SHORT_LINK, SOURCES } from './join.js';

/** Rellena las marcas en el navegador. Va como texto y no como función para que el empaquetado de Cloudflare no la altere. */
export const FILL_JS = `function fill(t,name,line,link,guide){
name=name.trim();line=line.trim();
t=t.replace(/\\r\\n/g,'\\n');
t=name?t.replace(/\\{nombre\\}/g,function(){return name}):t.replace(/,?[ ]?\\{nombre\\}(,(?=[ ]))?/g,function(m,c){return c&&m.charAt(0)===','?',':''});
t=line?t.replace(/\\{frase\\}/g,function(){return line}):t.replace(/\\{frase\\}/g,'');
return t.replace(/\\{enlace\\}/g,function(){return link}).replace(/\\{guia\\}/g,function(){return guide}).replace(/[ ]+\\n/g,'\\n').replace(/\\n{3,}/g,'\\n\\n').trim()}`;

export const MESSAGES_JS = `(function(){${FILL_JS}
var n=document.getElementById('dm-name'),l=document.getElementById('dm-line'),cards=[].slice.call(document.querySelectorAll('[data-dm]')),nets=[].slice.call(document.querySelectorAll('input[name=net]')),base=document.getElementById('dm').dataset.link,guide=document.getElementById('dm').dataset.guide;
try{var s=localStorage.getItem('cc_dm_net');nets.forEach(function(r){if(r.value===s)r.checked=true})}catch(e){}
function net(){return nets.filter(function(r){return r.checked})[0]}
function label(b){var v=n.value.trim();b.textContent='Copiar para '+(v?v+' (':'')+net().dataset.label+(v?')':'')}
function up(){cards.forEach(function(c){c.querySelector('pre').textContent=fill(c.dataset.dm,n.value,l.value,base+'/'+net().value,guide+'?r='+net().value);label(c.querySelector('[data-copy]'))})}
function old(t){var a=document.createElement('textarea');a.value=t;a.style.position='fixed';a.style.opacity='0';document.body.appendChild(a);a.select();var ok=false;try{ok=document.execCommand('copy')}catch(e){}a.remove();return ok}
function copy(t){return navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(t).then(function(){return true},function(){return old(t)}):Promise.resolve(old(t))}
cards.forEach(function(c){var b=c.querySelector('[data-copy]');b.addEventListener('click',function(){copy(c.querySelector('pre').textContent).then(function(ok){b.textContent=ok?'¡Copiado! Ya puedes pegarlo':'No se pudo: selecciona el texto';clearTimeout(b._t);b._t=setTimeout(function(){label(b)},2500)})})});
nets.forEach(function(r){r.addEventListener('change',function(){try{localStorage.setItem('cc_dm_net',r.value)}catch(e){}up()})});n.addEventListener('input',up);l.addEventListener('input',up);
document.getElementById('dm-clear').addEventListener('click',function(){n.value='';l.value='';up();n.focus()});up()})();`;

const LIMITS = { title: 80, hint: 200, body: 3000 };

/** h = { esc, num, flashBox, audit } (utilidades del panel, para no importar admin.js de forma circular). */
export function makeMessagesAdmin(h) {
  const { esc, num, flashBox, audit } = h;
  const PATH = '/admin/messages';
  const csrfInput = (ctx) => `<input type="hidden" name="csrf" value="${esc(ctx.session.csrf)}">`;
  const idInput = (m) => `<input type="hidden" name="id" value="${esc(m.id)}">`;
  const fields = (m = {}) => `<label>Título</label><input name="title" required maxlength="${LIMITS.title}" value="${esc(m.title)}">
      <label>Cuándo usarlo (opcional)</label><input name="hint" maxlength="${LIMITS.hint}" value="${esc(m.hint)}">
      <label>Mensaje</label><textarea name="body" rows="12" required maxlength="${LIMITS.body}">\n${esc(m.body)}</textarea>
      <p class="mut">Se rellenan solos: <code>{nombre}</code>, <code>{frase}</code>, <code>{enlace}</code> (hacerse miembro) y <code>{guia}</code> (pedir la guía).</p>`;

  async function pageMessages(pool, ctx) {
    const [{ rows }, clicks] = await Promise.all([
      pool.query('SELECT id, title, hint, body, deleted_at FROM dm_messages ORDER BY position, id'),
      pool.query(`SELECT network, sum(clicks)::int AS total, coalesce(sum(clicks) FILTER (WHERE day > (now() AT TIME ZONE 'Europe/Madrid')::date - 30), 0)::int AS month FROM join_clicks GROUP BY network`)
    ]);
    const by = Object.fromEntries(clicks.rows.map(r => [r.network, r]));
    const shown = [...Object.entries(SOURCES), ...(by.otro ? [['otro', 'Sin red']] : [])];
    const live = rows.filter(m => !m.deleted_at), gone = rows.filter(m => m.deleted_at);
    return `<h1>Mensajes privados</h1>${flashBox(ctx.query)}
  <div class="card" id="dm" data-link="${esc(SHORT_LINK)}" data-guide="${esc(GUIDE_PAGE)}"><div style="display:flex;flex-wrap:wrap;gap:6px 20px" role="radiogroup" aria-label="Dónde lo vas a pegar">${Object.entries(NETWORKS).map(([k, l], i) => `<label style="display:flex;align-items:center;margin:0;padding:6px 0;color:var(--text);font-size:15px;cursor:pointer"><input type="radio" name="net" value="${k}" data-label="${l}"${i ? '' : ' checked'} style="width:18px;height:18px;margin:0 8px 0 0">${l}</label>`).join('')}</div>
    <div class="row"><div><label for="dm-name">Nombre (opcional)</label><input id="dm-name" maxlength="60" autocomplete="off"></div>
    <div style="flex:2 1 280px"><label for="dm-line">Frase personal o pista (opcional)</label><input id="dm-line" maxlength="400" autocomplete="off" placeholder="Ej.: Yo empezaría por bajar la velocidad de la pared exterior."></div></div>
    <p style="margin:14px 0 0"><button type="button" class="sec" id="dm-clear">Otra persona</button></p></div>
  ${live.map(m => `<div class="card" data-dm="${esc(m.body)}"><h2 style="margin-bottom:4px">${esc(m.title)}</h2>${m.hint ? `<p class="mut" style="margin:0">${esc(m.hint)}</p>` : ''}
    <pre data-text style="white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;margin:14px 0;padding:14px;border-radius:10px;background:var(--input);border:1px solid var(--line)">${esc(m.body)}</pre>
    <button type="button" data-copy>Copiar</button>
    <details style="margin-top:14px"><summary class="mut" style="cursor:pointer">Editar o borrar</summary>
      <form method="post" action="${PATH}/save">${csrfInput(ctx)}${idInput(m)}${fields(m)}<p><button>Guardar</button></p></form>
      <form method="post" action="${PATH}/delete">${csrfInput(ctx)}${idInput(m)}<button class="danger">Borrar</button></form></details></div>`).join('') || '<div class="card mut">No hay mensajes. Añade uno aquí abajo.</div>'}
  <details class="card"><summary style="cursor:pointer;font-weight:650">Añadir un mensaje</summary><form method="post" action="${PATH}/save">${csrfInput(ctx)}${fields()}<p><button>Añadir</button></p></form></details>
  <div class="card scroll"><h2>Pulsaciones en el enlace para hacerse miembro</h2><table><tr><th>Origen</th><th>Últimos 30 días</th><th>Total</th></tr>${shown.map(([k, l]) => `<tr><td>${l}</td><td>${num(by[k]?.month)}</td><td>${num(by[k]?.total)}</td></tr>`).join('')}</table>
    <p class="mut" style="margin:10px 0 0">Cuenta cuántas veces se abre el enlace, no cuántos se hacen miembros. Las de la guía están en <a href="/admin/emails/guide">Enlace de la guía</a>.</p></div>
  ${gone.length ? `<details class="card"><summary class="mut" style="cursor:pointer">Borrados (${gone.length})</summary><table>${gone.map(m => `<tr><td>${esc(m.title)}</td><td class="acts"><form method="post" action="${PATH}/restore">${csrfInput(ctx)}${idInput(m)}<button>Recuperar</button></form></td></tr>`).join('')}</table></details>` : ''}`;
  }

  const idOf = (ctx) => (/^\d{1,15}$/.test(String(ctx.body.id || '')) ? String(ctx.body.id) : null);
  const setDeleted = (value, action, done) => async (pool, ctx) => {
    const id = idOf(ctx);
    const r = id ? await pool.query(`UPDATE dm_messages SET deleted_at = ${value}, updated_at = now() WHERE id = $1`, [id]) : { rowCount: 0 };
    if (!r.rowCount) return [PATH, 'e', 'Ese mensaje no existe.'];
    await audit(pool, ctx.session, action, { id }, ctx.ip);
    return [PATH, 'm', done];
  };

  const actions = {
    async 'messages/save'(pool, ctx) {
      const [title, hint, body] = ['title', 'hint', 'body'].map(k => String(ctx.body[k] || '').replace(/\r\n/g, '\n').trim());
      if (!title || !body) return [PATH, 'e', 'Faltan el título o el mensaje.'];
      if (title.length > LIMITS.title || hint.length > LIMITS.hint || body.length > LIMITS.body) return [PATH, 'e', 'El texto es demasiado largo.'];
      const id = idOf(ctx);
      if (ctx.body.id && !id) return [PATH, 'e', 'Ese mensaje no existe.'];
      const r = id
        ? await pool.query('UPDATE dm_messages SET title = $1, hint = $2, body = $3, updated_at = now() WHERE id = $4', [title, hint, body, id])
        : await pool.query('INSERT INTO dm_messages (position, title, hint, body) SELECT coalesce(max(position), 0) + 10, $1, $2, $3 FROM dm_messages', [title, hint, body]);
      if (!r.rowCount) return [PATH, 'e', 'Ese mensaje no existe.'];
      await audit(pool, ctx.session, id ? 'message_updated' : 'message_added', { id, title }, ctx.ip);
      return [PATH, 'm', id ? 'Mensaje guardado.' : 'Mensaje añadido al final de la lista.'];
    },
    'messages/delete': setDeleted('now()', 'message_deleted', 'Mensaje borrado. Puedes recuperarlo al final de la página.'),
    'messages/restore': setDeleted('NULL', 'message_restored', 'Mensaje recuperado.')
  };

  return { views: { messages: pageMessages }, actions };
}
