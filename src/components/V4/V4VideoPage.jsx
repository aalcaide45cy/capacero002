import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft, Download, Lightbulb, ExternalLink, Heart, Eye, MessageCircle,
  ChevronRight, BookOpen, Calendar, AlertCircle, Youtube
} from 'lucide-react';
import { getInitialV4Videos, loadV4Videos } from '../../utils/loadV4Videos';
import { initAnalyticsSession, trackSocialClick } from '../../utils/analytics';
import { getVideoPlaybackTime } from '../../utils/courseProgress';
import { extractCourseKey, getNextVideo, getYouTubeWatchUrl } from '../../utils/recommendVideo';
import { useLessonPlayer } from './useLessonPlayer';
import { NextVideoCard, RejectedCookiesNotice, ResumeNotice, VideoChannelButtons } from './V4VideoActions';
import VideoDescription from './VideoDescription';
import V4CircuitBackground from './V4CircuitBackground';
import V4Footer from './V4Footer';
import SiteCampaign from './SiteCampaign';

function formatCounter(num) {
  if (num === undefined || num === null || isNaN(num) || num <= 0) return '0';
  if (num >= 1000000) return (num / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(num);
}

function formatPublishedDate(dateStr) {
  if (!dateStr) return 'Reciente';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 'Reciente';
    return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return 'Reciente';
  }
}

// Google enlaza cada capítulo como /video/<slug>#t=<segundos>: el vídeo queda preparado en ese punto
function getLinkedSecond() {
  const match = typeof window !== 'undefined' && /^#t=(\d{1,5})$/.exec(window.location.hash);
  return match ? Number(match[1]) : null;
}

