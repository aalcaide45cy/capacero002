// src/campaign/editor.js - Compositor de campañas del panel (/admin/campaigns/editor) y miniaturas de la lista.
// Se compila aparte, a dist/panel/campanas.js (scripts/build-campaigns.js). La campaña la dibuja render.js, el mismo código que la web.
import * as M from './model.js';
import { BLANK, TEMPLATES } from './templates.js';
import { loadFonts, particleColors, renderCampaign, startParticles } from './render.js';
import { SCENE_CSS, sceneSvg } from './scenes.js';

const ICON = {
  tpl: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18M9 9v11"/>', texto: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>', boton: '<rect x="3" y="8" width="18" height="9" rx="4.5"/><path d="M9 12.5h6"/>',
  imagen: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/>', video: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5v5l4.5-2.5z"/>',
  escena: '<path d="M5 3v18M19 3v18M5 5h14M10 5v4h4V5M12 9v2M8 19v-3h8v3M4 21h16"/>', forma: '<circle cx="8.5" cy="9" r="5.5"/><rect x="11" y="11" width="10" height="10" rx="2"/>',
  undo: '<path d="M8 5 4 9l4 4"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', redo: '<path d="m16 5 4 4-4 4"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>', play: '<path d="M7 4.5v15l12-7.5z"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', off: '<path d="M4 4l16 16M9.5 5.5A10 10 0 0 1 12 5c6.4 0 10 7 10 7a18 18 0 0 1-3 3.8M6 7.5C3.5 9.3 2 12 2 12s3.6 7 10 7a10 10 0 0 0 4-.8"/>'
};
const TYPE = { texto: 'Texto', boton: 'Botón', imagen: 'Foto', video: 'Vídeo', escena: 'Animación', forma: 'Forma' };
const PALETTE = ['#ffffff', '#111111', '#0b1220', '#2575c4', '#22d3ee', '#10b981', '#facc15', '#fb923c', '#ef4444', '#ec4899', '#8b5cf6'];
const icon = (k) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

/** h('button.sec', { onclick }, hijos…). Los textos entran siempre como texto; html solo se usa con iconos propios. */
function h(spec, props, ...kids) {
  const [tag, ...cls] = spec.split('.'), n = document.createElement(tag || 'div');
  if (cls.length) n.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'html') n.innerHTML = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'style') Object.assign(n.style, v);
    else if (['value', 'checked', 'disabled', 'hidden'].includes(k)) n[k] = v; else n.setAttribute(k, v === true ? '' : v);
  }
  if (tag === 'button' && !n.hasAttribute('type')) n.type = 'button';
  n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return n;
}
const clone = (v) => JSON.parse(JSON.stringify(v));

/** Miniatura quieta de una campaña dentro de node, centrada y a su tamaño. */
function thumb(node, design, dev = 'd') {
  const { w, h: high } = design.card[dev], k = Math.min((node.clientWidth - 40) / w, (node.clientHeight - 44) / high, 1);
  const { host, root } = renderCampaign(design, dev, { k, edit: true, quiet: true });
  root.querySelector('.x').remove(); // a este tamaño taparía el título
  Object.assign(host.style, { position: 'absolute', left: `${(node.clientWidth - w * k) / 2}px`, top: `${(node.clientHeight - high * k) / 2}px` });
  node.querySelector(':scope > .ce-th')?.remove();
  host.className = 'ce-th'; node.append(host); loadFonts(design);
}
// Este navegador es el de quien lleva el panel: la web le enseña las campañas aunque ya se haya apuntado (SiteCampaign.jsx).
try { localStorage.setItem('capacero_panel', '1'); } catch { /* sin almacenamiento se comporta como un visitante */ }

for (const n of document.querySelectorAll('[data-thumb]')) { try { thumb(n, M.cleanDesign(JSON.parse(n.dataset.thumb))); } catch (e) { console.error(e); } }

const root = document.getElementById('cp-ed');
if (root) start(root, JSON.parse(root.dataset.ed));

