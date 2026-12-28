// api/_lib/panel/layout.js - Marco del panel /admin: menú por grupos, estilos y piezas que comparten todas las pantallas.
// Solo construye HTML: no consulta la base ni sabe nada de sesiones.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICONS = {
  '': '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  videos: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9.5 5 2.5-5 2.5z"/>',
  campaigns: '<path d="M3 10v4a1 1 0 0 0 1 1h3l8 4.5V4.5L7 9H4a1 1 0 0 0-1 1z"/><path d="M7 15l1.5 5h2.5l-1-4M18.5 9a4 4 0 0 1 0 6"/>',
  models: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
  subscribers: '<path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20"/><circle cx="10" cy="8" r="3.5"/><path d="M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.3M15.5 4.7a3.5 3.5 0 0 1 0 6.6"/>',
  collaborations: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 8 8 5 8-5"/>',
  emails: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>',
  messages: '<path d="M21 12a8 8 0 0 1-8 8H4l2-3.2A8 8 0 1 1 21 12z"/><path d="M9 10.5h7M9 14h4"/>',
  notifications: '<path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  stats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  members: '<path d="M12 3 4 6v6c0 4.5 3.2 8 8 9 4.8-1 8-4.5 8-9V6z"/><circle cx="12" cy="10" r="2.5"/><path d="M7.5 16c.9-1.7 2.6-2.5 4.5-2.5s3.6.8 4.5 2.5"/>',
  camino: '<path d="M3 5h18l-7 8.5V19l-4 2v-7.5z"/>',
  tools: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  audit: '<path d="M12 3 4 6v6c0 4.5 3.2 8 8 9 4.8-1 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  out: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  pin: '<path d="M12 17v5"/><path d="M9 10.8a2 2 0 0 1-1.1 1.8l-1.8.9A2 2 0 0 0 5 15.2V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.8a2 2 0 0 0-1.1-1.8l-1.8-.9a2 2 0 0 1-1.1-1.8V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  find: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'
};
export const icon = (k) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k] || ''}</svg>`;

/** El menú, en el orden en que se ve. Cada grupo junta lo que se usa para lo mismo. */
// El menú va por objetivo: lo que trae gente, los emails, los miembros, lo que se publica y los ajustes.
export const NAV = [
  { items: [['', 'Inicio'], ['stats', 'Estadísticas']] },
  { label: 'Captar', items: [['camino', 'Camino a miembro'], ['campaigns', 'Campañas'], ['messages', 'Mensajes privados']] },
  { label: 'Emails', items: [['emails', 'Newsletter'], ['subscribers', 'Suscriptores']] },
  { label: 'Miembros', items: [['members', 'Miembros']] },
  { label: 'Contenido', items: [['videos', 'Vídeos'], ['models', 'Modelos'], ['notifications', 'Notificaciones push'], ['collaborations', 'Colaboraciones']] },
  { label: 'Sistema', items: [['settings', 'Ajustes'], ['audit', 'Historial de cambios']] }
];
/** Pantallas que no están en el menú y se abren desde otra: en el menú se marca esa. «Herramientas» está en Ajustes mientras no se ofrezcan. */
const UNDER = { tools: 'settings' };
const isHere = (p, r) => { const route = UNDER[r.split('/')[0]] ?? r; return p === route || (p !== '' && route.startsWith(p + '/')); };
/** Nombre del apartado del menú al que pertenece una ruta ('emails/templates' -> 'Newsletter'). */
/** Pantallas con nombre propio que no cuelgan de ningún apartado del menú. */
const OWN = { buscar: 'Buscar' };
export const sectionOf = (route) => OWN[route] || NAV.flatMap(g => g.items).find(([p]) => isHere(p, route))?.[1] || '';

export const ADMIN_CSS = `
:root{color-scheme:dark;--bg:#0b0d13;--side:#0e1118;--card:#141822;--card2:#181d29;--line:#232938;--line2:#30384b;--text:#eef0f6;--mut:#949cb0;--acc:#4cc3f7;--acc2:#6b6ff2;--ok:#3ecf8e;--bad:#f77b7b;--warn:#f5c04e;--r:12px;
--input:#0d1017;--sec:#1c2130;--sec2:#262c3f;--hover:rgba(255,255,255,.055);--hover2:rgba(255,255,255,.025);--shadow:rgba(0,0,0,.28);--okbg:rgba(62,207,142,.10);--oktx:#bff3dc;--badbg:rgba(247,123,123,.10);--badtx:#fdd1d1;--btn:linear-gradient(135deg,#2e97e6,#5a5ee6)}
:root[data-theme=light]{color-scheme:light;--bg:#f4f5f9;--side:#fff;--card:#fff;--card2:#fff;--line:#e3e6ee;--line2:#cfd4e0;--text:#161a25;--mut:#5d6579;--acc:#0b74c9;--acc2:#4b4fd8;--ok:#0c8a5c;--bad:#cf3636;--warn:#a86a10;
--input:#f7f8fb;--sec:#eef0f6;--sec2:#e2e6f0;--hover:rgba(20,24,50,.055);--hover2:rgba(20,24,50,.03);--shadow:rgba(30,40,90,.10);--okbg:#e7f8f0;--oktx:#0b6b49;--badbg:#fdeceb;--badtx:#a32020;--btn:linear-gradient(135deg,#1687dc,#4b4fd8)}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.55 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;min-height:100vh}
a{color:var(--acc);text-underline-offset:3px}
:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.ic{width:19px;height:19px;flex:none}

/* Marco: menú a la izquierda y contenido */
.shell{display:grid;grid-template-columns:244px minmax(0,1fr);min-height:100vh}
aside{background:var(--side);border-right:1px solid var(--line);position:sticky;top:0;height:100vh;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:11px;padding:18px 18px 14px;font-weight:700;font-size:16px;letter-spacing:.2px;color:var(--text);text-decoration:none}
.brand img{width:34px;height:34px;border-radius:9px}.brand small{display:block;color:var(--mut);font-weight:500;font-size:12px;letter-spacing:.3px}
nav.menu{flex:1;min-height:0;overflow-y:auto;padding:0 10px 10px;scrollbar-width:thin}
.menu .sect{margin:16px 0 4px;padding:0 10px;color:var(--mut);font-size:11px;font-weight:700;letter-spacing:.9px;text-transform:uppercase;opacity:.85}
.menu a,.foot a,.foot button{display:flex;align-items:center;gap:11px;width:100%;padding:8px 10px;border-radius:9px;color:var(--mut);text-decoration:none;font:inherit;font-size:14.5px;font-weight:500;text-align:left;background:none;box-shadow:none;border:0;cursor:pointer;transition:background .15s,color .15s}
.menu a:hover,.foot a:hover,.foot button:hover{background:var(--hover);color:var(--text);filter:none}
.menu a.on{background:color-mix(in srgb,var(--acc) 13%,transparent);color:var(--text);font-weight:600}.menu a.on .ic{color:var(--acc)}
.menu a span{flex:1;min-width:0}
.badge{flex:none;min-width:20px;padding:1px 6px;border-radius:99px;background:var(--acc);color:#04121d;font-size:11.5px;font-weight:700;line-height:1.5;text-align:center}
.foot{padding:8px 10px 12px;border-top:1px solid var(--line)}.foot form{margin:0}
button.theme .sun{display:none}:root[data-theme=light] button.theme .sun{display:flex}:root[data-theme=light] button.theme .moon{display:none}button.theme .moon{display:flex}
.top,.scrim{display:none}
.content{min-width:0}
main{max-width:1100px;margin:0 auto;padding:30px 30px 70px}

/* Cabecera de cada pantalla */
h1{font-size:25px;margin:0 0 20px;letter-spacing:-.3px;font-weight:700;line-height:1.25;overflow-wrap:anywhere}h2{font-size:16px;margin:0 0 12px;font-weight:650}h3{font-size:14px;margin:20px 0 4px}
.ph{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:12px 24px;margin:0 0 20px}.ph>div:first-child{min-width:0;flex:1 1 320px}
.ph h1{margin:0}.ph .sub{margin:5px 0 0;color:var(--mut);font-size:14px;max-width:72ch}
.ph .do{display:flex;flex-wrap:wrap;gap:8px}
.back{display:inline-flex;align-items:center;gap:4px;margin:0 0 8px;color:var(--mut);font-size:13px;font-weight:600;text-decoration:none}.back:hover{color:var(--text)}.back .ic{width:15px;height:15px}
a.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:38px;padding:0 16px;border-radius:9px;background:var(--btn);color:#fff;font-size:14px;font-weight:600;text-decoration:none;white-space:nowrap}a.btn:hover{filter:brightness(1.08)}
a.btn.sec{background:var(--sec);color:var(--text);box-shadow:inset 0 0 0 1px var(--line2)}a.btn.sec:hover{background:var(--sec2);filter:none}a.btn .ic{width:17px;height:17px}
.toc{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}.toc::-webkit-scrollbar{display:none}
.toc a{flex:none;max-width:230px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:5px 12px;border-radius:99px;color:var(--mut);font-size:13px;font-weight:600;text-decoration:none;box-shadow:inset 0 0 0 1px var(--line2)}.toc a:hover{color:var(--text);background:var(--hover)}

/* Tarjetas y cifras */
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:20px;margin-bottom:16px;scroll-margin-top:72px}
:root[data-theme=light] .card{box-shadow:0 1px 2px var(--shadow)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));gap:12px;margin-bottom:16px}.grid .card{margin:0;padding:15px 16px;color:var(--text);text-decoration:none}
.grid a.card{transition:border-color .15s,background .15s}.grid a.card:hover{border-color:var(--line2);background:var(--card2)}
.big{font-size:27px;font-weight:700;letter-spacing:-.5px;line-height:1.2;margin:3px 0 2px}.mut{color:var(--mut);font-size:13px}.ok{color:var(--ok)}.bad{color:var(--bad)}.warn{color:var(--warn)}
details.card>summary{display:flex;align-items:center;gap:10px;cursor:pointer;font-weight:650;list-style:none}details.card>summary::-webkit-details-marker{display:none}
details.card>summary::before{content:"";flex:none;width:7px;height:7px;margin:0 3px 0 2px;border-right:2px solid var(--mut);border-bottom:2px solid var(--mut);transform:rotate(-45deg);transition:transform .15s}
details.card[open]>summary::before{transform:rotate(45deg)}details.card[open]>summary{margin-bottom:14px}details.card>summary:hover{color:var(--acc)}
details.card>summary small{color:var(--mut);font-size:13px;font-weight:500}
/* Formulario que solo aparece al pulsar su botón de la cabecera */
details.card.pop:not([open]){display:none}details.card.pop{border-color:var(--line2)}

