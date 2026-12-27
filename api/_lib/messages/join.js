// api/_lib/messages/join.js - Enlace corto /unirme/<red>: suma una pulsación y redirige a la página de miembros del canal.
// Solo se guarda un recuento por día y red (y, en los botones de la web, bajo qué vídeo); ningún dato de quien pulsa.
import { JOIN_URL } from '../access/core.js';

export const SHORT_LINK = 'https://www.capacero3d.com/unirme';
/** Página de la guía. Con ?r=<red> se sabe desde qué red se mandó el enlace. */
export const GUIDE_PAGE = 'https://www.capacero3d.com/guia';
export const NETWORKS = { ig: 'Instagram', fb: 'Facebook', tiktok: 'TikTok', yt: 'YouTube' };
// Lo que se cuenta: las redes y los botones «Hacerme miembro» de la propia web (src/utils/joinChannel.js).
export const SOURCES = { ...NETWORKS, web: 'Botones de la web' };

// Robots que abren los enlaces para la vista previa del chat. Los navegadores internos de las apps (Instagram, FBAN, BytedanceWebview) sí son personas.
const BOTS = /bot\b|bot\/|crawl|spider|preview|facebookexternalhit|facebookcatalog|meta-external|whatsapp\/|slack|embedly|headless|lighthouse|curl|wget|python|okhttp|go-http|node-fetch|axios|java\/|scrap|googleother|google-/i;
/** Dónde está el botón de la web que se pulsa: bajo el reproductor o en la cabecera de la ventana del vídeo. */
export const PLACES = { bajo: 'Bajo el vídeo', cabecera: 'Arriba, en la cabecera' };
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
/** Vídeo y botón de una pulsación de la web (/unirme/web?v=<id>&l=<sitio>), o null si no vienen bien. */
export function videoClick(net, query) {
  const video = String(query?.v || ''), place = String(query?.l || '');
  return net === 'web' && VIDEO_ID.test(video) && Object.hasOwn(PLACES, place) ? { video, place } : null;
}

export const isBot = (ua) => String(ua || '').length <= 20 || BOTS.test(ua);
export function isPerson(req) {
  const purpose = `${req.headers['sec-purpose'] || ''} ${req.headers.purpose || ''}`;
  return req.method === 'GET' && !isBot(req.headers['user-agent']) && !/prefetch|preview/i.test(purpose);
}

/** Redirige siempre, aunque la base de datos falle o tarde: contar nunca debe hacer esperar a quien va a unirse. */
export async function joinRedirect(req, res, net, getPool) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).end();
  if (isPerson(req)) {
    const network = Object.hasOwn(SOURCES, net) ? net : 'otro';
    let timer;
    const from = videoClick(net, req.query);
    const count = (async () => {
      const pool = getPool();
      await Promise.all([pool.query(
        `INSERT INTO join_clicks (day, network, clicks) VALUES ((now() AT TIME ZONE 'Europe/Madrid')::date, $1, 1)
         ON CONFLICT (day, network) DO UPDATE SET clicks = join_clicks.clicks + 1`, [network]),
      from && pool.query(
        `INSERT INTO join_video_clicks (day, video, place, clicks) VALUES ((now() AT TIME ZONE 'Europe/Madrid')::date, $1, $2, 1)
         ON CONFLICT (day, video, place) DO UPDATE SET clicks = join_video_clicks.clicks + 1`, [from.video, from.place]).catch(err => console.error('unirme vídeo:', err.message))]);
    })().catch(err => console.error('unirme:', err.message));
    await Promise.race([count, new Promise(r => { timer = setTimeout(r, 2000); })]);
    clearTimeout(timer);
  }
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Location', JOIN_URL);
  return res.status(302).end();
}