function start(el, D) {
  const S = { id: D.id, name: D.name, design: D.design || clone(BLANK), rules: D.rules, from: D.from, to: D.to, active: D.active };
  let dev = 'd', sel = null, tab = 'win', view = null, playing = false, stopFx = () => {}, dirty = false, editing = false, checkMobile = false, last = '';
  const snap = () => JSON.stringify({ name: S.name, design: S.design, rules: S.rules, from: S.from, to: S.to });
  let past = [snap()], at = 0, stamp = { key: '', t: 0 };
  const cur = () => S.design.items.find((i) => i.id === sel) || null;

  // ---------- Marco ----------
  const say = (t, bad) => { document.querySelector('.toast')?.remove(); const n = h(`div.toast${bad ? '.err' : ''}`, { role: 'status' }, t); (document.querySelector('dialog[open]') || document.body).append(n); setTimeout(() => n.remove(), bad ? 6500 : 2600); };
  const nameIn = h('input', { value: S.name, maxlength: 80, placeholder: 'Nombre de la campaña', 'aria-label': 'Nombre de la campaña (solo lo ves tú)', oninput: () => { S.name = nameIn.value; commit('name'); } });
  const bUndo = h('button.sec.ce-ic', { html: icon('undo'), title: 'Deshacer (Ctrl+Z)', 'aria-label': 'Deshacer', onclick: () => travel(-1) });
  const bRedo = h('button.sec.ce-ic', { html: icon('redo'), title: 'Rehacer (Ctrl+Y)', 'aria-label': 'Rehacer', onclick: () => travel(1) });
  const segs = { d: h('button', { onclick: () => setDev('d') }, 'Ordenador'), m: h('button', { onclick: () => setDev('m') }, 'Móvil') };
  const state = h('span.ce-state', { role: 'status' }), bSave = h('button.sec', { onclick: () => save(false) }), bOn = h('button', { onclick: () => save(true) });
  const adds = h('div.ce-add', {}, h('button.wide', { onclick: openTemplates, html: `${icon('tpl')}Plantillas` }), Object.keys(TYPE).map((t) => h('button', { 'data-add': t, onclick: () => add(t), html: `${icon(t)}${TYPE[t]}` })));
  const layers = h('ul.ce-lay'), panel = h('div'), stageBox = h('div.ce-box'), dim = h('div.ce-dim'), fx = h('div', { style: { position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '3' } });
  const tip = h('div.ce-tip', {}, 'Arrastra para mover · doble clic para escribir · flechas para afinar');
  const canvas = h('div.ce-c', { tabindex: 0, 'aria-label': 'Diseño de la campaña' }, h('div.ce-pg', {}, h('i'), h('b', {}, Array.from({ length: 24 }, () => h('i')))), dim, stageBox, fx, tip);
  el.replaceChildren(
    h('div.ce-top', {}, h('a.back', { href: D.path, html: `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Campañas` }), nameIn, h('div.ce-seg', { role: 'group', 'aria-label': 'Diseño para' }, segs.d, segs.m), bUndo, bRedo,
      h('span.gap'), state, h('button.sec', { onclick: play, title: 'Reproduce las entradas y los efectos' }, 'Ver efectos'), h('button.sec', { onclick: openWeb }, 'Ver en la web'), bSave, bOn),
    h('div.ce-body', {}, h('div.ce-l', {}, h('h3', {}, 'Añadir'), adds, h('h3', {}, 'Capas'), layers), canvas, h('div.ce-r', {}, panel)));

  // ---------- Cambios, deshacer y guardar ----------
  /** key: los cambios seguidos en el mismo campo se deshacen de una vez. */
  function commit(key = '') {
    const s = snap(); if (s === past[at]) return;
    if (playing) { playing = false; stopFx(); }
    const same = key && key === stamp.key && Date.now() - stamp.t < 900 && at === past.length - 1 && at > 0;
    if (same) past[at] = s; else { past = past.slice(0, at + 1).slice(-120); past.push(s); at = past.length - 1; }
    stamp = { key, t: Date.now() }; dirty = true; marks();
  }
  function travel(step) {
    if (!past[at + step]) return; at += step; Object.assign(S, JSON.parse(past[at])); stamp.key = ''; dirty = true;
    nameIn.value = S.name; if (!cur()) { sel = null; if (tab === 'item') tab = 'win'; } draw(); props();
  }
  function marks() {
    bUndo.disabled = at === 0; bRedo.disabled = at >= past.length - 1;
    state.textContent = dirty ? 'Sin guardar' : S.id ? (S.active ? 'Guardada · en la web' : 'Guardada') : '';
    bSave.textContent = S.active ? 'Guardar y publicar' : 'Guardar'; bSave.className = S.active ? '' : 'sec'; bOn.hidden = S.active; bOn.textContent = 'Activar en la web';
    for (const k of ['d', 'm']) segs[k].setAttribute('aria-pressed', dev === k); segs.m.classList.toggle('dot', checkMobile && dev === 'd'); segs.m.title = checkMobile ? 'Has cambiado el diseño: revisa cómo queda en el móvil' : '';
  }
  async function send(url, body, type = 'application/json') {
    let r; try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': type, 'X-CSRF': D.csrf }, body: type === 'application/json' ? JSON.stringify(body) : body }); } catch { throw new Error('No hay conexión. Inténtalo de nuevo.'); }
    const j = await r.json().catch(() => null); if (!r.ok || !j?.ok) throw new Error(j?.error || (r.status === 413 ? 'Pesa demasiado.' : 'No se ha podido guardar. Recarga la página e inténtalo de nuevo.')); return j;
  }
  async function save(activate) {
    if (activate) { const bad = M.problems(S.design, S.rules); if (bad.length) return say(bad.join(' '), true); }
    const sent = snap(); bSave.disabled = bOn.disabled = true;
    try {
      const j = await send(`${D.path}/save`, { id: S.id, ...JSON.parse(sent), activate });
      S.id = j.id; S.active = j.active; dirty = snap() !== sent; history.replaceState(null, '', `${D.path}/editor?id=${j.id}`);
      say(activate ? 'Activada. Sale en la web en un minuto.' : S.active ? 'Guardada. El cambio se ve en un minuto.' : 'Guardada');
    } catch (e) { say(e.message, true); }
    bSave.disabled = bOn.disabled = false; marks(); return !dirty;
  }
  addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  // ---------- Lienzo ----------
  const zoom = () => { const c = S.design.card[dev]; return Math.max(0.1, Math.min((canvas.clientWidth - 70) / c.w, (canvas.clientHeight - 110) / c.h, 1.3)); };
  function draw() {
    if (editing) return;
    const c = S.design.card[dev], k = zoom();
    view = renderCampaign(S.design, dev, { k, edit: true, quiet: !playing });
    view.host.style.position = 'absolute'; view.host.style.inset = '0';
    Object.assign(stageBox.style, { width: `${c.w * k}px`, height: `${c.h * k}px`, left: `${(canvas.clientWidth - c.w * k) / 2}px`, top: `${(canvas.clientHeight - c.h * k) / 2 - 8}px` });
    stageBox.replaceChildren(view.host); dim.style.opacity = S.design.win.dim / 100 * 0.8;
    loadFonts(S.design).then(frame); frame(); drawLayers(); marks();
  }
  const nodeOf = (id) => view.stage.querySelector(`[data-id="${id}"]`);
  /** Medidas reales: el alto de un texto depende de sus líneas. */
  function rect(id) { const n = nodeOf(id), it = S.design.items.find((i) => i.id === id); if (!n || !it) return null; return { x: n.offsetLeft, y: n.offsetTop, w: n.offsetWidth, h: n.offsetHeight, rot: it.rot }; }
  const over = (cls, r) => h(cls, { style: { left: `${r.x * view.k}px`, top: `${r.y * view.k}px`, width: `${r.w * view.k}px`, height: `${r.h * view.k}px`, transform: r.rot ? `rotate(${r.rot}deg)` : '' } });
  const CURSOR = { n: 'ns', s: 'ns', e: 'ew', w: 'ew', ne: 'nesw', sw: 'nesw', nw: 'nwse', se: 'nwse' };
  function frame() {
    stageBox.querySelectorAll('.ce-sel,.ce-g,.ce-hov').forEach((n) => n.remove());
    const it = cur(), r = it && rect(sel); if (!r || editing || playing) return;
    const box = over('div.ce-sel', r);
    for (const d of it.type === 'texto' ? ['e', 'w', 'ne', 'nw', 'se', 'sw'] : Object.keys(CURSOR)) {
      box.append(h('i', { style: { left: d.includes('w') ? '0' : d.includes('e') ? '100%' : '50%', top: d.includes('n') ? '0' : d.includes('s') ? '100%' : '50%', cursor: `${CURSOR[d]}-resize` }, onpointerdown: (e) => resize(e, d) }));
    }
    stageBox.append(box);
  }
  const point = (e) => { const b = stageBox.getBoundingClientRect(); return { x: (e.clientX - b.left) / view.k, y: (e.clientY - b.top) / view.k }; };
  function hit(e) { return e.composedPath().find((n) => n.dataset?.id && n.classList?.contains('it'))?.dataset.id || null; }
  const inside = (p, r) => { const a = -r.rot * Math.PI / 180, cx = r.x + r.w / 2, cy = r.y + r.h / 2, dx = p.x - cx, dy = p.y - cy; return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= r.w / 2 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= r.h / 2; };
  function follow(e, move, end) {
    const go = (x) => move(x), up = () => { removeEventListener('pointermove', go); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); end(); };
    addEventListener('pointermove', go); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
  /** Se pega al centro, a los bordes y a los demás elementos. */
  function magnet(r) {
    const c = S.design.card[dev], xs = [0, c.w / 2, c.w], ys = [0, c.h / 2, c.h], lim = 6 / view.k, out = { x: r.x, y: r.y };
    for (const o of S.design.items) { if (o.id === sel || o[dev].hide) continue; const q = rect(o.id); if (q && !q.rot) { xs.push(q.x, q.x + q.w / 2, q.x + q.w); ys.push(q.y, q.y + q.h / 2, q.y + q.h); } }
    const best = (list, p, size) => { let b = null; for (const v of list) for (const f of [0, 0.5, 1]) { const d = v - (p + size * f); if (Math.abs(d) < lim && (!b || Math.abs(d) < Math.abs(b.d))) b = { d, v }; } return b; };
    const bx = best(xs, r.x, r.w), by = best(ys, r.y, r.h); stageBox.querySelectorAll('.ce-g').forEach((n) => n.remove());
    if (bx) { out.x += bx.d; stageBox.append(h('div.ce-g.v', { style: { left: `${bx.v * view.k}px` } })); } if (by) { out.y += by.d; stageBox.append(h('div.ce-g.h', { style: { top: `${by.v * view.k}px` } })); }
    return out;
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || editing || e.target.closest?.('.ce-sel')) return;
    still();
    canvas.focus({ preventScroll: true });
    const p = point(e), top = hit(e), r0 = sel && rect(sel), keep = r0 && inside(p, r0);
    if (!keep) { if (!top) { choose(null); return; } choose(top); }
    const it = cur(), r = rect(sel), n = nodeOf(sel); let moved = false; if (!r) return;
    follow(e, (x) => {
      const q = point(x); if (!moved && Math.hypot(q.x - p.x, q.y - p.y) * view.k < 4) return; moved = true;
      const to = x.altKey ? { x: r.x + q.x - p.x, y: r.y + q.y - p.y } : magnet({ ...r, x: r.x + q.x - p.x, y: r.y + q.y - p.y });
      it[dev].x = Math.round(to.x); it[dev].y = Math.round(to.y); n.style.left = `${it[dev].x}px`; n.style.top = `${it[dev].y}px`;
      const b = stageBox.querySelector('.ce-sel'); if (b) { b.style.left = `${it[dev].x * view.k}px`; b.style.top = `${it[dev].y * view.k}px`; }
    }, () => { stageBox.querySelectorAll('.ce-g').forEach((g) => g.remove()); if (moved) { commit(); props(); } else if (keep && top && top !== sel) choose(top); });
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.buttons || editing || playing) return; const id = hit(e); stageBox.querySelector('.ce-hov')?.remove(); canvas.style.cursor = id ? 'move' : '';
    if (id && id !== sel) { const r = rect(id); if (r) stageBox.append(over('div.ce-hov', r)); }
  });
  function resize(e, d) {
    e.preventDefault(); e.stopPropagation();
    const it = cur(), o = it[dev], p = point(e), r = rect(sel), a = r.rot * Math.PI / 180, sx = d.includes('e') ? 1 : d.includes('w') ? -1 : 0, sy = d.includes('s') ? 1 : d.includes('n') ? -1 : 0, s0 = o.s;
    const ratio = sx && sy && it.type !== 'forma' && it.type !== 'boton', isText = it.type === 'texto';
    follow(e, (x) => {
      const q = point(x), dx = q.x - p.x, dy = q.y - p.y, lx = dx * Math.cos(-a) - dy * Math.sin(-a), ly = dx * Math.sin(-a) + dy * Math.cos(-a);
      let w = Math.max(12, r.w + lx * sx), high = Math.max(it.type === 'forma' ? 2 : 10, r.h + ly * sy);
      if (ratio || (sx && sy && x.shiftKey)) { const f = Math.max(12 / r.w, isText ? w / r.w : Math.max(w / r.w, high / r.h)); w = r.w * f; high = r.h * f; if (isText) o.s = Math.max(8, Math.min(220, Math.round(s0 * f * 10) / 10)); }
      const cx = r.x + r.w / 2 + ((w - r.w) / 2 * sx) * Math.cos(a) - ((high - r.h) / 2 * sy) * Math.sin(a), cy = r.y + r.h / 2 + ((w - r.w) / 2 * sx) * Math.sin(a) + ((high - r.h) / 2 * sy) * Math.cos(a);
      o.w = Math.round(w); if (!isText) o.h = Math.round(high); o.x = Math.round(cx - w / 2); o.y = Math.round(isText && !sy ? r.y : cy - high / 2); draw();
    }, () => { commit(); draw(); props(); });
  }
  canvas.addEventListener('dblclick', (e) => { const id = hit(e) || sel, it = S.design.items.find((i) => i.id === id); if (!it) return; if (it.type === 'texto' || it.type === 'boton') { choose(id); write(); } else if (it.type === 'imagen' || it.type === 'video') { choose(id); pickFile(it.type, (f) => { it.src = f.src; commit(); draw(); props(); }); } });
  function write() {
    const it = cur(), n = nodeOf(sel)?.querySelector('span'); if (!n) return;
    n.textContent = it.text; editing = true; frame(); stageBox.querySelectorAll('.ce-sel').forEach((x) => x.remove());
    n.contentEditable = 'true'; Object.assign(n.style, { outline: 'none', userSelect: 'text', webkitUserSelect: 'text', cursor: 'text', minWidth: '20px', whiteSpace: 'pre-wrap' });
    n.focus(); const rg = document.createRange(); rg.selectNodeContents(n); const s = getSelection(); s.removeAllRanges(); s.addRange(rg);
    n.addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
    n.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') n.blur(); else if (e.key === 'Enter') { e.preventDefault(); document.execCommand('insertLineBreak'); } });
    n.addEventListener('pointerdown', (e) => e.stopPropagation());
    n.addEventListener('blur', () => { editing = false; it.text = n.innerText.replace(/\n$/, '').slice(0, 600); commit(); draw(); props(); }, { once: true });
  }
  addEventListener('keydown', (e) => {
    if (editing || document.querySelector('dialog[open]')) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName), mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
    if (mod && key === 's') { e.preventDefault(); save(false); return; }
    if (typing) return;
    if (mod && (key === 'z' || key === 'y')) { e.preventDefault(); travel(key === 'y' || e.shiftKey ? 1 : -1); return; }
    const it = cur(); if (!it) return;
    if (mod && key === 'd') { e.preventDefault(); duplicate(); } else if (key === 'delete' || key === 'backspace') { e.preventDefault(); remove(); } else if (key === 'escape') choose(null);
    else if (key.startsWith('arrow') && document.activeElement === canvas) { e.preventDefault(); const n = e.shiftKey ? 10 : 1; it[dev].x += key === 'arrowleft' ? -n : key === 'arrowright' ? n : 0; it[dev].y += key === 'arrowup' ? -n : key === 'arrowdown' ? n : 0; commit(`mv${sel}`); draw(); props(); }
  });
  new ResizeObserver(() => { const s = `${canvas.clientWidth}x${canvas.clientHeight}`; if (s !== last) { last = s; draw(); } }).observe(canvas);

  function setDev(v) { dev = v; if (v === 'm') checkMobile = false; draw(); props(); }
  /** Al tocar algo se acaba la reproducción de los efectos. */
  function still() { if (playing) { playing = false; stopFx(); draw(); } }
  function choose(id) { if (id) still(); sel = id; if (id) tab = 'item'; else if (tab === 'item') tab = 'win'; frame(); drawLayers(); props(); }
  function play() { stopFx(); playing = true; draw(); stopFx = startParticles(S.design.win.particles, fx, particleColors(S.design)); }

  // ---------- Añadir, duplicar, ordenar ----------
  const FRESH = {
    texto: { text: 'Escribe aquí', d: { w: 320, h: 40, s: 32 }, m: { w: 300, h: 40, s: 26 }, weight: 800 },
    boton: { text: 'Quiero la guía', d: { w: 260, h: 58, s: 19 }, m: { w: 300, h: 56, s: 19 }, weight: 800, radius: 14, bg: '#2575c4', bg2: '#22d3ee' },
    imagen: { d: { w: 260, h: 200 }, m: { w: 200, h: 154 }, radius: 12 }, video: { d: { w: 320, h: 180 }, m: { w: 300, h: 169 }, radius: 12 },
    escena: { d: { w: 220, h: 220 }, m: { w: 150, h: 150 } }, forma: { d: { w: 140, h: 140 }, m: { w: 110, h: 110 }, radius: 16, bg: '#facc15' }
  };
  function insert(type, more = {}, size = null) {
    if (S.design.items.length >= M.MAX_ITEMS) return say(`Como mucho, ${M.MAX_ITEMS} elementos.`, true);
    const f = clone(FRESH[type]), shift = (S.design.items.length % 5) * 10;
    for (const k of ['d', 'm']) { const c = S.design.card[k], b = f[k]; if (size) { const z = Math.min(b.w / size.w, (c.h * 0.7) / size.h); b.w = Math.round(size.w * z); b.h = Math.round(size.h * z); } b.w = Math.min(b.w, c.w - 24); b.x = Math.round((c.w - b.w) / 2) + shift; b.y = Math.round((c.h - b.h) / 2) + shift; }
    const it = M.cleanDesign({ items: [{ id: M.newId(), type, ...f, ...more }] }).items[0];
    S.design.items.push(it); if (dev === 'd') checkMobile = true; commit(); draw(); choose(it.id); canvas.focus({ preventScroll: true });
  }
  function add(type) {
    if (type === 'imagen' || type === 'video') return pickFile(type, (f, size) => insert(type, { src: f.src }, size));
    if (type === 'escena') return pickScene((scene) => insert('escena', { scene }));
    insert(type);
  }
  const duplicate = () => { const it = clone(cur()); it.id = M.newId(); for (const k of ['d', 'm']) { it[k].x += 16; it[k].y += 16; } S.design.items.push(it); commit(); draw(); choose(it.id); };
  const remove = () => { S.design.items = S.design.items.filter((i) => i.id !== sel); sel = null; commit(); draw(); choose(null); };
  const shiftTo = (id, to) => { const l = S.design.items, i = l.findIndex((x) => x.id === id); if (i < 0) return; l.splice(Math.max(0, Math.min(l.length - 1, to)), 0, l.splice(i, 1)[0]); commit(); draw(); };
  const label = (it) => (it.text ? it.text.replace(/\s+/g, ' ') : it.type === 'escena' ? M.SCENES[it.scene] : it.type === 'forma' ? M.SHAPES[it.shape] : it.alt || TYPE[it.type]);
  function drawLayers() {
    layers.replaceChildren(...[...S.design.items].reverse().map((it) => {
      const off = it[dev].hide, li = h(`li${it.id === sel ? '.on' : ''}${off ? '.off' : ''}`, { draggable: true },
        h('button', { title: 'Arrastra para ponerlo delante o detrás', onclick: () => choose(it.id), html: icon(it.type) }, h('span', {}, label(it))),
        h('button', { html: icon(off ? 'off' : 'eye'), title: off ? 'Mostrar aquí' : `Ocultar en ${dev === 'm' ? 'el móvil' : 'el ordenador'}`, 'aria-label': off ? 'Mostrar' : 'Ocultar', onclick: () => { if (off) delete it[dev].hide; else it[dev].hide = true; commit(); draw(); props(); } }));
      li.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/x-capa', it.id)); li.addEventListener('dragover', (e) => { e.preventDefault(); li.classList.add('over'); }); li.addEventListener('dragleave', () => li.classList.remove('over'));
      li.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); const id = e.dataTransfer.getData('text/x-capa'); if (id && id !== it.id) shiftTo(id, S.design.items.indexOf(it)); });
      return li;
    }));
    if (!S.design.items.length) layers.append(h('li.mut', {}, 'Todavía no hay nada.'));
  }
  /** Coloca el diseño del móvil: la foto o animación más grande arriba, después los textos y los botones, uno debajo de otro. */
  function autoMobile() {
    const d = S.design, W = d.card.m.w, area = (i) => i.d.w * i.d.h, byY = (a, b) => a.d.y - b.d.y, pics = d.items.filter((i) => ['imagen', 'video', 'escena'].includes(i.type) && !i.d.hide).sort((a, b) => area(b) - area(a));
    for (const it of d.items) { it.m.hide = true; if (it.type === 'texto') Object.assign(it.m, { w: W - 40, s: Math.max(15, Math.min(34, Math.round(it.d.s * 0.72))) }); }
    const tmp = clone(d); tmp.items.forEach((i) => { delete i.m.hide; }); const r = renderCampaign(tmp, 'm', { k: 1, edit: true, quiet: true }); r.host.style.cssText += ';position:fixed;left:-9999px;top:0'; document.body.append(r.host);
    const high = (i) => r.stage.querySelector(`[data-id="${i.id}"]`).offsetHeight; let y = 20;
    if (pics[0]) { const p = pics[0], z = Math.min((W - 90) / p.d.w, 190 / p.d.h); Object.assign(p.m, { w: Math.round(p.d.w * z), h: Math.round(p.d.h * z) }); p.m.x = Math.round((W - p.m.w) / 2); p.m.y = y; delete p.m.hide; y += p.m.h + 16; }
    for (const it of d.items.filter((i) => i.type === 'texto' && !i.d.hide && !i.rot).sort(byY)) { it.m.x = 20; it.m.y = y; delete it.m.hide; y += high(it) + 12; }
    for (const it of d.items.filter((i) => i.type === 'boton' && !i.d.hide).sort(byY)) { Object.assign(it.m, { x: 20, y: y + 6, w: W - 40, h: 56, s: Math.min(20, it.d.s) }); delete it.m.hide; y += 74; }
    r.host.remove(); d.card.m.h = Math.min(900, Math.max(60, y + 14)); commit(); sel = null; draw(); choose(null); say('Colocado. Los adornos quedan ocultos en el móvil: enséñalos desde Capas.');
  }

  // ---------- Campos ----------
  let uid = 0;
  const field = (name, node) => { const n = node.matches?.('input,select,textarea') ? node : null; if (n) n.id = `ce${++uid}`; return h('div', {}, h('label', n ? { for: n.id } : {}, name), node); };
  /** o: objeto que se cambia · k: campo. after: qué hacer además de redibujar. */
  const put = (o, k, v, key, after) => { o[k] = v; commit(key ? `${key}${k}` : ''); draw(); after?.(); };
  const area = (o, k, rows, max) => h('textarea', { rows, maxlength: max, value: o[k], oninput: (e) => put(o, k, e.target.value, sel) });
  const pick = (o, k, list, after) => h('select', { onchange: (e) => put(o, k, e.target.value, '', after) }, Object.entries(list).map(([v, l]) => { const x = h('option', { value: v }, Array.isArray(l) ? l[0] : l); x.selected = o[k] === v; return x; }));
  const check = (name, value, set) => h('label.chk', {}, h('input', { type: 'checkbox', checked: value, onchange: (e) => { set(e.target.checked); commit(); draw(); props(); } }), name);
  function range(o, k, min, max, step = 1, key = 'r') {
    const set = (v) => { if (v === '' || Number.isNaN(Number(v))) return; const n = Math.min(max, Math.max(min, Number(v))); a.value = n; if (document.activeElement !== b) b.value = n; put(o, k, n, key + (sel || '')); };
    const a = h('input', { type: 'range', min, max, step, 'aria-hidden': 'true', tabindex: -1, oninput: (e) => set(e.target.value) }), b = h('input', { type: 'number', min, max, step, oninput: (e) => set(e.target.value) }); a.value = b.value = o[k];
    return h('div.ce-rng', {}, a, b);
  }
  /** none: se puede dejar sin color. La transparencia que tuviera se conserva. */
  function tint(o, k, none = false) {
    const pickr = h('input', { type: 'color', value: (o[k] || '#000000').slice(0, 7), oninput: (e) => put(o, k, e.target.value + (o[k] || '').slice(7), sel || 'w') });
    const dots = h('div.ce-sw', {}, none && h('button.no', { title: 'Sin color', 'aria-label': 'Sin color', onclick: () => put(o, k, '') }), PALETTE.map((c) => h('button', { style: { background: c }, title: c, 'aria-label': `Color ${c}`, onclick: () => { pickr.value = c; put(o, k, c); } })));
    return h('div.ce-col', {}, pickr, dots);
  }
  const seg = (o, k, list, after) => h('div.ce-seg', {}, Object.entries(list).map(([v, l]) => h('button', { 'aria-pressed': String(o[k] === v), onclick: () => { put(o, k, v, '', after); props(); } }, l)));
  const two = (...n) => h('div.ce-two', {}, n);
  const actionFields = (a) => [field('Al pulsar', pick(a, 'type', M.ACTIONS, () => { if (a.type === 'url') a.url ||= ''; props(); })), a.type === 'url' && field('Dirección', h('input', { type: 'url', value: a.url || '', placeholder: 'https://… o /video/…', oninput: (e) => { a.url = e.target.value.trim(); commit('url'); }, onblur: (e) => { if (e.target.value && !M.link(e.target.value)) say('Esa dirección no vale. Tiene que empezar por https:// o por /', true); } })), a.type === 'guia' && h('p.mut', {}, 'Se abre ahí mismo el formulario de nombre y email. La guía le llega por correo al confirmar.')];

  function props() {
    if (tab === 'item' && !cur()) tab = 'win'; const scroll = panel.parentNode.scrollTop;
    const t = (k, l) => h('button', { 'aria-pressed': String(tab === k), disabled: k === 'item' && !cur(), onclick: () => { tab = k; props(); panel.parentNode.scrollTop = 0; } }, l);
    panel.replaceChildren(h('div.ce-seg.ce-tabs', {}, t('item', 'Elemento'), t('win', 'Ventana'), t('when', 'Cuándo sale')), ...(tab === 'item' ? itemPanel(cur()) : tab === 'win' ? winPanel() : whenPanel()).flat(3).filter(Boolean));
    panel.parentNode.scrollTop = scroll;
  }
  function itemPanel(it) {
    const o = it[dev], out = [h('div.ce-acts', {}, h('button.sec', { onclick: duplicate }, 'Duplicar'), h('button.sec', { onclick: () => shiftTo(sel, 99) }, 'Al frente'), h('button.sec', { onclick: () => shiftTo(sel, 0) }, 'Al fondo'), h('button.danger', { onclick: remove }, 'Quitar'))];
    const where = dev === 'm' ? 'en el móvil' : 'en el ordenador';
    if (o.hide) out.push(h('p.mut', {}, `Está oculto ${where}.`), h('button.sec', { onclick: () => { delete o.hide; commit(); draw(); props(); } }, 'Mostrar aquí'));
    if (it.type === 'texto' || it.type === 'boton') {
      out.push(field('Texto', area(it, 'text', it.type === 'texto' ? 3 : 1, 600)));
      if (it.type === 'boton') out.push(...actionFields(it.act));
      out.push(h('h3', {}, 'Letra'), two(field('Tipo', pick(it, 'font', M.FONTS)), field('Estilo', pick(it, 'look', M.LOOKS, props))), field(`Tamaño ${where}`, range(o, 's', 8, 160)), field('Grosor', range(it, 'weight', 100, 900, 100)),
        field('Color', tint(it, 'c')), !['liso', 'sombra'].includes(it.look) && field('Segundo color', tint(it, 'c2')), field('Alineación', seg(it, 'align', { left: 'Izquierda', center: 'Centro', right: 'Derecha' })), two(field('Entre líneas', h('input', { type: 'number', min: 0.8, max: 2.2, step: 0.05, value: it.lh, oninput: (e) => put(it, 'lh', Number(e.target.value) || 1.15, 'lh') })), field('Entre letras', h('input', { type: 'number', min: -5, max: 30, step: 0.5, value: it.ls, oninput: (e) => put(it, 'ls', Number(e.target.value) || 0, 'ls') }))),
        h('h3', {}, 'Fondo'), field('Color', tint(it, 'bg', it.type === 'texto')), (it.bg || it.type === 'boton') && field('Degradado hacia', tint(it, 'bg2', true)), field('Esquinas', range(it, 'radius', 0, 100)), field('Margen interior', range(it, 'pad', 0, 60)), it.type === 'boton' && check('Con sombra', it.shadow, (v) => { it.shadow = v; }));
    }
    if (it.type === 'imagen' || it.type === 'video') {
      const pic = h('button.ce-pic', { title: 'Cambiar', onclick: () => pickFile(it.type, (f) => { it.src = f.src; commit(); draw(); props(); }) }, it.src ? it.type === 'video' && h('video', { src: it.src, muted: true }) : 'Elegir'); if (it.src && it.type === 'imagen') pic.style.backgroundImage = `url("${it.src}")`;
      out.push(pic, h('p.mut', { style: { margin: '0' } }, 'Pulsa para cambiarla.'), field('Encaje', seg(it, 'fit', { cover: 'Rellenar', contain: 'Entera' })), field('Qué se ve (para quien no la ve)', h('input', { value: it.alt, maxlength: 200, oninput: (e) => put(it, 'alt', e.target.value, 'alt') })), field('Esquinas', range(it, 'radius', 0, 200)), field('Inclinación 3D', range(it, 'tilt', -45, 45)), check('Con sombra', it.shadow, (v) => { it.shadow = v; }));
    }
    if (it.type === 'escena') out.push(field('Animación', pick(it, 'scene', M.SCENES, props)), field('Color principal', tint(it, 'c')), field('Color secundario', tint(it, 'c2')));
    if (it.type === 'forma') out.push(field('Forma', pick(it, 'shape', M.SHAPES)), field('Color', tint(it, 'bg', true)), field('Degradado hacia', tint(it, 'bg2', true)), field('Esquinas', range(it, 'radius', 0, 200)), field('Borde', range(it, 'bw', 0, 20)), it.bw > 0 && field('Color del borde', tint(it, 'bc')), check('Con sombra', it.shadow, (v) => { it.shadow = v; }));
    out.push(h('h3', {}, 'Efectos'), field('Entrada', pick(it, 'enter', it.text === undefined ? Object.fromEntries(Object.entries(M.ITEM_ENTER).filter(([k]) => k !== 'maquina' && k !== 'palabras')) : M.ITEM_ENTER, play)), it.enter !== 'nada' && field('Espera antes de entrar (segundos)', range(it, 'delay', 0, 6, 0.1)), field('Movimiento continuo', pick(it, 'loop', M.ITEM_LOOP, play)),
      h('h3', {}, `Posición ${where}`), two(...[['x', 'Horizontal'], ['y', 'Vertical'], ['w', 'Ancho'], it.type !== 'texto' && ['h', 'Alto']].filter(Boolean).map(([k, l]) => field(l, h('input', { type: 'number', value: o[k], oninput: (e) => { if (e.target.value !== '') put(o, k, Number(e.target.value), 'box'); } })))),
      h('div.ce-acts', { style: { marginTop: '12px' } }, h('button.sec', { onclick: () => { const r = rect(sel); put(o, 'x', Math.round((S.design.card[dev].w - r.w) / 2)); props(); } }, 'Centrar en horizontal'), h('button.sec', { onclick: () => { const r = rect(sel); put(o, 'y', Math.round((S.design.card[dev].h - r.h) / 2)); props(); } }, 'Centrar en vertical')),
      field('Giro', range(it, 'rot', -180, 180)), field('Opacidad', range(it, 'op', 5, 100)));
    return out;
  }
  function winPanel() {
    const { win, card } = S.design, c = card[dev], bg = card.bg, where = dev === 'm' ? 'en el móvil' : 'en el ordenador', set = (p) => { win.pos[dev] = p; if (p.startsWith('tira') && c.h > 200) c.h = dev === 'm' ? 110 : 90; commit(); draw(); props(); };
    const cell = (p, txt = '', cls = '') => h(`button${cls}`, { 'aria-pressed': String(win.pos[dev] === p), title: M.POSITIONS[p], 'aria-label': M.POSITIONS[p], onclick: () => set(p) }, txt);
    const pos = win.pos[dev], cover = M.COVERS.includes(pos);
    return [h('h3', {}, `Sitio de la pantalla, ${where}`), h('div.ce-pos', {}, cell('tira-arriba', 'Tira arriba', '.all'), ['arriba-izq', 'arriba', 'arriba-der', 'izquierda', 'centro', 'derecha', 'abajo-izq', 'abajo', 'abajo-der'].map((p) => cell(p)), cell('tira-abajo', 'Tira abajo', '.all'), cell('completa', 'Pantalla completa', '.all')),
      h('p.mut', {}, `${M.POSITIONS[pos]}.${dev === 'm' && cover ? ' Ojo: Google puede bajar en sus resultados las páginas que en el móvil se tapan al llegar. «Abajo», con una ventana pequeña, no tiene ese problema.' : ''}`),
      dev === 'm' && h('button.sec', { style: { width: '100%' }, onclick: autoMobile }, 'Colocar solo para el móvil'),
      h('h3', {}, 'Efectos'), field('Entrada', pick(win, 'enter', M.WINDOW_ENTER, play)), field('Para llamar la atención', pick(win, 'loop', M.WINDOW_LOOP, play)), field('Por toda la pantalla', pick(win, 'particles', M.PARTICLES, play)), field('Oscurecer la web por detrás', range(win, 'dim', 0, 95)), check('Desenfocar la web por detrás', win.blur, (v) => { win.blur = v; }),
      h('h3', {}, 'Fondo de la ventana'), field('Tipo', pick(bg, 'type', { color: 'Un color', degradado: 'Degradado', imagen: 'Foto', nada: 'Transparente' }, () => { if (bg.type === 'imagen' && !bg.src) pickFile('imagen', (f) => { bg.src = f.src; commit(); draw(); props(); }); props(); })),
      bg.type === 'imagen' && [h('button.ce-pic', { style: { backgroundImage: bg.src ? `url("${bg.src}")` : '' }, onclick: () => pickFile('imagen', (f) => { bg.src = f.src; commit(); draw(); props(); }) }, bg.src ? '' : 'Elegir foto'), field('Oscurecer la foto', range(bg, 'shade', 0, 100))],
      bg.type !== 'nada' && field(bg.type === 'degradado' ? 'Desde' : bg.type === 'imagen' ? 'Color de la sombra' : 'Color', tint(bg, 'c1')), bg.type === 'degradado' && field('Hasta', tint(bg, 'c2')), ['degradado', 'imagen'].includes(bg.type) && field('Dirección', range(bg, 'angle', 0, 360, 5)),
      h('h3', {}, `Tamaño ${where}`), two(field('Ancho', h('input', { type: 'number', value: c.w, onchange: (e) => { c.w = Number(e.target.value); S.design = M.cleanDesign(S.design); commit(); draw(); props(); } })), field('Alto', h('input', { type: 'number', value: c.h, onchange: (e) => { c.h = Number(e.target.value); S.design = M.cleanDesign(S.design); commit(); draw(); props(); } }))),
      h('h3', {}, 'Bordes'), field('Esquinas', range(card, 'radius', 0, 80)), field('Borde', range(card, 'bw', 0, 20, 0.5)), field('Color del borde', tint(card, 'bc')), field('Resplandor', tint(card, 'glow', true)), check('Con sombra', card.shadow, (v) => { card.shadow = v; }), check('Dejar que los elementos sobresalgan', !card.clip, (v) => { card.clip = !v; }), field('Color de la X de cerrar', tint(win, 'x'))];
  }
  function whenPanel() {
    const r = S.rules, date = (k) => h('input', { type: 'date', value: S[k], onchange: (e) => { S[k] = e.target.value; commit(); } });
    return [h('h3', {}, 'Cuándo'), field('Momento', pick(r, 'when', M.WHEN, props)), r.when === 'entrar' && field('Segundos de espera', range(r, 'wait', 0, 60)), r.when === 'bajar' && field('Cuánto ha bajado (%)', range(r, 'scroll', 5, 95, 5)), r.when === 'salir' && h('p.mut', {}, 'En el ordenador, cuando lleva el ratón arriba para cerrar. En el móvil no se puede saber: sale a los 20 segundos.'),
      field('Se repite', pick(r, 'freq', M.FREQ)), two(field('Desde el día', date('from')), field('Hasta el día', date('to'))), h('p.mut', {}, 'Sin fechas, sale desde que la activas hasta que la apagas.'),
      h('h3', {}, 'Dónde y a quién'), field('Páginas', pick(r, 'pages', M.PAGES)), field('Aparatos', pick(r, 'devices', M.DEVICES)), check('También a quien ya se apuntó', r.signed, (v) => { r.signed = v; }),
      h('h3', {}, 'Al pulsar la ventana'), check('Se puede pulsar en cualquier sitio', r.whole, (v) => { r.whole = v; }), r.whole && actionFields(r.act), r.whole && h('p.mut', {}, 'Los botones hacen lo suyo aunque la ventana entera se pueda pulsar.'),
      h('p.mut', { style: { marginTop: '18px' } }, 'La primera vez que alguien entra, sale en cuanto contesta al aviso de cookies. Nunca tapa un vídeo que se está viendo.')];
  }

  // ---------- Ventanas: archivos, plantillas, animaciones y vista en la web ----------
  function dialog(title, cls = '') { const d = h(`dialog.ce-dlg${cls}`), head = h('header', {}, h('b', {}, title)), x = h('button.sec', { onclick: () => d.close() }, 'Cerrar'); head.append(x); d.append(head); d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); d.addEventListener('close', () => { d.remove(); canvas.focus({ preventScroll: true }); }); document.body.append(d); d.showModal(); return { d, head, before: (n) => head.insertBefore(n, x) }; }
  const card = (pic, name, go) => h('figure', {}, h('button', { onclick: go }, pic, h('small', { title: name }, name)));
  function sizeOf(src) { return new Promise((ok) => { const v = M.isVideo(src), n = document.createElement(v ? 'video' : 'img'), done = () => ok(v ? { w: n.videoWidth || 320, h: n.videoHeight || 180 } : { w: n.naturalWidth || 260, h: n.naturalHeight || 200 }); n.addEventListener(v ? 'loadedmetadata' : 'load', done); n.addEventListener('error', () => ok(null)); n.src = src; }); }
  /** Las fotos se reducen antes de subirlas: pesan menos y la campaña sale antes. Los GIF y los vídeos van tal cual. */
  async function shrink(file) {
    if (!/^image\/(jpeg|png|webp|avif|heic|heif|bmp)$/.test(file.type) || (file.type === 'image/webp' && file.size < 600000)) return file;
    try {
      const b = await createImageBitmap(file), z = Math.min(1, 1600 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * z); c.height = Math.round(b.height * z); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
      const out = await new Promise((ok) => c.toBlob(ok, 'image/webp', 0.86)); return out && (out.size < file.size || !/jpeg|png|webp/.test(file.type)) ? out : file;
    } catch { return file; }
  }
  async function upload(file) {
    const f = await shrink(file);
    if (f.size > D.maxFile) throw new Error(`«${file.name}» pesa ${(f.size / 1048576).toFixed(1).replace('.', ',')} MB y el máximo son 4,4. Acórtalo o bájale la calidad: así también carga antes en la web.`);
    say('Subiendo…'); const j = await send(`${D.path}/upload?name=${encodeURIComponent(file.name || 'Pegada')}`, f, f.type || 'application/octet-stream'); D.files.unshift(j.file); say('Subida'); return j.file;
  }
  const WEB = [['/guia/portada.webp', 'Portada de la guía'], ['/logo-emblem.webp', 'Emblema'], ['/logo-capa-cero.webp', 'Logotipo']].map(([src, name]) => ({ src, name }));
  function pickFile(type, done) {
    const video = type === 'video', { d, before } = dialog(video ? 'Elige un vídeo' : 'Elige una foto o un GIF'), grid = h('div.ce-grid'), find = h('input', { type: 'search', placeholder: 'Buscar por nombre', 'aria-label': 'Buscar por nombre', oninput: list });
    const input = h('input', { type: 'file', accept: video ? 'video/mp4,video/webm' : 'image/*', hidden: true, onchange: () => take(input.files[0]) });
    const use = async (f) => { const size = await sizeOf(f.src); d.close(); done(f, size); };
    const take = async (file) => { if (!file) return; try { const f = await upload(file); if (M.isVideo(f.src) !== video) { list(); return say(video ? 'Eso es una foto. Añádela con «Foto».' : 'Eso es un vídeo. Añádelo con «Vídeo».', true); } await use(f); } catch (e) { say(e.message, true); } };
    let tab2 = 'mine'; const tabs = h('div.ce-seg');
    function list() {
      const q = find.value.trim().toLowerCase(), all = (tab2 === 'mine' ? D.files.filter((f) => M.isVideo(f.src) === video) : tab2 === 'web' ? WEB : D.pics).filter((f) => f.name.toLowerCase().includes(q));
      tabs.replaceChildren(...Object.entries({ mine: 'Subidas por ti', web: 'De la web', mail: 'De tus emails' }).map(([k, l]) => h('button', { 'aria-pressed': String(tab2 === k), onclick: () => { tab2 = k; list(); } }, l))); tabs.hidden = video;
      grid.replaceChildren(...all.map((f) => { const c = card(h('span.pic', {}, video ? h('video', { src: f.src, muted: true, preload: 'metadata' }) : h('img', { src: f.src, alt: '', loading: 'lazy' })), f.name || 'Sin nombre', () => use(f)); if (tab2 === 'mine') c.append(h('button.del', { onclick: async () => { try { await send(`${D.path}/file-delete`, { src: f.src }); D.files = D.files.filter((x) => x !== f); list(); } catch (e) { say(e.message, true); } } }, 'Borrar')); return c; }));
      if (!all.length) grid.append(h('p', {}, q ? 'Nada con ese nombre.' : video ? 'Sube un vídeo MP4 o WebM, corto y sin sonido. Máximo 4,4 MB.' : 'Todavía no has subido nada. Pulsa «Subir» o arrastra una foto aquí.'));
    }
    before(tabs); before(find); before(h('button', { onclick: () => input.click() }, 'Subir')); d.append(input, grid); d.addEventListener('dragover', (e) => e.preventDefault()); d.addEventListener('drop', (e) => { e.preventDefault(); take(e.dataTransfer.files[0]); }); list();
  }
  function pickScene(done) {
    const { d } = dialog('Elige una animación'), grid = h('div.ce-grid');
    for (const [k, name] of Object.entries(M.SCENES)) { const box = h('span.pic.sc', { style: { height: '170px' } }), sh = box.attachShadow({ mode: 'open' }), s = new CSSStyleSheet(); s.replaceSync(`div{height:154px;--c:#22d3ee;--c2:#94a3b8}${SCENE_CSS}`); sh.adoptedStyleSheets = [s]; sh.append(h('div', { html: sceneSvg(k) })); grid.append(card(box, name, () => { d.close(); done(k); })); }
    d.append(grid);
  }
  function openTemplates() {
    const { d } = dialog('Empieza por una plantilla'), grid = h('div.ce-grid.big'); d.append(grid);
    const pickT = (name, design) => { S.design = clone(design); if (!S.name.trim()) { S.name = name; nameIn.value = name; } sel = null; checkMobile = false; d.close(); commit(); choose(null); play(); };
    for (const t of TEMPLATES) { const pic = h('span.pic'); grid.append(card(pic, t.name, () => pickT(t.name, t.design))); thumb(pic, t.design); }
    grid.append(card(h('span.pic', { style: { display: 'grid', placeItems: 'center', color: '#fff' } }, 'Lienzo vacío'), 'Empezar de cero', () => pickT('', BLANK)));
  }
  function openWeb() {
    // Viaja por la memoria de esta pestaña: se ve lo que hay ahora mismo, sin guardarlo ni publicarlo.
    sessionStorage.setItem('capacero_aviso_prueba', JSON.stringify({ design: S.design, rules: S.rules }));
    const { d, before } = dialog('Así se ve en la web', '.web'), f = h('iframe', { title: 'Vista en la web', src: '/?aviso=prueba' }), box = h(`div.ce-web${dev === 'm' ? '.m' : ''}`, {}, f), s = h('div.ce-seg');
    const paint = (m) => { box.classList.toggle('m', m); s.replaceChildren(h('button', { 'aria-pressed': String(!m), onclick: () => again(false) }, 'Ordenador'), h('button', { 'aria-pressed': String(m), onclick: () => again(true) }, 'Móvil')); }, again = (m) => { paint(m); f.src = '/?aviso=prueba'; };
    before(s); before(h('button.sec', { onclick: () => { f.src = '/?aviso=prueba'; } }, 'Repetir')); d.append(box); paint(dev === 'm');
  }
  canvas.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); canvas.classList.add('drop'); } }); canvas.addEventListener('dragleave', () => canvas.classList.remove('drop'));
  const drop = async (file) => { try { const f = await upload(file); insert(M.isVideo(f.src) ? 'video' : 'imagen', { src: f.src }, await sizeOf(f.src)); } catch (e) { say(e.message, true); } };
  canvas.addEventListener('drop', (e) => { e.preventDefault(); canvas.classList.remove('drop'); if (e.dataTransfer.files[0]) drop(e.dataTransfer.files[0]); });
  addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])][0]; if (f && !document.querySelector('dialog[open]')) { e.preventDefault(); drop(f); } });

  draw(); props(); if (!D.design) openTemplates();
}