/* Formularios y botones */
label{display:block;margin:14px 0 6px;color:var(--mut);font-size:13px;font-weight:500}
input,select,textarea{width:100%;background:var(--input);border:1px solid var(--line2);border-radius:9px;color:var(--text);padding:10px 12px;font:inherit;transition:border-color .15s,box-shadow .15s}
textarea{line-height:1.5;resize:vertical}
input:focus,select:focus,textarea:focus{outline:0;border-color:var(--acc);box-shadow:0 0 0 3px color-mix(in srgb,var(--acc) 22%,transparent)}
input[type=checkbox],input[type=radio]{width:18px;height:18px;margin-right:10px;accent-color:var(--acc);flex:none}.chk{display:flex;align-items:center;margin:14px 0;color:var(--text);font-size:15px}
.form{max-width:760px}
button{background:var(--btn);color:#fff;border:0;border-radius:9px;padding:10px 17px;font:inherit;font-size:14.5px;font-weight:600;cursor:pointer;transition:transform .1s,filter .15s,background .15s}
button:hover{filter:brightness(1.08)}button:active{transform:translateY(1px)}button:disabled{opacity:.45;cursor:default}
button.sec{background:var(--sec);color:var(--text);box-shadow:inset 0 0 0 1px var(--line2)}button.sec:hover{background:var(--sec2);filter:none}
button.link{background:none;box-shadow:none;padding:4px 6px;font-weight:500;color:var(--mut)}button.link:hover{color:var(--text)}
button.danger{background:color-mix(in srgb,var(--bad) 10%,transparent);color:var(--bad);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--bad) 45%,transparent)}button.danger:hover{background:color-mix(in srgb,var(--bad) 20%,transparent);filter:none}
form.inline{display:inline}
.acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:flex-end}.acts form{margin:0;display:flex}
.acts a,.acts button{display:inline-flex;align-items:center;justify-content:center;height:34px;padding:0 13px;border-radius:8px;font-size:13px;font-weight:600;line-height:1;white-space:nowrap;text-decoration:none;color:var(--text);background:var(--sec);box-shadow:inset 0 0 0 1px var(--line2);transition:background .15s,color .15s}
.acts a:hover,.acts button:hover{background:var(--sec2);filter:none}
.acts button.go{color:var(--ok);background:color-mix(in srgb,var(--ok) 13%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ok) 38%,transparent)}.acts button.go:hover{background:color-mix(in srgb,var(--ok) 22%,transparent)}
.acts button.del,.acts button.danger{color:var(--bad)}.acts button.main,.acts a.main{background:var(--btn);color:#fff;box-shadow:none}.acts button.main:hover,.acts a.main:hover{background:var(--btn);filter:brightness(1.08)}
.acts.left{justify-content:flex-start}

/* Tablas y listas */
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:11px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--mut);font-weight:600;font-size:11.5px;text-transform:uppercase;letter-spacing:.6px;white-space:nowrap}tr:last-child td{border-bottom:0}
tr[data-off]{display:none!important}
th .th{display:inline-flex;align-items:center;gap:5px;height:auto;min-height:0;margin:-5px -7px;padding:5px 7px;border:0;border-radius:7px;background:none;box-shadow:none;color:inherit;font:inherit;letter-spacing:inherit;text-transform:inherit;text-decoration:none;white-space:nowrap;cursor:pointer}
th .th::after{content:'↕';font-size:12px;opacity:.45}th .th:hover{color:var(--text);background:var(--hover);filter:none}th .th:hover::after{opacity:1}
th[aria-sort] .th{color:var(--acc)}th[aria-sort] .th::after{opacity:1}th[aria-sort=ascending] .th::after{content:'↑'}th[aria-sort=descending] .th::after{content:'↓'}
.colf{position:relative;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;margin:-5px 0 -5px 8px;border-radius:7px;vertical-align:middle;opacity:.6}.colf .ic{width:14px;height:14px}
.colf:hover,.colf:focus-within{opacity:1;color:var(--text);background:var(--hover)}.colf.on{opacity:1;color:var(--acc);background:color-mix(in srgb,var(--acc) 14%,transparent)}.colf.on .ic{fill:currentColor}
.colf select{position:absolute;inset:0;width:100%;height:100%;min-height:0;margin:0;padding:0;border:0;opacity:0;cursor:pointer;text-transform:none;letter-spacing:0;font-size:14px}
.tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.tools:has(>:not([hidden])){margin:0 0 10px}.tools .by{display:none;width:auto;margin:0}.filters select.only-m{display:none}.filters a.btn{min-height:38px}
button.unf{height:38px;margin:0;padding:0 14px;font-size:13.5px;white-space:nowrap}button.unf:disabled{opacity:.45;cursor:default}tbody tr:hover td,table tr:hover td{background:var(--hover2)}
a.t{color:var(--text);font-weight:600;text-decoration:none}a.t:hover{color:var(--acc);text-decoration:underline}
.pin{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;margin:-6px 0 -6px 6px;padding:0;border:0;border-radius:8px;background:none;box-shadow:none;color:var(--mut);opacity:.6;vertical-align:middle;cursor:pointer;transition:opacity .15s,color .15s,background .15s}
.pin .ic{width:16px;height:16px;transform:rotate(35deg)}.pin:hover,.pin:focus-visible{opacity:1;color:var(--text);background:var(--hover);filter:none}
.pin[aria-pressed=true]{opacity:1;color:var(--acc)}.pin[aria-pressed=true] .ic{fill:currentColor}
h1 .pin{margin-left:8px}h1 .pin .ic{width:18px;height:18px}
.quick .pinned{position:relative;display:flex}.quick .pinned>a{flex:1;min-width:0;padding-right:44px}.quick .pinned .pin{position:absolute;top:50%;right:8px;margin:-14px 0 0}
.toast{position:fixed;left:50%;bottom:24px;z-index:80;transform:translateX(-50%);max-width:calc(100vw - 32px);padding:10px 16px;border-radius:10px;background:var(--text);color:var(--bg);font-size:14px;font-weight:600;box-shadow:0 8px 30px rgba(0,0,0,.35)}.toast.err{background:var(--bad);color:#fff}
td.num,th.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.scroll{overflow-x:auto}
.filters{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:14px 0}.filters input{flex:1 1 240px;width:auto}.filters select{flex:0 1 190px;width:auto}.filters form{display:flex;flex-wrap:wrap;gap:8px}
.bulk{justify-content:flex-start;margin:0 0 14px}.bulk select{width:auto;height:34px;padding:0 10px;font-size:13px}.pager{justify-content:center;margin-top:16px}.pick{width:34px}.pick input{margin:0}
.rows td{vertical-align:middle}.rows .acts{min-width:max-content;flex-wrap:nowrap}.rows .acts.wrap{min-width:340px;flex-wrap:wrap}
@media(min-width:1280px){.rows .acts.wrap{min-width:max-content;flex-wrap:nowrap}}
.tabs{display:inline-flex;gap:4px;max-width:100%;padding:4px;margin:0 0 18px;border-radius:11px;background:var(--sec);box-shadow:inset 0 0 0 1px var(--line)}
.tabs a{padding:7px 15px;border-radius:8px;color:var(--mut);text-decoration:none;font-size:14px;font-weight:600;white-space:nowrap}.tabs a:hover{color:var(--text)}.tabs a.on{background:var(--card);color:var(--text);box-shadow:0 1px 4px var(--shadow)}
.tag{display:inline-block;padding:2px 9px;border-radius:99px;font-size:12px;font-weight:600;white-space:nowrap;color:var(--mut);box-shadow:inset 0 0 0 1px var(--line2)}.tag.ok{color:var(--ok);background:color-mix(in srgb,var(--ok) 12%,transparent);box-shadow:none}
.tag.warn{color:var(--warn);background:color-mix(in srgb,var(--warn) 13%,transparent);box-shadow:none}.tag.bad{color:var(--bad);background:color-mix(in srgb,var(--bad) 12%,transparent);box-shadow:none}
.tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.flash{background:var(--okbg);border:1px solid color-mix(in srgb,var(--ok) 38%,transparent);color:var(--oktx);border-radius:11px;padding:12px 16px;margin-bottom:16px}
.flash.err{background:var(--badbg);border-color:color-mix(in srgb,var(--bad) 42%,transparent);color:var(--badtx)}
.row{display:flex;gap:12px;flex-wrap:wrap}.row>*{flex:1 1 200px}
code{background:var(--input);border:1px solid var(--line);padding:2px 7px;border-radius:6px;word-break:break-all;font-size:13px}
hr{border:0;border-top:1px solid var(--line);margin:18px 0}

/* Inicio: pendientes, atajos y estado */
.todo{list-style:none;margin:0;padding:0}.todo li{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;padding:12px 0;border-top:1px solid var(--line)}.todo li:first-child{border-top:0;padding-top:0}.todo li:last-child{padding-bottom:0}
.todo .t{flex:1 1 280px;min-width:0}.todo .t::before{content:"";display:inline-block;width:8px;height:8px;margin-right:10px;border-radius:50%;background:var(--warn);vertical-align:1px}
.quick{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px}.quick.two{grid-template-columns:repeat(auto-fit,minmax(330px,1fr))}.quick.fill{grid-template-columns:repeat(auto-fill,minmax(250px,1fr))}
.quick a{display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:10px;background:var(--sec);color:var(--text);font-weight:600;font-size:14.5px;text-decoration:none;box-shadow:inset 0 0 0 1px var(--line);transition:background .15s}.quick a:hover{background:var(--sec2)}.quick .ic{color:var(--acc)}
.quick a small{display:block;color:var(--mut);font-size:12.5px;font-weight:500}
.state{list-style:none;margin:0;padding:0}.state li{display:flex;gap:10px;align-items:baseline;padding:6px 0}.state li::before{content:"";flex:none;width:8px;height:8px;border-radius:50%;background:var(--ok);transform:translateY(-1px)}.state li.no::before{background:var(--bad)}.state li.off::before{background:var(--mut)}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;margin-bottom:16px}.cols>.card{margin:0}
.find{margin:0;padding:0 12px 10px}.find input{height:38px;padding:0 12px;font-size:14px}
.find.big{display:flex;gap:10px;padding:0;margin:0 0 16px}.find.big input{height:46px;font-size:16px;flex:1 1 auto}
.figs{display:flex;flex-wrap:wrap;gap:12px 30px}.figs b{display:block;font-size:24px;font-weight:700;letter-spacing:-.4px;line-height:1.2}

