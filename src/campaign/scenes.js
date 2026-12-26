// src/campaign/scenes.js - Animaciones de impresión 3D ya hechas, para las campañas. Cada una es un SVG de 200×200 que se mueve solo con CSS.
// --c es el color principal y --c2 el secundario; los dos se eligen en el compositor.

const layers = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');

const SVG = {
  // El jarrón crece de abajo arriba mientras el cabezal va y viene justo encima.
  impresora: `<defs><clipPath id="i"><rect class="i-clip" x="40" y="64" width="120" height="104"/></clipPath><clipPath id="j"><path d="M74 168C52 142 66 128 80 108 88 96 82 82 76 66H124C118 82 112 96 120 108 134 128 148 142 126 168Z"/></clipPath></defs>
<rect x="18" y="20" width="164" height="10" rx="5" fill="var(--c2)"/><rect x="18" y="20" width="10" height="160" rx="5" fill="var(--c2)"/><rect x="172" y="20" width="10" height="160" rx="5" fill="var(--c2)"/>
<rect x="12" y="176" width="176" height="12" rx="6" fill="var(--c2)"/><rect x="42" y="168" width="116" height="7" rx="3" fill="#0f172a" stroke="var(--c2)" stroke-width="2"/>
<g clip-path="url(#i)"><path d="M74 168C52 142 66 128 80 108 88 96 82 82 76 66H124C118 82 112 96 120 108 134 128 148 142 126 168Z" fill="var(--c)"/><g clip-path="url(#j)">${layers(16, (i) => `<path d="M50 ${165 - i * 6.4}H150" stroke="#000" stroke-opacity=".17" stroke-width="1.6"/>`)}</g><path d="M84 160C70 140 80 128 90 110" stroke="#fff" stroke-opacity=".45" stroke-width="5" stroke-linecap="round" fill="none"/></g>
<g class="i-z"><rect x="24" y="36" width="152" height="6" rx="3" fill="var(--c2)" opacity=".75"/><g class="i-x"><rect x="84" y="28" width="32" height="24" rx="5" fill="#e2e8f0"/><circle cx="100" cy="40" r="6" fill="var(--c)"/><path d="M93 52h14l-4 9h-6z" fill="#f59e0b"/><circle class="i-hot" cx="100" cy="63" r="3.5" fill="#fde68a"/></g></g>`,
  // Una pieza con voladizo: los soportes tiemblan, se sueltan de una vez y la pieza queda limpia.
  soportes: `<rect x="14" y="172" width="172" height="10" rx="5" fill="var(--c2)" opacity=".55"/>
<g class="s-sup" stroke="var(--c2)" stroke-width="5" stroke-linecap="round" fill="none"><path d="M44 170V120M44 146 30 122M44 138 58 118"/><path d="M156 170V120M156 146 170 122M156 138 142 118"/><path d="M26 118H64M136 118H174" stroke-width="4" stroke-dasharray="3 6"/></g>
<g class="s-pc"><path d="M82 172V112H22Q14 112 14 104V64Q14 54 24 54H176Q186 54 186 64V104Q186 112 178 112H118V172Z" fill="var(--c)"/>${layers(9, (i) => `<path d="M16 ${61 + i * 6}H184" stroke="#000" stroke-opacity=".13" stroke-width="1.5"/>`)}${layers(9, (i) => `<path d="M83 ${117 + i * 6}H117" stroke="#000" stroke-opacity=".13" stroke-width="1.5"/>`)}<path d="M28 64H110" stroke="#fff" stroke-opacity=".5" stroke-width="5" stroke-linecap="round"/></g>
<g class="s-ok"><circle cx="156" cy="44" r="21" fill="#22c55e" stroke="#fff" stroke-width="4"/><path d="m146 44 7 8 13-15" stroke="#fff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g>`,
  bobina: `<path class="b-hilo" d="M100 26C150 26 182 34 182 74S150 118 160 190" fill="none" stroke="var(--c)" stroke-width="6" stroke-linecap="round" stroke-dasharray="14 5"/>
<g class="b-gira"><circle cx="92" cy="104" r="78" fill="var(--c2)"/><circle cx="92" cy="104" r="78" fill="none" stroke="#000" stroke-opacity=".2" stroke-width="5"/><circle cx="92" cy="104" r="61" fill="var(--c)"/>${layers(6, (i) => `<circle cx="92" cy="104" r="${58 - i * 5}" fill="none" stroke="#000" stroke-opacity=".17" stroke-width="1.8"/>`)}
<circle cx="92" cy="104" r="29" fill="var(--c2)"/><circle cx="92" cy="104" r="13" fill="#0b1220"/>${layers(3, (i) => `<circle cx="92" cy="104" r="7" transform="rotate(${i * 120} 92 104) translate(0 -69.5)" fill="#0b1220" opacity=".7"/>`)}${layers(3, (i) => `<rect x="89" y="78" width="6" height="11" rx="3" transform="rotate(${i * 120 + 60} 92 104)" fill="#fff" opacity=".6"/>`)}</g>`,
  espaguetis: `<rect x="16" y="172" width="168" height="12" rx="6" fill="var(--c2)"/><rect x="66" y="146" width="68" height="26" rx="3" fill="var(--c)" opacity=".8"/>${layers(4, (i) => `<path d="M67 ${152 + i * 6}H133" stroke="#000" stroke-opacity=".18" stroke-width="1.5"/>`)}
<path class="e-lio" pathLength="100" d="M100 52C96 82 128 84 116 104S66 96 70 118 134 104 136 126 66 124 58 142 146 128 148 150 52 142 44 160 122 150 156 164 88 168 60 162 118 138 104 128 80 150 98 156 140 146 128 134" fill="none" stroke="var(--c)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
<g class="e-cab"><rect x="80" y="8" width="40" height="28" rx="6" fill="#e2e8f0"/><circle cx="100" cy="22" r="7" fill="var(--c)"/><path d="M91 36h18l-5 11h-8z" fill="#f59e0b"/></g>`,
  regalo: `<g class="r-pdf"><rect x="66" y="42" width="68" height="88" rx="6" fill="#fff"/><path d="M78 62h44M78 76h44M78 90h28" stroke="#94a3b8" stroke-width="6" stroke-linecap="round"/><rect x="78" y="102" width="30" height="16" rx="4" fill="#ef4444"/></g>
<rect x="38" y="104" width="124" height="80" rx="8" fill="var(--c)"/><rect x="90" y="104" width="20" height="80" fill="var(--c2)"/><path d="M38 112h124" stroke="#000" stroke-opacity=".16" stroke-width="12"/>
<g class="r-tapa"><rect x="28" y="84" width="144" height="28" rx="7" fill="var(--c)"/><rect x="28" y="84" width="144" height="28" rx="7" fill="#fff" opacity=".16"/><rect x="89" y="84" width="22" height="28" fill="var(--c2)"/><path d="M100 84C70 84 58 66 70 58S98 66 100 84C102 66 118 50 130 58S130 84 100 84Z" fill="none" stroke="var(--c2)" stroke-width="9" stroke-linejoin="round"/></g>
<g class="r-luz" fill="#fde68a"><path d="m34 44 4 10 10 4-10 4-4 10-4-10-10-4 10-4z"/><path d="m166 28 3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/><path d="m152 70 2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z"/></g>`,
  flecha: `<g class="f-mueve"><path class="f-trazo" pathLength="100" d="M22 44C70 18 150 34 146 140" fill="none" stroke="var(--c)" stroke-width="13" stroke-linecap="round"/><path class="f-punta" pathLength="100" d="M112 116 147 160 176 110" fill="none" stroke="var(--c)" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/></g>`
};

