// Trocea la descripción de un vídeo en texto, enlaces y capítulos. Lo usan la web y el HTML estático (scripts/prerender-videos.js).

const CHAPTER_LINE = /^\s*((?:\d{1,2}:)?\d{1,2}:\d{2})\s*[-–—:]?\s*\S/;
const URL_PATTERN = /https?:\/\/[^\s<>"]+/g;
// Se quedan como texto: Patreon está oculto en toda la web y la dirección antigua de Vercel ya no funciona
const NOT_LINKED = ['patreon.com', 'capacero.vercel.app'];

const toSeconds = (label) => label.split(':').reduce((total, part) => total * 60 + Number(part), 0);

/** Quita la puntuación que va pegada al final de la dirección; conserva los paréntesis que son suyos. */
function trimUrl(raw) {
  let url = raw.replace(/[.,;:!?'»”]+$/, '');
  while (url.endsWith(')') && url.split(')').length > url.split('(').length) url = url.slice(0, -1).replace(/[.,;:!?]+$/, '');
  return url;
}

function linkPart(url) {
  let parsed;
  try { parsed = new URL(url); } catch { return null; }
  const host = parsed.hostname.replace(/^www\./, '');
  if (NOT_LINKED.includes(host)) return null;
  return { type: 'link', text: url, url, host, isInternal: host === 'capacero3d.com', isAffiliate: parsed.searchParams.has('ref') };
}

function splitLinks(text) {
  const parts = [];
  let last = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const url = trimUrl(match[0]);
    const link = linkPart(url);
    if (!link) continue;
    if (match.index > last) parts.push({ type: 'text', text: text.slice(last, match.index) });
    parts.push(link);
    last = match.index + url.length;
  }
  if (last < text.length) parts.push({ type: 'text', text: text.slice(last) });
  return parts;
}

/** Une todas las partes y sale la descripción tal cual: aquí no se cambia ni una letra. */
export function getDescriptionParts(description) {
  const lines = String(description || '').split('\n');
  // Una sola línea con hora no es una lista de capítulos
  const hasChapters = lines.filter((line) => CHAPTER_LINE.test(line)).length >= 2;
  const parts = [];
  lines.forEach((line, i) => {
    const chapter = hasChapters && !line.includes('://') && CHAPTER_LINE.exec(line);
    if (chapter) parts.push({ type: 'chapter', text: line, seconds: toSeconds(chapter[1]) });
    else parts.push(...splitLinks(line));
    if (i < lines.length - 1) parts.push({ type: 'text', text: '\n' });
  });
  return parts;
}

export const linkRel = (part) => (part.isAffiliate ? 'sponsored noopener' : 'noopener');
export const AFFILIATE_LABEL = '(enlace de afiliado)';