export default function V4VideoPage() {
  const [videos, setVideos] = useState(() => getInitialV4Videos());
  // El aviso de «seguir donde lo dejaste» no aplica a quien llega con un enlace a un capítulo
  const [isResumeNoticeClosed, setIsResumeNoticeClosed] = useState(() => getLinkedSecond() !== null);

  // Extraer slug de la URL actual: /video/<slug>
  const pathSlug = typeof window !== 'undefined'
    ? window.location.pathname.replace(/^\/video\/?/, '').replace(/\/$/, '').toLowerCase()
    : '';

  // Quien entra directamente al vídeo (Google, redes) también cuenta en las estadísticas
  useEffect(() => { initAnalyticsSession(); }, []);

  useEffect(() => {
    let isMounted = true;
    loadV4Videos().then((fresh) => {
      if (isMounted && Array.isArray(fresh) && fresh.length > 0) {
        setVideos(fresh);
      }
    }).catch(() => {});

    const handleStatsUpdated = (e) => {
      const { id, views, likes, comments, duration } = e.detail || {};
      if (!id || !isMounted) return;
      setVideos((prevVideos) =>
        prevVideos.map((v) =>
          v.youtubeId === id
            ? {
                ...v,
                views: views !== undefined && views > 0 ? views : v.views,
                likes: likes !== undefined && likes > 0 ? likes : v.likes,
                comments: comments !== undefined ? comments : v.comments,
                duration: duration || v.duration
              }
            : v
        )
      );
    };

    window.addEventListener('capacero:video-stats-updated', handleStatsUpdated);

    return () => {
      isMounted = false;
      window.removeEventListener('capacero:video-stats-updated', handleStatsUpdated);
    };
  }, []);


  const video = useMemo(() => {
    if (!videos || videos.length === 0 || !pathSlug) return null;
    return videos.find((v) => {
      if (v.slug && v.slug.toLowerCase() === pathSlug) return true;
      if (v.youtubeId && v.youtubeId.toLowerCase() === pathSlug) return true;
      if (v.id && String(v.id).toLowerCase() === pathSlug) return true;
      return false;
    }) || null;
  }, [videos, pathSlug]);

  // Si se entró por el código de YouTube o por el número interno, pasar a la URL con slug
  useEffect(() => {
    if (video && video.slug && video.slug.toLowerCase() !== pathSlug) {
      window.history.replaceState({}, '', `/video/${video.slug}${window.location.hash}`);
    }
  }, [video, pathSlug]);

  // Actualizar título y metadatos en cliente
  useEffect(() => {
    if (video) {
      document.title = `${video.title} | Capa Cero 3D`;
      const prevRobots = document.querySelector('meta[name="robots"]');
      if (prevRobots && /noindex/i.test(prevRobots.getAttribute('content') || '')) {
        prevRobots.setAttribute('content', 'index, follow');
      }
      const descMeta = document.querySelector('meta[name="description"]');
      if (descMeta && video.description) {
        descMeta.setAttribute('content', video.description.slice(0, 160));
      }
    } else {
      document.title = 'Vídeo no encontrado | Capa Cero 3D';
      let robotsMeta = document.querySelector('meta[name="robots"]');
      if (!robotsMeta) {
        robotsMeta = document.createElement('meta');
        robotsMeta.setAttribute('name', 'robots');
        document.head.appendChild(robotsMeta);
      }
      robotsMeta.setAttribute('content', 'noindex, follow');
    }
  }, [video]);

  // Vídeos recomendados de la misma categoría
  const relatedVideos = useMemo(() => {
    if (!video || !videos) return [];
    return videos
      .filter((v) => v.youtubeId !== video.youtubeId && v.category === video.category && !v.isScheduled)
      .slice(0, 4);
  }, [video, videos]);

  // Siguiente vídeo: la próxima lección del curso o, si no hay, otro del mismo tema
  const nextVideo = useMemo(() => getNextVideo(video, videos), [video, videos]);
  const isNextLesson = Boolean(nextVideo && extractCourseKey(video.category))
    && extractCourseKey(nextVideo.category) === extractCourseKey(video.category);

  const initialStartSecond = useMemo(() => {
    if (!video) return 0;
    const linked = getLinkedSecond();
    if (linked !== null) return linked;
    const saved = getVideoPlaybackTime(video.youtubeId, video.id);
    if (saved > 10) {
      return Math.floor(saved - 5);
    }
    if (saved > 2) {
      return Math.floor(saved);
    }
    return 0;
  }, [video?.youtubeId, video?.id]);

  const { containerRef, hasStarted, hasEnded, liveSeconds, seekTo } = useLessonPlayer(video, initialStartSecond);

  // Capítulo de la descripción: el reproductor va a ese punto y se queda a la vista
  const handleSelectChapter = (seconds) => {
    setIsResumeNoticeClosed(true);
    seekTo(seconds);
    containerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // --- RENDER 404 (SLUG NO ENCONTRADO) ---
  if (!video) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col font-sans relative selection:bg-[#2575c4] selection:text-white">
        <V4CircuitBackground />
        <header className="p-6 border-b border-zinc-900 flex items-center justify-between z-10">
          <a href="/" className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors text-sm font-semibold">
            <ArrowLeft className="w-4 h-4 text-cyan-400" /> Volver a la Videoteca
          </a>
          <a href="/">
            <img src="/logo-capa-cero.webp" alt="Capa Cero 3D" className="h-8 w-auto" />
          </a>
        </header>

        <main className="flex-1 flex flex-col items-center justify-center p-6 text-center z-10">
          <div className="bg-zinc-950 p-8 sm:p-12 rounded-3xl max-w-lg w-full border border-zinc-800 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-red-500 via-amber-400 to-cyan-500" />
            <div className="w-16 h-16 mx-auto mb-6 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-amber-400">
              <AlertCircle className="w-8 h-8" />
            </div>
            <span className="text-xs font-bold uppercase tracking-wider text-cyan-400 bg-cyan-950/60 border border-cyan-800/40 px-3 py-1 rounded-full mb-3 inline-block">
              Error 404
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-white mb-3 tracking-tight">
              Vídeo no encontrado
            </h1>
            <p className="text-zinc-400 text-sm mb-8 leading-relaxed">
              El tutorial que buscas no existe o ha sido reubicado. Tienes todos los tutoriales actualizados y cursos paso a paso en la videoteca principal.
            </p>
            <a
              href="/"
              className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-bold py-3.5 px-8 rounded-xl transition-all shadow-lg shadow-blue-500/25 active:scale-95 text-sm"
            >
              Explorar Videoteca Completa
            </a>
          </div>
        </main>

        <V4Footer />
      </div>
    );
  }

  // --- RENDER VIDEO PAGE ---
  return (
    <div className="min-h-screen bg-black text-zinc-100 flex flex-col font-sans relative selection:bg-[#2575c4] selection:text-white">
      <V4CircuitBackground />

      {/* Header de navegación con logo y breadcrumb */}
      <header className="sticky top-0 z-40 bg-zinc-950/85 backdrop-blur-md border-b border-zinc-800/80 px-4 sm:px-8 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <a
            href="/"
            className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors text-xs sm:text-sm font-semibold"
          >
            <ArrowLeft className="w-4 h-4 text-cyan-400" />
            <span>Videoteca Principal</span>
          </a>

          <div className="flex items-center gap-2.5">
            <a href="/" className="flex items-center gap-2">
              <img src="/logo-capa-cero.webp" alt="Capa Cero 3D" className="h-7 w-auto" />
            </a>
          </div>
        </div>
      </header>

      {/* Contenido principal de la página del vídeo */}
      <main className="flex-1 max-w-5xl mx-auto w-full p-4 sm:p-6 lg:p-8 z-10 space-y-6">
        
        {/* Breadcrumb semántico */}
        <nav aria-label="Migas de pan" className="text-xs text-zinc-400 flex items-center gap-1.5 flex-wrap">
          <a href="/" className="hover:text-cyan-400 transition-colors">Inicio</a>
          <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
          <span className="text-zinc-300 font-medium">{video.category || 'Tutoriales'}</span>
          <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
          <span className="text-cyan-400 font-semibold truncate max-w-xs">{video.title}</span>
        </nav>

        {/* Reproductor de YouTube (mínimo 480x270 en escritorio, ancho completo en móvil) */}
        <section className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl">
          <div ref={containerRef} className="aspect-video w-full md:min-w-[480px] md:min-h-[270px] bg-black" />
        </section>

        {/* Todo lo que acompaña al vídeo va DEBAJO del reproductor, nunca encima (normas de YouTube) */}
        <div className="flex flex-col gap-3">
          {liveSeconds > 0 && !hasStarted && !isResumeNoticeClosed && (
            <ResumeNotice
              seconds={liveSeconds}
              onRestart={() => seekTo(0)}
              onClose={() => setIsResumeNoticeClosed(true)}
            />
          )}
          {hasEnded && nextVideo && (
            <NextVideoCard
              nextVideo={nextVideo}
              isCourseLesson={isNextLesson}
              source="página"
              watchHereHref={`/video/${nextVideo.slug || nextVideo.youtubeId}`}
            />
          )}
          <VideoChannelButtons video={video} source="página" subscribeOnly={hasEnded && Boolean(nextVideo)} />
          <RejectedCookiesNotice />
        </div>

        {/* Título y metadatos */}
        <section className="space-y-4 text-left">
          <div className="flex flex-wrap items-center gap-2">
            {video.category && (
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-400 bg-cyan-950/60 border border-cyan-800/40 px-3 py-1 rounded-full">
                {video.category}
              </span>
            )}
            {video.chapterNumber && (
              <span className="text-xs font-semibold text-zinc-300 bg-zinc-900 border border-zinc-800 px-2.5 py-1 rounded-full">
                Capítulo #{video.chapterNumber}
              </span>
            )}
            <span className="text-xs text-zinc-400 flex items-center gap-1 ml-auto">
              <Calendar className="w-3.5 h-3.5" /> {formatPublishedDate(video.publishedAt)}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-white tracking-tight leading-snug">
            {video.title}
          </h1>

          <div className="flex flex-wrap items-center justify-between gap-4 text-xs font-medium text-zinc-400 pt-2 border-t border-zinc-900">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-zinc-500" />
                <span>{formatCounter(video.views)} visualizaciones</span>
              </span>
              <span className="flex items-center gap-1.5">
                <Heart className="w-4 h-4 text-rose-500" />
                <span>{formatCounter(video.likes)} me gusta</span>
              </span>
              <span className="flex items-center gap-1.5">
                <MessageCircle className="w-4 h-4 text-blue-400" />
                <span>{formatCounter(video.comments)} comentarios</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              {video.playlistId && (
                <a
                  href={getYouTubeWatchUrl(video)}
                  target="_blank"
                  rel="noopener"
                  onClick={() => trackSocialClick && trackSocialClick('YouTube Playlist Button (Page)', video.title)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/50 hover:border-cyan-400 text-cyan-200 hover:text-white text-xs font-bold transition-all shadow-md"
                >
                  <Youtube className="w-4 h-4 text-cyan-400" />
                  <span>Ver la lista completa en YouTube</span>
                  <ExternalLink className="w-3 h-3 opacity-70" />
                </a>
              )}
            </div>
          </div>
        </section>

        {/* Consejo Clave si existe */}
        {video.consejoClave && (
          <section className="bg-gradient-to-r from-blue-950/40 via-cyan-950/20 to-zinc-950 border border-cyan-500/30 rounded-2xl p-5 text-left flex items-start gap-3.5 shadow-lg">
            <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/30 shrink-0 text-cyan-400">
              <Lightbulb className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-cyan-300 mb-1">Consejo Clave del Experto</h2>
              <p className="text-xs sm:text-sm text-cyan-100/90 leading-relaxed">
                {video.consejoClave}
              </p>
            </div>
          </section>
        )}

        {/* Descripción detallada */}
        {video.description && (
          <section className="bg-zinc-950 border border-zinc-800 rounded-2xl p-6 text-left space-y-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-cyan-400" />
              <span>Resumen y Notas del Tutorial</span>
            </h2>
            <div className="text-xs sm:text-sm text-zinc-300 whitespace-pre-line break-words leading-relaxed">
              <VideoDescription description={video.description} onSelectChapter={handleSelectChapter} />
            </div>
          </section>
        )}

        {/* Descargas asociadas si existen */}
        {video.downloads && video.downloads.length > 0 && (
          <section className="bg-zinc-950 border border-zinc-800 rounded-2xl p-6 text-left space-y-4">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Download className="w-4 h-4 text-emerald-400" />
              <span>Archivos y Enlaces de Descarga</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {video.downloads.map((dl, idx) => (
                <a
                  key={idx}
                  href={dl.url || dl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-3.5 bg-zinc-900/80 hover:bg-zinc-800/90 border border-zinc-800 rounded-xl text-xs sm:text-sm font-semibold text-white transition-colors"
                >
                  <span className="truncate">{dl.title || dl.name || 'Descargar Recurso'}</span>
                  <ExternalLink className="w-4 h-4 text-cyan-400 shrink-0 ml-2" />
                </a>
              ))}
            </div>
          </section>
        )}

        {/* Siguiente vídeo recomendado */}
        {nextVideo && (
          <section className="bg-zinc-950 border border-zinc-800 rounded-2xl p-5 text-left flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">{isNextLesson ? 'Siguiente lección' : 'Siguiente vídeo'}</span>
              <h3 className="text-sm sm:text-base font-bold text-white line-clamp-1">{nextVideo.title}</h3>
            </div>
            <a
              href={`/video/${nextVideo.slug || nextVideo.youtubeId}`}
              className="inline-flex items-center gap-2 bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl shadow-md shrink-0 hover:from-blue-500 hover:to-cyan-400 transition-all"
            >
              <span>Ver Siguiente</span>
              <ChevronRight className="w-4 h-4" />
            </a>
          </section>
        )}

        {/* Vídeos relacionados */}
        {relatedVideos.length > 0 && (
          <section className="space-y-4 text-left pt-4">
            <h2 className="text-lg font-bold text-white">Más tutoriales de {video.category}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {relatedVideos.map((rv) => (
                <a
                  key={rv.id || rv.youtubeId}
                  href={`/video/${rv.slug || rv.youtubeId}`}
                  className="group bg-zinc-950 border border-zinc-800/90 hover:border-cyan-500/50 rounded-xl overflow-hidden shadow flex flex-col transition-all"
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-black">
                    <img
                      src={rv.thumbnail}
                      alt={rv.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="p-3 flex-1 flex flex-col">
                    <h4 className="text-xs font-bold text-zinc-200 group-hover:text-cyan-400 line-clamp-2 transition-colors">
                      {rv.title}
                    </h4>
                    <span className="text-[10px] text-zinc-500 mt-auto pt-2">{formatPublishedDate(rv.publishedAt)}</span>
                  </div>
                </a>
              ))}
            </div>
          </section>
        )}

      </main>

      <V4Footer />
      {__NEWSLETTER__ && <SiteCampaign page="video" />}
    </div>
  );
}
