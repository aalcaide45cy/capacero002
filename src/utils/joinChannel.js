import { trackSocialClick } from './analytics';

export const JOIN_URL = 'https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join';

/**
 * El enlace va directo a YouTube (en el móvil puede abrir la app) y la pulsación se suma aparte en /unirme/web:
 * es el mismo recuento por día de las redes (/admin/messages), sin datos de quien pulsa.
 * Con `video` y `spot` ('bajo' o 'cabecera') se sabe además bajo qué vídeo y en qué botón se pulsó.
 */
export function trackJoin(place, video, spot) {
  trackSocialClick(`Hacerme miembro: ${place}`);
  const from = video?.youtubeId && spot ? `?v=${encodeURIComponent(video.youtubeId)}&l=${spot}` : '';
  fetch(`/unirme/web${from}`, { redirect: 'manual', keepalive: true, credentials: 'omit' }).catch(() => {});
}
