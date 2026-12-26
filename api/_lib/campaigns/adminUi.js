// api/_lib/campaigns/adminUi.js - /admin/campaigns: lista de campañas de la web con sus resultados, y compositor.
// El compositor es src/campaign/editor.js, que se compila aparte (scripts/build-campaigns.js) y se carga como fichero.
import crypto from 'node:crypto';
import { cleanDates, cleanDesign, cleanRules, problems } from '../../../src/campaign/model.js';
import { POPUP_COPY } from '../../../src/utils/newsletterCopy.js';
import { VIEW, btn, head } from '../panel/layout.js';
import { GUIDE_KEY, LIVE, MIME, campaignId, guideSwitch } from './store.js';

export const CAMPAIGNS_SCRIPT = '/panel/campanas.js';
const PATH = '/admin/campaigns', EDITOR = `${PATH}/editor`;
export const MAX_FILE = 4.4 * 1024 * 1024; // por debajo del tope de cloudflare/node-adapter.js

export const LIST_CSS = `
.cp-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:16px;margin-bottom:16px}
.cp{margin:0;padding:0;overflow:hidden;display:flex;flex-direction:column}
.cp-pic{position:relative;display:block;height:190px;background:radial-gradient(circle at 50% 30%,#3b4256,#1a1e2b);overflow:hidden}.cp-pic>div{pointer-events:none}.cp-pic .tag{position:absolute;left:12px;top:12px;z-index:2;background:var(--card);box-shadow:0 1px 4px #0006}
.cp-in{padding:16px;display:flex;flex-direction:column;gap:12px;flex:1}.cp-in h2{margin:0}.cp-in h2 a{color:inherit;text-decoration:none}
.cp-n{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:0;padding:0;list-style:none}.cp-n b{display:block;font-size:20px;line-height:1.2}.cp-n span{color:var(--mut);font-size:12px}
.cp-in .acts{margin-top:auto}
.cp-sw{display:flex;flex-wrap:wrap;align-items:center;gap:8px 22px}.cp-sw form{margin:0}.cp-sw button{display:inline-flex;align-items:center;gap:9px;padding:4px 0;background:none;box-shadow:none;color:var(--text);font-size:14px;font-weight:600}.cp-sw button::before{content:"";width:42px;height:24px;border-radius:99px;background:radial-gradient(circle at 12px 12px,#fff 8.5px,transparent 9px) var(--mut);transition:background .15s}.cp-sw button[aria-checked=true]::before{background:radial-gradient(circle at 30px 12px,#fff 8.5px,transparent 9px) var(--acc)}
.cp-guide{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 30px}.cp-guide h2{margin:0 0 4px}.cp-guide p{margin:0}
@media(max-width:700px){.cp-list{grid-template-columns:1fr}}`;

