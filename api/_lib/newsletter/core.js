// api/_lib/newsletter/core.js - Piezas puras de la newsletter: validación, enlaces de baja y plantilla de los emails.
import { hmac, safeEqual } from '../adminSecurity.js';

export const SITE = 'https://www.capacero3d.com';
export const INTERESTS = ['curso'];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const EMAIL = /^[^\s@<>"(),;:\\[\]]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;
export function cleanEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  return email.length <= 200 && EMAIL.test(email) ? email : null;
}
export const oneLine = (s, max) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);

// ---------- Enlace de baja (firmado, sin caducidad) ----------
export const unsubToken = (id) => `${id}.${hmac(String(id), 'newsletter-unsub')}`;
export function readUnsubToken(token) {
  const m = /^(\d{1,18})\.([\w-]{20,})$/.exec(String(token || ''));
  return m && safeEqual(m[2], hmac(m[1], 'newsletter-unsub')) ? m[1] : null;
}
export const unsubUrl = (id, base = SITE) => `${base}/newsletter/baja?t=${unsubToken(id)}`;

// ---------- Estadísticas: aperturas y clics, con la dirección de destino firmada para que nadie la cambie ----------
const trackSig = (id, url) => hmac(`${id}|${url}`, 'newsletter-track');
export const openUrl = (id, base = SITE) => `${base}/newsletter/a?d=${id}.${trackSig(id, '')}`;
export const clickUrl = (id, url, base = SITE) => `${base}/newsletter/c?d=${id}.${trackSig(id, url)}&u=${encodeURIComponent(url)}`;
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

// ---------- Texto del editor: párrafos, ## títulos, listas con -, **negrita** y [enlaces](https://...) ----------
const LINK = /\[([^\]\n]+)\]\((https:\/\/[^\s)]+|\/[^\s)]*)\)/g;
const BUTTON = /^\[\[([^\]\n]+)\]\]\((https:\/\/[^\s)]+|\/[^\s)]*)\)$/;
const absolute = (url) => url.startsWith('/') ? SITE + url : url;
function inline(text) {
  let out = '', last = 0;
  const plain = (s) => esc(s).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  for (const m of text.matchAll(LINK)) {
    out += plain(text.slice(last, m.index)) + `<a href="${esc(absolute(m[2]))}" style="color:#0b6fb8">${plain(m[1])}</a>`;
    last = m.index + m[0].length;
  }
  return out + plain(text.slice(last));
}
export function bodyToHtml(body) {
  return String(body || '').replace(/\r\n?/g, '\n').split(/\n{2,}/).map(b => b.trim()).filter(Boolean).map(block => {
    const lines = block.split('\n');
    const cta = BUTTON.exec(block);
    if (cta) return `<p style="margin:0 0 20px">${button(absolute(cta[2]), cta[1])}</p>`;
    if (lines.length === 1 && /^##\s+/.test(block)) return `<h2 style="font-size:19px;line-height:1.35;margin:26px 0 10px;color:#111827">${inline(block.replace(/^##\s+/, ''))}</h2>`;
    if (lines.every(l => /^[-*]\s+/.test(l))) return `<ul style="margin:0 0 16px;padding-left:22px">${lines.map(l => `<li style="margin:0 0 6px">${inline(l.replace(/^[-*]\s+/, ''))}</li>`).join('')}</ul>`;
    return `<p style="margin:0 0 16px">${lines.map(inline).join('<br>')}</p>`;
  }).join('\n');
}
export const bodyToText = (body) => String(body || '').replace(/\r\n?/g, '\n').replace(/\[\[([^\]\n]+)\]\]/g, '[$1]').replace(LINK, (_, t, u) => `${t} (${absolute(u)})`).replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/^##\s+/gm, '').trim();

const button = (url, label) => `<a href="${esc(url)}" style="display:inline-block;background:#0b6fb8;color:#ffffff;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:8px">${esc(label)}</a>`;

