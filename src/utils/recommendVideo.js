// Elección del siguiente vídeo y enlaces a YouTube. Lo usan la ventana de la portada y la página /video/<slug>.

/** 'Curso BambuStudio' -> 'bambu studio'. Devuelve null si la categoría no es un curso. */
export function extractCourseKey(category) {
  if (!category) return null;
  const c = category.trim();
  if (!/^curso/i.test(c)) return null;
  const name = c.replace(/^curso\s*:?\s*/i, '').trim().toLowerCase();
  return name === 'bambustudio' ? 'bambu studio' : name;
}

/** Lecciones de un curso en orden: por número de capítulo y, si no hay, por fecha. */
export function getCourseVideos(courseKey, allVideos = []) {
  const byDate = (a, b) => new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime();
  const hasChapter = (v) => v.chapterNumber !== null && v.chapterNumber !== undefined;
  return allVideos
    .filter((v) => extractCourseKey(v.category) === courseKey)
    .sort((a, b) => {
      if (hasChapter(a) && hasChapter(b)) return a.chapterNumber - b.chapterNumber || byDate(a, b);
      if (hasChapter(a)) return -1;
      if (hasChapter(b)) return 1;
      return byDate(a, b);
    });
}

const topicOf = (category) => extractCourseKey(category) || (category || '').toLowerCase().trim();

/**
 * Vídeo que se recomienda después de `video`:
 *  1. la siguiente lección del mismo curso;
 *  2. si no hay, el siguiente del mismo tema (dando la vuelta al llegar al final, para no repetir siempre el mismo);
 *  3. si no hay, el más visto del resto.
 */
export function getNextVideo(video, allVideos = []) {
  if (!video) return null;
  const isCurrent = (v) => v.youtubeId === video.youtubeId;
  const available = allVideos.filter((v) => isCurrent(v) || !v.isScheduled);

  const courseKey = extractCourseKey(video.category);
  let seenInCourse = () => false;
  if (courseKey) {
    const lessons = getCourseVideos(courseKey, available);
    const idx = lessons.findIndex(isCurrent);
    if (idx !== -1 && idx + 1 < lessons.length) return lessons[idx + 1];
    // Curso terminado: no volver a mandar a sus propias lecciones
    seenInCourse = (v) => extractCourseKey(v.category) === courseKey;
  }

  const topic = topicOf(video.category);
  const sameTopic = available.filter((v) => isCurrent(v) || (topicOf(v.category) === topic && !seenInCourse(v)));
  if (sameTopic.length > 1) {
    const idx = sameTopic.findIndex(isCurrent);
    return sameTopic[(idx + 1) % sameTopic.length];
  }

  const others = available.filter((v) => !isCurrent(v) && !seenInCourse(v));
  others.sort((a, b) => (b.views || 0) - (a.views || 0) || (b.likes || 0) - (a.likes || 0));
  return others[0] || null;
}

/** Enlace para verlo en YouTube; con lista de reproducción, YouTube sigue solo con el resto del curso. */
export function getYouTubeWatchUrl(video) {
  const list = video?.playlistId ? `&list=${encodeURIComponent(video.playlistId)}` : '';
  return `https://www.youtube.com/watch?v=${video?.youtubeId}${list}`;
}
