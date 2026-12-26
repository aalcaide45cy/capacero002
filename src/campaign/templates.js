// src/campaign/templates.js - Diseños de partida del compositor. Los textos solo prometen lo que da la guía «¿Por qué ha fallado?» (10 fallos, gratis, por email).
import { cleanDesign } from './model.js';

const COVER = '/guia/portada.webp';
/** Caja en ordenador y en móvil: [x, y, ancho, alto, tamaño de letra]. Sin caja de móvil, ahí no sale. */
const at = (d, m) => { const b = ([x, y, w, h, s]) => ({ x, y, w, h, ...(s ? { s } : {}) }); return { d: b(d), m: m ? b(m) : { ...b(d), hide: true } }; };
const t = (text, d, m, more = {}) => ({ type: 'texto', text, ...at([d[0], d[1], d[2], 40, d[3]], m && [m[0], m[1], m[2], 40, m[3]]), ...more });
const b = (text, d, m, more = {}) => ({ type: 'boton', text, ...at(d, m), weight: 800, radius: 14, bg: '#2575c4', bg2: '#22d3ee', act: { type: 'guia' }, ...more });
const img = (src, d, m, more = {}) => ({ type: 'imagen', src, ...at(d, m), ...more });
const scene = (name, d, m, more = {}) => ({ type: 'escena', scene: name, ...at(d, m), ...more });
const shape = (kind, d, m, more = {}) => ({ type: 'forma', shape: kind, ...at(d, m), ...more });
const card = (d, m, more = {}) => ({ d: { w: d[0], h: d[1] }, m: { w: m[0], h: m[1] }, ...more });
const grad = (c1, c2, angle = 135) => ({ type: 'degradado', c1, c2, angle });

