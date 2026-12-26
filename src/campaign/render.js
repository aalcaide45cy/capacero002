// src/campaign/render.js - Dibuja una campaña en el navegador. El compositor del panel y la web usan este mismo código: lo que se ve al componer es lo que sale.
// Todo va dentro de un shadow root: ni los estilos de la web ni los del panel le afectan, ni al revés.
import { COVERS, FONTS, MOBILE_MAX } from './model.js';
import { SCENE_CSS, sceneSvg } from './scenes.js';

const EASE = 'cubic-bezier(.2,.8,.2,1)', BACK = 'cubic-bezier(.34,1.7,.5,1)';
const CSS = `
:host{all:initial;display:block}*{box-sizing:border-box;margin:0}
.win,.wl,.clip,.bg{position:absolute;inset:0}.wl,.clip,.bg{border-radius:var(--rad)}.clip.on{overflow:hidden}
.bg{background-size:cover;background-position:center}
.stage{position:absolute;left:50%;top:50%;transform-origin:0 0}
.it{position:absolute}.en,.lo{width:100%;height:100%}.auto,.auto .en,.auto .lo{height:auto}
.tx{display:block;width:100%;white-space:pre-wrap;overflow-wrap:break-word}.tx i,.tx b{font-style:inherit;font-weight:inherit;display:inline-block}.tx i i{display:inline-block}
button{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent}
button:focus-visible{outline:3px solid #fff;outline-offset:3px}
.bt{display:flex;align-items:center;width:100%;height:100%;white-space:pre-wrap;transition:transform .15s,filter .15s}.bt:hover{filter:brightness(1.12);transform:translateY(-2px)}.bt:active{transform:translateY(1px)}
img,video{display:block;width:100%;height:100%;pointer-events:none}
.x{position:absolute;top:6px;right:6px;width:44px;height:44px;display:grid;place-items:center;z-index:9}.x span{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;transition:transform .15s}.x:hover span{transform:scale(1.12)}
.x svg{width:17px;height:17px}
.press{cursor:pointer}
.empty{display:grid;place-items:center;border:2px dashed #94a3b8;border-radius:12px;color:#cbd5e1;font:600 15px system-ui;text-align:center;background:#0f172a99}
.ring{position:absolute;inset:-3px;border-radius:calc(var(--rad) + 3px);padding:3px;overflow:hidden;pointer-events:none;-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
.ring i{position:absolute;left:50%;top:50%;width:200vmax;height:200vmax;margin:-100vmax;background:conic-gradient(transparent 55%,var(--ring) 78%,#fff 84%,var(--ring) 88%,transparent);animation:a-girar 3.5s linear infinite}
.noz{position:absolute;left:-10px;right:-10px;bottom:0;height:3px;border-radius:3px;background:var(--ring);box-shadow:0 0 16px 3px var(--ring);animation:noz 1.5s steps(26) both;pointer-events:none}
@keyframes noz{0%{bottom:0;opacity:1}96%{bottom:100%;opacity:1}100%{bottom:100%;opacity:0}}
@keyframes a-aparecer{from{opacity:0}}@keyframes a-zoom{from{opacity:0;transform:scale(.7)}}@keyframes a-rebote{from{opacity:0;transform:scale(.3)}}
@keyframes a-subir{from{opacity:0;transform:translateY(var(--far))}}@keyframes a-bajar{from{opacity:0;transform:translateY(calc(var(--far)*-1))}}@keyframes a-izquierda{from{opacity:0;transform:translateX(calc(var(--far)*-1))}}@keyframes a-derecha{from{opacity:0;transform:translateX(var(--far))}}
@keyframes a-giro{from{opacity:0;transform:perspective(900px) rotateX(-80deg)}}@keyframes a-vuelta{from{opacity:0;transform:rotate(-200deg) scale(.2)}}@keyframes a-enfoque{from{opacity:0;filter:blur(24px);transform:scale(1.12)}}
@keyframes a-capas{from{clip-path:inset(100% -60px -60px)}to{clip-path:inset(-60px -60px -60px)}}@keyframes a-letra{from{visibility:hidden}}
@keyframes l-latido{0%,100%{transform:none}50%{transform:scale(1.05)}}@keyframes l-flotar{0%,100%{transform:translateY(-5px)}50%{transform:translateY(5px)}}@keyframes l-balanceo{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}
@keyframes l-temblor{0%,82%,100%{transform:none}84%,90%,96%{transform:translateX(-5px) rotate(-1deg)}87%,93%{transform:translateX(5px) rotate(1deg)}}@keyframes a-girar{to{transform:rotate(360deg)}}@keyframes l-parpadeo{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes l-brillo{0%,55%{-webkit-mask-position:130% 0;mask-position:130% 0}100%{-webkit-mask-position:-30% 0;mask-position:-30% 0}}@keyframes l-resplandor{0%,100%{box-shadow:0 0 18px 0 var(--ring)}50%{box-shadow:0 0 56px 10px var(--ring)}}
.quiet .win,.quiet .wl,.quiet .en,.quiet .lo,.quiet .en *{animation:none!important}.quiet .noz{display:none}
${SCENE_CSS}
@media(prefers-reduced-motion:reduce){*{animation:none!important}.noz{display:none}}`;

