// api/_lib/newsletter/core.js - Piezas puras de la newsletter: validación, enlaces de baja y plantilla de los emails.
import { checkEmail } from '../../../src/utils/emailCheck.js';
import { JOIN_URL } from '../access/core.js';
import { hmac, safeEqual } from '../adminSecurity.js';

// Todo lo que va dentro de un email (enlaces, baja, medición e imágenes) usa la dirección propia de Cloudflare: mientras se reparte el cambio de DNS,
// a parte de la gente www aún le lleva a la copia de Vercel, que está parada y da error. Cuando el DNS esté repartido, puede volver a https://www.capacero3d.com.
export const MAIL_BASE = 'https://capacero3d.aalcaide45cy.workers.dev';
export const INTERESTS = ['curso'];
/** Descarga de la guía: cuenta y lleva al PDF. El archivo puede cambiar sin tocar los emails ya enviados. */
export const GUIDE_URL = `${MAIL_BASE}/newsletter/guia`;
export const GUIDE_FILE = '/guia/por-que-ha-fallado.pdf';
/** La clave de la descarga solo viaja en los emails. Sin ella, el enlace y el PDF llevan al formulario de /guia. */
const guideKey = () => hmac('guia', 'newsletter-guia');
export const guideKeyOk = (key) => safeEqual(String(key || ''), guideKey());
export const guideLink = () => `${GUIDE_URL}?k=${guideKey()}`;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const EMAIL = /^[^\s@<>"(),;:\\[\]]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;
export function cleanEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  return email.length <= 200 && EMAIL.test(email) ? email : null;
}
/** «gmail.con» tiene forma de email pero no existe: enviarle solo da rebotes. */
export const looksMistyped = (email) => Boolean(checkEmail(email)?.sure);
export const oneLine = (s, max) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);

// ---------- Enlace de baja (firmado, sin caducidad) ----------
export const unsubToken = (id) => `${id}.${hmac(String(id), 'newsletter-unsub')}`;
export function readUnsubToken(token) {
  const m = /^(\d{1,18})\.([\w-]{20,})$/.exec(String(token || ''));
  return m && safeEqual(m[2], hmac(m[1], 'newsletter-unsub')) ? m[1] : null;
}
/** Motivos que se ofrecen al darse de baja. No es obligatorio elegir uno. */
export const UNSUB_REASONS = {
  muchos: 'Recibo demasiados emails',
  esperaba: 'No es lo que esperaba',
  interes: 'Ya no me interesa la impresión 3D',
  recuerdo: 'No recuerdo haberme apuntado',
  otro: 'Otro motivo'
};
export const unsubUrl = (id, base = MAIL_BASE) => `${base}/newsletter/baja?t=${unsubToken(id)}`;
/** Quién recibe emails: activo, con permiso y con el interruptor del panel encendido. */
export const CAN_RECEIVE = `s.status = 'active' AND s.consent_marketing AND s.receives`;
/** Nota de quien se mide sin haberlo aceptado (importados y añadidos a mano). Nunca lleva fecha: no hubo aceptación. */
export const ADMIN_TRACKING = 'Medido por decisión del administrador, sin aceptación de la persona';
/** Los de la lista del curso: aceptaron allí, no en la casilla de la web. */
export const COURSE_TRACKING = 'Aceptó al apuntarse al curso, según Alfonso';
/** Id de los emails de prueba y vistas previas: su baja y sus enlaces hacen el mismo recorrido que los de verdad, sin tocar a ningún suscriptor ni contar nada. */
export const TEST_ID = '0';

// ---------- Estadísticas: aperturas y clics, con la dirección de destino firmada para que nadie la cambie ----------
const trackSig = (id, url) => hmac(`${id}|${url}`, 'newsletter-track');
export const openUrl = (id, base = MAIL_BASE) => `${base}/newsletter/a?d=${id}.${trackSig(id, '')}`;
export const clickUrl = (id, url, base = MAIL_BASE) => `${base}/newsletter/c?d=${id}.${trackSig(id, url)}&u=${encodeURIComponent(url)}`;
/**
 * Copia guardada de un email, lista para mirarla en el panel sin tocar a quien lo recibió: sin el píxel de apertura,
 * y con sus enlaces de medición y de baja cambiados por los de prueba (que no cuentan ni dan de baja a nadie).
 */
