import { trackSocialClick } from './analytics';

export const JOIN_URL = 'https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join';

/**
 * El enlace va directo a YouTube (en el móvil puede abrir la app) y la pulsación se suma aparte en /unirme/web:
 * es el mismo recuento por día de las redes (/admin/messages), sin datos de quien pulsa.
 */
export function trackJoin(place) {
  trackSocialClick(`Hacerme miembro: ${place}`);
  fetch('/unirme/web', { redirect: 'manual', keepalive: true, credentials: 'omit' }).catch(() => {});
}