const WIN_ENTER = { aparecer: `a-aparecer .5s`, zoom: `a-zoom .5s ${EASE}`, rebote: `a-rebote .7s ${BACK}`, subir: `a-subir .65s ${EASE}`, bajar: `a-bajar .65s ${EASE}`, izquierda: `a-izquierda .65s ${EASE}`, derecha: `a-derecha .65s ${EASE}`, giro: `a-giro .75s ${EASE}`, capas: 'a-capas 1.5s steps(26)', enfoque: 'a-enfoque .7s ease-out' };
const ITEM_ENTER = { ...WIN_ENTER, giro: `a-vuelta .8s ${EASE}`, capas: 'a-capas 1.2s steps(16)' };
const LOOP = { latido: 'l-latido 1.6s ease-in-out infinite', flotar: 'l-flotar 3s ease-in-out infinite', balanceo: 'l-balanceo 2.4s ease-in-out infinite', temblor: 'l-temblor 3.5s infinite', girar: 'a-girar 9s linear infinite', brillo: 'l-brillo 2.8s linear infinite', parpadeo: 'l-parpadeo 1.6s ease-in-out infinite', resplandor: 'l-resplandor 2.4s ease-in-out infinite' };

const BURST = `polygon(${Array.from({ length: 32 }, (_, i) => { const r = i % 2 ? 39 : 50, a = (i / 32) * Math.PI * 2; return `${(50 + r * Math.sin(a)).toFixed(2)}% ${(50 - r * Math.cos(a)).toFixed(2)}%`; }).join(',')})`;

export const deviceFor = (vw) => (vw < MOBILE_MAX ? 'm' : 'd');

/** Tamaño real y sitio de la campaña en una pantalla de vw × vh. k es cuánto se agranda o encoge el diseño para que quepa. */
export function placeOf(design, device, vw, vh) {
  const { w, h } = design.card[device], pos = design.win.pos[device], gap = device === 'm' ? 12 : 24;
  if (pos === 'completa') return { pos, w: vw, h: vh, k: Math.min(vw / w, vh / h, 1.8), css: { inset: '0' } };
  if (pos.startsWith('tira')) { const k = Math.min(vw / w, vh * 0.5 / h, device === 'm' ? 1.3 : 1); return { pos, w: vw, h: h * k, k, css: { left: '0', right: '0', [pos === 'tira-arriba' ? 'top' : 'bottom']: '0' } }; }
  const k = Math.min((vw - gap * 2) / w, (vh - gap * 2) / h, device === 'm' ? 1.25 : 1), css = {};
  const [y, x] = pos === 'centro' ? ['', ''] : pos === 'izquierda' ? ['', 'izq'] : pos === 'derecha' ? ['', 'der'] : pos.split('-');
  if (y) css[y === 'arriba' ? 'top' : 'bottom'] = `${gap}px`; else css.top = `calc(50% - ${h * k / 2}px)`;
  if (x) css[x === 'izq' ? 'left' : 'right'] = `${gap}px`; else css.left = `calc(50% - ${w * k / 2}px)`;
  return { pos, w: w * k, h: h * k, k, css };
}
export const covers = (pos) => COVERS.includes(pos);