export const sceneSvg = (name) => `<svg viewBox="0 0 200 200" width="100%" height="100%" aria-hidden="true" style="overflow:visible">${SVG[name] || ''}</svg>`;

export const SCENE_CSS = `
.i-clip{animation:i-clip 7s steps(16) infinite}@keyframes i-clip{0%{transform:translateY(104px)}78%,100%{transform:none}}
.i-z{animation:i-z 7s steps(16) infinite}@keyframes i-z{0%{transform:translateY(104px)}78%,100%{transform:none}}
.i-x{animation:i-x .55s ease-in-out infinite alternate}@keyframes i-x{from{transform:translateX(-24px)}to{transform:translateX(24px)}}
.i-hot{animation:i-hot .5s infinite alternate}@keyframes i-hot{to{opacity:.35}}
.s-sup{animation:s-sup 5s infinite}@keyframes s-sup{0%,32%{transform:none;opacity:1}34%,38%,42%{transform:translateX(-3px)}36%,40%,44%{transform:translateX(3px)}46%{transform:none;opacity:1}58%{transform:translateY(42px) rotate(3deg);opacity:0}94%{transform:none;opacity:0}100%{opacity:1}}
.s-pc{transform-origin:100px 172px;animation:s-pc 5s infinite}@keyframes s-pc{0%,54%,72%,100%{transform:none}60%{transform:scale(1.04,.96)}66%{transform:scale(.98,1.03)}}
.s-ok{transform-box:fill-box;transform-origin:center;animation:s-ok 5s infinite}@keyframes s-ok{0%,58%{transform:scale(0)}66%{transform:scale(1.2)}70%,92%{transform:none}97%,100%{transform:scale(0)}}
.b-gira{transform-origin:92px 104px;animation:b-gira 7s linear infinite}@keyframes b-gira{to{transform:rotate(360deg)}}
.b-hilo{animation:b-hilo .7s linear infinite}@keyframes b-hilo{to{stroke-dashoffset:-19}}
.e-lio{stroke-dasharray:100;animation:e-lio 6s linear infinite}@keyframes e-lio{0%{stroke-dashoffset:100}75%,92%{stroke-dashoffset:0;opacity:1}100%{stroke-dashoffset:0;opacity:0}}
.e-cab{animation:e-cab .9s ease-in-out infinite alternate}@keyframes e-cab{from{transform:translateX(-20px)}to{transform:translateX(20px)}}
.r-tapa{transform-origin:40px 112px;animation:r-tapa 4.5s infinite}@keyframes r-tapa{0%,18%{transform:none}22%,26%{transform:rotate(-3deg)}24%{transform:rotate(2deg)}38%,82%{transform:translate(-14px,-26px) rotate(-24deg)}94%,100%{transform:none}}
.r-pdf{animation:r-pdf 4.5s infinite}@keyframes r-pdf{0%,26%{transform:translateY(64px)}44%,80%{transform:translateY(-14px)}94%,100%{transform:translateY(64px)}}
.r-luz path{transform-box:fill-box;transform-origin:center;animation:r-luz 4.5s infinite}.r-luz path:nth-child(2){animation-delay:.15s}.r-luz path:nth-child(3){animation-delay:.3s}@keyframes r-luz{0%,36%,84%,100%{transform:scale(0)}46%,60%{transform:scale(1.15)}53%,72%{transform:scale(.8)}}
.f-mueve{animation:f-mueve .8s ease-in-out infinite alternate}@keyframes f-mueve{to{transform:translate(4px,12px)}}
.f-trazo,.f-punta{stroke-dasharray:100;animation:f-trazo .7s ease-out both}.f-punta{animation-delay:.55s;animation-duration:.35s}@keyframes f-trazo{from{stroke-dashoffset:101}to{stroke-dashoffset:0}}`;