export function viewCopy(html) {
  return String(html || '')
    .replace(/<img\b[^>]*\/newsletter\/a\?d=[^>]*>/g, '')
    .replace(/(https:\/\/[^"'\s<>?]+)\/newsletter\/c\?d=\d+\.[\w-]+(&amp;|&)u=([^"'\s<>&]+)/g, (all, base, amp, u) => {
      try { return clickUrl(TEST_ID, decodeURIComponent(u), base).replace('&u=', `${amp}u=`); } catch { return `${base}/`; }
    })
    .replace(/\/newsletter\/baja\?t=\d+\.[\w-]+/g, `/newsletter/baja?t=${unsubToken(TEST_ID)}`);
}
export function readTrack(token, url = '') {
  const m = /^(\d{1,18})\.([\w-]{20,})$/.exec(String(token || ''));
  return m && safeEqual(m[2], trackSig(m[1], url)) ? m[1] : null;
}

// ---------- {nombre}: solo el primer nombre, bien escrito. Sin nombre, «Hola, {nombre}:» queda en «Hola:» ----------
export function firstName(value) {
  const w = String(value || '').trim().split(/\s+/)[0] || '';
  if (!/^\p{L}[\p{L}'’-]{1,29}$/u.test(w)) return '';
  return w.charAt(0).toLocaleUpperCase('es') + w.slice(1).toLocaleLowerCase('es');
}
export function fillName(text, name) {
  const n = firstName(name);
  return n ? String(text).replaceAll('{nombre}', n) : String(text).replace(/,?\s*\{nombre\}/g, '');
}

// ---------- Texto del editor: párrafos, ## títulos, listas con -, **negrita**, [enlaces](https://...), [[botones]](https://...),
// ![imágenes](/email/...), --- (una línea) y {miembros} (el recuadro «Hazte miembro» en ese punto). Cada bloque va separado por una línea en blanco. ----------
const LINK = /\[([^\]\n]+)\]\((https:\/\/[^\s)]+|\/[^\s)]*)\)/g;
const BUTTON = /^\[\[([^\]\n]+)\]\]\((https:\/\/[^\s)]+|\/[^\s)]*)\)$/;
const IMAGE = /^!\[([^\]\n]*)\]\((https:\/\/[^\s)]+|\/[^\s)]*)\)$/;
const RULE = /^-{3,}$/;
export const MEMBERS_MARK = /^[ \t]*\{miembros\}[ \t]*$/m;
const absolute = (url) => { const u = url.startsWith('/') ? MAIL_BASE + url : url; return u === GUIDE_URL ? guideLink() : u; };
function inline(text) {
  let out = '', last = 0;
  const plain = (s) => esc(s).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  for (const m of text.matchAll(LINK)) {
    out += plain(text.slice(last, m.index)) + `<a href="${esc(absolute(m[2]))}" style="color:#0b6fb8">${plain(m[1])}</a>`;
    last = m.index + m[0].length;
  }
  return out + plain(text.slice(last));
}
/** `members`: el recuadro «Hazte miembro» ya montado, para ponerlo donde el texto diga {miembros}. Sin él, esa marca no deja nada. */
export function bodyToHtml(body, { members = '' } = {}) {
  return String(body || '').replace(/\r\n?/g, '\n').split(/\n{2,}/).map(b => b.trim()).filter(Boolean).map(block => {
    const lines = block.split('\n');
    const cta = BUTTON.exec(block), img = IMAGE.exec(block);
    if (block === '{miembros}') return members;
    if (RULE.test(block)) return '<hr style="border:0;border-top:1px solid #e5e7eb;margin:26px 0">';
    if (img) return `<p style="margin:0 0 20px"><img src="${esc(absolute(img[2]))}" width="548" alt="${esc(img[1])}" style="display:block;width:100%;max-width:548px;height:auto;border:0;border-radius:10px"></p>`;
    if (cta) return `<p style="margin:0 0 20px">${button(absolute(cta[2]), cta[1])}</p>`;
    if (lines.length === 1 && /^##\s+/.test(block)) return `<h2 style="font-size:19px;line-height:1.35;margin:26px 0 10px;color:#111827">${inline(block.replace(/^##\s+/, ''))}</h2>`;
    if (lines.every(l => /^[-*]\s+/.test(l))) return `<ul style="margin:0 0 16px;padding-left:22px">${lines.map(l => `<li style="margin:0 0 6px">${inline(l.replace(/^[-*]\s+/, ''))}</li>`).join('')}</ul>`;
    return `<p style="margin:0 0 16px">${lines.map(inline).join('<br>')}</p>`;
  }).filter(Boolean).join('\n');
}
export const bodyToText = (body, { members = '' } = {}) => String(body || '').replace(/\r\n?/g, '\n').replace(/^!\[[^\]\n]*\]\([^\s)]+\)[ \t]*$/gm, '').replace(/^-{3,}[ \t]*$/gm, '')
  .replace(new RegExp(MEMBERS_MARK.source, 'gm'), () => members).replace(/\n{3,}/g, '\n\n').replace(/\[\[([^\]\n]+)\]\]/g, '[$1]').replace(LINK, (_, t, u) => `${t} (${absolute(u)})`).replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/^##\s+/gm, '').trim();

