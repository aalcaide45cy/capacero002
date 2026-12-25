// Lo que hace en la web quien se apunta a la newsletter: páginas, vídeos y botones, desde que envía sus datos.
// Solo con permiso de cookies. Se junta en memoria y sale cada pocos segundos y al irse. Nunca se guarda lo que escribe en un formulario o en sus apuntes.
import { hasConsent, onConsentChange } from './cookieConsent.js';

export const TRAIL_KEY = 'capa_cero_trail'; // cookieConsent.js lo borra si retira el permiso
const FLUSH_MS = 10000;
const SAME_MS = 3000; // el mismo paso repetido en este tiempo cuenta una vez

let queue = [];
let timer = null;
let last = { key: '', t: 0 };
let handled = false; // el clic en curso ya lo ha contado un aviso propio, con mejor nombre
let left = false;
let listening = false;

const current = () => { try { return hasConsent() ? localStorage.getItem(TRAIL_KEY) : null; } catch { return null; } };

export function flushTrail() {
  clearTimeout(timer);
  timer = null;
  const trail = current(), now = Date.now();
  const steps = queue.map(({ t, ...s }) => ({ ...s, ago: now - t }));
  queue = [];
  if (!trail || !steps.length) return;
  const body = JSON.stringify({ trail, steps });
  try {
    if (navigator.sendBeacon?.('/api/track', new Blob([body], { type: 'text/plain;charset=utf-8' }))) return;
    fetch('/api/track', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body }).catch(() => {});
  } catch { /* contar nunca estorba */ }
}

export function addStep(kind, label = '') {
  if (!current()) return;
  const text = String(label).replace(/\s+/g, ' ').trim().slice(0, 120), t = Date.now(), key = `${kind} ${text}`;
  if (key === last.key && t - last.t < SAME_MS) return;
  last = { key, t };
  if (kind !== 'leave') left = false;
  queue.push({ kind, label: text, path: location.pathname.slice(0, 200), t });
  if (queue.length >= 40) flushTrail();
  else timer ??= setTimeout(flushTrail, FLUSH_MS);
}

const EVENTS = {
  video_open: (d) => ['video', d.title],
  video_start: (d) => ['play', d.video_title],
  video_progress: (d) => ['progress', `${d.video_percent} % · ${d.video_title}`],
  video_complete: (d) => ['done', d.video_title],
  search_query: () => ['search'], // lo que busca no se guarda aquí: la política de privacidad no lo nombra
  social_click: (d) => ['click', d.platform],
  subscribe_click: (d) => ['click', `Suscribirse al canal (${d.source})`],
  download_click: (d) => ['click', `Descargar: ${d.label}`],
  card_click: () => null, // le sigue video_open
};
/** Pasa al recorrido los avisos de analytics.js que dicen algo. */
export function trailEvent({ type, details = {} }) {
  if (!Object.hasOwn(EVENTS, type)) return;
  handled = true;
  setTimeout(() => { handled = false; }, 0);
  const step = EVENTS[type](details);
  if (step) addStep(...step);
}

/** Nombre del botón o enlace pulsado. Vacío si no hay que contarlo. */
export function clickLabel(target) {
  const el = target?.closest?.('a, button, [role="button"]');
  if (!el || el.closest('form, [data-no-trail]')) return '';
  return el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || '';
}

function listen() {
  if (listening) return;
  listening = true;
  document.addEventListener('click', (e) => {
    const label = clickLabel(e.target);
    if (!label.trim()) return;
    handled = false;
    setTimeout(() => { if (!handled) addStep('click', label); }, 0);
  }, true);
  const leave = () => {
    if (left) return;
    addStep('leave');
    left = true;
    flushTrail();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
  window.addEventListener('pagehide', leave);
}

/** Al abrir una página de la web. */
export function openTrailPage() {
  if (!current()) return;
  listen();
  addStep('page', document.title);
}

export const newTrailId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, '0')).join('');

/** El alta ha salido bien: desde aquí se apunta lo que haga. Si aún no ha respondido a las cookies, desde que las acepte. */
export function startTrail(id) {
  const begin = () => {
    try { localStorage.setItem(TRAIL_KEY, id); } catch { return; }
    openTrailPage();
  };
  if (hasConsent()) { begin(); return; }
  const stop = onConsentChange((accepted) => { if (accepted) { stop(); begin(); } });
}
