// Cuándo sale la ventana de la newsletter. Se recuerda en el navegador: 'done' si ya se apuntó, o la fecha hasta la que no vuelve a salir.
const KEY = 'capacero_newsletter_popup';
const REST_DAYS = 30;

export function popupAllowed(now = Date.now()) {
  try {
    const value = localStorage.getItem(KEY);
    return value !== 'done' && !(Number(value) > now);
  } catch {
    return false; // sin almacenamiento saldría en todas las páginas
  }
}

export function signedUp() {
  try { return localStorage.getItem(KEY) === 'done'; } catch { return false; }
}

const save = (value) => { try { localStorage.setItem(KEY, value); } catch { /* sin almacenamiento no se muestra */ } };
export const restPopup = (now = Date.now()) => save(String(now + REST_DAYS * 86400000));
export const stopPopup = () => save('done');

/** Tras 40 segundos, o tras 10 si ya ha bajado hasta la mitad de la página. Nunca al entrar. */
export const popupDue = (seconds, scrolled) => seconds >= 40 || (seconds >= 10 && scrolled >= 0.5);
