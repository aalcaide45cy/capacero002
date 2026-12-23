// api/_lib/newsletter/videoText.js - Saca de la descripción de YouTube lo que va en los emails de vídeo nuevo.
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu;
const clean = (s) => s.replace(EMOJI, '').replace(/[*_[\]{}]/g, '').replace(/\bvs\./gi, 'vs').replace(/\s+/g, ' ').trim();
const words = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]{3,}/g) || [];
const BULLET = /^\s*(?:[•▸▪·*-]|✅|✔️?|☑️?|👉)\s*(.+)$/u;
const CHAPTER = /^\s*(?:\d+:)?\d{1,2}:\d{2}\s*[-–—:]?\s*(.+)$/;
const HEADING = /aprender[aá]s|ver[aá]s|veremos|cap[ií]tulos|colaboraci[oó]n|enlace|herramientas|s[ií]gueme|m[uú]sica/i;
const JUNK = /https?:|www\.|#\w|@\w|suscr[ií]b|\blike\b|comentarios|descuento|c[oó]digo/i;

/** Lista de lo que enseña el vídeo: primero «Lo que aprenderás»; si no hay, los capítulos. */
function points(lines) {
  const start = lines.findIndex(l => /aprender[aá]s|ver[aá]s|veremos/i.test(l) && !BULLET.test(l) && lines.slice(lines.indexOf(l) + 1, lines.indexOf(l) + 4).some(n => BULLET.test(n)));
  const out = [];
  if (start >= 0) {
    for (const l of lines.slice(start + 1)) {
      if (!l.trim()) { if (out.length) break; continue; }
      const m = BULLET.exec(l);
      if (!m) break;
      out.push(m[1]);
    }
  }
  const list = out.length >= 2 ? out
    : lines.map(l => CHAPTER.exec(l)?.[1]).filter(Boolean).filter(t => !/^(intro|presentaci|conclusi|despedida|resumen|cierre)/i.test(clean(t)));
  // Si dos puntos van pegados en la misma línea, solo vale lo que hay antes del segundo símbolo.
  return list.map(t => clean(t.split(/[💬👍📌🔗]/u)[0]).replace(/[.;:,]+$/, '')).filter(t => t.length > 3 && t.length <= 160 && !JUNK.test(t)).slice(0, 5);
}

/** Una o dos frases del principio, sin la que se limita a repetir el título. */
function summary(lines, title) {
  const t = new Set(words(title));
  const intro = [];
  for (const l of lines) {
    if (CHAPTER.test(l) || BULLET.test(l) || (intro.length && HEADING.test(l) && l.trim().length < 60)) break;
    if (l.trim()) intro.push(l);
  }
  const sentences = intro.filter(l => !JUNK.test(l)).flatMap(l => clean(l).match(/[^.!?]+[.!?]+(?=\s|$|[¿¡A-ZÁÉÍÓÚ])/g) || []).map(s => s.trim());
  const good = sentences.filter(s => {
    const w = words(s);
    return w.length >= 5 && w.filter(x => t.has(x)).length / w.length < 0.7;
  });
  let out = '';
  for (const s of good.slice(0, 2)) if ((out + ' ' + s).length <= 320) out = `${out} ${s}`.trim();
  return out;
}

export function videoFields({ title, description }) {
  const lines = String(description || '').replace(/\r\n?/g, '\n').split('\n');
  return { titulo: clean(title), resumen: summary(lines, title), puntos: points(lines).map(p => `- ${p}`).join('\n') };
}

/** Los vídeos con colaboración pagada deben anunciarse como publicidad también en el email. */
export const isSponsored = (description) => /(colaboraci[oó]n|promoci[oó]n)\s+(remunerada|pagada)|patrocinad[oa]|v[ií]deo\s+(incluye|contiene)\s+(una\s+)?publicidad/i.test(description || '');

/** Rellena {titulo}, {resumen} y {puntos}. Un bloque cuyo dato falta se quita, junto con la frase que lo anuncia con «:». */
export function fillVideo(text, fields) {
  const out = [];
  for (const block of String(text).replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const keys = [...block.matchAll(/\{(titulo|resumen|puntos)\}/g)].map(m => m[1]);
    if (keys.some(k => !fields[k])) { if (/:\s*$/.test(out.at(-1) || '') && !/^hola/i.test(out.at(-1))) out.pop(); continue; }
    out.push(block.replace(/\{(titulo|resumen|puntos)\}/g, (_, k) => fields[k]));
  }
  return out.join('\n\n');
}