/* Newsletter: calendario y lector de emails */
.days{display:flex;flex-wrap:wrap;gap:4px 18px}.days .chk{margin:6px 0}
.cal{margin-bottom:12px}.wd,.days7{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}.wd span{color:var(--mut);font-size:12px;font-weight:600;padding:0 8px 6px}
.day{min-height:104px;padding:8px;border-radius:10px;background:var(--card);box-shadow:inset 0 0 0 1px var(--line);overflow:hidden}.day.out{opacity:.45}.day.today{box-shadow:inset 0 0 0 2px var(--acc)}.day.sel{box-shadow:inset 0 0 0 2px var(--acc2)}.day.over{background:var(--sec2)}
.day.paused{background:repeating-linear-gradient(135deg,var(--card),var(--card) 8px,var(--sec) 8px,var(--sec) 16px)}.day .n{display:block;color:var(--mut);font-size:13px;font-weight:600;text-decoration:none}.day .n span{display:none}
.ev{display:block;margin-top:6px;padding:6px 8px;border-radius:7px;font-size:12.5px;line-height:1.3;color:var(--text);text-decoration:none;background:color-mix(in srgb,var(--acc) 16%,transparent);border-left:3px solid var(--acc);cursor:grab}.ev.pin{border-left-color:var(--ok);background:color-mix(in srgb,var(--ok) 15%,transparent)}.ev.no{border-left-color:var(--mut);background:var(--sec);color:var(--mut)}.ev.done{border-left-color:var(--mut);background:var(--sec);cursor:pointer}
.read{width:min(720px,100vw);height:min(900px,94vh);max-width:none;max-height:none;padding:0;border:0;border-radius:16px;background:var(--card);color:var(--text);overflow:hidden}.read[open]{display:flex;flex-direction:column}.read::backdrop{background:rgba(5,7,14,.65)}
.read header,.read footer{display:flex;align-items:center;gap:12px;padding:12px 16px}.read header b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.read footer{justify-content:space-between}.read footer label{display:flex;align-items:center;margin:0;color:inherit}.read footer label[hidden]{display:none}.read button:disabled{opacity:.4}
.read.wide{width:min(1240px,96vw);height:94vh}.read.wide .mail{background:var(--bg)}.read.dark .mail{background:#000}
.read .hint{margin:0;padding:0 16px 12px;color:var(--mut);font-size:13px;line-height:1.45}.read .mail{flex:1;min-height:0;background:#fff}.read iframe{display:block;width:100%;height:100%;border:0}
progress{height:8px;border:0;border-radius:99px;overflow:hidden;background:var(--sec2);accent-color:var(--acc)}progress::-webkit-progress-bar{background:var(--sec2)}progress::-webkit-progress-value{background:var(--acc)}progress::-moz-progress-bar{background:var(--acc)}

/* Mensajes privados */
.pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;margin:14px 0;padding:14px;border-radius:10px;background:var(--input);border:1px solid var(--line)}
.nets{display:flex;flex-wrap:wrap;gap:8px}.nets label{display:flex;align-items:center;margin:0;padding:7px 14px 7px 12px;border-radius:99px;color:var(--text);font-size:14.5px;cursor:pointer;box-shadow:inset 0 0 0 1px var(--line2)}.nets label:has(input:checked){background:color-mix(in srgb,var(--acc) 15%,transparent);box-shadow:inset 0 0 0 1.5px var(--acc)}.nets input{margin:0 8px 0 0}

/* Entrada al panel */
.qr svg{width:200px;height:200px;background:#fff;padding:8px;border-radius:12px}
.pw{position:relative}.pw input{padding-right:46px}.pw .eye{position:absolute;right:6px;top:50%;transform:translateY(-50%);background:none;box-shadow:none;color:var(--mut);padding:8px;border-radius:8px;display:flex}
.pw .eye:hover{color:var(--text);background:var(--hover)}.pw .eye .ic{width:20px;height:20px}
.auth{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px 16px}
.auth .theme{position:fixed;top:14px;right:14px;padding:10px;border-radius:10px;color:var(--mut);display:flex;background:none;box-shadow:none}.auth .theme:hover{background:var(--hover);color:var(--text)}
.auth .brand{flex-direction:column;text-align:center;gap:10px;padding:0 0 22px;font-size:20px}.auth .brand img{width:62px;height:62px;border-radius:16px;box-shadow:0 10px 30px rgba(60,90,230,.3)}
.auth .card{width:100%;max-width:420px;margin:0 auto!important;padding:28px}.auth h1{font-size:22px;margin-bottom:6px}.auth .card button[type=submit],.auth .card form>p>button,.auth .card button:not(.eye){width:100%}
.auth .sub{color:var(--mut);margin:0 0 8px}

@media(max-width:900px){
 .shell{display:block}
 .top{display:flex;position:sticky;top:0;z-index:30;align-items:center;gap:6px;height:54px;padding:0 8px;background:var(--side);border-bottom:1px solid var(--line)}
 .top button{display:flex;align-items:center;gap:8px;padding:9px 10px;background:none;box-shadow:none;color:var(--text);font-size:15px;font-weight:650}.top button .ic{width:22px;height:22px}
 .top a{display:flex;margin-left:auto;padding:6px}.top a.s{color:var(--text);padding:9px}.top a.s .ic{width:22px;height:22px}.top a.s+a{margin-left:0}.top img{width:30px;height:30px;border-radius:8px;display:block}
 aside{position:fixed;inset:0 auto 0 0;z-index:50;width:min(300px,86vw);height:100dvh;border-right:1px solid var(--line);transform:translateX(-102%);visibility:hidden;transition:transform .2s ease,visibility .2s}
 :root[data-nav=open] aside{transform:none;visibility:visible;box-shadow:0 0 40px rgba(0,0,0,.45)}
 .scrim{display:block;position:fixed;inset:0;z-index:40;background:rgba(4,6,12,.6);opacity:0;pointer-events:none;transition:opacity .2s}:root[data-nav=open] .scrim{opacity:1;pointer-events:auto}
 :root[data-nav=open] body{overflow:hidden}
 .menu a,.foot a,.foot button{padding:10px;font-size:15.5px}
 main{padding:20px 16px 60px}h1{font-size:22px}.big{font-size:24px}.card{padding:16px}
 .ph .do{width:100%}.ph .do>*{flex:1 1 auto}
}
@media(max-width:700px){
 .read,.read.wide{width:100vw;height:100dvh;border-radius:0}
 .tabs{display:flex;overflow-x:auto;scrollbar-width:none}.tabs::-webkit-scrollbar{display:none}.tabs a{flex:none;padding:8px 12px;text-align:center;font-size:13.5px}
 .wd,.day.empty:not(.today){display:none}.days7{grid-template-columns:1fr}.day{min-height:0}.day .n span{display:inline}.day.out{display:none}
 .rows tr{display:block;padding:14px 0;border-bottom:1px solid var(--line)}.rows tr:first-child{display:none}.rows tr:last-child{border-bottom:0}.rows td{display:block;border:0;padding:4px 0;width:auto}
 .rows td.num{text-align:left}.rows td[data-l]::before{content:attr(data-l) ": ";color:var(--mut);font-size:13px}
 .rows .acts,.rows .acts.wrap{min-width:0;flex-wrap:wrap;justify-content:flex-start;margin-top:8px}
 .grid{grid-template-columns:repeat(2,minmax(0,1fr))}
 .tools .by,.filters select.only-m{display:block;flex:1 1 180px}
 .toc{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding-bottom:4px}
 .filters input[type=search]{flex-basis:100%}.filters select{flex:1 1 140px}
}
@media(prefers-reduced-motion:reduce){*{transition:none!important;scroll-behavior:auto!important}}`;

export const EYE_JS = `(function(){var open='<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',shut='<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17.9 17.9A10.9 10.9 0 0 1 12 19C5.5 19 2 12 2 12a18.5 18.5 0 0 1 5.1-5.9M9.9 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a18.6 18.6 0 0 1-2.2 3.2M1 1l22 22"/></svg>';
document.querySelectorAll('input[type=password]').forEach(function(i){var w=document.createElement('div');w.className='pw';i.parentNode.insertBefore(w,i);w.appendChild(i);var b=document.createElement('button');b.type='button';b.className='eye';b.setAttribute('aria-label','Mostrar contraseña');b.innerHTML=open;b.onclick=function(){var s=i.type==='password';i.type=s?'text':'password';b.innerHTML=s?shut:open;b.setAttribute('aria-label',s?'Ocultar contraseña':'Mostrar contraseña');};w.appendChild(b);});})();`;

const THEME_HEAD = `try{var t=localStorage.getItem('cc_theme');if(!t&&matchMedia('(prefers-color-scheme: light)').matches)t='light';if(t)document.documentElement.dataset.theme=t}catch(e){}`;
const THEME_JS = `document.querySelectorAll('[data-theme-toggle]').forEach(function(b){b.onclick=function(){var d=document.documentElement,n=d.dataset.theme==='light'?'dark':'light';d.dataset.theme=n;try{localStorage.setItem('cc_theme',n)}catch(e){}}});`;

/** Menú del móvil, bloques plegados que se abren desde un botón o desde el # de la dirección, e índice de las pantallas largas. */
const SHELL_JS = `(function(){var d=document.documentElement,burger=document.querySelector('[data-nav-open]');
function nav(o){if(o)d.dataset.nav='open';else delete d.dataset.nav;if(burger)burger.setAttribute('aria-expanded',o?'true':'false')}
function unfold(t,focus){if(!t||t.tagName!=='DETAILS')return false;t.open=true;if(focus){var f=t.querySelector('input:not([type=hidden]):not([type=checkbox]),textarea,select');if(f)setTimeout(function(){f.focus({preventScroll:true})},300)}return true}
document.addEventListener('click',function(e){
if(e.target.closest('[data-nav-open]'))return nav(d.dataset.nav!=='open');
if(e.target.closest('[data-nav-close]'))return nav(false);
var a=e.target.closest('[data-open]'),t=a&&document.getElementById(a.dataset.open);
if(t&&unfold(t,true)){e.preventDefault();t.scrollIntoView({behavior:'smooth',block:'start'})}});
document.addEventListener('keydown',function(e){if(e.key==='Escape')nav(false)});
function hash(){var t=location.hash.length>1&&document.getElementById(decodeURIComponent(location.hash.slice(1)));if(t){unfold(t);t.scrollIntoView({block:'start'})}}
window.addEventListener('hashchange',hash);
var m=document.querySelector('main');if(!m)return hash();
function txt(h){return (h.firstChild&&h.firstChild.nodeType===3?h.firstChild.textContent:h.textContent).trim()||h.textContent.trim()}
function slug(t){return t.normalize('NFD').toLowerCase().replace(/[\\u0300-\\u036f]/g,'').replace(/\\(.*?\\)|«.*?»/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40)}
// Cada bloque recibe un nombre fijo en la dirección (#enviados-y-borradores) para poder enlazarlo y fijarlo.
var all=[].filter.call(m.querySelectorAll('.card>h2,details.card>summary'),function(h){return !h.closest('[data-loose]')}),used={};
[].forEach.call(m.querySelectorAll('[id]'),function(e){used[e.id]=1});
all.forEach(function(h){var c=h.parentNode;if(c.id)return;var b=slug(txt(h))||'bloque',id=b,n=2;while(used[id])id=b+'-'+(n++);used[id]=1;c.id=id});
hash();
// Chinchetas: fijan una pantalla o un bloque en Inicio.
var csrf=(document.querySelector('.foot input[name=csrf]')||{}).value,pins=null;try{pins=JSON.parse(m.dataset.pins)}catch(e){}
function toast(t,bad){var o=document.querySelector('.toast');if(o)o.remove();var n=document.createElement('div');n.className='toast'+(bad?' err':'');n.setAttribute('role','status');n.textContent=t;document.body.appendChild(n);setTimeout(function(){n.remove()},bad?5000:2200)}
function mark(b,on){var l=on?'Quitar de Inicio':'Fijar en Inicio';b.setAttribute('aria-pressed',on?'true':'false');b.title=l;b.setAttribute('aria-label',l+': '+b.dataset.label)}
function pinBtn(href,label){var b=document.createElement('button');b.type='button';b.className='pin';b.dataset.pin=href;b.dataset.label=label;b.innerHTML='${icon('pin')}';mark(b,pins.indexOf(href)>=0);return b}
var path=location.pathname.replace(/\\/+$/,''),h1=m.querySelector('.ph h1');
if(csrf&&pins&&h1&&path!=='/admin'&&!m.querySelector('.ph .back')){
var name=document.title.split(' · ')[0],tab=m.querySelector('.tabs a.on');
if(tab&&tab.getAttribute('href')===path&&tab.textContent.trim()!==name)name+=' · '+tab.textContent.trim();
h1.appendChild(pinBtn(path,name));
all.forEach(function(h){h.appendChild(pinBtn(path+'#'+h.parentNode.id,name+' · '+txt(h)))})}
document.addEventListener('click',function(e){var b=e.target.closest('.pin');if(!b)return;e.preventDefault();if(b.disabled)return;
var on=b.getAttribute('aria-pressed')!=='true',href=b.dataset.pin;b.disabled=true;
fetch('/admin/pins',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF':csrf},body:JSON.stringify({href:href,label:b.dataset.label,on:on})})
.then(function(r){return r.json().catch(function(){return {}}).then(function(j){if(!r.ok||!j.ok)throw new Error(j.error||'No se ha podido guardar. Recarga la página.')})})
.then(function(){b.disabled=false;var i=pins?pins.indexOf(href):-1;if(on&&pins&&i<0)pins.push(href);if(!on&&i>=0)pins.splice(i,1);
var tile=b.closest('.pinned');if(tile&&!on){var box=tile.parentNode;tile.remove();if(!box.children.length&&box.closest('.card'))box.closest('.card').remove()}else mark(b,on);
toast(on?'Fijado en Inicio':'Quitado de Inicio')})
.catch(function(err){b.disabled=false;toast(err.message,true)})});
var hs=all.filter(function(h){return h.offsetParent});
if(hs.length<5||path==='/admin')return;
var toc=document.createElement('nav');toc.className='toc';toc.setAttribute('aria-label','En esta pantalla');
hs.forEach(function(h){var a=document.createElement('a');a.href='#'+h.parentNode.id;a.textContent=txt(h);toc.appendChild(a)});
var at=m.querySelector('.tabs')||m.querySelector('.ph');if(at)at.insertAdjacentElement('afterend',toc)})();`;

/**
 * Listados: pulsar el título de una columna ordena por ella (otra vez, al revés); el embudo que sale junto a algunos títulos deja ver solo un valor;
 * «Quitar filtros» lo devuelve todo a como estaba, buscador y desplegables incluidos. Vale para cualquier tabla del panel con cabecera,
 * salvo las que llevan data-nosort (su orden significa algo) o data-server (paginadas: ordena el servidor, ver sortHead).
 * Es texto, no una función: lo que se incrusta en la página tiene que llegar tal cual. Al publicar, el empaquetador reescribe las funciones
 * (les añade llamadas a utilidades suyas, como __name) y su texto ya no funciona en el navegador; así se quedó el panel sin guiones con el PR #124.
 * Por eso las barras invertidas van dobles.
 */
const TABLE_JS = `(function tableTools() {
  var main = document.querySelector('main'); if (!main) return;
  var DATE = /^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{2,4})(?:,? (\\d{1,2}):(\\d{2}))?/; // 25/12/26, 23:10 o 25/12/2026: se ordena por lo que la celda dice primero
  var FUNNEL = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16l-6 7.5V19l-4-2v-4.5z"/></svg>';
  var text = function (c) { return c.textContent.replace(/\\s+/g, ' ').trim(); };
  var raw = function (c) { return c.dataset.s !== undefined ? c.dataset.s : text(c); };
  // El valor por el que se puede filtrar una celda: su etiqueta o, si no lleva, su primer dato, cuando es corto. null = esta columna no se presta a filtrar.
  var label = function (c) {
    var g = c.querySelectorAll('.tag'), t = '', i; if (g.length > 1) return null;
    if (g.length) t = text(g[0]); else for (i = 0; i < c.childNodes.length && !t; i++) t = text(c.childNodes[i]); // sin etiqueta, lo primero que dice: «sí», «no llegó»
    return t.length > 32 ? null : t || '(vacío)';
  };
  // Listas paginadas: ordena y filtra el servidor. El embudo de un título (th[data-pick=campo]) maneja el desplegable de ese campo en el formulario de filtros.
  [].forEach.call(main.querySelectorAll('form.filters'), function (form) {
    var by = form.querySelector('select[name=orden]'); if (by) by.addEventListener('change', function () { form.submit(); });
    [].forEach.call(main.querySelectorAll('table[data-server] th[data-pick]'), function (th) {
      var from = form.querySelector('select[name="' + th.dataset.pick + '"]'); if (!from) return;
      var box = document.createElement('span'), sel = from.cloneNode(true), name = from.getAttribute('aria-label') || text(th);
      box.className = 'colf' + (from.value ? ' on' : ''); box.innerHTML = FUNNEL; box.title = from.value ? 'Solo: ' + from.options[from.selectedIndex].text : 'Filtrar por ' + name;
      sel.removeAttribute('name'); sel.className = ''; sel.value = from.value; sel.setAttribute('aria-label', 'Filtrar por ' + name);
      sel.addEventListener('change', function () { from.value = sel.value; form.submit(); });
      box.appendChild(sel); th.appendChild(box);
    });
  });
  [].forEach.call(main.querySelectorAll('table'), function (table) {
    if (table.hasAttribute('data-nosort') || table.hasAttribute('data-server')) return;
    var body = table.tBodies[0], head = table.tHead ? table.tHead.rows[0] : body && body.rows[0];
    if (!body || !head || !head.querySelector('th')) return;
    var rows = [].slice.call(body.rows, table.tHead ? 0 : 1), n = head.cells.length;
    if (rows.length < 2 || rows.some(function (r) { return r.cells.length !== n; })) return;
    rows.forEach(function (r, i) { r._i = i; });
    var bar = table.id && document.querySelector('[data-list="' + table.id + '"]'), find = bar && bar.querySelector('input[type=search]'), sels = bar ? [].slice.call(bar.querySelectorAll('select')) : [];
    var state = { col: -1, dir: 1 }, only = {}, types = {}, picks = [], cols = [];
    function type(i) {
      if (types[i]) return types[i];
      var d = 0, num = 0, k = 0;
      rows.forEach(function (r) { var c = r.cells[i], v = raw(c); if (!v || v === '—') return; k++; if (c.dataset.s !== undefined) { if (!isNaN(v)) num++; } else if (DATE.test(v)) d++; else if (/^[-+]?\\d/.test(v)) num++; });
      return (types[i] = k && d / k >= 0.6 ? 'd' : k && num / k >= 0.6 ? 'n' : 't');
    }
    function key(r, i, ty) {
      var c = r.cells[i], v = raw(c), m;
      if (ty === 't') return v.toLowerCase();
      if (c.dataset.s !== undefined) return v === '' || isNaN(v) ? null : Number(v);
      if (ty === 'd') { m = DATE.exec(v); return m ? Date.UTC(m[3].length < 3 ? 2000 + Number(m[3]) : Number(m[3]), m[2] - 1, Number(m[1]), Number(m[4] || 0), Number(m[5] || 0)) : null; }
      m = /-?\\d[\\d.]*(?:,\\d+)?/.exec(v); return m ? Number(m[0].replace(/\\./g, '').replace(',', '.')) : null;
    }
    function order() {
      var i = state.col, list = rows.slice(), ty = i >= 0 && type(i), keys = new Map();
      if (i >= 0) rows.forEach(function (r) { keys.set(r, key(r, i, ty)); });
      var none = function (x) { return x === null || x === ''; };
      list.sort(function (a, b) {
        if (i < 0) return a._i - b._i;
        var x = keys.get(a), y = keys.get(b);
        if (none(x) || none(y)) return none(x) && none(y) ? a._i - b._i : none(x) ? 1 : -1; // lo vacío, siempre al final
        var c = ty === 't' ? x.localeCompare(y, 'es', { numeric: true, sensitivity: 'base' }) : x - y;
        return c ? c * state.dir : a._i - b._i;
      });
      list.forEach(function (r) { body.appendChild(r); });
    }
    function show() {
      rows.forEach(function (r) { var off = Object.keys(only).some(function (i) { return label(r.cells[i]) !== only[i]; }); if (off) r.setAttribute('data-off', ''); else r.removeAttribute('data-off'); });
      table.dispatchEvent(new Event('cc:list'));
    }
    function paint() {
      cols.forEach(function (c) { if (state.col === c.i) c.th.setAttribute('aria-sort', state.dir > 0 ? 'ascending' : 'descending'); else c.th.removeAttribute('aria-sort'); });
      picks.forEach(function (p) { p.sel.value = only[p.i] || ''; p.box.classList.toggle('on', Boolean(only[p.i])); p.box.title = only[p.i] ? 'Solo: ' + only[p.i] : 'Filtrar por ' + p.name; });
      by.value = state.col < 0 ? '' : state.col + ':' + state.dir;
      var active = state.col >= 0 || Object.keys(only).length > 0 || Boolean(find && find.value) || sels.some(function (x) { return x.value; });
      if (bar) reset.disabled = !active; else reset.hidden = !active;
    }
    function sortBy(i, dir) { if (dir) { state.col = i; state.dir = dir; } else if (state.col === i) state.dir = -state.dir; else { state.col = i; state.dir = type(i) === 't' ? 1 : -1; } order(); paint(); }
    var tools = document.createElement('div'); tools.className = 'tools';
    var by = document.createElement('select'); by.className = 'by'; by.setAttribute('aria-label', 'Ordenar por'); by.innerHTML = '<option value="">Ordenar por…</option>';
    var reset = document.createElement('button'); reset.type = 'button'; reset.className = 'sec unf'; reset.textContent = 'Quitar filtros';
    [].forEach.call(head.cells, function (th, i) {
      var name = text(th); if (!name || th.querySelector('input,select,button,a')) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'th'; b.title = 'Ordenar por ' + name;
      while (th.firstChild) b.appendChild(th.firstChild); th.appendChild(b);
      b.addEventListener('click', function () { sortBy(i); });
      cols.push({ i: i, th: th });
      [[1, ' ↑'], [-1, ' ↓']].forEach(function (d) { var o = document.createElement('option'); o.value = i + ':' + d[0]; o.textContent = name + d[1]; by.appendChild(o); });
      if (rows.length > 1500 || type(i) !== 't') return;
      var count = {}, vals = [], ok = rows.every(function (r) { var l = label(r.cells[i]); if (l === null) return false; if (!count[l]) { count[l] = 0; vals.push(l); } count[l]++; return vals.length <= 8; });
      if (!ok || vals.length < 2 || vals.length === rows.length) return;
      var box = document.createElement('span'), sel = document.createElement('select'); box.className = 'colf'; box.innerHTML = FUNNEL; sel.setAttribute('aria-label', 'Filtrar por ' + name);
      sel.innerHTML = '<option value="">Todos</option>'; vals.sort(function (a, b) { return a.localeCompare(b, 'es'); }).forEach(function (v) { var o = document.createElement('option'); o.value = v; o.textContent = v + ' (' + count[v] + ')'; sel.appendChild(o); });
      sel.addEventListener('change', function () { if (sel.value) only[i] = sel.value; else delete only[i]; show(); paint(); });
      box.appendChild(sel); th.appendChild(box); picks.push({ i: i, sel: sel, box: box, name: name });
    });
    if (!cols.length) return;
    by.addEventListener('change', function () { var v = by.value.split(':'); if (by.value) sortBy(Number(v[0]), Number(v[1])); else { state.col = -1; order(); paint(); } });
    reset.addEventListener('click', function () {
      state.col = -1; only = {};
      if (find) { find.value = ''; find.dispatchEvent(new Event('input', { bubbles: true })); }
      sels.forEach(function (x) { if (x.value) { x.value = ''; x.dispatchEvent(new Event('change', { bubbles: true })); } });
      order(); show(); paint();
    });
    if (table.classList.contains('rows')) tools.appendChild(by);
    if (bar) { bar.appendChild(reset); bar.addEventListener('input', paint); bar.addEventListener('change', paint); } else tools.appendChild(reset);
    table.parentNode.insertBefore(tools, table);
    paint();
  });
})();`;

/**
 * Título de columna de una lista paginada, donde ordena el servidor: un enlace que ordena por ella y, si ya lo hace, le da la vuelta.
 * sort: { key, dir } actual (readSort) · url(orden): dirección de la lista con ese orden · desc: la primera vez, de mayor a menor (fechas, cifras)
 * · pick: nombre del desplegable del formulario de filtros que filtra esta columna; le pone el embudo al título.
 */
export function sortHead(label, key, sort, url, { desc = false, pick = '' } = {}) {
  const on = sort.key === key, next = on ? -sort.dir : desc ? -1 : 1;
  return `<th${on ? ` aria-sort="${sort.dir > 0 ? 'ascending' : 'descending'}"` : ''}${pick ? ` data-pick="${pick}"` : ''}><a class="th" href="${esc(url(`${next < 0 ? '-' : ''}${key}`))}" title="Ordenar por ${esc(label)}">${label}</a></th>`;
}
/**
 * Lee ?orden=clave o ?orden=-clave (al revés). Devuelve { key, dir, value }; value es lo que va en la dirección y queda vacío con el orden de siempre.
 * usual: el orden de siempre, si coincide con el de una columna (p. ej. '-alta'), para que su título lo muestre.
 */
export function readSort(value, allowed, usual = '') {
  const pick = (v) => { const key = v.replace(/^-/, ''); return allowed.includes(key) ? { key, dir: v.startsWith('-') ? -1 : 1, value: v === usual ? '' : v } : null; };
  return pick(String(value || '')) || pick(usual) || { key: '', dir: 1, value: '' };
}
/** El mismo orden, elegido en un desplegable: en el móvil no se ven los títulos de columna. Va dentro del formulario de filtros, así que el orden se conserva al buscar. cols: [[clave, título, primero al revés]]. */
export const sortPick = (sort, cols) => `<select name="orden" class="only-m" aria-label="Ordenar por"><option value="">Ordenar por…</option>${cols.flatMap(([key, label]) => [[key, '↑'], [`-${key}`, '↓']].map(([v, arrow]) =>
  `<option value="${v}"${sort.key === key && (sort.dir < 0) === v.startsWith('-') ? ' selected' : ''}>${label} ${arrow}</option>`)).join('')}</select>`;

/**
 * Visor: lo que antes se abría en otra pestaña (la web, la página de un vídeo, el panel de estadísticas) se ve en una ventana dentro del panel.
 * Vale para cualquier enlace con data-view; si data-view trae una dirección, se muestra esa (el reproductor de YouTube) en vez de la del enlace.
 * No usa el historial, como sí hace el lector de emails: dentro del visor se navega, y «atrás» se movería por esas páginas en vez de cerrarlo.
 * El enlace conserva target="_blank": si el guion no llegara a cargar, se abre aparte, que es como estaba.
 */
const VIEW_JS = `(function(){var d,box,title;
function shut(){if(d.open)d.close();box.replaceChildren()}
function build(){d=document.createElement('dialog');d.className='read wide';d.innerHTML='<header><b></b><button type="button" class="sec" data-x>Cerrar</button></header><div class="mail"></div>';document.body.appendChild(d);
box=d.querySelector('.mail');title=d.querySelector('b');
d.addEventListener('click',function(e){if(e.target===d||e.target.closest('[data-x]'))shut()});d.addEventListener('close',shut)}
document.addEventListener('click',function(e){var a=e.target.closest('a[data-view]');if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.button)return;e.preventDefault();if(!d)build();
delete document.documentElement.dataset.nav;
var f=document.createElement('iframe'),out=a.dataset.view;f.title=a.dataset.title||a.textContent.trim();
if(out){f.referrerPolicy='strict-origin-when-cross-origin';f.allow='autoplay; encrypted-media; picture-in-picture; fullscreen'}
f.allowFullscreen=true;f.src=out||a.getAttribute('href');box.replaceChildren(f);title.textContent=f.title;d.classList.toggle('dark',Boolean(out));d.showModal()})})();`;

const themeBtn = (label) => `<button type="button" class="theme" data-theme-toggle aria-label="Cambiar entre tema claro y oscuro"><span class="moon">${icon('moon')}</span><span class="sun">${icon('sun')}</span>${label ? `<span>${label}</span>` : ''}</button>`;

/**
 * Cabecera de una pantalla: título, una línea que dice para qué sirve y, a la derecha, lo que se hace más a menudo.
 * back: [dirección, texto] para volver · actions: HTML de botones (btn) · h1 ya escapado si viene de datos.
 */
export function head(title, { sub = '', actions = '', back = null } = {}) {
  return `<div class="ph"><div>${back ? `<a class="back" href="${esc(back[0])}">${icon('back')}${esc(back[1])}</a>` : ''}<h1>${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${actions ? `<div class="do">${actions}</div>` : ''}</div>`;
}
/** Atributos de un enlace que se abre en el visor, dentro del panel. Si el guion faltara, se abre en otra pestaña. */
export const VIEW = 'data-view target="_blank" rel="noopener"';
/** Botón de cabecera. open: id del bloque plegado que abre · view: se abre en el visor (true, o el título que mostrará). */
export const btn = (label, { href = '#', open = '', ic = '', sec = false, blank = false, view = false } = {}) =>
  `<a class="btn${sec ? ' sec' : ''}" href="${esc(open ? `#${open}` : href)}"${open ? ` data-open="${esc(open)}"` : ''}${view ? ` ${VIEW}${view === true ? '' : ` data-title="${esc(view)}"`}` : blank ? ' target="_blank" rel="noopener"' : ''}>${ic ? icon(ic) : ''}${label}</a>`;
/** Fila de cifras. Cada una: [etiqueta, valor, nota opcional, enlace opcional]. */
export const kpis = (list) => `<div class="grid">${list.filter(Boolean).map(([label, value, note, href]) => {
  const inner = `<div class="mut">${label}</div><div class="big">${value}</div>${note ? `<div class="mut">${note}</div>` : ''}`;
  return href ? `<a class="card" href="${esc(href)}">${inner}</a>` : `<div class="card">${inner}</div>`;
}).join('')}</div>`;

export function page(res, title, body, { nonce, session, status = 200, nav = true, script = '', src = '', css = '', route = '', badges = {}, pins = null } = {}) {
  const shell = nav && session;
  const link = ([p, l]) => `<a href="/admin${p ? '/' + p : ''}"${isHere(p, route) ? ' class="on" aria-current="page"' : ''}>${icon(p)}<span>${l}</span>${badges[p] ? `<b class="badge">${Number(badges[p]) > 99 ? '99+' : Number(badges[p])}</b>` : ''}</a>`;
  const menu = NAV.map(g => `${g.label ? `<div class="sect">${g.label}</div>` : ''}${g.items.map(link).join('')}`).join('');
  const layout = shell
    ? `<div class="shell"><div class="top"><button type="button" data-nav-open aria-controls="menu" aria-expanded="false">${icon('menu')}<span>${esc(sectionOf(route) || 'Menú')}</span></button><a class="s" href="/admin/buscar" aria-label="Buscar en el panel">${icon('find')}</a><a href="/admin" aria-label="Inicio"><img src="/logo-emblem.png" alt=""></a></div>
<aside id="menu"><a class="brand" href="/admin"><img src="/logo-emblem.png" alt=""><div>Capa Cero 3D<small>Panel de control</small></div></a>
<form class="find" method="get" action="/admin/buscar" role="search"><input type="search" name="q" maxlength="80" placeholder="Buscar en el panel" aria-label="Buscar en el panel" autocomplete="off"></form>
<nav class="menu" aria-label="Apartados del panel">${menu}</nav>
<div class="foot"><a href="/" ${VIEW} data-title="capacero3d.com">${icon('eye')}<span>Ver la web</span></a>${themeBtn('Tema claro u oscuro')}<form method="post" action="/admin/logout"><input type="hidden" name="csrf" value="${esc(session.csrf)}"><button>${icon('logout')}<span>Salir</span></button></form></div></aside>
<div class="scrim" data-nav-close></div>
<div class="content"><main${pins ? ` data-pins="${esc(JSON.stringify(pins.map((x) => x.href)))}"` : ''}>${body}</main></div></div>`
    : `<div class="auth">${themeBtn('')}<div class="brand"><img src="/logo-emblem.png" alt=""><div>Capa Cero 3D</div></div>${body}</div>`;
  // Cada guion en su etiqueta: si uno falla, los demás siguen funcionando.
  const js = [shell ? SHELL_JS : EYE_JS, shell && TABLE_JS, shell && VIEW_JS, THEME_JS].concat(script).filter(Boolean).map(code => `<script nonce="${nonce}">${code}</script>`).join('') + (src ? `<script nonce="${nonce}" src="${esc(src)}" defer></script>` : '');
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><link rel="icon" href="/favicon-48x48.png"><title>${esc(title)} · Panel Capa Cero 3D</title>
<script nonce="${nonce}">${THEME_HEAD}</script><style nonce="${nonce}">${ADMIN_CSS}${css}</style></head><body>${layout}${js}</body></html>`;
  res.status(status).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
}

const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' });
/** Hace cuánto, en días de Madrid: «hoy», «ayer», «hace 5 días», «hace 3 meses». */
export function ago(date, now = new Date()) {
  const n = Math.round((Date.parse(DAY.format(now)) - Date.parse(DAY.format(new Date(date)))) / 86400000);
  if (n < 1) return 'hoy';
  if (n === 1) return 'ayer';
  if (n < 60) return `hace ${n} días`;
  return n < 730 ? `hace ${Math.round(n / 30.44)} meses` : `hace ${Math.round(n / 365.25)} años`;
}
