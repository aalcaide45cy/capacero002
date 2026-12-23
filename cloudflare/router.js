// cloudflare/router.js - Aplica en Cloudflare las mismas reglas de rutas que vercel.json (redirecciones, reescrituras y cabeceras).
// vercel.json sigue siendo la única lista: la Action de vídeos lo actualiza y aquí se lee tal cual. Lógica pura (tests/cloudflare.test.js).

/** Convierte un patrón de vercel.json (:slug, :path*, (a|b)) en expresión regular con sus nombres. */
export function compile(source) {
  const keys = [];
  const body = source.replace(/\/:(\w+)\*|:(\w+)|[.+?^${}[\]\\]/g, (m, many, one) => {
    if (many) { keys.push(many); return '(?:/(.*))?'; }
    if (one) { keys.push(one); return '([^/]+)'; }
    return `\\${m}`;
  });
  // Los grupos (a|b) no tienen nombre: se marcan como no capturantes para no descolocar los demás.
  const regex = new RegExp(`^${body.replace(/\((?!\?|\[|\.)/g, '(?:')}$`);
  return (path) => {
    const m = regex.exec(path);
    return m && Object.fromEntries(keys.map((k, i) => [k, m[i + 1] || '']));
  };
}

const fill = (destination, params) => destination.replace(/\/:(\w+)\*|:(\w+)\*?/g, (m, a, b) => {
  const value = params[a || b] ?? '';
  return a ? (value ? `/${value}` : '') : value;
});

export function makeRouter(config) {
  // Las redirecciones sin comodines son casi todas (una por vídeo): se buscan por clave, sin recorrer la lista.
  const exact = new Map(), patterns = [];
  for (const r of config.redirects) {
    if (/[:(*]/.test(r.source)) patterns.push({ ...r, match: compile(r.source) });
    else exact.set(r.source, r);
  }
  const rewrites = config.rewrites.map((r) => ({ ...r, match: compile(r.source) }));
  const headers = config.headers.map((h) => ({ match: compile(h.source), list: h.headers }));

  /**
   * Devuelve { type:'redirect', location, status } | { type:'api', name, query } | { type:'page', path } | { type:'file', path }.
   * query son los parámetros que añade la regla; tienen prioridad sobre los de la dirección original.
   */
  function route(pathname) {
    const hit = exact.get(pathname) || patterns.find((r) => r.match(pathname));
    if (hit) {
      const params = hit.match ? hit.match(pathname) : {};
      return { type: 'redirect', location: fill(hit.destination, params), status: hit.permanent ? 308 : 307 };
    }
    const direct = /^\/api\/([a-z-]+)$/.exec(pathname);
    if (direct) return { type: 'api', name: direct[1], query: {} };
    for (const r of rewrites) {
      const params = r.match(pathname);
      if (!params) continue;
      const [path, search = ''] = r.destination.split('?');
      const target = fill(path, params);
      const api = /^\/api\/([a-z-]+)$/.exec(target);
      if (!api) return { type: 'page', path: target };
      const query = {};
      for (const pair of search.split('&').filter(Boolean)) {
        const i = pair.indexOf('=');
        query[pair.slice(0, i)] = decode(fill(pair.slice(i + 1), params));
      }
      return { type: 'api', name: api[1], query };
    }
    return { type: 'file', path: pathname };
  }

  const headersFor = (pathname) => headers.filter((h) => h.match(pathname)).flatMap((h) => h.list.map(({ key, value }) => [key, value]));
  return { route, headersFor };
}

function decode(s) {
  try { return decodeURIComponent(s); } catch { return s; }
}