const fonts = new Map();
/** Descarga las letras que usa el diseño. Si una falla, se ve con una parecida del dispositivo. */
export function loadFonts(design) {
  const used = new Set(design.items.map((it) => it.font).filter(Boolean));
  return Promise.all([...used].map((key) => {
    if (!fonts.has(key)) {
      const [, family, url, weight] = FONTS[key], face = new FontFace(/"([^"]+)"/.exec(family)[1], `url(${url})`, { weight, display: 'swap' });
      fonts.set(key, face.load().then((f) => { document.fonts.add(f); }, () => {}));
    }
    return fonts.get(key);
  }));
}

const el = (tag, cls, css) => { const n = document.createElement(tag); if (cls) n.className = cls; if (css) Object.assign(n.style, css); return n; };
const fill = (a, b, angle = 135) => (a && b ? `linear-gradient(${angle}deg,${a},${b})` : a || 'transparent');

function words(node, it) {
  const byLetter = it.enter === 'maquina', full = String(it.text);
  if (!byLetter && it.enter !== 'palabras') { node.textContent = full; return; }
  // Troceado para el efecto: el lector de pantalla lee la frase entera, no letra a letra.
  node.setAttribute('aria-label', full); node.setAttribute('role', 'text');
  let n = 0;
  for (const part of full.split(/(\s+)/)) {
    if (!part || /^\s/.test(part)) { node.append(part); continue; }
    const word = el('i'); word.setAttribute('aria-hidden', 'true');
    if (byLetter) for (const ch of part) { const s = document.createElement('b'); s.textContent = ch; s.style.animation = `a-letra .01s ${(it.delay + n++ * 0.045).toFixed(3)}s both`; word.append(s); }
    else { word.textContent = part; word.style.animation = `${it.look === 'degradado' ? 'a-letra .01s' : `a-subir .45s ${EASE}`} ${(it.delay + n++ * 0.13).toFixed(2)}s both`; word.style.setProperty('--far', '16px'); }
    node.append(word);
  }
}
function lookCss(it) {
  if (it.look === 'degradado') return { color: 'transparent', backgroundImage: fill(it.c, it.c2, 95), webkitBackgroundClip: 'text', backgroundClip: 'text' };
  if (it.look === 'sombra') return { textShadow: '0 .05em .16em #000c' };
  if (it.look === 'neon') return { textShadow: `0 0 .06em #fff,0 0 .2em ${it.c2},0 0 .45em ${it.c2}` };
  if (it.look === 'contorno') return { webkitTextStroke: `.09em ${it.c2}`, paintOrder: 'stroke fill' };
  if (it.look === 'marcador') return { backgroundImage: `linear-gradient(transparent 56%,${it.c2} 56% 93%,transparent 0)`, webkitBoxDecorationBreak: 'clone', boxDecorationBreak: 'clone', padding: '0 .12em' };
  return {};
}
const typeCss = (it, b) => ({ fontFamily: FONTS[it.font][1], fontWeight: it.weight, fontStyle: it.italic ? 'italic' : 'normal', fontSize: `${b.s}px`, lineHeight: it.lh, letterSpacing: `${it.ls}px`, color: it.c, textAlign: it.align });

