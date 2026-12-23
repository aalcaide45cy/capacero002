import { useCallback, useEffect, useRef, useState } from 'react';
import { trackVideoStart, trackVideoProgress, trackVideoComplete } from '../../utils/analytics';
import { saveCourseProgress, saveVideoPlaybackTime } from '../../utils/courseProgress';
import { hasConsent, onConsentChange } from '../../utils/cookieConsent';
import { extractCourseKey } from '../../utils/recommendVideo';

const PLAYING = 1;
const PAUSED = 2;
const ENDED = 0;

let apiPromise = null;

// Carga la API de YouTube una sola vez. Si falla (bloqueador, red), el vídeo se ve igual, sin guardar el progreso.
function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof prevReady === 'function') prevReady();
        resolve(window.YT);
      };
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.onerror = () => {
        apiPromise = null;
        reject(new Error('No se pudo cargar la API de YouTube'));
      };
      document.head.appendChild(tag);
    });
  }
  return apiPromise;
}

// Sin permiso de cookies se usa el modo de privacidad mejorada de YouTube (anuncios sin personalizar)
const getEmbedHost = () => (hasConsent() ? 'www.youtube.com' : 'www.youtube-nocookie.com');

function buildEmbedUrl(host, youtubeId, startSecond) {
  const params = new URLSearchParams({
    enablejsapi: '1',
    playsinline: '1',
    rel: '0',
    origin: window.location.origin
  });
  if (startSecond > 0) params.set('start', String(startSecond));
  return `https://${host}/embed/${youtubeId}?${params}`;
}

/**
 * Reproductor normal de YouTube: nunca arranca solo, el visitante pulsa el play de YouTube.
 * (YouTube no cuenta como visualización la reproducción automática de vídeos incrustados.)
 * Nada debe dibujarse encima del contenedor: lo prohíben las normas de YouTube.
 *
 * Guarda el progreso y envía la telemetría. Devuelve el ref del contenedor, el estado y `seekTo`.
 */
export function useLessonPlayer(video, startSecond = 0) {
  const containerRef = useRef(null);
  const playerRef = useRef(null);
  const startedRef = useRef(false);
  const endedRef = useRef(false);
  const currentRef = useRef(startSecond);
  const flushRef = useRef(() => {});

  const [embedHost, setEmbedHost] = useState(getEmbedHost);
  const [hasStarted, setHasStarted] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [liveSeconds, setLiveSeconds] = useState(startSecond);
  const [duration, setDuration] = useState(null);

  const youtubeId = video?.youtubeId;

  // Si cambia el permiso, el reproductor se recarga, salvo que el vídeo ya esté en marcha
  useEffect(() => onConsentChange(() => {
    if (!startedRef.current) setEmbedHost(getEmbedHost());
  }), []);

  useEffect(() => {
    const container = containerRef.current;
    if (!youtubeId || !container) return undefined;

    // Fijo durante todo el efecto: al cambiar de vídeo, el último guardado debe ir al vídeo anterior
    const lesson = video;
    let isMounted = true;
    let player = null;
    let isPlaying = false;
    let lastSaved = startSecond;
    const milestones = new Set();

    startedRef.current = false;
    endedRef.current = false;
    currentRef.current = startSecond;
    setHasStarted(false);
    setHasEnded(false);
    setLiveSeconds(startSecond);
    setDuration(null);

    const save = (seconds) => {
      const courseKey = extractCourseKey(lesson.category);
      saveVideoPlaybackTime(lesson.youtubeId, seconds, courseKey);
      if (lesson.id && lesson.id !== lesson.youtubeId) saveVideoPlaybackTime(lesson.id, seconds, courseKey);
      if (courseKey) saveCourseProgress(courseKey, lesson, seconds);
      lastSaved = seconds;
    };

    const readTime = () => {
      const t = player?.getCurrentTime?.();
      if (typeof t === 'number' && !Number.isNaN(t)) currentRef.current = Math.floor(t);
      return currentRef.current;
    };

    const readDuration = () => {
      const d = player?.getDuration?.();
      if (d > 0) setDuration(Math.floor(d));
      return d || 0;
    };

    // Los 2 primeros segundos no se guardan como progreso
    const flush = () => {
      if (!startedRef.current || endedRef.current) return;
      const t = readTime();
      if (t > 2) save(t);
    };
    flushRef.current = flush;

    const onStateChange = ({ data }) => {
      if (!isMounted) return;
      isPlaying = data === PLAYING;
      if (data === PLAYING) {
        endedRef.current = false;
        setHasEnded(false);
        readDuration();
        if (!startedRef.current) {
          startedRef.current = true;
          setHasStarted(true);
          trackVideoStart(lesson);
        }
      } else if (data === PAUSED) {
        flush();
      } else if (data === ENDED && startedRef.current && !endedRef.current) {
        endedRef.current = true;
        setHasEnded(true);
        trackVideoComplete(lesson);
        save(0);
      }
    };

    const iframe = document.createElement('iframe');
    iframe.src = buildEmbedUrl(embedHost, youtubeId, startSecond);
    iframe.title = lesson.title || 'Vídeo de YouTube';
    iframe.className = 'w-full h-full border-0';
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.allowFullscreen = true;
    container.replaceChildren(iframe);

    loadYouTubeApi().then((YT) => {
      if (!isMounted) return;
      player = new YT.Player(iframe, {
        host: `https://${embedHost}`,
        events: {
          onReady: () => {
            if (!isMounted) return;
            playerRef.current = player;
            readDuration();
          },
          onStateChange
        }
      });
    }).catch(() => {});

    const timer = setInterval(() => {
      if (!isPlaying) return;
      const t = readTime();
      setLiveSeconds(t);
      if (t > 2 && Math.abs(t - lastSaved) >= 2) save(t);
      const total = readDuration();
      if (total > 0) {
        const percent = Math.floor((t / total) * 100);
        [25, 50, 75].forEach((m) => {
          if (percent >= m && !milestones.has(m)) {
            milestones.add(m);
            trackVideoProgress(lesson, m);
          }
        });
      }
    }, 1000);

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      flush();
      isMounted = false;
      flushRef.current = () => {};
      playerRef.current = null;
      clearInterval(timer);
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      try { player?.destroy?.(); } catch { /* el reproductor ya no existe */ }
      container.replaceChildren();
    };
  }, [youtubeId, startSecond, embedHost]);

  /**
   * Salta a un segundo. Si el visitante aún no ha pulsado el play, solo deja el vídeo preparado en ese punto.
   */
  const seekTo = useCallback((seconds) => {
    const target = Math.max(0, Math.floor(seconds || 0));
    currentRef.current = target;
    setLiveSeconds(target);
    const player = playerRef.current;
    if (player && startedRef.current) {
      player.seekTo(target, true);
      player.playVideo();
    } else if (player) {
      player.cueVideoById({ videoId: youtubeId, startSeconds: target });
    } else {
      const iframe = containerRef.current?.querySelector('iframe');
      if (iframe) iframe.src = buildEmbedUrl(embedHost, youtubeId, target);
    }
  }, [youtubeId, embedHost]);

  const saveNow = useCallback(() => flushRef.current(), []);

  return { containerRef, hasStarted, hasEnded, liveSeconds, duration, seekTo, saveNow };
}