function layout({ preheader = '', content, footer }) {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#eef1f6;font-family:Arial,Helvetica,sans-serif;color:#1f2937">
<div style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#0a0b10;padding:18px 26px"><a href="${SITE}/" style="color:#ffffff;text-decoration:none;font-weight:700;font-size:17px"><img src="${SITE}/logo-emblem.png" width="36" height="36" alt="" style="vertical-align:middle;border:0;margin-right:10px">Capa Cero 3D</a></td></tr>
<tr><td style="padding:28px 26px;font-size:16px;line-height:1.6">${content}</td></tr>
<tr><td style="padding:18px 26px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.6;color:#6b7280">${footer}</td></tr>
</table></td></tr></table></body></html>`;
}

const PRIVACY = `${SITE}/politica-privacidad#newsletter`;
export const youtubeUrl = (id) => `https://www.youtube.com/watch?v=${id}`;

// Vídeo que explica la membresía. En YouTube está «oculto» (solo con enlace), así que no figura entre los vídeos de la web.
export const MEMBERS_VIDEO = { youtube_id: 'skuAHe8m0oQ', title: 'Qué tienes si te haces miembro del canal', sponsored: false };
const MEMBERS_LINE = `¿Se te resiste una pieza? [Te cuento en 51 segundos cómo te ayudo si eres miembro](${youtubeUrl(MEMBERS_VIDEO.youtube_id)}).`;

/**
 * campaign: { subject, preheader, body }, video: { title, youtube_id, sponsored } | null.
 * El vídeo va donde el texto diga {video}, o al final. Con `delivery` (id del envío) se miden aperturas y clics.
 * `members` añade al final una línea sobre la membresía, salvo que el email ya trate de eso.
 */
export function campaignEmail(campaign, video, unsubscribe, { name = '', delivery = null, members = false } = {}) {
  const mention = members && video?.youtube_id !== MEMBERS_VIDEO.youtube_id && !campaign.body.includes(MEMBERS_VIDEO.youtube_id) ? MEMBERS_LINE : '';
  const fill = (t) => fillName(t, name);
  const url = video && youtubeUrl(video.youtube_id);
  const ad = 'Publicidad: este vídeo incluye una colaboración pagada.';
  const card = video ? `<div style="margin:22px 0 24px"><a href="${esc(url)}"><img src="https://i.ytimg.com/vi/${esc(video.youtube_id)}/hqdefault.jpg" width="548" alt="${esc(video.title)}" style="width:100%;max-width:548px;height:auto;border:0;border-radius:10px;display:block"></a>
<p style="font-weight:700;margin:14px 0">${esc(video.title)}</p>${button(url, 'Ver el vídeo en YouTube')}${video.sponsored ? `<p style="margin:12px 0 0;font-size:13px;color:#6b7280">${ad}</p>` : ''}</div>` : '';
  const cardText = video ? `${video.title}\n${url}${video.sponsored ? `\n${ad}` : ''}` : '';
  const [before, ...rest] = fill(campaign.body).replace(/\r\n?/g, '\n').split(/^\s*\{video\}\s*$/m);
  const after = rest.join('\n\n');
  let content = bodyToHtml(before) + card + bodyToHtml(after) + (mention && `<div style="margin:26px 0 0;padding:16px 0 0;border-top:1px solid #e5e7eb;font-size:15px">${bodyToHtml(mention)}</div>`);
  if (delivery) {
    const unesc = (u) => u.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    content = content.replace(/href="(https:[^"]+)"/g, (_, u) => `href="${esc(clickUrl(delivery, unesc(u)))}"`);
    content += `<img src="${esc(openUrl(delivery))}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0">`;
  }
  const why = 'Emails de Capa Cero 3D (capacero3d.com). Los recibes porque te apuntaste en la web. Este buzón solo envía: las respuestas no se leen.';
  return {
    subject: oneLine(fill(campaign.subject), 200),
    html: layout({
      preheader: fill(campaign.preheader), content,
      footer: `${why}<br><a href="${esc(unsubscribe)}" style="color:#6b7280">Darme de baja</a> · <a href="${PRIVACY}" style="color:#6b7280">Privacidad${delivery ? ' y medición de aperturas' : ''}</a>`
    }),
    text: `${[bodyToText(before), cardText, bodyToText(after), bodyToText(mention)].filter(Boolean).join('\n\n')}\n\n--\n${why}\nDarme de baja: ${unsubscribe}`
  };
}

export function confirmEmail(url, { course } = {}) {
  const what = course ? 'las novedades de Capa Cero 3D y el aviso del curso' : 'las novedades de Capa Cero 3D';
  return {
    subject: 'Confirma tu suscripción a Capa Cero 3D',
    html: layout({
      preheader: 'Falta un paso para terminar tu suscripción.',
      content: `<p style="margin:0 0 16px">¡Hola!</p><p style="margin:0 0 20px">Has pedido recibir ${what}. Confirma que este correo es tuyo:</p><p style="margin:0 0 20px">${button(url, 'Confirmar suscripción')}</p><p style="margin:0;color:#6b7280;font-size:14px">El enlace vale 7 días.</p>`,
      footer: 'Si no has sido tú, ignora este mensaje: no te enviaremos nada más.'
    }),
    text: `Has pedido recibir ${what}. Confirma que este correo es tuyo:\n${url}\n\nEl enlace vale 7 días. Si no has sido tú, ignora este mensaje: no te enviaremos nada más.`
  };
}