const DRAW = {
  texto(it, b) {
    const outer = el('div', 'tx', { ...typeCss(it, b), background: fill(it.bg, it.bg2), padding: `${it.pad * 0.6}px ${it.pad}px`, borderRadius: `${it.radius}px` });
    const inner = el('span', '', lookCss(it)); words(inner, it); outer.append(inner); return outer;
  },
  boton(it, b, { act, edit }) {
    const n = el(edit ? 'div' : 'button', 'bt', { ...typeCss(it, b), background: fill(it.bg || '#2575c4', it.bg2), padding: `0 ${it.pad}px`, borderRadius: `${it.radius}px`, justifyContent: { left: 'flex-start', center: 'center', right: 'flex-end' }[it.align], boxShadow: it.shadow ? `0 10px 26px -8px ${it.bg2 || it.bg || '#2575c4'}` : 'none' });
    const label = el('span', '', lookCss(it)); words(label, it); n.append(label);
    if (!edit) { n.type = 'button'; n.addEventListener('click', (e) => { e.stopPropagation(); act?.(it.act); }); }
    return n;
  },
  imagen(it, b, { edit }) {
    if (!it.src) { const e = el('div', 'empty', { width: '100%', height: '100%' }); if (edit) e.textContent = it.type === 'video' ? 'Elige un vídeo' : 'Elige una foto'; else e.style.display = 'none'; return e; }
    const n = document.createElement(it.type === 'video' ? 'video' : 'img');
    if (it.type === 'video') { Object.assign(n, { muted: true, loop: true, autoplay: true, playsInline: true }); n.setAttribute('muted', ''); n.setAttribute('playsinline', ''); if (it.alt) n.setAttribute('aria-label', it.alt); else n.setAttribute('aria-hidden', 'true'); } else { n.alt = it.alt; n.draggable = false; }
    n.src = it.src;
    Object.assign(n.style, { objectFit: it.fit, borderRadius: `${it.radius}px`, transform: it.tilt ? `perspective(900px) rotateY(${it.tilt}deg)` : '' });
    if (it.shadow) n.style.filter = `drop-shadow(${-it.tilt / 3}px 14px 16px #0009)`;
    return n;
  },
  escena(it) { const n = el('div', '', { width: '100%', height: '100%' }); n.style.setProperty('--c', it.c); n.style.setProperty('--c2', it.c2); n.innerHTML = sceneSvg(it.scene); return n; },
  forma(it) {
    const n = el('div', '', { width: '100%', height: '100%', filter: it.shadow ? 'drop-shadow(0 10px 14px #0008)' : '' });
    const s = el('div', '', { width: '100%', height: '100%', background: fill(it.bg, it.bg2), border: it.bw && it.shape !== 'estrella' ? `${it.bw}px solid ${it.bc}` : 'none', borderRadius: it.shape === 'circulo' ? '50%' : it.shape === 'linea' ? '99px' : `${it.radius}px`, clipPath: it.shape === 'estrella' ? BURST : '' });
    n.append(s); return n;
  }
};
DRAW.video = DRAW.imagen;

/**
 * Monta la campaña y devuelve { host, root, stage, k, place }. host es lo que se coloca en la página.
 * act(acción): al pulsar un botón · press: toda la ventana es pulsable · close(): la X · edit: para el compositor, sin botones de verdad · quiet: sin movimiento.
 */