const button = (url, label) => `<a href="${esc(url)}" style="display:inline-block;background:#0b6fb8;color:#ffffff;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:8px">${esc(label)}</a>`;

function layout({ preheader = '', hero = '', content, footer }) {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#eef1f6;font-family:Arial,Helvetica,sans-serif;color:#1f2937">
<div style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#0a0b10;padding:18px 26px"><a href="${MAIL_BASE}/" style="color:#ffffff;text-decoration:none;font-weight:700;font-size:17px"><img src="${MAIL_BASE}/logo-emblem.png" width="36" height="36" alt="" style="vertical-align:middle;border:0;margin-right:10px">Capa Cero 3D</a></td></tr>
${hero && `<tr><td style="padding:0">${hero}</td></tr>`}
<tr><td style="padding:28px 26px;font-size:16px;line-height:1.6">${content}</td></tr>
<tr><td style="padding:18px 26px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.6;color:#6b7280">${footer}</td></tr>
</table></td></tr></table></body></html>`;
}

const NO_REPLY = 'Este buzón no se atiende: por favor, no respondas a este email.';
const PRIVACY = `${MAIL_BASE}/politica-privacidad#newsletter`;
/** Página del canal con la ventana de suscribirse ya abierta. */
export const SUBSCRIBE_URL = 'https://www.youtube.com/@CapaCero0?sub_confirmation=1';
export const youtubeUrl = (id) => `https://www.youtube.com/watch?v=${id}`;

// Vídeo que explica la membresía. En YouTube está «oculto» (solo con enlace), así que no figura entre los vídeos de la web.
export const MEMBERS_VIDEO = { youtube_id: 'skuAHe8m0oQ', title: 'Qué tienes si te haces miembro del canal', sponsored: false };
// Mientras no haya vídeo nuevo (el actual nombra niveles que ya no existen), lo que llevaba a él abre los niveles de YouTube. Decidido por Alfonso, 27-12-2026.
// Las plantillas no cambian: al grabarlo, basta con poner su id arriba y esto en true.
export const MEMBERS_VIDEO_READY = false;
const SEE_LEVELS = `[[Ver los niveles]](${JOIN_URL})`;
/** Devuelve [body, video] sin rastro del vídeo de miembros: sus botones abren los niveles y los que decían «vídeo» o «51 segundos» cambian de texto. */
export function toLevels(body, video) {
  const own = video?.youtube_id === MEMBERS_VIDEO.youtube_id;
  const link = `https://(?:www\\.youtube\\.com/watch\\?v=|youtu\\.be/)${MEMBERS_VIDEO.youtube_id}[^)\\s]*`;
  let out = String(body);
  if (own) out = /^\s*\{video\}\s*$/m.test(out) ? out.replace(/^[ \t]*\{video\}[ \t]*$/m, SEE_LEVELS) : `${out}\n\n${SEE_LEVELS}`;
  out = out.replace(new RegExp(`\\[\\[([^\\]]*)\\]\\]\\(${link}\\)`, 'g'), (_, label) => /v[ií]deo|segundos/i.test(label) ? SEE_LEVELS : `[[${label}]](${JOIN_URL})`)
    .replace(new RegExp(link, 'g'), JOIN_URL)
    .replace('En este vídeo te explico cómo va. Dura 51 segundos, y debajo tienes el botón «Unirme»:', 'Aquí ves los niveles y lo que lleva cada uno:')
    .replace('Te lo cuento en 51 segundos. Debajo del vídeo tienes el botón «Unirme»:', 'Aquí ves los niveles y lo que lleva cada uno:')
    .replace('los precios de cada nivel salen al pulsar «Unirme», debajo del vídeo.', 'los precios de cada nivel salen al pulsar el botón.');
  return [out, own ? null : video];
}
// Bloque final de los emails que no tratan de la membresía. Varía según el asunto para no repetir siempre lo mismo.
const MEMBERS_BOX = [
  ['¿Se te resiste una pieza?', 'Los miembros con soporte me enseñan la foto en el Discord privado y vemos por dónde empezar.'],
  ['El vídeo es para todos. El taller, para ti', 'Si te haces miembro con soporte, miramos tu pieza, con tu impresora y tu material.'],
  ['¿Lo pruebas y no te sale?', 'En el soporte por Discord me lo cuentas y lo resolvemos paso a paso.'],
  ['Únete al taller', 'Discord privado y ayuda con tus fallos, paso a paso. Está en los niveles que se llaman SOPORTE.']
];
const membersBox = (subject) => MEMBERS_BOX[[...String(subject)].reduce((n, c) => n + c.codePointAt(0), 0) % MEMBERS_BOX.length];

/** Con esto terminan todos los emails de la newsletter, después de todo lo demás. Texto de Alfonso (28-12-2026). */
export const FAREWELL = 'Que tengas un buen día 😊👍';
/** Los emails intentados antes de esta fecha salieron sin despedida. */
export const FAREWELL_SINCE = Date.parse('2026-12-28T00:00:00Z');
const FAREWELL_LINE = /^[^\p{L}\n]*que tengas (?:un )?buen d[ií]a[^\p{L}\n]*$/gimu; // escrita también en el mensaje: se quita para no repetirla

/**
 * campaign: { subject, preheader, body }, video: { title, youtube_id, sponsored } | null.
 * El vídeo va donde el texto diga {video}, o al final. Con `delivery` (id del envío) se miden aperturas y clics: nunca a quien lo retiró.
 * `members` añade al final un bloque sobre la membresía, salvo que el email ya trate de eso. `farewell`: la despedida final.
 * `campaign.image` es la ruta de una ilustración propia: va arriba, a todo el ancho, y lleva al vídeo de la membresía, salvo en las felicitaciones (`/email/fiestas-…`) en la guía (`/email/guia-…`), que lleva a su descarga, y en la invitación al canal (`/email/canal-…`), que lleva a suscribirse y no añade el recuadro de miembros.
 */
export function campaignEmail(campaign, video, unsubscribe, { name = '', delivery = null, members = false, farewell = true } = {}) {
  if (farewell) campaign = { ...campaign, body: String(campaign.body).replace(FAREWELL_LINE, '') };
  if (!MEMBERS_VIDEO_READY) { const [body, v] = toLevels(campaign.body, video); campaign = { ...campaign, body }; video = v; }
  // Una felicitación es solo eso: su imagen no enlaza y el recuadro de miembros es siempre el más neutro, o ninguno si ya lleva su propia oferta.
  const greeting = String(campaign.image || '').startsWith('/email/fiestas-');
  const guide = String(campaign.image || '').startsWith('/email/guia-');
  const channel = String(campaign.image || '').startsWith('/email/canal-');
  const placed = MEMBERS_MARK.test(campaign.body); // el recuadro va donde lo puso quien escribió el email, y no se repite al final
  const mention = placed || (members && !channel && video?.youtube_id !== MEMBERS_VIDEO.youtube_id && !campaign.body.includes(MEMBERS_VIDEO.youtube_id) && !campaign.body.includes(JOIN_URL)) ? (greeting || guide ? MEMBERS_BOX.at(-1) : membersBox(campaign.subject)) : null;
  const membersUrl = MEMBERS_VIDEO_READY ? youtubeUrl(MEMBERS_VIDEO.youtube_id) : JOIN_URL;
  const fill = (t) => fillName(t, name);
  const url = video && youtubeUrl(video.youtube_id);
  const ad = 'Publicidad: este vídeo incluye una colaboración pagada.';
  const card = video ? `<div style="margin:22px 0 24px"><a href="${esc(url)}"><img src="https://i.ytimg.com/vi/${esc(video.youtube_id)}/hqdefault.jpg" width="548" alt="${esc(video.title)}" style="width:100%;max-width:548px;height:auto;border:0;border-radius:10px;display:block"></a>
<p style="font-weight:700;margin:14px 0">${esc(video.title)}</p>${button(url, 'Ver el vídeo en YouTube')}${video.sponsored ? `<p style="margin:12px 0 0;font-size:13px;color:#6b7280">${ad}</p>` : ''}</div>` : '';
  const cardText = video ? `${video.title}\n${url}${video.sponsored ? `\n${ad}` : ''}` : '';
  const [before, ...rest] = fill(campaign.body).replace(/\r\n?/g, '\n').split(/^\s*\{video\}\s*$/m);
  const after = rest.join('\n\n');
  const box = (margin) => mention ? `<div style="margin:${margin};padding:22px;background:#0a1730;border-radius:10px;color:#dbe7ff"><p style="margin:0 0 8px;font-size:19px;font-weight:700;color:#ffffff">${esc(mention[0])}</p><p style="margin:0 0 16px">${esc(mention[1])}</p><a href="${esc(JOIN_URL)}" style="display:inline-block;background:#38bdf8;color:#06202f;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:8px">Hazte miembro</a></div>` : '';
  const boxText = mention ? `${mention[0]}\n${mention[1]}\nHazte miembro: ${JOIN_URL}` : '';
  const inBody = { members: box('8px 0 24px') }, inText = { members: boxText };
  let content = bodyToHtml(before, inBody) + card + bodyToHtml(after, inBody) + (placed ? '' : box('28px 0 0')) + (farewell ? `<p style="margin:28px 0 0">${FAREWELL}</p>` : '');
  const picture = campaign.image ? `<img src="${esc(campaign.image.startsWith('/') ? MAIL_BASE + campaign.image : campaign.image)}" width="600" alt="${greeting ? esc(oneLine(fill(campaign.subject), 200)) : guide ? 'Guía «¿Por qué ha fallado?»' : channel ? 'Canal de YouTube de Capa Cero 3D' : 'Qué tienes si te haces miembro'}" style="display:block;width:100%;max-width:600px;height:auto;border:0">` : '';
  let hero = picture && !greeting ? `<a href="${esc(guide ? guideLink() : channel ? SUBSCRIBE_URL : membersUrl)}">${picture}</a>` : picture;
  if (delivery) {
    const unesc = (u) => u.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    const tracked = (html) => html.replace(/href="(https:[^"]+)"/g, (_, u) => `href="${esc(clickUrl(delivery, unesc(u)))}"`);
    content = tracked(content); hero = tracked(hero);
    content += `<img src="${esc(openUrl(delivery))}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0">`;
  }
  const why = `Emails de Capa Cero 3D (capacero3d.com). Los recibes porque te apuntaste. ${NO_REPLY}`;
  return {
    subject: oneLine(fill(campaign.subject), 200),
    html: layout({
      preheader: fill(campaign.preheader), hero, content,
      footer: `${why}<br><a href="${esc(unsubscribe)}" style="color:#6b7280">Darme de baja</a> · <a href="${PRIVACY}" style="color:#6b7280">Privacidad</a>`
    }),
    text: `${[bodyToText(before, inText), cardText, bodyToText(after, inText), !placed && boxText, farewell && FAREWELL].filter(Boolean).join('\n\n')}\n\n--\n${why}\nDarme de baja: ${unsubscribe}`
  };
}

