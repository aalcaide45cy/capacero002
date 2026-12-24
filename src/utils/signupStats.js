// Recuentos de la línea y la ventana de la newsletter. Solo con permiso de cookies. Se juntan en memoria y viajan con el envío de la sesión, sin peticiones propias.
import { hasConsent } from './cookieConsent.js';
import { SIGNUP_PLACES, SIGNUP_STEPS } from './newsletterCopy.js';

const done = new Set();
let pending = [];

/** Cuenta un paso, como mucho una vez por página. Quien llega a un paso ha pasado por los anteriores, así que se cuentan también. */
export function countSignup(source, step, hook = '') {
  const place = SIGNUP_PLACES[source];
  if (!place || !hasConsent()) return;
  const at = SIGNUP_STEPS.indexOf(step);
  if (step === 'close' && done.has(`${place} sent`)) return; // cerrar después de apuntarse no es un rechazo
  for (const s of at < 0 ? [step] : SIGNUP_STEPS.slice(0, at + 1)) {
    const key = `${place} ${s}`;
    if (done.has(key)) continue;
    done.add(key);
    pending.push({ place, step: s, hook });
  }
}

export function takeSignupCounts() {
  const out = pending;
  pending = [];
  return out;
}