export function renderCampaign(design, device, { vw, vh, k: fixed, act, press, close, edit = false, quiet = false }) {
  const place = fixed ? { pos: design.win.pos[device], w: design.card[device].w * fixed, h: design.card[device].h * fixed, k: fixed, css: {} } : placeOf(design, device, vw, vh);
  const { k } = place, card = design.card, win = design.win, flat = !fixed && (place.pos === 'completa' || place.pos.startsWith('tira'));
  const host = el('div', '', { position: 'relative', width: `${place.w}px`, height: `${place.h}px` }), root = host.attachShadow({ mode: 'open' });
  try { const sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); root.adoptedStyleSheets = [sheet]; } catch { const s = document.createElement('style'); s.textContent = CSS; root.append(s); }
  const wrap = el('div', quiet ? 'quiet' : ''), w = el('div', 'win'), wl = el('div', 'wl'), clip = el('div', `clip${card.clip || flat ? ' on' : ''}`), bg = el('div', 'bg'), stage = el('div', 'stage');
  wrap.style.setProperty('--rad', flat ? '0px' : `${card.radius * k}px`);
  wrap.style.setProperty('--ring', card.glow || card.bc); wrap.style.setProperty('--far', place.pos === 'centro' ? '90px' : '110%');
  const b = card.bg;
  bg.style.backgroundColor = b.type === 'nada' ? 'transparent' : b.type === 'degradado' ? '' : b.c1;
  if (b.type === 'degradado') bg.style.backgroundImage = fill(b.c1, b.c2, b.angle);
  if (b.type === 'imagen' && b.src) { const s = Math.round(b.shade * 2.55).toString(16).padStart(2, '0'); bg.style.backgroundImage = `linear-gradient(${b.angle}deg,${b.c1.slice(0, 7)}${s},${b.c1.slice(0, 7)}${Math.round(b.shade * 1.1).toString(16).padStart(2, '0')}),url("${b.src}")`; }
  if (card.bw) bg.style.border = `${card.bw * k}px solid ${card.bc}`;
  const shades = [card.glow && `0 0 ${46 * k}px ${card.glow}`, card.shadow && b.type !== 'nada' && '0 24px 60px -12px #000c'].filter(Boolean);
  // La sombra va en la capa de fuera: si se recorta el contenido, no se corta la sombra.
  wl.style.boxShadow = shades.join(',') || 'none';
  Object.assign(stage.style, { width: `${card[device].w}px`, height: `${card[device].h}px`, transform: `scale(${k}) translate(-50%,-50%)` });
  if (win.enter !== 'nada') { w.style.animation = `${WIN_ENTER[win.enter]} both`; if (win.enter === 'capas' && !edit) w.append(el('div', 'noz')); }
  if (LOOP[win.loop]) wl.style.animation = `${LOOP[win.loop]} 1.2s`;
  if (win.loop === 'borde') { const r = el('div', 'ring'); r.append(el('i')); wl.append(r); }

  for (const it of design.items) {
    const o = it[device]; if (o.hide) continue;
    const n = el('div', `it${it.type === 'texto' ? ' auto' : ''}`, { left: `${o.x}px`, top: `${o.y}px`, width: `${o.w}px`, height: it.type === 'texto' ? 'auto' : `${o.h}px`, opacity: it.op / 100, transform: it.rot ? `rotate(${it.rot}deg)` : '' });
    n.dataset.id = it.id;
    const en = el('div', 'en'), lo = el('div', 'lo');
    en.style.setProperty('--far', '46px');
    if (ITEM_ENTER[it.enter]) en.style.animation = `${ITEM_ENTER[it.enter]} ${it.delay + (win.enter === 'nada' ? 0 : win.enter === 'capas' ? 0.5 : 0.25)}s both`;
    if (LOOP[it.loop]) { lo.style.animation = LOOP[it.loop]; if (it.loop === 'brillo') { const m = 'linear-gradient(100deg,#000 42%,#0006 50%,#000 58%) 130% 0/300% 100%'; lo.style.webkitMask = m; lo.style.mask = m; } }
    lo.append(DRAW[it.type](it, o, { act, edit })); en.append(lo); n.append(en); stage.append(n);
  }
  clip.append(bg, stage); wl.append(clip); w.append(wl); wrap.append(w); root.append(wrap);
  const x = el(edit ? 'div' : 'button', 'x'); x.innerHTML = `<span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg></span>`;
  Object.assign(x.firstChild.style, { color: win.x, background: win.xbg || 'transparent' });
  if (!edit) { x.type = 'button'; x.setAttribute('aria-label', 'Cerrar'); x.addEventListener('click', (e) => { e.stopPropagation(); close?.(); }); }
  wl.append(x);
  if (press && !edit) { wl.classList.add('press'); wl.addEventListener('click', press); }
  return { host, root, stage, k, place, wrap };
}

