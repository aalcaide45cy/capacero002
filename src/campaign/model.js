// src/campaign/model.js - Qué es una campaña: valores permitidos, limpieza de lo que se guarda y reglas de cuándo sale.
// Lo usan el compositor del panel, la web y el servidor. Lógica pura (tests/campaigns.test.js).

/** Origen de las altas que llegan desde una campaña. */
export const CAMPAIGN_SOURCE = 'web: campaña';

export const POSITIONS = {
  'arriba-izq': 'Arriba a la izquierda', arriba: 'Arriba', 'arriba-der': 'Arriba a la derecha',
  izquierda: 'Izquierda', centro: 'Centro', derecha: 'Derecha',
  'abajo-izq': 'Abajo a la izquierda', abajo: 'Abajo', 'abajo-der': 'Abajo a la derecha',
  'tira-arriba': 'Tira arriba', 'tira-abajo': 'Tira abajo', completa: 'Pantalla completa'
};
/** Las que tapan la página: oscurecen el fondo y se cierran pulsando fuera. */
export const COVERS = ['centro', 'completa'];

export const FONTS = {
  inter: ['Inter', '"CC Inter",system-ui,sans-serif', '/fonts/inter.woff2', '100 900'],
  anton: ['Cartel', '"CC Anton",Impact,sans-serif', '/fonts/anton.woff2', '400'],
  baloo: ['Redonda', '"CC Baloo",system-ui,sans-serif', '/fonts/baloo.woff2', '400 800'],
  marker: ['A mano', '"CC Marker",cursive', '/fonts/marker.woff2', '400'],
  orbitron: ['Tecnológica', '"CC Orbitron",sans-serif', '/fonts/orbitron.woff2', '400 900']
};
export const LOOKS = { liso: 'Liso', degradado: 'Degradado', sombra: 'Sombra', neon: 'Neón', contorno: 'Contorno', marcador: 'Subrayado' };

export const WINDOW_ENTER = { aparecer: 'Aparecer', zoom: 'Zoom', rebote: 'Rebote', subir: 'Desde abajo', bajar: 'Desde arriba', izquierda: 'Desde la izquierda', derecha: 'Desde la derecha', giro: 'Voltear', capas: 'Se imprime capa a capa', enfoque: 'Enfocar', nada: 'Sin efecto' };
export const WINDOW_LOOP = { nada: 'Ninguno', latido: 'Latido', flotar: 'Flotar', temblor: 'Temblor cada poco', resplandor: 'Resplandor', borde: 'Luz por el borde' };
export const ITEM_ENTER = { nada: 'Sin efecto', aparecer: 'Aparecer', subir: 'Desde abajo', bajar: 'Desde arriba', izquierda: 'Desde la izquierda', derecha: 'Desde la derecha', zoom: 'Zoom', rebote: 'Rebote', giro: 'Girar', capas: 'Capa a capa', maquina: 'Máquina de escribir', palabras: 'Palabra a palabra' };
export const ITEM_LOOP = { nada: 'Ninguno', latido: 'Latido', flotar: 'Flotar', balanceo: 'Balanceo', temblor: 'Temblor', girar: 'Girar', brillo: 'Brillo que pasa', parpadeo: 'Parpadeo' };
export const PARTICLES = { nada: 'Ninguna', confeti: 'Confeti', nieve: 'Nieve', chispas: 'Chispas', filamento: 'Trocitos de filamento' };
export const SCENES = { impresora: 'Impresora', soportes: 'Quitar soportes', bobina: 'Bobina', espaguetis: 'Espaguetis', regalo: 'Regalo', flecha: 'Flecha' };
export const SHAPES = { rect: 'Rectángulo', circulo: 'Círculo', estrella: 'Estallido', linea: 'Línea' };
export const ACTIONS = { guia: 'Pedir la guía (nombre y email)', url: 'Ir a una página', cerrar: 'Cerrar la campaña' };

export const WHEN = { entrar: 'Al entrar', bajar: 'Al bajar por la página', salir: 'Al ir a salir' };
export const FREQ = { siempre: 'En cada visita', dia: 'Una vez al día', una: 'Una sola vez' };
export const PAGES = { portada: 'Solo en la portada', todas: 'Portada y páginas de los vídeos' };
export const DEVICES = { todos: 'Ordenador y móvil', d: 'Solo ordenador', m: 'Solo móvil' };

export const MAX_ITEMS = 40;
/** Por debajo de este ancho de pantalla se usa el diseño del móvil. */
export const MOBILE_MAX = 640;

