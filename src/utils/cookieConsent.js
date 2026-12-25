// Permiso de cookies. Mientras no sea 'accepted' no se carga Google Analytics, no se guardan
// identificadores de visitante y los vídeos usan el modo de privacidad mejorada de YouTube.
// index.html lee la misma clave y escucha el mismo evento para cargar Google Analytics.

const STORAGE_KEY = 'cookieConsent_CapaCero';
const CHANGE_EVENT = 'capacero:consent';
const OPEN_EVENT = 'capacero:open-cookies';
const GA_ID = 'G-Y8RT9QWCD9';

/** 'accepted', 'rejected' o null si aún no ha elegido. */
export function getConsent() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'accepted' || value === 'rejected' ? value : null;
  } catch {
    return null;
  }
}

export const hasConsent = () => getConsent() === 'accepted';

// Al rechazar o retirar el permiso se borra lo que ya hubiera guardado
function clearTrackingData() {
  window[`ga-disable-${GA_ID}`] = true;
  const domains = ['', `; domain=${location.hostname}`, `; domain=.${location.hostname.replace(/^www\./, '')}`];
  document.cookie.split(';').map((c) => c.split('=')[0].trim()).filter((name) => /^_ga/.test(name)).forEach((name) => {
    domains.forEach((domain) => {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
    });
  });
  ['capa_cero_uid', 'capa_cero_trail'].forEach((k) => localStorage.removeItem(k));
  ['capa_cero_sid', 'capa_cero_geo', 'capa_cero_visit_sent'].forEach((k) => sessionStorage.removeItem(k));
}

export function setConsent(accepted) {
  const value = accepted ? 'accepted' : 'rejected';
  try {
    localStorage.setItem(STORAGE_KEY, value);
    if (accepted) window[`ga-disable-${GA_ID}`] = false;
    else clearTrackingData();
  } catch { /* sin almacenamiento, el permiso solo vale para esta página */ }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: value }));
}

/** Avisa de cada cambio con true (aceptado) o false (rechazado). Devuelve la función para dejar de escuchar. */
export function onConsentChange(callback) {
  const handler = (e) => callback(e.detail === 'accepted');
  window.addEventListener(CHANGE_EVENT, handler);
  return () => window.removeEventListener(CHANGE_EVENT, handler);
}

/** Vuelve a mostrar el aviso para cambiar de opinión. */
export const openCookieSettings = () => window.dispatchEvent(new Event(OPEN_EVENT));

export function onOpenCookieSettings(callback) {
  window.addEventListener(OPEN_EVENT, callback);
  return () => window.removeEventListener(OPEN_EVENT, callback);
}
