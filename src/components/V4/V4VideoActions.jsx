import React, { useEffect, useState } from 'react';
import { Clock, Cookie, Crown, Heart, Play, RotateCcw, X, Youtube } from 'lucide-react';
import { trackSocialClick, trackSubscribe } from '../../utils/analytics';
import { getConsent, onConsentChange, setConsent } from '../../utils/cookieConsent';
import { formatSecondsToTime } from '../../utils/courseProgress';
import { JOIN_URL, trackJoin } from '../../utils/joinChannel';
import { getYouTubeWatchUrl } from '../../utils/recommendVideo';

const SUBSCRIBE_URL = 'https://www.youtube.com/@CapaCero0?sub_confirmation=1';

const BIG_BUTTON = 'flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-3 rounded-xl text-[13px] sm:text-sm font-extrabold whitespace-nowrap border transition-all active:scale-[0.98] cursor-pointer';
const YOUTUBE_BUTTON = `${BIG_BUTTON} bg-red-600 hover:bg-red-500 border-red-400/50 text-white shadow-lg shadow-red-950/40`;

// Los enlaces a YouTube llevan rel="noopener" sin "noreferrer": así YouTube Studio puede atribuir la visita a la web.

/**
 * Botones grandes bajo el reproductor: ver en YouTube, suscribirse y hacerse miembro (en móvil, este en su propia fila).
 * Con `subscribeOnly` se quita el primero, para no repetir «Ver en YouTube» junto al vídeo recomendado.
 */
export function VideoChannelButtons({ video, source, subscribeOnly = false }) {
  return (
    <div className={`grid gap-2.5 sm:gap-3 ${subscribeOnly ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-3'}`}>
      {!subscribeOnly && (
        <a
          href={getYouTubeWatchUrl(video)}
          target="_blank"
          rel="noopener"
          onClick={() => trackSocialClick(`YouTube: ver vídeo (${source})`)}
          className={YOUTUBE_BUTTON}
        >
          <Youtube className="w-5 h-5 shrink-0" />
          <span>Ver en YouTube</span>
        </a>
      )}
      <a
        href={SUBSCRIBE_URL}
        target="_blank"
        rel="noopener"
        onClick={() => trackSubscribe(`Bajo el vídeo (${source})`, video)}
        className={`${BIG_BUTTON} bg-zinc-900 hover:bg-zinc-800 border-pink-500/50 hover:border-pink-400 text-pink-100 hover:text-white`}
      >
        <Heart className="w-5 h-5 shrink-0 text-pink-400 fill-pink-400/40" />
        <span>Suscribirme</span>
      </a>
      <a
        href={JOIN_URL}
        target="_blank"
        rel="noopener"
        onClick={() => trackJoin(`Bajo el vídeo (${source})`, video, 'bajo')}
        className={`${BIG_BUTTON} ${subscribeOnly ? '' : 'col-span-2 lg:col-span-1'} bg-amber-950/50 hover:bg-amber-900/60 border-amber-500/60 hover:border-amber-400 text-amber-100 hover:text-white`}
      >
        <Crown className="w-5 h-5 shrink-0 text-amber-400 fill-amber-400/40" />
        <span>Hacerme miembro</span>
      </a>
    </div>
  );
}

/** Recomendación al terminar el vídeo. Va debajo del reproductor y no hace nada hasta que se pulsa. */
export function NextVideoCard({ nextVideo, isCourseLesson, source, watchHereHref, onWatchHere }) {
  if (!nextVideo) return null;
  return (
    <section
      aria-label="Siguiente vídeo recomendado"
      className="bg-zinc-900/90 border border-cyan-500/50 rounded-2xl p-3 sm:p-4 text-left shadow-xl shadow-cyan-950/40 animate-fade-in"
    >
      <div className="flex items-center gap-3 sm:gap-4">
        <img
          src={nextVideo.thumbnail}
          alt=""
          className="w-28 sm:w-40 aspect-video object-cover rounded-xl shrink-0 bg-black"
        />
        <div className="min-w-0">
          <p className="text-xs font-bold text-cyan-300 mb-1">
            {isCourseLesson ? 'Siguiente lección del curso' : 'Te recomiendo ahora'}
          </p>
          <h3 className="text-sm sm:text-base font-bold text-white leading-snug line-clamp-2">{nextVideo.title}</h3>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 mt-3">
        <a
          href={getYouTubeWatchUrl(nextVideo)}
          target="_blank"
          rel="noopener"
          onClick={() => trackSocialClick(`YouTube: vídeo recomendado (${source})`)}
          className={YOUTUBE_BUTTON}
        >
          <Youtube className="w-5 h-5 shrink-0" />
          <span>Ver en YouTube</span>
        </a>
        <a
          href={watchHereHref}
          onClick={onWatchHere}
          className={`${BIG_BUTTON} bg-zinc-950 hover:bg-zinc-800 border-zinc-700 text-zinc-200 hover:text-white`}
        >
          <Play className="w-4 h-4 shrink-0 fill-current" />
          <span>Ver aquí</span>
        </a>
      </div>
    </section>
  );
}

/** Aviso de progreso guardado: el reproductor ya está colocado en ese punto. */
export function ResumeNotice({ seconds, onRestart, onClose }) {
  return (
    <div className="bg-zinc-900/90 border border-cyan-500/40 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 text-left">
      <p className="text-xs sm:text-sm text-zinc-200 flex items-center gap-2">
        <Clock className="w-4 h-4 text-cyan-300 shrink-0" />
        <span>
          Pulsa el play y empezará en <strong className="text-cyan-300">{formatSecondsToTime(seconds)}</strong>
        </span>
      </p>
      <div className="flex items-center gap-2 ml-auto">
        <button
          type="button"
          onClick={onRestart}
          className="flex items-center gap-1.5 bg-zinc-950 hover:bg-zinc-800 text-zinc-200 hover:text-white border border-zinc-700 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Desde el inicio</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="p-2 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          aria-label="Cerrar aviso"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

/** Solo para quien rechazó las cookies: puede cambiar de opinión. El vídeo se ve igual en los dos casos. */
export function RejectedCookiesNotice() {
  const [isRejected, setIsRejected] = useState(() => getConsent() === 'rejected');
  useEffect(() => onConsentChange((accepted) => setIsRejected(!accepted)), []);

  if (!isRejected) return null;
  return (
    <aside
      aria-label="Cookies rechazadas"
      className="bg-zinc-950 border border-zinc-800 rounded-2xl px-3 py-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 text-left"
    >
      <p className="flex-1 basis-60 text-xs sm:text-sm text-zinc-400 leading-relaxed flex items-start gap-2">
        <Cookie className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
        <span>
          Aceptar cookies ayuda a mantener esta web gratis: miden las visitas y personalizan los anuncios de los vídeos.{' '}
          <a href="/politica-privacidad#cookies" className="text-zinc-300 underline hover:text-white">Más información</a>
        </span>
      </p>
      <button
        type="button"
        onClick={() => setConsent(true)}
        className="ml-auto bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white border border-zinc-700 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
      >
        Aceptar cookies
      </button>
    </aside>
  );
}
