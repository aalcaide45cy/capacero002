// Chinchetas del panel: los apartados que el administrador fija para tenerlos a mano en Inicio.
// Se guardan en `settings` (clave panel_pins) como lista de { href, label }, así valen en cualquier dispositivo.

export const PINS_KEY = 'panel_pins';
export const MAX_PINS = 12;

// Solo direcciones del propio panel: una pantalla y, si acaso, un bloque de ella.
const HREF = /^\/admin(\/[a-z0-9-]+){0,3}(#[a-z0-9-]{1,60})?$/;

/** Devuelve la chincheta limpia, o null si no apunta al panel o no tiene nombre. */
export function cleanPin(pin) {
  const href = typeof pin?.href === 'string' ? pin.href : '';
  const label = typeof pin?.label === 'string' ? pin.label.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  return HREF.test(href) && href.length <= 120 && label ? { href, label } : null;
}

/** Lo guardado, sin lo que no sea válido ni repetidos. */
export function listPins(stored) {
  const seen = new Set();
  // Según cómo esté definida la columna, el valor llega ya como lista o como texto JSON.
  if (typeof stored === 'string') { try { stored = JSON.parse(stored); } catch { stored = []; } }
  return (Array.isArray(stored) ? stored : []).map(cleanPin).filter((p) => p && !seen.has(p.href) && seen.add(p.href)).slice(0, MAX_PINS);
}

/**
 * Fija o quita una chincheta. Devuelve { pins } con la lista nueva o { error } si no se puede.
 * on: true la pone (al final) · false la quita.
 */
export function togglePin(stored, pin, on) {
  const pins = listPins(stored);
  const href = typeof pin?.href === 'string' ? pin.href : '';
  if (!on) return { pins: pins.filter((p) => p.href !== href) };
  const clean = cleanPin(pin);
  if (!clean) return { error: 'Ese apartado no se puede fijar.' };
  const rest = pins.filter((p) => p.href !== clean.href);
  if (rest.length >= MAX_PINS) return { error: `Ya tienes ${MAX_PINS} fijados. Quita alguno en Inicio.` };
  return { pins: [...rest, clean] };
}