const num = (v, min, max, def) => { const n = Number(v); return v === null || v === '' || !Number.isFinite(n) ? def : Math.round(Math.min(max, Math.max(min, n)) * 100) / 100; };
const pick = (v, list, def) => (Object.hasOwn(list, String(v)) ? String(v) : def);
const text = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').slice(0, max);
/** Color #rrggbb o #rrggbbaa; vacío = sin color. */
export const color = (v, def = '') => (/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(String(v)) ? String(v).toLowerCase() : v === '' ? '' : def);
/** Dirección a la que puede llevar un botón: de la propia web o https. */
export const link = (v) => { const s = String(v || '').trim(); return s.length <= 500 && (/^\/(?![/\\])[^\s"'<>\\]*$/.test(s) || /^https:\/\/[^\s"'<>\\]+$/.test(s)) ? s : ''; };
/** Foto o vídeo: solo ficheros de la propia web (los subidos al panel y las imágenes que ya tiene). */
export const media = (v) => { const s = String(v || ''); return /^\/(avisos\/m|email|guia)\/[\w.-]{1,160}\.(jpe?g|png|webp|gif|mp4|webm)$/i.test(s) || /^\/[\w-]{1,60}\.(png|webp|jpg)$/.test(s) ? s : ''; };
export const isVideo = (src) => /\.(mp4|webm)$/i.test(src);

const box = (b, d, fontable) => ({
  x: num(b?.x, -600, 1600, d.x), y: num(b?.y, -600, 1600, d.y), w: num(b?.w, 8, 1600, d.w), h: num(b?.h, 2, 1600, d.h),
  ...(fontable ? { s: num(b?.s, 8, 220, d.s) } : {}), ...(b?.hide === true ? { hide: true } : {})
});
const action = (a, def) => { const type = pick(a?.type, ACTIONS, def); return type === 'url' ? { type, url: link(a?.url) } : { type }; };

const BASE = { x: 40, y: 40, w: 200, h: 60, s: 24 };
function item(raw, i) {
  const type = ['texto', 'boton', 'imagen', 'video', 'escena', 'forma'].includes(raw?.type) ? raw.type : null;
  if (!type) return null;
  const words = type === 'texto' || type === 'boton';
  const d = box(raw.d, BASE, words);
  const it = {
    id: /^[a-z0-9]{1,12}$/.test(String(raw.id)) ? String(raw.id) : `e${i}`, type, d, m: box(raw.m, d, words),
    rot: num(raw.rot, -180, 180, 0), op: num(raw.op, 5, 100, 100), radius: num(raw.radius, 0, 400, 0),
    enter: pick(raw.enter, ITEM_ENTER, 'nada'), delay: num(raw.delay, 0, 15, 0), loop: pick(raw.loop, ITEM_LOOP, 'nada')
  };
  if (words) Object.assign(it, {
    text: text(raw.text, 600), font: pick(raw.font, FONTS, 'inter'), weight: num(raw.weight, 100, 900, 700), italic: raw.italic === true,
    align: ['left', 'center', 'right'].includes(raw.align) ? raw.align : type === 'boton' ? 'center' : 'left',
    c: color(raw.c, '#ffffff') || '#ffffff', c2: color(raw.c2, '#22d3ee') || '#22d3ee', lh: num(raw.lh, 0.8, 2.2, 1.15), ls: num(raw.ls, -5, 30, 0),
    look: pick(raw.look, LOOKS, 'liso'), bg: color(raw.bg), bg2: color(raw.bg2), pad: num(raw.pad, 0, 80, 0)
  });
  if (type === 'boton') Object.assign(it, { act: action(raw.act, 'guia'), shadow: raw.shadow !== false });
  if (type === 'imagen') Object.assign(it, { src: isVideo(media(raw.src)) ? '' : media(raw.src), alt: text(raw.alt, 200), fit: raw.fit === 'contain' ? 'contain' : 'cover', shadow: raw.shadow === true, tilt: num(raw.tilt, -45, 45, 0) });
  if (type === 'video') Object.assign(it, { src: isVideo(media(raw.src)) ? media(raw.src) : '', alt: text(raw.alt, 200), fit: raw.fit === 'contain' ? 'contain' : 'cover', shadow: raw.shadow === true, tilt: num(raw.tilt, -45, 45, 0) });
  if (type === 'escena') Object.assign(it, { scene: pick(raw.scene, SCENES, 'impresora'), c: color(raw.c, '#22d3ee') || '#22d3ee', c2: color(raw.c2, '#94a3b8') || '#94a3b8' });
  if (type === 'forma') Object.assign(it, { shape: pick(raw.shape, SHAPES, 'rect'), bg: color(raw.bg, '#2575c4'), bg2: color(raw.bg2), bw: num(raw.bw, 0, 30, 0), bc: color(raw.bc, '#ffffff') || '#ffffff', shadow: raw.shadow === true });
  return it;
}

/** Deja un diseño siempre completo y dentro de los límites, venga de donde venga. */
export function cleanDesign(raw) {
  const w = raw?.win || {}, c = raw?.card || {}, bg = c.bg || {}, used = new Set();
  const items = (Array.isArray(raw?.items) ? raw.items.slice(0, MAX_ITEMS) : []).map(item).filter(Boolean);
  for (const it of items) { while (used.has(it.id)) it.id = `${it.id.slice(0, 9)}${used.size}`; used.add(it.id); }
  return {
    v: 1,
    win: {
      pos: { d: pick(w.pos?.d, POSITIONS, 'centro'), m: pick(w.pos?.m, POSITIONS, 'abajo') },
      enter: pick(w.enter, WINDOW_ENTER, 'zoom'), loop: pick(w.loop, WINDOW_LOOP, 'nada'), particles: pick(w.particles, PARTICLES, 'nada'),
      dim: num(w.dim, 0, 95, 65), blur: w.blur === true, x: color(w.x, '#ffffff') || '#ffffff', xbg: color(w.xbg, '#00000080')
    },
    card: {
      d: { w: num(c.d?.w, 160, 1400, 720), h: num(c.d?.h, 40, 1000, 420) }, m: { w: num(c.m?.w, 200, 480, 360), h: num(c.m?.h, 40, 900, 440) },
      bg: { type: ['color', 'degradado', 'imagen', 'nada'].includes(bg.type) ? bg.type : 'degradado', c1: color(bg.c1, '#0b1220') || '#0b1220', c2: color(bg.c2, '#1e3a5f') || '#1e3a5f', angle: num(bg.angle, 0, 360, 135), src: isVideo(media(bg.src)) ? '' : media(bg.src), shade: num(bg.shade, 0, 100, 40) },
      radius: num(c.radius, 0, 80, 20), bw: num(c.bw, 0, 20, 0), bc: color(c.bc, '#22d3ee') || '#22d3ee', glow: color(c.glow), shadow: c.shadow !== false, clip: c.clip !== false
    },
    items
  };
}

const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && !Number.isNaN(Date.parse(v)) ? String(v) : null);
export function cleanRules(raw) {
  return {
    when: pick(raw?.when, WHEN, 'entrar'), wait: num(raw?.wait, 0, 120, 1), scroll: num(raw?.scroll, 5, 95, 40),
    freq: pick(raw?.freq, FREQ, 'siempre'), pages: pick(raw?.pages, PAGES, 'portada'), devices: pick(raw?.devices, DEVICES, 'todos'),
    signed: raw?.signed === true, whole: raw?.whole !== false, act: action(raw?.act, 'guia')
  };
}
export const cleanDates = (from, to) => { const a = day(from), b = day(to); return a && b && b < a ? { from: b, to: a } : { from: a, to: b }; };

/** ¿A dónde lleva pulsar la campaña en general? Un botón puede tener su propio destino. */
export const leadsToGuide = (design, rules) => rules.act.type === 'guia' && rules.whole ? true : design.items.some((it) => it.type === 'boton' && it.act.type === 'guia');

/** Lo que falta para poder activarla, dicho para una persona. Vacío = lista. */
export function problems(design, rules) {
  const out = [], seen = design.items.filter((it) => !it.d.hide || !it.m.hide);
  if (!seen.length) out.push('La campaña está vacía.');
  if (design.items.some((it) => (it.type === 'imagen' || it.type === 'video') && !it.src)) out.push('Hay una foto o un vídeo sin elegir.');
  if (design.items.some((it) => it.type === 'boton' && it.act.type === 'url' && !it.act.url) || (rules.whole && rules.act.type === 'url' && !rules.act.url)) out.push('Falta la dirección a la que lleva.');
  if (!rules.whole && !design.items.some((it) => it.type === 'boton' && it.act.type !== 'cerrar')) out.push('No se puede pulsar en ningún sitio: añade un botón o haz pulsable toda la ventana.');
  return out;
}

/**
 * La campaña que toca en esta visita: la primera de la lista (vienen de la activada más tarde a la más antigua) que cumple sus reglas.
 * seen: { id: cuándo la vio por última vez (ms) } · signed: ya se apuntó en este navegador.
 */
export function chooseCampaign(list, { device, page, signed, seen = {}, now = Date.now() }) {
  const madrid = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
  return list.find(({ id, design, rules }) => {
    if (rules.devices !== 'todos' && rules.devices !== device) return false;
    if (rules.pages === 'portada' && page !== 'portada') return false;
    if (signed && !rules.signed && leadsToGuide(design, rules)) return false;
    if (rules.freq === 'una' && seen[id]) return false;
    if (rules.freq === 'dia' && seen[id] && madrid(seen[id]) === madrid(now)) return false;
    return true;
  }) || null;
}

let last = 0;
export const newId = () => { last = Math.max(last + 1, Date.now()); return last.toString(36).slice(-9); };