const RAW = [
  ['guia', 'La guía en grande', {
    win: { pos: { d: 'centro', m: 'abajo' }, enter: 'rebote', loop: 'borde', particles: 'nada', dim: 70 },
    card: card([720, 420], [360, 420], { bg: grad('#0b1220', '#123a66', 120), radius: 24, bc: '#22d3ee', glow: '#22d3ee66', clip: false }),
    items: [
      shape('circulo', [20, 60, 300, 300], [95, 4, 180, 180], { bg: '#22d3ee40', bg2: '#2575c400', op: 80 }),
      img(COVER, [62, 58, 214, 302], [122, -24, 120, 170], { alt: 'Portada de la guía ¿Por qué ha fallado?', radius: 8, shadow: true, tilt: 16, enter: 'izquierda', loop: 'flotar' }),
      shape('estrella', [206, 28, 112, 112], [216, -18, 84, 84], { bg: '#facc15', bg2: '#fb923c', rot: 12, enter: 'giro', delay: 0.5, shadow: true }),
      t('GRATIS', [206, 69, 112, 25], [216, 14, 84, 18], { font: 'anton', weight: 400, c: '#1a1207', align: 'center', rot: 12, enter: 'zoom', delay: 0.7 }),
      t('¿Por qué ha fallado?', [336, 62, 350, 54], [20, 164, 320, 38], { font: 'anton', weight: 400, look: 'degradado', c: '#ffffff', c2: '#67e8f9', lh: 1.12, enter: 'derecha', delay: 0.2 }),
      t('Los 10 fallos más típicos de la impresión 3D y qué mirar primero en cada uno.', [336, 200, 334, 19], [30, 232, 300, 17], { weight: 500, c: '#cbd5e1', lh: 1.45, enter: 'aparecer', delay: 0.5 }),
      b('Quiero la guía', [336, 312, 290, 62, 21], [30, 330, 300, 60, 20], { enter: 'subir', delay: 0.7, loop: 'latido' })
    ]
  }],
  ['soportes', 'Soportes', {
    win: { pos: { d: 'centro', m: 'abajo' }, enter: 'zoom', particles: 'nada', dim: 65 },
    card: card([720, 400], [360, 450], { bg: grad('#111827', '#064e3b', 130), radius: 24, bw: 2, bc: '#34d399', glow: '#10b98155' }),
    items: [
      scene('soportes', [412, 70, 260, 260], [92, 14, 176, 176], { c: '#34d399', c2: '#94a3b8', enter: 'derecha', delay: 0.2 }),
      t('¿El soporte no se despega?', [44, 60, 350, 50], [20, 206, 320, 33], { font: 'baloo', weight: 800, lh: 1.02, align: 'left', enter: 'palabras', delay: 0.2 }),
      t('Es uno de los 10 fallos de la guía. Mira qué tocar primero y deja de hacer palanca.', [44, 178, 340, 18], [20, 284, 320, 16], { weight: 500, c: '#d1fae5', lh: 1.45, enter: 'aparecer', delay: 0.9 }),
      b('Descargar la guía gratis', [44, 284, 310, 58, 19], [20, 372, 320, 56, 19], { bg: '#10b981', bg2: '#34d399', c: '#052e1c', enter: 'subir', delay: 1.1, loop: 'temblor' })
    ]
  }],
  ['impresora', 'Se imprime sola', {
    win: { pos: { d: 'centro', m: 'abajo' }, enter: 'capas', particles: 'chispas', dim: 75 },
    card: card([700, 400], [360, 450], { bg: grad('#0a0f1c', '#1e1b4b', 160), radius: 18, bw: 1.5, bc: '#22d3ee', glow: '#22d3ee55' }),
    items: [
      scene('impresora', [30, 62, 270, 270], [90, 14, 180, 180], { c: '#22d3ee', c2: '#64748b' }),
      t('¿Y si sale bien a la primera?', [330, 76, 335, 34], [20, 208, 320, 25], { font: 'orbitron', weight: 800, lh: 1.2, look: 'neon', c: '#ecfeff', c2: '#0891b2', enter: 'maquina', delay: 1.1 }),
      t('Guía gratis: 10 fallos típicos y cómo arreglar cada uno.', [330, 176, 330, 18], [20, 290, 320, 16], { weight: 500, c: '#cbd5e1', lh: 1.45, enter: 'aparecer', delay: 2.4 }),
      b('Enviármela', [330, 262, 250, 58, 20], [20, 362, 320, 56, 20], { font: 'orbitron', weight: 800, radius: 8, enter: 'subir', delay: 2.6, loop: 'brillo' })
    ]
  }],
  ['espaguetis', 'Cartel amarillo', {
    win: { pos: { d: 'centro', m: 'abajo' }, enter: 'giro', particles: 'filamento', dim: 60, x: '#111111', xbg: '#ffffff80' },
    card: card([720, 400], [360, 450], { bg: grad('#fde047', '#f59e0b', 150), radius: 10, bw: 6, bc: '#111111', glow: '' }),
    items: [
      scene('espaguetis', [440, 56, 250, 280], [106, 12, 150, 168], { c: '#dc2626', c2: '#111111' }),
      t('¿OTRA VEZ ESPAGUETIS?', [40, 46, 400, 84], [20, 186, 320, 46], { font: 'anton', weight: 400, c: '#111111', lh: 1.02, enter: 'izquierda', delay: 0.3 }),
      t('La guía con los 10 fallos más típicos. Gratis.', [42, 232, 360, 20], [20, 294, 320, 17], { weight: 700, c: '#3b2a05', lh: 1.35, enter: 'aparecer', delay: 0.6 }),
      b('¡La quiero!', [42, 300, 260, 62, 25], [20, 366, 320, 58, 24], { font: 'anton', weight: 400, bg: '#111111', bg2: '#111111', c: '#fde047', radius: 6, enter: 'rebote', delay: 0.8, loop: 'temblor' })
    ]
  }],
  ['foto', 'Foto de fondo', {
    win: { pos: { d: 'abajo-izq', m: 'abajo' }, enter: 'subir', particles: 'nada', dim: 0 },
    card: card([460, 420], [360, 400], { bg: { type: 'imagen', src: '/email/cuelga-hilos-como-una-arana.jpg', c1: '#020617', c2: '#020617', angle: 0, shade: 96 }, radius: 22, glow: '' }),
    items: [
      t('GUÍA GRATIS', [28, 174, 130, 13], [22, 160, 126, 13], { weight: 800, bg: '#facc15', c: '#1a1207', align: 'center', radius: 99, pad: 9, ls: 0.5, enter: 'zoom', delay: 0.4 }),
      t('¿Tus piezas salen con hilos?', [28, 216, 410, 33], [22, 200, 316, 29], { weight: 800, look: 'sombra', lh: 1.1, enter: 'subir', delay: 0.5 }),
      t('Ese y otros 9 fallos típicos, y su arreglo.', [28, 292, 400, 17], [22, 272, 316, 15], { weight: 500, c: '#e2e8f0', look: 'sombra', lh: 1.4, enter: 'aparecer', delay: 0.7 }),
      b('Quiero la guía', [28, 336, 404, 58, 19], [22, 326, 316, 54, 19], { radius: 12, enter: 'subir', delay: 0.8 })
    ]
  }],
  ['regalo', 'Regalo con confeti', {
    win: { pos: { d: 'centro', m: 'centro' }, enter: 'zoom', particles: 'confeti', dim: 75, blur: true },
    card: card([520, 520], [350, 500], { bg: grad('#4c1d95', '#be185d', 145), radius: 32, glow: '#f472b680' }),
    items: [
      scene('regalo', [150, 26, 220, 220], [85, 30, 180, 180], { c: '#fb7185', c2: '#fde047', enter: 'rebote', delay: 0.2 }),
      t('Un regalo para ti', [30, 266, 460, 50], [10, 232, 330, 32], { font: 'marker', weight: 400, align: 'center', lh: 1.1, rot: -3, enter: 'giro', delay: 0.5 }),
      t('La guía con los 10 fallos típicos de la impresión 3D y cómo arreglarlos.', [70, 342, 380, 18], [25, 292, 300, 17], { weight: 500, align: 'center', c: '#fce7f3', lh: 1.4, enter: 'aparecer', delay: 0.8 }),
      b('Abrir mi regalo', [110, 420, 300, 64, 22], [30, 400, 290, 62, 21], { bg: '#fde047', bg2: '#fb923c', c: '#3b0764', radius: 99, enter: 'subir', delay: 1, loop: 'latido' })
    ]
  }],
  ['tira', 'Tira fina', {
    win: { pos: { d: 'tira-abajo', m: 'tira-abajo' }, enter: 'subir', particles: 'nada', dim: 0 },
    card: card([1100, 84], [360, 92], { bg: grad('#1e3a8a', '#0891b2', 90), radius: 0, glow: '' }),
    items: [
      img(COVER, [110, -22, 74, 104], [12, 10, 50, 71], { alt: '', radius: 5, shadow: true, rot: -6, loop: 'balanceo' }),
      t('¿Se te despega, hace hilos o sale a medias?', [212, 27, 480, 21], [74, 13, 226, 14], { weight: 800, lh: 1.2, enter: 'aparecer', delay: 0.3 }),
      b('Guía gratis', [720, 18, 210, 48, 18], [74, 50, 150, 32, 14], { bg: '#facc15', bg2: '#fde047', c: '#1e1b0b', radius: 99, enter: 'zoom', delay: 0.5, loop: 'temblor' })
    ]
  }],
  ['esquina', 'Aviso en la esquina', {
    win: { pos: { d: 'abajo-der', m: 'abajo' }, enter: 'derecha', loop: 'resplandor', particles: 'nada', dim: 0 },
    card: card([380, 176], [360, 160], { bg: grad('#0f172a', '#1e293b', 135), radius: 20, bw: 1.5, bc: '#2575c4', glow: '#2575c4aa', clip: false }),
    items: [
      img(COVER, [18, -22, 118, 166], [16, -16, 108, 152], { alt: 'Portada de la guía', radius: 7, shadow: true, tilt: 14, loop: 'flotar' }),
      t('¿Ha fallado otra vez?', [154, 22, 184, 21], [142, 18, 172, 20], { weight: 800, lh: 1.15, enter: 'aparecer', delay: 0.3 }),
      t('10 fallos y su arreglo. Gratis.', [154, 78, 200, 14], [142, 70, 200, 14], { weight: 500, c: '#cbd5e1', lh: 1.35, enter: 'aparecer', delay: 0.5 }),
      b('Quiero la guía', [154, 116, 204, 44, 16], [142, 102, 200, 44, 16], { radius: 11, enter: 'subir', delay: 0.6 })
    ]
  }]
];

export const TEMPLATES = RAW.map(([key, name, design]) => ({ key, name, design: cleanDesign({ ...design, items: design.items.map((it, i) => ({ id: `t${i}`, ...it })) }) }));
export const BLANK = cleanDesign({ win: { pos: { d: 'centro', m: 'abajo' } }, card: card([720, 420], [360, 440], { bg: grad('#0b1220', '#1e3a5f') }), items: [] });