/** Lo que dicen los primeros bytes: la extensión del nombre no es de fiar. SVG no se admite, porque puede llevar código. */
export function sniff(b) {
  const s = b.subarray(0, 12).toString('latin1');
  if (s.startsWith('\xff\xd8\xff')) return 'jpg';
  if (s.startsWith('\x89PNG\r\n\x1a\n')) return 'png';
  if (/^GIF8[79]a/.test(s)) return 'gif';
  if (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP') return 'webp';
  if (s.slice(4, 8) === 'ftyp') return s.slice(8, 12) === 'qt  ' ? null : 'mp4';
  if (s.startsWith('\x1a\x45\xdf\xa3')) return 'webm';
  return null;
}

/** h = { esc, num, flashBox, audit } (utilidades del panel, para no importar admin.js de forma circular). */
export function makeCampaignsAdmin({ esc, num, flashBox, audit }) {
  const form = (ctx, action, id, label, cls = '') => `<form method="post" action="${PATH}/${action}"><input type="hidden" name="csrf" value="${esc(ctx.session.csrf)}"><input type="hidden" name="id" value="${esc(id)}"><button${cls ? ` class="${cls}"` : ''}>${label}</button></form>`;
  /** Dos interruptores, móvil y ordenador. on = { m, d } */
  const switches = (ctx, action, id, on) => `<div class="cp-sw">${[['m', 'Móvil'], ['d', 'Ordenador']].map(([k, l]) => `<form method="post" action="${PATH}/${action}"><input type="hidden" name="csrf" value="${esc(ctx.session.csrf)}"><input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="device" value="${k}"><button role="switch" aria-checked="${on[k]}">${l}</button></form>`).join('')}</div>`;
  const shownOn = (c) => { const { devices } = cleanRules(c.rules); return { d: c.active && devices !== 'm', m: c.active && devices !== 'd' }; };
  const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}\u00a0%` : '—');
  const dm = (d) => d.split('-').reverse().slice(0, 2).join('/');
  const COLS = `c.id, c.name, c.design, c.rules, c.active, to_char(c.starts_on, 'YYYY-MM-DD') starts_on, to_char(c.ends_on, 'YYYY-MM-DD') ends_on`;
  const get = async (pool, id) => (campaignId(id) ? (await pool.query(`SELECT ${COLS} FROM web_campaigns c WHERE c.id = $1 AND c.deleted_at IS NULL`, [id])).rows[0] : null);

  async function list(pool, ctx) {
    const [{ rows }, { rows: gone }, guide] = await Promise.all([
      pool.query(`SELECT ${COLS}, (${LIVE}) live, s.* FROM web_campaigns c
        LEFT JOIN LATERAL (SELECT ${['view', 'click', 'close', 'sent', 'confirm', 'total'].map((k) => `coalesce(sum(n) FILTER (WHERE step = '${k}'), 0)::int ${k}`).join(', ')},
          coalesce(sum(n) FILTER (WHERE step = 'view' AND device = 'm'), 0)::int mview, coalesce(sum(n) FILTER (WHERE step = 'click' AND device = 'm'), 0)::int mclick
          FROM web_campaign_stats WHERE campaign_id = c.id) s ON true
        WHERE c.deleted_at IS NULL ORDER BY live DESC, c.active DESC, c.activated_at DESC NULLS LAST, c.id DESC LIMIT 200`),
      pool.query('SELECT id, name FROM web_campaigns WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 50'),
      guideSwitch(pool)
    ]);
    const { rows: days } = await pool.query(`SELECT to_char(day, 'DD/MM/YYYY') d, ${['view', 'click', 'close', 'sent', 'confirm'].map((k) => `coalesce(sum(n) FILTER (WHERE step = '${k}'), 0)::int ${k}`).join(', ')}
      FROM web_campaign_stats s JOIN web_campaigns c ON c.id = s.campaign_id WHERE c.deleted_at IS NULL AND day > (now() AT TIME ZONE 'Europe/Madrid')::date - 30 GROUP BY day ORDER BY day DESC`);
    const state = (c) => (c.live ? '<span class="tag ok">En la web</span>' : !c.active ? '<span class="tag">Apagada</span>'
      : c.starts_on > new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }) ? `<span class="tag warn">Sale el ${dm(c.starts_on)}</span>` : '<span class="tag">Terminada</span>');
    const dates = (c) => (c.starts_on || c.ends_on ? [c.starts_on && `desde el ${dm(c.starts_on)}`, c.ends_on && `hasta el ${dm(c.ends_on)}`].filter(Boolean).join(' ') : 'sin fecha de fin');
    const onAir = rows.filter((c) => c.live).length;
    return `${head('Campañas', { sub: 'Avisos con tu diseño que salen al entrar en la web. Mientras haya una activa, sustituye a la ventana de abajo.', actions: btn('Nueva campaña', { href: EDITOR, ic: 'plus' }) })}${flashBox(ctx.query)}
  ${onAir > 1 ? '<p class="mut">Tienes varias en la web. Cada persona ve una sola: la que activaste más tarde de las que le tocan.</p>' : ''}
  <div class="card cp-guide" id="ventana-guia"><div><h2>Ventana «${POPUP_COPY.title}»</h2><p class="mut">Sale sola a los 8 segundos. Con alguna campaña activa no sale en ninguna página, ni en el móvil ni en el ordenador. Apágala y no saldrá. Las campañas siguen pidiendo el nombre y el email al pulsarlas.</p></div>${switches(ctx, 'guide', '', guide)}</div>
  <div class="cp-list" id="cp-list">${rows.map((c) => `<div class="card cp" data-loose><a class="cp-pic" href="${EDITOR}?id=${c.id}" aria-label="Editar ${esc(c.name)}" data-thumb="${esc(JSON.stringify(cleanDesign(c.design)))}">${state(c)}</a>
    <div class="cp-in"><div><h2><a href="${EDITOR}?id=${c.id}">${esc(c.name)}</a></h2><span class="mut">${dates(c)}</span></div>
    <ul class="cp-n"><li><b>${num(c.view)}</b><span>la ven</span></li><li><b>${num(c.click)}</b><span>la pulsan${c.view ? ` (${pct(c.click, c.view)})` : ''}</span></li><li><b>${num(c.sent)}</b><span>dejan su email${c.view ? ` (${pct(c.sent, c.view)})` : ''}</span></li><li><b>${num(c.confirm)}</b><span>confirman</span></li></ul>
    ${c.view || c.total ? `<span class="mut">En el móvil: ${num(c.mview)} la ven y ${num(c.mclick)} la pulsan. La cierran ${num(c.close)}. Apuntados en total: <b>${num(c.total)}</b>.</span>` : ''}
    ${switches(ctx, 'device', c.id, shownOn(c))}
    <div class="acts left">${form(ctx, 'toggle', c.id, c.active ? 'Apagar' : 'Activar', c.active ? '' : 'main')}<a href="${EDITOR}?id=${c.id}">Editar</a><a href="/?aviso=${c.id}" ${VIEW} data-title="${esc(c.name)}">Ver en la web</a>${form(ctx, 'duplicate', c.id, 'Duplicar')}${form(ctx, 'delete', c.id, 'Borrar', 'del')}</div></div></div>`).join('')}</div>
  ${rows.length ? '' : `<div class="card"><h2>Aún no hay campañas</h2><p>Empieza por una plantilla, cambia los textos y actívala.</p><p style="margin-bottom:0">${btn('Crear la primera', { href: EDITOR, ic: 'plus' })}</p></div>`}
  ${days.length ? `<div class="card scroll" id="por-dias"><h2>Por días, últimos 30</h2><table><tr><th>Día</th><th>La ven</th><th>La pulsan</th><th>Dejan su email</th><th>Confirman</th><th>La cierran</th></tr>${days.map((d) => `<tr><td>${d.d}</td><td>${num(d.view)}</td><td>${num(d.click)} <span class="mut">${pct(d.click, d.view)}</span></td><td>${num(d.sent)}</td><td>${num(d.confirm)}</td><td>${num(d.close)}</td></tr>`).join('')}</table><p class="mut" style="margin:10px 0 0">Son veces, no personas: quien vuelve a entrar cuenta otra vez. Solo se cuenta a quien acepta las cookies, salvo «Apuntados en total», que son todos.</p></div>` : ''}
  ${gone.length ? `<details class="card"><summary>Borradas (${gone.length})</summary><table data-nosort>${gone.map((c) => `<tr><td>${esc(c.name)}</td><td class="acts">${form(ctx, 'restore', c.id, 'Recuperar')}</td></tr>`).join('')}</table></details>` : ''}`;
  }

  async function editor(pool, ctx) {
    const c = ctx.query.id ? await get(pool, ctx.query.id) : null;
    if (ctx.query.id && !c) return head('Esa campaña no existe', { back: [PATH, 'Campañas'], sub: 'Puede que la hayas borrado. Las borradas se recuperan al final de la lista.' });
    const [files, pics] = await Promise.all([
      pool.query('SELECT id, name, ext, size FROM web_campaign_media ORDER BY created_at DESC LIMIT 300'),
      pool.query(`SELECT DISTINCT ON (image) image, subject FROM email_templates WHERE image LIKE '/email/%' AND NOT discarded ORDER BY image`)
    ]);
    const data = {
      csrf: ctx.session.csrf, id: c ? String(c.id) : '', name: c?.name || '', design: c ? cleanDesign(c.design) : null, rules: cleanRules(c?.rules), from: c?.starts_on || '', to: c?.ends_on || '', active: Boolean(c?.active),
      path: PATH, maxFile: MAX_FILE, files: files.rows.map((f) => ({ src: `/avisos/m/${f.id}.${f.ext}`, name: f.name, size: f.size })), pics: pics.rows.map((p) => ({ src: p.image, name: p.subject }))
    };
    return `<div id="cp-ed" data-ed="${esc(JSON.stringify(data))}"><noscript>Activa JavaScript para usar el compositor.</noscript></div>`;
  }

  /** Respuestas para el compositor, sin recargar la página. */
  async function save(pool, ctx, res) {
    const b = ctx.body, name = String(b.name || '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Campaña sin nombre';
    const design = cleanDesign(b.design), rules = cleanRules(b.rules), { from, to } = cleanDates(b.from, b.to), id = campaignId(b.id);
    const old = id ? await get(pool, id) : null;
    if (b.id && !old) return res.status(404).json({ ok: false, error: 'Esa campaña ya no existe.' });
    const on = b.activate === true, bad = on || old?.active ? problems(design, rules) : [];
    if (bad.length) return res.status(400).json({ ok: false, error: bad.join(' ') });
    const values = [name, JSON.stringify(design), JSON.stringify(rules), from, to, on];
    const { rows: [r] } = old
      ? await pool.query(`UPDATE web_campaigns SET name = $1, design = $2, rules = $3, starts_on = $4, ends_on = $5, activated_at = CASE WHEN $6 AND NOT active THEN now() ELSE activated_at END, active = active OR $6, updated_at = now() WHERE id = $7 RETURNING id, active`, [...values, id])
      : await pool.query(`INSERT INTO web_campaigns (name, design, rules, starts_on, ends_on, active, activated_at) VALUES ($1, $2, $3, $4, $5, $6, CASE WHEN $6 THEN now() END) RETURNING id, active`, values);
    await audit(pool, ctx.session, old ? 'web_campaign_updated' : 'web_campaign_created', { id: String(r.id), name, active: r.active }, ctx.ip);
    return res.status(200).json({ ok: true, id: String(r.id), active: r.active });
  }

  async function upload(pool, ctx, res) {
    const b = ctx.body, ext = Buffer.isBuffer(b) && b.length <= MAX_FILE ? sniff(b) : null;
    if (!ext) return res.status(400).json({ ok: false, error: 'Ese archivo no vale. Usa una foto (JPG, PNG, WebP), un GIF o un vídeo MP4 o WebM de hasta 4,4 MB.' });
    const id = crypto.randomBytes(12).toString('hex'), name = String(ctx.query.name || '').replace(/[\u0000-\u001f]/g, '').slice(0, 120);
    await pool.query('INSERT INTO web_campaign_media (id, name, ext, size, bytes) VALUES ($1, $2, $3, $4, $5)', [id, name, ext, b.length, b]);
    await audit(pool, ctx.session, 'web_campaign_file_added', { id, name, type: MIME[ext], size: b.length }, ctx.ip);
    return res.status(200).json({ ok: true, file: { src: `/avisos/m/${id}.${ext}`, name, size: b.length } });
  }

  async function removeFile(pool, ctx, res) {
    const id = /^\/avisos\/m\/([a-f0-9]{24})\.\w+$/.exec(String(ctx.body.src || ''))?.[1];
    if (!id) return res.status(400).json({ ok: false, error: 'Ese archivo no existe.' });
    const { rows: [used] } = await pool.query('SELECT name FROM web_campaigns WHERE strpos(design::text, $1) > 0 LIMIT 1', [id]);
    if (used) return res.status(400).json({ ok: false, error: `No se puede borrar: lo usa la campaña «${used.name}».` });
    await pool.query('DELETE FROM web_campaign_media WHERE id = $1', [id]);
    await audit(pool, ctx.session, 'web_campaign_file_deleted', { id }, ctx.ip);
    return res.status(200).json({ ok: true });
  }

  /** Para verla en la web antes de activarla (/?aviso=ID). Solo con la sesión del panel. */
  async function data(pool, ctx, res) {
    const c = await get(pool, ctx.query.id);
    return c ? res.status(200).json({ id: String(c.id), design: cleanDesign(c.design), rules: cleanRules(c.rules) }) : res.status(404).json({ ok: false });
  }

  const change = (sql, action, done) => async (pool, ctx) => {
    const id = campaignId(ctx.body.id), r = id ? await pool.query(sql, [id]) : { rowCount: 0 };
    if (!r.rowCount) return [PATH, 'e', 'Esa campaña no existe.'];
    await audit(pool, ctx.session, action, { id }, ctx.ip);
    return [PATH, 'm', done];
  };
  const actions = {
    async 'campaigns/toggle'(pool, ctx) {
      const c = await get(pool, ctx.body.id);
      if (!c) return [PATH, 'e', 'Esa campaña no existe.'];
      const bad = c.active ? [] : problems(cleanDesign(c.design), cleanRules(c.rules));
      if (bad.length) return [`${EDITOR}?id=${c.id}`, 'e', bad.join(' ')];
      await pool.query('UPDATE web_campaigns SET active = NOT active, activated_at = CASE WHEN active THEN activated_at ELSE now() END, updated_at = now() WHERE id = $1', [c.id]);
      await audit(pool, ctx.session, c.active ? 'web_campaign_off' : 'web_campaign_on', { id: String(c.id), name: c.name }, ctx.ip);
      return [PATH, 'm', c.active ? 'Campaña apagada. Deja de salir en un minuto.' : 'Campaña activada. Sale en la web en un minuto.'];
    },
    async 'campaigns/device'(pool, ctx) {
      const c = await get(pool, ctx.body.id), k = ctx.body.device;
      if (!c || !['d', 'm'].includes(k)) return [PATH, 'e', 'Esa campaña no existe.'];
      const on = shownOn(c); on[k] = !on[k];
      const active = on.d || on.m, rules = { ...cleanRules(c.rules), ...(active ? { devices: on.d && on.m ? 'todos' : on.d ? 'd' : 'm' } : {}) };
      const bad = active && !c.active ? problems(cleanDesign(c.design), rules) : [];
      if (bad.length) return [`${EDITOR}?id=${c.id}`, 'e', bad.join(' ')];
      await pool.query('UPDATE web_campaigns SET rules = $2, active = $3, activated_at = CASE WHEN $3 AND NOT active THEN now() ELSE activated_at END, updated_at = now() WHERE id = $1', [c.id, JSON.stringify(rules), active]);
      await audit(pool, ctx.session, 'web_campaign_device', { id: String(c.id), name: c.name, ...on }, ctx.ip);
      return [PATH, 'm', `«${c.name}» ${on[k] ? 'activada' : 'apagada'} en el ${k === 'm' ? 'móvil' : 'ordenador'}. Se nota en un minuto.`];
    },
    async 'campaigns/guide'(pool, ctx) {
      const k = ctx.body.device, on = await guideSwitch(pool);
      if (!['d', 'm'].includes(k)) return [PATH, 'e', 'No se ha podido cambiar.'];
      on[k] = !on[k];
      await pool.query('INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()', [GUIDE_KEY, JSON.stringify(on)]);
      await audit(pool, ctx.session, 'guide_popup', on, ctx.ip);
      return [PATH, 'm', `Ventana «${POPUP_COPY.title}» ${on[k] ? 'activada' : 'apagada'} en el ${k === 'm' ? 'móvil' : 'ordenador'}. Se nota en un minuto.`];
    },
    'campaigns/duplicate': change(`INSERT INTO web_campaigns (name, design, rules) SELECT left(name, 72) || ' (copia)', design, rules FROM web_campaigns WHERE id = $1 AND deleted_at IS NULL`, 'web_campaign_duplicated', 'Copia creada, apagada.'),
    'campaigns/delete': change('UPDATE web_campaigns SET deleted_at = now(), active = false WHERE id = $1 AND deleted_at IS NULL', 'web_campaign_deleted', 'Campaña borrada. Puedes recuperarla al final de la página.'),
    'campaigns/restore': change('UPDATE web_campaigns SET deleted_at = NULL WHERE id = $1', 'web_campaign_restored', 'Campaña recuperada, apagada.')
  };

  return { views: { campaigns: list, 'campaigns/editor': editor }, actions, json: { 'campaigns/save': save, 'campaigns/upload': upload, 'campaigns/file-delete': removeFile }, data };
}
