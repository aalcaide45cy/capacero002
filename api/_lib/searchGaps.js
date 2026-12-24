// Lo que la gente busca en la web y no encuentra. Usa el mismo buscador que la portada, con los vídeos visibles hoy.
import { filterVideos, normalizeSearchString } from '../../src/utils/videoFilter.js';

/** searches: [{ term, sessions }] · videos: filas de la tabla videos. Devuelve las más repetidas que hoy dan 0 resultados. */
export function searchesWithoutResults(searches, videos, limit = 5) {
  const list = videos.map((v) => ({
    title: v.title, description: v.description, slug: v.slug, consejoClave: v.key_tip, category: v.category || 'Bambu Studio'
  }));
  const totals = new Map();
  for (const { term, sessions } of searches) {
    const key = normalizeSearchString(term);
    if (key.length < 3) continue;
    totals.set(key, (totals.get(key) || 0) + Number(sessions || 0));
  }
  return [...totals]
    .map(([term, sessions]) => ({ term, sessions }))
    .filter(({ term }) => filterVideos(list, { searchQuery: term }).length === 0)
    .sort((a, b) => b.sessions - a.sessions || a.term.localeCompare(b.term))
    .slice(0, limit);
}