/** Partículas por toda la pantalla (o por el elemento que se le dé). Devuelve la función que las para. */
export function startParticles(kind, parent, colors) {
  if (!kind || kind === 'nada' || matchMedia('(prefers-reduced-motion:reduce)').matches) return () => {};
  const cv = el('canvas', '', { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' }); cv.setAttribute('aria-hidden', 'true'); parent.append(cv);
  const g = cv.getContext('2d'), rnd = (a, b) => a + Math.random() * (b - a), W = cv.width = parent.clientWidth, H = cv.height = parent.clientHeight;
  const amount = Math.round(({ confeti: 150, nieve: 90, chispas: 70, filamento: 60 })[kind] * Math.min(1, 0.45 + W / 2200));
  const make = (first) => ({
    confeti: () => ({ x: W * (Math.random() < 0.5 ? 0 : 1), y: H * 0.75, vx: 0, vy: rnd(-17, -8) * Math.sqrt(H / 800), g: 0.22, r: rnd(5, 10), a: rnd(0, 6), va: rnd(-0.2, 0.2) }),
    nieve: () => ({ x: rnd(0, W), y: first ? rnd(-H, 0) : -10, vx: rnd(-0.4, 0.4), vy: rnd(0.8, 2.4), g: 0, r: rnd(1.5, 4.5), a: 0, va: 0 }),
    chispas: () => ({ x: rnd(0, W), y: H + (first ? rnd(0, H) : 10), vx: rnd(-0.6, 0.6), vy: rnd(-4, -1.4), g: 0, r: rnd(1.2, 3), a: rnd(0, 6), va: 0.08 }),
    filamento: () => ({ x: rnd(0, W), y: first ? rnd(-H, 0) : -30, vx: rnd(-0.5, 0.5), vy: rnd(1.2, 3), g: 0, r: rnd(9, 17), a: rnd(0, 6), va: rnd(-0.04, 0.04) })
  })[kind]();
  const list = Array.from({ length: amount }, () => { const p = make(true); if (kind === 'confeti') p.vx = (p.x ? -1 : 1) * rnd(3, 15) * Math.sqrt(W / 1200); p.c = colors[Math.floor(Math.random() * colors.length)]; return p; });
  let raf, last = 0;
  const tick = (t) => {
    raf = requestAnimationFrame(tick); const dt = last ? Math.min(3, (t - last) / 16.7) : 1; last = t; let alive = 0;
    g.clearRect(0, 0, W, H);
    for (const p of list) {
      p.vy += p.g * dt; if (kind === 'confeti') { p.vx *= 0.985 ** dt; p.vy = Math.min(p.vy, 4.5); } p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
      if (p.y > H + 30 || (kind === 'chispas' && p.y < -10)) { if (kind === 'confeti') continue; Object.assign(p, make(false)); }
      alive++; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = g.strokeStyle = kind === 'nieve' ? '#fff' : p.c;
      if (kind === 'confeti') g.fillRect(-p.r / 2, -p.r / 4 * Math.abs(Math.cos(p.a * 2)) - 1, p.r, p.r / 2 + 1);
      else if (kind === 'filamento') { g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, p.r, 0, 3.6); g.stroke(); }
      else { g.globalAlpha = kind === 'chispas' ? 0.4 + 0.6 * Math.abs(Math.sin(p.a)) : 0.85; g.beginPath(); g.arc(0, 0, p.r, 0, 7); g.fill(); }
      g.restore();
    }
    if (!alive) stop();
  };
  const stop = () => { cancelAnimationFrame(raf); cv.remove(); };
  raf = requestAnimationFrame(tick);
  return stop;
}
export const particleColors = (d) => [...new Set([d.card.glow, d.card.bc, ...d.items.flatMap((i) => (i.type === 'boton' ? [i.bg, i.bg2] : i.type === 'escena' ? [i.c] : [])), '#facc15', '#22d3ee'].filter(Boolean).map((c) => c.slice(0, 7)))].slice(0, 6);
