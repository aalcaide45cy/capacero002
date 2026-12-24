// Elige qué frase de la línea de la newsletter toca. Recuerda en el navegador las ya vistas para no repetir hasta acabarlas todas.
import { LINE_HOOKS } from './newsletterCopy.js';

const KEY = 'capacero_newsletter_frases';

/** Una frase al azar entre las que faltan por ver. Al agotarlas empieza otra vuelta, sin repetir la última. */
export function nextHook(random = Math.random) {
  let seen = [];
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(saved)) seen = saved.filter((i) => LINE_HOOKS[i]);
  } catch { /* sin almacenamiento, al azar */ }
  if (new Set(seen).size >= LINE_HOOKS.length) seen = seen.slice(-1);
  const left = LINE_HOOKS.map((_, i) => i).filter((i) => !seen.includes(i));
  const pick = left[Math.floor(random() * left.length)];
  try { localStorage.setItem(KEY, JSON.stringify([...seen, pick])); } catch { /* sin almacenamiento, al azar */ }
  return LINE_HOOKS[pick];
}

let current;
/** La frase de esta visita: la misma mientras no se recargue la página. */
export const visitHook = () => (current ??= nextHook());