export function confirmEmail(url, { course, guide } = {}) {
  if (guide) return {
    subject: 'Confirma tu email y te mando la guía',
    html: layout({
      preheader: 'Falta un toque para recibirla.',
      content: `<p style="margin:0 0 16px">¡Hola!</p><p style="margin:0 0 20px">Has pedido la guía con los 10 fallos más típicos de la impresión 3D. Confirma que este correo es tuyo y te la envío:</p><p style="margin:0 0 20px">${button(url, 'Confirmar y recibir la guía')}</p><p style="margin:0 0 16px">Con ella también recibirás mis trucos por email. Te das de baja cuando quieras.</p><p style="margin:0;color:#6b7280;font-size:14px">El enlace vale 7 días.</p>`,
      footer: `Si no has sido tú, ignora este mensaje: no te enviaremos nada más. ${NO_REPLY}`
    }),
    text: `Has pedido la guía con los 10 fallos más típicos de la impresión 3D. Confirma que este correo es tuyo y te la envío:\n${url}\n\nCon ella también recibirás mis trucos por email. Te das de baja cuando quieras.\n\nEl enlace vale 7 días. Si no has sido tú, ignora este mensaje: no te enviaremos nada más. ${NO_REPLY}`
  };
  const what = course ? 'las novedades de Capa Cero 3D y el aviso del curso' : 'las novedades de Capa Cero 3D';
  return {
    subject: 'Confirma tu suscripción a Capa Cero 3D',
    html: layout({
      preheader: 'Falta un paso para terminar tu suscripción.',
      content: `<p style="margin:0 0 16px">¡Hola!</p><p style="margin:0 0 20px">Has pedido recibir ${what}. Confirma que este correo es tuyo:</p><p style="margin:0 0 20px">${button(url, 'Confirmar suscripción')}</p><p style="margin:0;color:#6b7280;font-size:14px">El enlace vale 7 días.</p>`,
      footer: `Si no has sido tú, ignora este mensaje: no te enviaremos nada más. ${NO_REPLY}`
    }),
    text: `Has pedido recibir ${what}. Confirma que este correo es tuyo:\n${url}\n\nEl enlace vale 7 días. Si no has sido tú, ignora este mensaje: no te enviaremos nada más. ${NO_REPLY}`
  };
}
