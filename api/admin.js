// api/admin.js - Panel de administración de Capa Cero 3D (capacero3d.com/admin).
// Una sola función que sirve HTML renderizado en el servidor. Seguridad: contraseña + TOTP, sesión en cookie
// HttpOnly/Secure/SameSite=Strict (solo se guarda su hash en la base), CSRF, comprobación de Origin, límite de intentos
// por IP y email, CSP con nonce, consultas parametrizadas y registro de auditoría.
import crypto from 'crypto';
import QRCode from 'qrcode';
import { getPool } from './_lib/db.js';
import {
  hashPassword, verifyPassword, newTotpSecret, verifyTotp, otpauthUrl, encrypt, decrypt,
  sha256, randomToken, csrfFor, safeEqual, signState, readState, parseCookies
} from './_lib/adminSecurity.js';
import { COOKIE, getSession, sameOrigin } from './_lib/adminSession.js';
import { searchesWithoutResults } from './_lib/searchGaps.js';
import { extractYoutubeId, fetchVideoById, insertVideo, triggerDeploy } from './_lib/youtube.js';
import { runSync } from './_lib/sync.js';
import { getDelayDays, releaseDueVideos, releaseVideo, MAX_DELAY_DAYS } from './_lib/delay.js';
import { sendNotification, processDueNotifications } from './_lib/push.js';
import { accessHandler } from './_lib/access/handler.js';
import { makeAccessAdmin, MEMBERS_JS } from './_lib/access/adminUi.js';
import { googleConfigured } from './_lib/access/google.js';
import { checkTool, loadAccessContext } from './_lib/access/core.js';
import { mailConfigured } from './_lib/mail.js';
import { makeSubscribersAdmin } from './_lib/newsletter/subscribersUi.js';
import { CALENDAR_JS } from './_lib/newsletter/calendarUi.js';
import { LIST_JS, READ_JS, SENDING_JS, TEMPLATES_JS, makeNewsletterAdmin } from './_lib/newsletter/adminUi.js';
import { joinRedirect } from './_lib/messages/join.js';
import { MESSAGES_JS, makeMessagesAdmin } from './_lib/messages/adminUi.js';
import { ADMIN_TRACKING, CAN_RECEIVE } from './_lib/newsletter/core.js';

const SESSION_HOURS = 12;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (d) => d ? new Date(d).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'short' }) : '—';
const num = (n) => Number(n || 0).toLocaleString('es-ES');
const asBool = (v) => v === true || v === 'true';

// ---------- Respuesta HTML ----------
const ICONS = {
  '': '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  videos: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9.5 5 2.5-5 2.5z"/>',
  models: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
  subscribers: '<path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20"/><circle cx="10" cy="8" r="3.5"/><path d="M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.3M15.5 4.7a3.5 3.5 0 0 1 0 6.6"/>',
  collaborations: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 8 8 5 8-5"/>',
  emails: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>',
  messages: '<path d="M21 12a8 8 0 0 1-8 8H4l2-3.2A8 8 0 1 1 21 12z"/><path d="M9 10.5h7M9 14h4"/>',
  notifications: '<path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  stats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  members: '<path d="M12 3 4 6v6c0 4.5 3.2 8 8 9 4.8-1 8-4.5 8-9V6z"/><circle cx="12" cy="10" r="2.5"/><path d="M7.5 16c.9-1.7 2.6-2.5 4.5-2.5s3.6.8 4.5 2.5"/>',
  tools: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  audit: '<path d="M12 3 4 6v6c0 4.5 3.2 8 8 9 4.8-1 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'
};
const icon = (k) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k] || ''}</svg>`;

const ADMIN_CSS = `
:root{color-scheme:dark;--bg:#0a0b10;--side:#0d0f16;--card:#13151e;--card2:#181b26;--line:#23263a;--text:#f3f4f8;--mut:#8d92a8;--acc:#38bdf8;--acc2:#6366f1;--ok:#34d399;--bad:#f87171;--warn:#fbbf24;--r:14px;
--input:#0b0d14;--sec:#1d2030;--sec2:#252941;--hover:rgba(255,255,255,.05);--hover2:rgba(255,255,255,.02);--shadow:rgba(0,0,0,.18);--glow1:rgba(99,102,241,.13);--glow2:rgba(56,189,248,.10);--okbg:rgba(52,211,153,.10);--oktx:#c9f7e3;--badbg:rgba(248,113,113,.10);--badtx:#fecaca}
:root[data-theme=light]{color-scheme:light;--bg:#f4f6fb;--side:#fff;--card:#fff;--card2:#fff;--line:#e2e5ef;--text:#171a26;--mut:#636a80;--acc:#0b8fd1;--acc2:#5457e6;--ok:#0f9d6a;--bad:#d93a3a;--warn:#b7791f;
--input:#f6f7fb;--sec:#eef0f7;--sec2:#e1e5f2;--hover:rgba(20,24,50,.05);--hover2:rgba(20,24,50,.025);--shadow:rgba(30,40,90,.08);--glow1:rgba(99,102,241,.10);--glow2:rgba(56,189,248,.10);--okbg:#e7f8f0;--oktx:#0b6b49;--badbg:#fdeceb;--badtx:#a32020}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.55 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;min-height:100vh;
  background-image:radial-gradient(900px 480px at 85% -10%,var(--glow1),transparent 60%),radial-gradient(700px 420px at -5% 0,var(--glow2),transparent 55%);background-attachment:fixed}
a{color:var(--acc)}
.shell{display:grid;grid-template-columns:248px 1fr;min-height:100vh}
aside{background:var(--side);border-right:1px solid var(--line);padding:18px 14px;position:sticky;top:0;height:100vh;display:flex;flex-direction:column;gap:6px}
.brand{display:flex;align-items:center;gap:11px;padding:6px 10px 18px;font-weight:700;font-size:16px;letter-spacing:.2px}
.brand img{width:34px;height:34px;border-radius:9px}.brand small{display:block;color:var(--mut);font-weight:500;font-size:12px;letter-spacing:.3px}
nav{display:flex;flex-direction:column;gap:3px;flex:1}
nav a,nav button.link{display:flex;align-items:center;gap:11px;padding:10px 12px;border-radius:10px;color:var(--mut);text-decoration:none;font-weight:500;transition:.15s;width:100%;text-align:left}
nav a:hover,nav button.link:hover{background:var(--hover);color:var(--text)}
nav a.on{background:linear-gradient(135deg,rgba(56,189,248,.16),rgba(99,102,241,.16));color:var(--text);box-shadow:inset 0 0 0 1px rgba(99,102,241,.35)}
nav a.on .ic{color:var(--acc)}
.ic{width:19px;height:19px;flex:none}
nav form{margin:0;padding-top:10px;border-top:1px solid var(--line)}
nav button.theme{display:flex;align-items:center;gap:11px;padding:10px 12px;border-radius:10px;color:var(--mut);font-weight:500;width:100%;text-align:left}nav button.theme:hover{background:var(--hover);color:var(--text)}
button.theme .sun{display:none}:root[data-theme=light] button.theme .sun{display:block}:root[data-theme=light] button.theme .moon{display:none}
.auth .theme{position:fixed;top:14px;right:14px;padding:10px;border-radius:10px;color:var(--mut);display:flex}.auth .theme:hover{background:var(--hover);color:var(--text)}
.content{min-width:0}
main{max-width:1040px;margin:0 auto;padding:30px 28px 60px}
h1{font-size:26px;margin:0 0 20px;letter-spacing:-.3px;font-weight:700}h2{font-size:16px;margin:0 0 12px;font-weight:650}
.card{background:linear-gradient(180deg,var(--card2),var(--card));border:1px solid var(--line);border-radius:var(--r);padding:20px;margin-bottom:18px;box-shadow:0 1px 0 rgba(255,255,255,.03) inset,0 8px 24px var(--shadow)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:14px;margin-bottom:18px}.grid .card{margin:0;position:relative;overflow:hidden}
.grid .card::after{content:"";position:absolute;right:-30px;top:-30px;width:90px;height:90px;border-radius:50%;background:radial-gradient(circle,rgba(56,189,248,.18),transparent 70%)}
.big{font-size:30px;font-weight:750;letter-spacing:-.5px;line-height:1.15;margin:4px 0}.mut{color:var(--mut);font-size:13px}.ok{color:var(--ok)}.bad{color:var(--bad)}
label{display:block;margin:14px 0 6px;color:var(--mut);font-size:13px;font-weight:500}
input,select,textarea{width:100%;background:var(--input);border:1px solid var(--line);border-radius:10px;color:var(--text);padding:11px 13px;font:inherit;transition:border-color .15s,box-shadow .15s}
input:focus,select:focus,textarea:focus{outline:0;border-color:var(--acc);box-shadow:0 0 0 3px rgba(56,189,248,.18)}
input[type=checkbox]{width:18px;height:18px;margin-right:10px;accent-color:var(--acc)}.chk{display:flex;align-items:center;margin:14px 0;color:var(--text);font-size:15px}
button{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#fff;border:0;border-radius:10px;padding:11px 18px;font:inherit;font-weight:600;cursor:pointer;transition:transform .1s,filter .15s,box-shadow .15s;box-shadow:0 4px 14px rgba(99,102,241,.28)}
button:hover{filter:brightness(1.08)}button:active{transform:translateY(1px)}
button.sec{background:var(--sec);color:var(--text);box-shadow:inset 0 0 0 1px var(--line)}button.sec:hover{background:var(--sec2)}
button.link,button.theme{background:none;box-shadow:none;padding:10px 12px;font-weight:500;color:var(--mut)}
button.danger{background:linear-gradient(135deg,#b91c1c,#7f1d1d);box-shadow:none}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:12px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--mut);font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.6px}tr:last-child td{border-bottom:0}tbody tr:hover td,table tr:hover td{background:var(--hover2)}
.scroll{overflow-x:auto}
.flash{background:var(--okbg);border:1px solid rgba(52,211,153,.35);color:var(--oktx);border-radius:12px;padding:12px 16px;margin-bottom:18px}
.flash.err{background:var(--badbg);border-color:rgba(248,113,113,.4);color:var(--badtx)}
form.inline{display:inline}
.acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:flex-end}.acts form{margin:0;display:flex}
.acts a,.acts button{display:inline-flex;align-items:center;justify-content:center;height:34px;padding:0 14px;border-radius:9px;font-size:13px;font-weight:600;line-height:1;white-space:nowrap;text-decoration:none;color:var(--text);background:var(--sec);box-shadow:inset 0 0 0 1px var(--line);transition:background .15s,color .15s}
.acts a:hover,.acts button:hover{background:var(--sec2);filter:none}
.acts button.go{color:var(--ok);background:color-mix(in srgb,var(--ok) 13%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ok) 38%,transparent)}.acts button.go:hover{background:color-mix(in srgb,var(--ok) 22%,transparent)}
.acts button.del{color:var(--bad)}
.filters{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:14px 0}.filters input{flex:1 1 240px;width:auto}.filters select{flex:0 1 190px;width:auto}
.bulk{justify-content:flex-start;margin:0 0 14px}.bulk select{width:auto;height:34px;padding:0 10px;font-size:13px}.pager{justify-content:center;margin-top:16px}.pick{width:34px}.pick input{margin:0}
.rows td{vertical-align:middle}.rows .acts{min-width:max-content;flex-wrap:nowrap}.rows .acts.wrap{min-width:340px;flex-wrap:wrap}
.tabs{display:inline-flex;gap:4px;padding:4px;margin:0 0 18px;border-radius:12px;background:var(--sec);box-shadow:inset 0 0 0 1px var(--line)}
.tabs a{padding:8px 16px;border-radius:9px;color:var(--mut);text-decoration:none;font-size:14px;font-weight:600}.tabs a:hover{color:var(--text)}.tabs a.on{background:var(--card2);color:var(--text);box-shadow:0 1px 4px var(--shadow)}
.days{display:flex;flex-wrap:wrap;gap:4px 18px}.days .chk{margin:6px 0}h3{font-size:14px;margin:20px 0 4px}
.cal{margin-bottom:12px}.wd,.days7{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}.wd span{color:var(--mut);font-size:12px;font-weight:600;padding:0 8px 6px}
.day{min-height:104px;padding:8px;border-radius:10px;background:var(--card);box-shadow:inset 0 0 0 1px var(--line);overflow:hidden}.day.out{opacity:.45}.day.today{box-shadow:inset 0 0 0 2px var(--acc)}.day.sel{box-shadow:inset 0 0 0 2px var(--acc2)}.day.over{background:var(--sec2)}
.day.paused{background:repeating-linear-gradient(135deg,var(--card),var(--card) 8px,var(--sec) 8px,var(--sec) 16px)}.day .n{display:block;color:var(--mut);font-size:13px;font-weight:600;text-decoration:none}.day .n span{display:none}
.ev{display:block;margin-top:6px;padding:6px 8px;border-radius:7px;font-size:12.5px;line-height:1.3;color:var(--text);text-decoration:none;background:color-mix(in srgb,var(--acc) 16%,transparent);border-left:3px solid var(--acc);cursor:grab}.ev.pin{border-left-color:var(--ok);background:color-mix(in srgb,var(--ok) 15%,transparent)}.ev.no{border-left-color:var(--mut);background:var(--sec);color:var(--mut)}.ev.done{border-left-color:var(--mut);background:var(--sec);cursor:pointer}
.read{width:min(720px,100vw);height:min(900px,94vh);max-width:none;max-height:none;padding:0;border:0;border-radius:16px;background:var(--card);color:var(--text);overflow:hidden}.read[open]{display:flex;flex-direction:column}.read::backdrop{background:rgba(5,7,14,.65)}
.read header,.read footer{display:flex;align-items:center;gap:12px;padding:12px 16px}.read header b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.read footer{justify-content:space-between}.read footer label{display:flex;align-items:center;margin:0;color:inherit}.read footer label[hidden]{display:none}.read button:disabled{opacity:.4}
.read .mail{flex:1;min-height:0;background:#fff}.read iframe{display:block;width:100%;height:100%;border:0}
.tag{display:inline-block;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:600;white-space:nowrap;color:var(--mut);box-shadow:inset 0 0 0 1px var(--line)}.tag.ok{color:var(--ok);background:color-mix(in srgb,var(--ok) 12%,transparent);box-shadow:none}
@media(max-width:700px){.read{width:100vw;height:100dvh;border-radius:0}.tabs{display:flex;overflow-x:auto}.tabs a{flex:1;padding:8px 6px;text-align:center;font-size:13px}.wd,.day.empty:not(.today){display:none}.days7{grid-template-columns:1fr}.day{min-height:0}.day .n span{display:inline}.day.out{display:none}.rows tr{display:block;padding:14px 0;border-bottom:1px solid var(--line)}.rows tr:first-child{display:none}.rows tr:last-child{border-bottom:0}.rows td{display:block;border:0;padding:4px 0;width:auto}.rows .acts,.rows .acts.wrap{min-width:0;flex-wrap:wrap;justify-content:flex-start;margin-top:8px}}
.row{display:flex;gap:12px;flex-wrap:wrap}.row>*{flex:1 1 200px}
.qr svg{width:200px;height:200px;background:#fff;padding:8px;border-radius:12px}
code{background:var(--input);border:1px solid var(--line);padding:2px 7px;border-radius:6px;word-break:break-all;font-size:13px}
.pw{position:relative}.pw input{padding-right:46px}.pw .eye{position:absolute;right:6px;top:50%;transform:translateY(-50%);background:none;box-shadow:none;color:var(--mut);padding:8px;border-radius:8px;display:flex}
.pw .eye:hover{color:var(--text);background:var(--hover)}.pw .eye .ic{width:20px;height:20px}
.auth{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px 16px}
.auth .brand{flex-direction:column;text-align:center;gap:10px;padding-bottom:22px;font-size:20px}.auth .brand img{width:62px;height:62px;border-radius:16px;box-shadow:0 10px 30px rgba(99,102,241,.35)}
.auth .card{width:100%;max-width:420px;margin:0 auto!important;padding:28px}.auth h1{font-size:22px;margin-bottom:6px}.auth .card button[type=submit],.auth .card form>p>button,.auth .card button:not(.eye){width:100%}
.auth .sub{color:var(--mut);margin:0 0 8px}
@media(max-width:860px){
 .shell{grid-template-columns:minmax(0,1fr)}aside,.content{min-width:0}
 aside{position:static;height:auto;flex-direction:column;padding:10px 12px;border-right:0;border-bottom:1px solid var(--line);gap:0}
 .brand{padding:4px 6px 10px}
 nav{flex-direction:row;overflow-x:auto;gap:6px;padding-bottom:4px;scrollbar-width:none}nav::-webkit-scrollbar{display:none}
 nav a,nav button.link{white-space:nowrap;width:auto;padding:9px 13px;background:var(--hover)}
 nav form{border:0;padding:0;margin:0}
 main{padding:20px 16px 50px}h1{font-size:22px}
 .big{font-size:26px}
}`;

const EYE_JS = `(function(){var open='<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',shut='<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17.9 17.9A10.9 10.9 0 0 1 12 19C5.5 19 2 12 2 12a18.5 18.5 0 0 1 5.1-5.9M9.9 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a18.6 18.6 0 0 1-2.2 3.2M1 1l22 22"/></svg>';
document.querySelectorAll('input[type=password]').forEach(function(i){var w=document.createElement('div');w.className='pw';i.parentNode.insertBefore(w,i);w.appendChild(i);var b=document.createElement('button');b.type='button';b.className='eye';b.setAttribute('aria-label','Mostrar contraseña');b.innerHTML=open;b.onclick=function(){var s=i.type==='password';i.type=s?'text':'password';b.innerHTML=s?shut:open;b.setAttribute('aria-label',s?'Ocultar contraseña':'Mostrar contraseña');};w.appendChild(b);});})();`;

const SYNC_INTERVALS = [[30, 'Cada 30 minutos'], [60, 'Cada hora'], [180, 'Cada 3 horas'], [360, 'Cada 6 horas'], [720, 'Cada 12 horas'], [1440, 'Una vez al día']];
const NAV_LINKS = [['', 'Inicio'], ['videos', 'Vídeos'], ['models', 'Modelos'], ['subscribers', 'Suscriptores'], ['emails', 'Newsletter'], ['messages', 'Mensajes privados'], ['collaborations', 'Colaboraciones'], ['notifications', 'Notificaciones'], ['stats', 'Estadísticas'], ['members', 'Miembros'], ['tools', 'Herramientas'], ['settings', 'Ajustes'], ['audit', 'Auditoría']];

const themeBtn = `<button type="button" class="theme" data-theme-toggle aria-label="Cambiar tema"><span class="moon">${icon('moon')}</span><span class="sun">${icon('sun')}</span><span>Tema claro/oscuro</span></button>`;
const THEME_HEAD = `try{var t=localStorage.getItem('cc_theme');if(!t&&matchMedia('(prefers-color-scheme: light)').matches)t='light';if(t)document.documentElement.dataset.theme=t}catch(e){}`;
const THEME_JS = `document.querySelectorAll('[data-theme-toggle]').forEach(function(b){b.onclick=function(){var d=document.documentElement,n=d.dataset.theme==='light'?'dark':'light';d.dataset.theme=n;try{localStorage.setItem('cc_theme',n)}catch(e){}}});`;
function page(res, title, body, { nonce, session, status = 200, nav = true, script = '', route = '' } = {}) {
  const shell = nav && session;
  const links = NAV_LINKS.map(([p, l]) => `<a href="/admin${p ? '/' + p : ''}"${p === route || (p && route.startsWith(p + '/')) ? ' class="on" aria-current="page"' : ''}>${icon(p)}<span>${l}</span></a>`).join('');
  const layout = shell
    ? `<div class="shell"><aside><div class="brand"><img src="/logo-emblem.png" alt=""><div>Capa Cero 3D<small>Panel de control</small></div></div>
<nav>${links}${themeBtn}<form method="post" action="/admin/logout"><input type="hidden" name="csrf" value="${esc(session.csrf)}"><button class="link">${icon('logout')}<span>Salir</span></button></form></nav></aside>
<div class="content"><main>${body}</main></div></div>`
    : `<div class="auth"><button type="button" class="theme" data-theme-toggle aria-label="Cambiar tema"><span class="moon">${icon('moon')}</span><span class="sun">${icon('sun')}</span></button><div class="brand"><img src="/logo-emblem.png" alt=""><div>Capa Cero 3D</div></div>${body}</div>`;
  const js = [shell ? '' : EYE_JS, THEME_JS, script].filter(Boolean).join('\n');
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><link rel="icon" href="/favicon-48x48.png"><title>${esc(title)} · Panel Capa Cero 3D</title>
<script nonce="${nonce}">${THEME_HEAD}</script><style nonce="${nonce}">${ADMIN_CSS}</style></head><body>${layout}${js ? `<script nonce="${nonce}">${js}</script>` : ''}</body></html>`;
  res.status(status).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
}

const flashBox = (q) => q.m ? `<div class="flash">${esc(String(q.m).slice(0, 300))}</div>` : q.e ? `<div class="flash err">${esc(String(q.e).slice(0, 300))}</div>` : '';
function redirect(res, to, kind, msg) {
  const sep = to.includes('?') ? '&' : '?';
  res.status(303).setHeader('Location', msg ? `${to}${sep}${kind}=${encodeURIComponent(msg)}` : to).end();
}

// ---------- Utilidades ----------
const clientIp = (req) => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'desconocida';

async function audit(pool, session, action, detail, ip) {
  await pool.query('INSERT INTO audit_log (admin_id, action, detail, ip) VALUES ($1,$2,$3,$4)', [session?.adminId ?? null, action, JSON.stringify(detail || {}), ip]).catch(() => {});
}

async function startSession(pool, req, res, adminId) {
  const token = randomToken(32);
  await pool.query(
    `INSERT INTO admin_sessions (admin_id, token_hash, ip, user_agent, expires_at) VALUES ($1,$2,$3,$4, now() + ($5 || ' hours')::interval)`,
    [adminId, sha256(token), clientIp(req), String(req.headers['user-agent'] || '').slice(0, 300), String(SESSION_HOURS)]);
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_HOURS * 3600}`);
}

async function tooManyAttempts(pool, ip, email) {
  const { rows } = await pool.query(
    `SELECT count(*) FILTER (WHERE ip = $1) AS by_ip, count(*) FILTER (WHERE email = $2) AS by_email
     FROM login_attempts WHERE NOT success AND ts > now() - interval '15 minutes'`, [ip, email]);
  return Number(rows[0].by_ip) >= 5 || Number(rows[0].by_email) >= 8;
}

async function getSetting(pool, key, def) {
  const { rows } = await pool.query('SELECT value FROM settings WHERE key = $1', [key]);
  return rows[0] ? rows[0].value : def;
}
async function setSetting(pool, key, value) {
  await pool.query(`INSERT INTO settings (key, value, updated_at) VALUES ($1,$2,now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [key, JSON.stringify(value)]);
}

// ---------- Login y alta ----------
function loginForm(nonce, res, error) {
  return page(res, 'Entrar', `<div class="card"><h1>Bienvenido</h1><p class="sub">Entra con Google o, como vía de reserva, con tu contraseña y el código de tu app de autenticación.</p>${error ? `<div class="flash err">${esc(error)}</div>` : ''}
    <form method="post" action="/admin/login" autocomplete="off">
    <label>Email</label><input name="email" type="email" required autocomplete="username">
    <label>Contraseña</label><input name="password" type="password" required autocomplete="current-password">
    <label>Código de la app de autenticación (6 dígitos)</label><input name="code" inputmode="numeric" pattern="[0-9 ]{6,7}" required autocomplete="one-time-code">
    <p style="margin-top:20px"><button type="submit">Entrar</button></p></form>
    ${googleConfigured() ? '<p class="sub" style="text-align:center;margin:18px 0 8px">o</p><a href="/api/auth/login?next=/admin" style="text-decoration:none"><button type="button" class="sec">Entrar con Google</button></a>' : ''}
    ${googleConfigured() ? '<p style="text-align:center;margin:18px 0 0"><a href="/admin/recuperar">He olvidado la contraseña</a></p>' : ''}</div>`, { nonce, nav: false, status: error ? 401 : 200 });
}

// ---------- Recuperar y cambiar la contraseña ----------
// La cuenta de Google del propietario ya abre el panel: tras entrar con ella se elige otra contraseña confirmando el código TOTP.
function pageRecover(res, nonce) {
  const body = googleConfigured()
    ? `<p class="sub">Entra con tu cuenta de Google y elige una contraseña nueva. Ten a mano tu app de autenticación.</p>
    <p style="margin:20px 0 0"><a href="/api/auth/login?next=/admin/password" style="text-decoration:none"><button type="button">Continuar con Google</button></a></p>`
    : '<p class="sub">La recuperación no está disponible: falta configurar la entrada con Google.</p>';
  return page(res, 'Recuperar contraseña', `<div class="card"><h1>Recuperar la contraseña</h1>${body}
    <p style="text-align:center;margin:18px 0 0"><a href="/admin/login">Volver</a></p></div>`, { nonce, nav: false });
}

function passwordForm(res, nonce, session, error, status = 200) {
  return page(res, 'Nueva contraseña', `<div class="card"><h1>Nueva contraseña</h1><p class="sub">Al guardarla se cierran las demás sesiones abiertas.</p>${error ? `<div class="flash err">${esc(error)}</div>` : ''}
    <form method="post" action="/admin/password" autocomplete="off"><input type="hidden" name="csrf" value="${esc(session.csrf)}">
    <input type="email" name="username" value="${esc(session.email)}" autocomplete="username" readonly hidden>
    <label>Contraseña nueva (mínimo 12 caracteres)</label><input name="password" type="password" minlength="12" maxlength="200" required autocomplete="new-password">
    <label>Repite la contraseña</label><input name="password2" type="password" minlength="12" maxlength="200" required autocomplete="new-password">
    <label>Código de la app de autenticación (6 dígitos)</label><input name="code" inputmode="numeric" pattern="[0-9 ]{6,7}" required autocomplete="one-time-code">
    <p style="margin-top:20px"><button type="submit">Guardar contraseña</button></p></form>
    <p style="text-align:center;margin:18px 0 0"><a href="/admin">Ahora no</a></p></div>`, { nonce, nav: false, status });
}

/** Exige sesión abierta (con CSRF ya comprobado) y un código TOTP sin usar; no pide la contraseña anterior. */
async function handlePassword(pool, req, res, nonce, ctx) {
  const { session, body, ip } = ctx;
  if (req.method === 'GET') return passwordForm(res, nonce, session);
  // Contador propio: los intentos fallidos de quien ha olvidado la contraseña no deben impedirle recuperarla.
  const key = `cambio:${session.email}`;
  if (await tooManyAttempts(pool, '', key)) return passwordForm(res, nonce, session, 'Demasiados intentos. Espera 15 minutos.', 429);
  const pw = String(body.password || '');
  if (pw.length < 12 || pw.length > 200 || pw !== String(body.password2 || '')) {
    return passwordForm(res, nonce, session, 'La contraseña debe tener al menos 12 caracteres y coincidir en los dos campos.', 400);
  }
  const { rows: [user] } = await pool.query('SELECT totp_secret_enc FROM admin_users WHERE id = $1', [session.adminId]);
  const step = verifyTotp(decrypt(user.totp_secret_enc), body.code);
  if (step === null || step <= Number(await getSetting(pool, 'admin_totp_last', 0))) {
    await pool.query('INSERT INTO login_attempts (ip, email, success) VALUES ($1,$2,false)', [ip, key]);
    await audit(pool, session, 'password_change_failed', {}, ip);
    return passwordForm(res, nonce, session, 'Código incorrecto o ya usado. Espera al siguiente e inténtalo de nuevo.', 400);
  }
  await setSetting(pool, 'admin_totp_last', step);
  await pool.query('UPDATE admin_users SET password_hash = $2 WHERE id = $1', [session.adminId, hashPassword(pw)]);
  await pool.query('UPDATE admin_sessions SET revoked_at = now() WHERE admin_id = $1 AND id <> $2 AND revoked_at IS NULL', [session.adminId, session.id]);
  await pool.query('UPDATE diet_sessions SET revoked_at = now() WHERE owner_id = $1 AND revoked_at IS NULL', [session.adminId]);
  await audit(pool, session, 'password_changed', {}, ip);
  return redirect(res, '/admin', 'm', 'Contraseña cambiada.');
}

async function handleLogin(pool, req, res, nonce) {
  if (req.method === 'GET') return loginForm(nonce, res);
  if (!sameOrigin(req)) return res.status(403).send('Origen no permitido');
  const ip = clientIp(req);
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 200);
  if (await tooManyAttempts(pool, ip, email)) return page(res, 'Bloqueado', `<div class="card" style="max-width:420px;margin:40px auto"><h1>Demasiados intentos</h1><p>Espera 15 minutos antes de volver a intentarlo.</p>${googleConfigured() ? '<p><a href="/admin/recuperar">He olvidado la contraseña</a></p>' : ''}</div>`, { nonce, nav: false, status: 429 });

  const { rows } = await pool.query('SELECT id, email, password_hash, totp_secret_enc FROM admin_users WHERE email = $1', [email]);
  const user = rows[0];
  // Se verifica siempre la contraseña (con hash de relleno si el usuario no existe) para no revelar si el email es válido.
  const pwOk = verifyPassword(String(req.body?.password || ''), user?.password_hash);
  let step = null;
  if (user && pwOk) {
    step = verifyTotp(decrypt(user.totp_secret_enc), req.body?.code);
    if (step !== null) {
      const last = Number(await getSetting(pool, 'admin_totp_last', 0));
      if (step <= last) step = null; // un código TOTP solo vale una vez
    }
  }
  const ok = Boolean(user && pwOk && step !== null);
  await pool.query('INSERT INTO login_attempts (ip, email, success) VALUES ($1,$2,$3)', [ip, email, ok]);
  if (!ok) {
    await audit(pool, null, 'login_failed', { email }, ip);
    return loginForm(nonce, res, 'Datos incorrectos.');
  }
  await setSetting(pool, 'admin_totp_last', step);
  await pool.query('UPDATE admin_users SET last_login_at = now() WHERE id = $1', [user.id]);
  await startSession(pool, req, res, user.id);
  await audit(pool, { adminId: user.id }, 'login', {}, ip);
  return redirect(res, '/admin');
}

async function handleSetup(pool, req, res, nonce) {
  const ip = clientIp(req);
  const noSetup = () => page(res, 'Alta', '<div class="card" style="max-width:420px;margin:40px auto"><h1>Enlace no válido</h1><p>El enlace de alta ha caducado o ya se usó.</p></div>', { nonce, nav: false, status: 404 });
  const { rows: existing } = await pool.query('SELECT 1 FROM admin_users LIMIT 1');
  if (existing.length) return noSetup();
  const setup = await getSetting(pool, 'admin_setup', null);
  const token = String(req.query.t || req.body?.t || '');
  if (!setup || new Date(setup.exp) < new Date() || !token || !safeEqual(sha256(token), setup.hash)) return noSetup();

  if (req.method === 'POST' && !sameOrigin(req)) return res.status(403).send('Origen no permitido');
  const hidden = `<input type="hidden" name="t" value="${esc(token)}">`;

  if (req.method === 'POST' && req.body?.step === 'confirm') {
    const st = readState(req.body.state);
    if (!st || st.email !== setup.email) return noSetup();
    const secret = decrypt(st.secret);
    const firstStep = verifyTotp(secret, req.body.code);
    if (firstStep === null) {
      return page(res, 'Alta', setupConfirmHtml(await qr(secret, st.email), secret, req.body.state, hidden, 'Código incorrecto, prueba de nuevo.'), { nonce, nav: false, status: 400 });
    }
    const { rows } = await pool.query('INSERT INTO admin_users (email, password_hash, totp_secret_enc) VALUES ($1,$2,$3) RETURNING id', [st.email, st.ph, st.secret]);
    await pool.query(`DELETE FROM settings WHERE key = 'admin_setup'`);
    await setSetting(pool, 'admin_totp_last', firstStep);
    await startSession(pool, req, res, rows[0].id);
    await audit(pool, { adminId: rows[0].id }, 'admin_created', { email: st.email }, ip);
    return redirect(res, '/admin', 'm', 'Cuenta creada. Ya estás dentro.');
  }
  if (req.method === 'POST' && req.body?.step === 'password') {
    const pw = String(req.body.password || '');
    if (pw.length < 12 || pw !== String(req.body.password2 || '')) {
      return page(res, 'Alta', setupPasswordHtml(hidden, 'La contraseña debe tener al menos 12 caracteres y coincidir en los dos campos.'), { nonce, nav: false, status: 400 });
    }
    const secret = newTotpSecret();
    const state = signState({ email: setup.email, ph: hashPassword(pw), secret: encrypt(secret) }, 15 * 60000);
    return page(res, 'Alta', setupConfirmHtml(await qr(secret, setup.email), secret, state, hidden), { nonce, nav: false });
  }
  return page(res, 'Alta', setupPasswordHtml(hidden), { nonce, nav: false });
}
const qr = async (secret, email) => QRCode.toString(otpauthUrl(secret, email), { type: 'svg', margin: 0 });
const setupPasswordHtml = (hidden, error) => `<div class="card" style="max-width:460px;margin:40px auto"><h1>Crear cuenta de administrador</h1>${error ? `<div class="flash err">${esc(error)}</div>` : ''}
  <form method="post" action="/admin/setup" autocomplete="off">${hidden}<input type="hidden" name="step" value="password">
  <label>Contraseña (mínimo 12 caracteres)</label><input name="password" type="password" minlength="12" required autocomplete="new-password">
  <label>Repite la contraseña</label><input name="password2" type="password" minlength="12" required autocomplete="new-password">
  <p><button>Continuar</button></p></form></div>`;
const setupConfirmHtml = (svg, secret, state, hidden, error) => `<div class="card" style="max-width:460px;margin:40px auto"><h1>Activa el segundo factor</h1>
  <p class="mut">Escanea el código con Google Authenticator, Microsoft Authenticator, 1Password o similar. Si no puedes escanearlo, introduce esta clave: <code>${esc(secret)}</code></p>
  <div class="qr">${svg}</div>${error ? `<div class="flash err">${esc(error)}</div>` : ''}
  <form method="post" action="/admin/setup" autocomplete="off">${hidden}<input type="hidden" name="step" value="confirm"><input type="hidden" name="state" value="${esc(state)}">
  <label>Código de 6 dígitos que muestra la app</label><input name="code" inputmode="numeric" pattern="[0-9 ]{6,7}" required autocomplete="one-time-code">
  <p><button>Crear cuenta</button></p></form></div>`;

// ---------- Páginas ----------
async function pageDashboard(pool, ctx) {
  const [v, s, n, r, d, q, live] = await Promise.all([
    pool.query(`SELECT count(*) total, coalesce(sum(views) FILTER (WHERE NOT hidden AND yt_public),0) views, max(published_at) last,
      count(*) FILTER (WHERE NOT hidden AND NOT is_short AND yt_public AND NOT delay_hold) visible,
      count(*) FILTER (WHERE hidden) hidden,
      count(*) FILTER (WHERE NOT hidden AND NOT yt_public) nonpublic,
      count(*) FILTER (WHERE NOT hidden AND yt_public AND delay_hold) held,
      count(*) FILTER (WHERE NOT hidden AND NOT is_short AND yt_public AND coalesce(extra->>'category','') = '') uncategorized FROM videos`),
    pool.query(`SELECT count(*) FILTER (WHERE status='active') active FROM push_subscriptions`),
    pool.query(`SELECT count(*) FILTER (WHERE status='scheduled') pending, max(sent_at) last FROM notifications`),
    pool.query(`SELECT * FROM sync_runs ORDER BY id DESC LIMIT 1`),
    pool.query(`SELECT count(*) c FROM visits WHERE ts > now() - interval '7 days'`),
    pool.query(`SELECT lower(x) term, count(*)::int sessions FROM analytics_sessions, jsonb_array_elements_text(searches) x
      WHERE ts > now() - interval '30 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 200`),
    pool.query(`SELECT title, description, slug, key_tip, extra->>'category' category FROM videos WHERE NOT hidden AND NOT is_short AND yt_public AND NOT delay_hold`)
  ]);
  const run = r.rows[0];
  const { uncategorized, held } = v.rows[0];
  const missing = searchesWithoutResults(q.rows, live.rows);
  const plural = (c, one, many) => `${num(c)} ${Number(c) === 1 ? one : many}`;
  const todo = [
    Number(uncategorized) && `<a href="/admin/videos">${plural(uncategorized, 'vídeo sin categoría', 'vídeos sin categoría')}</a>: ponles una para que se sumen a su curso.`,
    Number(held) && `<a href="/admin/videos">${plural(held, 'vídeo retenido', 'vídeos retenidos')}</a>: sale solo al cumplirse el retraso, o ya con «Publicar ya».`,
    missing.length && `Lo buscan en la web y no hay vídeo (30 días): ${missing.map((m) => `<b>${esc(m.term)}</b> (${num(m.sessions)})`).join(', ')}.`
  ].filter(Boolean);
  const checks = [
    ['Despliegue automático (Deploy Hook)', process.env.DEPLOY_HOOK_URL],
    ['Notificaciones push (claves VAPID)', process.env.VAPID_PRIVATE_KEY && process.env.VAPID_PUBLIC_KEY],
    ['Envío de emails (SMTP_USER y SMTP_PASS)', mailConfigured()],
    ['Clave de la API de YouTube (estadísticas en vivo)', process.env.YOUTUBE_API_KEY]
  ];
  return `<h1>Inicio</h1>${flashBox(ctx.query)}
  <div class="grid">
    <div class="card"><div class="mut">Vídeos en la web</div><div class="big">${num(v.rows[0].visible)}</div><div class="mut">de ${num(v.rows[0].total)} guardados: ${num(v.rows[0].nonpublic)} no públicos en YouTube, ${num(v.rows[0].held)} retenidos, ${num(v.rows[0].hidden)} ocultos</div></div>
    <div class="card"><div class="mut">Visualizaciones</div><div class="big">${num(v.rows[0].views)}</div></div>
    <div class="card"><div class="mut">Suscriptores push</div><div class="big">${num(s.rows[0].active)}</div></div>
    <div class="card"><div class="mut">Avisos pendientes</div><div class="big">${num(n.rows[0].pending)}</div><div class="mut">Último: ${fmtDate(n.rows[0].last)}</div></div>
    <div class="card"><div class="mut">Visitas 7 días</div><div class="big">${num(d.rows[0].c)}</div></div>
  </div>
  <div class="card"><h2>Qué hacer</h2>${todo.length ? todo.map((t) => `<p>${t}</p>`).join('') : '<p class="ok">Nada pendiente.</p>'}</div>
  <div class="card"><h2>Última sincronización</h2>${run ? `<p>${fmtDate(run.started_at)} · <span class="${run.status === 'ok' ? 'ok' : 'bad'}">${esc(run.status)}</span> · ${run.new_videos ?? 0} nuevos · ${run.updated_videos ?? 0} actualizados ${run.error ? `<br><span class="bad">${esc(run.error)}</span>` : ''}</p>` : '<p class="mut">Aún no se ha ejecutado.</p>'}
  <p class="mut">Último vídeo publicado: ${fmtDate(v.rows[0].last)}</p></div>
  <div class="card"><h2>Estado de la configuración</h2>${checks.map(([l, ok]) => `<p>${ok ? '<span class="ok">✔</span>' : '<span class="bad">✖</span>'} ${esc(l)}</p>`).join('')}</div>`;
}

async function pageVideos(pool, ctx) {
  const { rows } = await pool.query(`SELECT youtube_id, slug, title, published_at, views, hidden, is_featured, is_scheduled, extra->>'category' AS category, key_tip, delay_hold, yt_public FROM videos ORDER BY published_at DESC NULLS LAST LIMIT 300`);
  const cats = (await pool.query(`SELECT DISTINCT extra->>'category' c FROM videos WHERE extra->>'category' IS NOT NULL ORDER BY 1`)).rows.map(r => r.c);
  const csrf = esc(ctx.session.csrf);
  return `<h1>Vídeos</h1>${flashBox(ctx.query)}
  <div class="card"><h2>Añadir vídeo pegando el enlace</h2>
  <form method="post" action="/admin/videos/add"><input type="hidden" name="csrf" value="${csrf}">
    <label>Enlace de YouTube</label><input name="url" required placeholder="https://www.youtube.com/watch?v=..." autocomplete="off">
    <div class="row"><div><label>Categoría</label><select name="category"><option value="">(sin categoría)</option>${cats.map(c => `<option>${esc(c)}</option>`).join('')}</select></div>
    <div><label>Consejo clave (opcional)</label><input name="tip" maxlength="300"></div></div>
    <div class="chk"><input type="checkbox" name="notify" id="n" checked><label for="n" style="margin:0;color:inherit">Avisar a los suscriptores cuando la página esté publicada</label></div>
    <button>Añadir vídeo</button></form>
    <p class="mut">Se leen los datos del vídeo, se guarda en la base, se regenera la web y se programa el aviso.</p></div>
  <p class="mut">Los vídeos marcados «no público en YouTube» no salen en la web; vuelven solos si los haces públicos. Los «retenidos» salen al cumplirse el retraso de <a href="/admin/settings" style="color:var(--acc)">Ajustes</a> o al pulsar «Publicar ya». Sin categoría, la web los pone en «Bambu Studio».</p>
  <div class="card scroll"><table><tr><th>Vídeo</th><th>Fecha</th><th>Vistas</th><th></th></tr>
  ${rows.map(v => `<tr><td style="min-width:240px"><a href="/video/${esc(v.slug)}" style="color:var(--acc)">${esc(v.title)}</a><div class="mut">${esc(v.category || 'sin categoría')}${v.hidden ? ' · <span class="bad">oculto</span>' : ''}${v.yt_public ? '' : ' · <span class="bad">no público en YouTube</span>'}${v.is_featured ? ' · ⭐ destacado' : ''}${v.is_scheduled ? ' · programado' : ''}${v.delay_hold ? ' · <span class="bad">retenido</span>' : ''}</div>
    <details style="margin-top:6px"><summary class="mut" style="cursor:pointer">Editar categoría y consejo</summary>
    <form method="post" action="/admin/videos/edit" style="max-width:420px"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="id" value="${esc(v.youtube_id)}">
    <label>Categoría</label><select name="category"><option value="">(sin categoría)</option>${cats.map(c => `<option${c === v.category ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>
    <label>Consejo clave</label><textarea name="tip" rows="3" maxlength="1000">${esc(v.key_tip || '')}</textarea>
    <p><button>Guardar</button></p></form></details></td>
    <td>${fmtDate(v.published_at)}</td><td>${num(v.views)}</td><td style="white-space:nowrap">
    ${v.delay_hold && !v.hidden && v.yt_public && !v.is_scheduled ? `<form class="inline" method="post" action="/admin/videos/release"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="id" value="${esc(v.youtube_id)}"><button>Publicar ya</button></form>` : ''}
    <form class="inline" method="post" action="/admin/videos/toggle"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="id" value="${esc(v.youtube_id)}"><input type="hidden" name="field" value="hidden"><button class="sec">${v.hidden ? 'Mostrar' : 'Ocultar'}</button></form>
    <form class="inline" method="post" action="/admin/videos/toggle"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="id" value="${esc(v.youtube_id)}"><input type="hidden" name="field" value="is_featured"><button class="sec">${v.is_featured ? 'Quitar ⭐' : '⭐'}</button></form></td></tr>`).join('')}
  </table></div>`;
}

async function pageNotifications(pool, ctx) {
  await processDueNotifications(pool).catch(() => {});
  const [subs, list] = await Promise.all([
    pool.query(`SELECT count(*) FILTER (WHERE status='active') active, count(*) total FROM push_subscriptions`),
    pool.query(`SELECT * FROM notifications ORDER BY id DESC LIMIT 50`)
  ]);
  const csrf = esc(ctx.session.csrf);
  const enabled = asBool(await getSetting(pool, 'notifications_enabled', false));
  return `<h1>Notificaciones</h1>${flashBox(ctx.query)}
  ${enabled ? '' : '<div class="flash err">Las notificaciones están desactivadas en Ajustes: no se enviará nada.</div>'}
  <div class="card"><h2>Enviar una notificación</h2><p class="mut">${num(subs.rows[0].active)} suscriptores activos (${num(subs.rows[0].total)} registrados).</p>
  <form method="post" action="/admin/notifications/send"><input type="hidden" name="csrf" value="${csrf}">
    <label>Título</label><input name="title" required maxlength="80"><label>Mensaje</label><textarea name="body" rows="3" required maxlength="200"></textarea>
    <label>Enlace al pulsar (ruta de la web)</label><input name="url" value="/" maxlength="300">
    <label>Cuándo</label><select name="when"><option value="now">Ahora</option><option value="later">Programar…</option></select>
    <label>Fecha y hora (hora de Madrid, solo si programas)</label><input name="at" type="datetime-local">
    <p><button>Enviar</button></p></form></div>
  <div class="card"><h2>Recibir avisos en este dispositivo</h2><p class="mut">Registra este navegador como suscriptor de prueba del nuevo sistema.</p>
    <button id="sub" class="sec" type="button">Activar en este dispositivo</button> <span id="subst" class="mut"></span></div>
  <div class="card scroll"><h2>Historial</h2><table><tr><th>Aviso</th><th>Estado</th><th>Fecha</th><th>Enviados</th></tr>
  ${list.rows.map(n => `<tr><td><b>${esc(n.title)}</b><div class="mut">${esc(n.body)}</div><div class="mut">${esc(n.url)}</div></td><td>${esc(n.status)}${n.status === 'scheduled' ? `<form class="inline" method="post" action="/admin/notifications/cancel"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="id" value="${n.id}"> <button class="link">cancelar</button></form>` : ''}</td>
    <td>${fmtDate(n.sent_at || n.scheduled_for || n.created_at)}</td><td>${n.status === 'sent' ? `${num(n.sent_count)} (${num(n.failed_count)} fallos)` : '—'}</td></tr>`).join('') || '<tr><td colspan="4" class="mut">Todavía no hay avisos.</td></tr>'}
  </table></div>`;
}

const SUBSCRIBE_JS = (csrf, vapid) => `
const b=document.getElementById('sub'),st=document.getElementById('subst');
const key=${JSON.stringify(vapid)};
function u8(s){const p='='.repeat((4-s.length%4)%4),r=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(r,c=>c.charCodeAt(0));}
b&&b.addEventListener('click',async()=>{try{
 if(!key){st.textContent='Faltan las claves VAPID en el servidor.';return;}
 if(!('serviceWorker' in navigator)||!('PushManager' in window)){st.textContent='Este navegador no admite push.';return;}
 if(await Notification.requestPermission()!=='granted'){st.textContent='Permiso denegado.';return;}
 const reg=await navigator.serviceWorker.register('/sw.js',{scope:'/'});await navigator.serviceWorker.ready;
 let sub=await reg.pushManager.getSubscription();if(sub)await sub.unsubscribe();
 sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:u8(key)});
 const r=await fetch('/admin/push/subscribe',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF':${JSON.stringify(csrf)}},body:JSON.stringify(sub.toJSON())});
 st.textContent=r.ok?'Dispositivo activado ✔':'Error al registrar ('+r.status+')';
}catch(e){st.textContent='Error: '+e.message;}});`;

async function pageStats(pool) {
  const [tot, top, subs, runs, vis] = await Promise.all([
    pool.query(`SELECT coalesce(sum(views),0) v, coalesce(sum(likes),0) l, coalesce(sum(comments),0) c FROM videos WHERE NOT hidden AND yt_public`),
    pool.query(`SELECT title, slug, views, likes, comments FROM videos WHERE NOT hidden AND yt_public ORDER BY views DESC LIMIT 10`),
    pool.query(`SELECT status, count(*) c FROM push_subscriptions GROUP BY 1`),
    pool.query(`SELECT * FROM sync_runs ORDER BY id DESC LIMIT 15`),
    pool.query(`SELECT date_trunc('day', ts) d, count(*) c, count(DISTINCT visitor_id) u FROM visits WHERE ts > now() - interval '14 days' GROUP BY 1 ORDER BY 1 DESC`)
  ]);
  return `<h1>Estadísticas</h1><div class="grid">
  <div class="card"><div class="mut">Visualizaciones</div><div class="big">${num(tot.rows[0].v)}</div></div>
  <div class="card"><div class="mut">Me gusta</div><div class="big">${num(tot.rows[0].l)}</div></div>
  <div class="card"><div class="mut">Comentarios</div><div class="big">${num(tot.rows[0].c)}</div></div>
  <div class="card"><div class="mut">Suscripciones push</div>${subs.rows.map(s => `<div>${esc(s.status)}: <b>${num(s.c)}</b></div>`).join('') || '<div class="mut">ninguna</div>'}</div></div>
  <div class="card scroll"><h2>Vídeos más vistos</h2><table><tr><th>Vídeo</th><th>Vistas</th><th>Me gusta</th><th>Comentarios</th></tr>
  ${top.rows.map(v => `<tr><td><a style="color:var(--acc)" href="/video/${esc(v.slug)}">${esc(v.title)}</a></td><td>${num(v.views)}</td><td>${num(v.likes)}</td><td>${num(v.comments)}</td></tr>`).join('')}</table></div>
  <div class="card scroll"><h2>Visitas (14 días)</h2><table><tr><th>Día</th><th>Visitas</th><th>Visitantes</th></tr>${vis.rows.map(r => `<tr><td>${new Date(r.d).toLocaleDateString('es-ES')}</td><td>${num(r.c)}</td><td>${num(r.u)}</td></tr>`).join('') || '<tr><td colspan="3" class="mut">Aún no se registran visitas en la base nueva (siguen en la hoja).</td></tr>'}</table></div>
  <div class="card scroll"><h2>Sincronizaciones</h2><table><tr><th>Inicio</th><th>Origen</th><th>Estado</th><th>Nuevos</th><th>Error</th></tr>
  ${runs.rows.map(r => `<tr><td>${fmtDate(r.started_at)}</td><td>${esc(r.source)}</td><td class="${r.status === 'ok' ? 'ok' : 'bad'}">${esc(r.status)}</td><td>${r.new_videos ?? '—'}</td><td>${esc(r.error || '')}</td></tr>`).join('')}</table></div>`;
}

async function pageSettings(pool, ctx) {
  const notif = asBool(await getSetting(pool, 'notifications_enabled', false));
  const auto = asBool(await getSetting(pool, 'auto_notify_new_video', false));
  const interval = Number(await getSetting(pool, 'sync_interval_minutes', 360)) || 360;
  const delayDays = await getDelayDays(pool);
  const held = Number((await pool.query(`SELECT count(*) c FROM videos WHERE delay_hold AND NOT hidden AND yt_public`)).rows[0].c);
  const csrf = esc(ctx.session.csrf);
  return `<h1>Ajustes</h1>${flashBox(ctx.query)}
  <div class="card"><h2>Notificaciones</h2><form method="post" action="/admin/settings"><input type="hidden" name="csrf" value="${csrf}">
    <div class="chk"><input type="checkbox" name="notifications_enabled" id="a" ${notif ? 'checked' : ''}><label for="a" style="margin:0;color:inherit">Notificaciones activadas</label></div>
    <div class="chk"><input type="checkbox" name="auto_notify_new_video" id="b" ${auto ? 'checked' : ''}><label for="b" style="margin:0;color:inherit">Avisar automáticamente de cada vídeo nuevo que detecte la sincronización</label></div>
    <button>Guardar</button></form></div>
  <div class="card"><h2>Sincronización</h2><p class="mut">Busca vídeos nuevos del canal y actualiza estadísticas de forma automática con la frecuencia que elijas.</p>
    <form method="post" action="/admin/settings/sync-interval"><input type="hidden" name="csrf" value="${csrf}"><label>Frecuencia de la búsqueda automática</label>
      <select name="minutes">${SYNC_INTERVALS.map(([m, l]) => `<option value="${m}"${m === interval ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <p style="margin-top:14px"><button>Guardar frecuencia</button></p></form>
    <hr style="border:0;border-top:1px solid var(--line);margin:18px 0">
    <form method="post" action="/admin/sync"><input type="hidden" name="csrf" value="${csrf}"><button class="sec">Sincronizar ahora</button></form>
    <form method="post" action="/admin/deploy" style="margin-top:10px"><input type="hidden" name="csrf" value="${csrf}"><button class="sec">Regenerar la web ahora</button></form></div>
  <div class="card"><h2>Retraso de vídeos nuevos</h2><p class="mut">Un vídeo nuevo de YouTube aparece en la web pasados estos días desde su fecha de publicación (si publicas hoy, entra dentro de ese número de días). Solo afecta a los vídeos nuevos detectados por la sincronización; los que ya están en la web no cambian. Al guardar, se aplica al momento a los vídeos retenidos.</p>
    <form method="post" action="/admin/settings/delay"><input type="hidden" name="csrf" value="${csrf}"><label>Días de retraso (0 = aparece de inmediato)</label>
      <input name="days" type="number" min="0" max="${MAX_DELAY_DAYS}" step="1" value="${delayDays}" required>
      <p class="mut">Ahora mismo hay ${held} vídeo${held === 1 ? '' : 's'} retenido${held === 1 ? '' : 's'} (en la lista de Vídeos llevan la etiqueta «retenido»).</p>
      <p style="margin-top:14px"><button>Guardar retraso</button></p></form></div>
  <div class="card"><h2>Seguridad</h2><p class="mut">Sesión de ${esc(ctx.session.email)}. Las sesiones caducan a las ${SESSION_HOURS} horas.</p>
    <p><a href="/admin/password">Cambiar la contraseña</a></p>
    <form method="post" action="/admin/logout-all"><input type="hidden" name="csrf" value="${csrf}"><button class="danger">Cerrar todas las sesiones</button></form></div>`;
}


async function pageModels(pool, ctx) {
  const { rows } = await pool.query('SELECT * FROM models ORDER BY sort_order, id');
  const csrf = esc(ctx.session.csrf);
  const editId = parseInt(ctx.query.edit, 10) || 0;
  const m = rows.find(r => r.id == editId) || { id: '', sort_order: (rows.length ? Math.max(...rows.map(r => r.sort_order)) + 1 : 1), name: '', link: 'https://makerworld.com/es/models/', description: '', tag: '✨ NUEVO', button_text: 'IR A DISEÑO', price: '0', show_price: false, carousel_interval: 3500, images: [] };
  return `<h1>Modelos de MakerWorld</h1>${flashBox(ctx.query)}
  <div class="card"><h2>${m.id ? 'Editar modelo' : 'Añadir modelo'}</h2>
  <form method="post" action="/admin/models/save"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="id" value="${esc(m.id)}">
    <div class="row"><div><label>Nombre</label><input name="name" required maxlength="150" value="${esc(m.name)}"></div><div><label>Orden</label><input name="sort_order" type="number" value="${esc(m.sort_order)}"></div></div>
    <label>Enlace al modelo</label><input name="link" required maxlength="400" value="${esc(m.link)}">
    <label>Descripción</label><textarea name="description" rows="3" maxlength="600">${esc(m.description)}</textarea>
    <div class="row"><div><label>Etiqueta</label><input name="tag" maxlength="40" value="${esc(m.tag)}"></div><div><label>Texto del botón</label><input name="button_text" maxlength="40" value="${esc(m.button_text)}"></div>
    <div><label>Precio</label><input name="price" maxlength="20" value="${esc(m.price)}"></div><div><label>Segundos por imagen</label><input name="interval" type="number" step="0.5" min="2.5" value="${esc(m.carousel_interval / 1000)}"></div></div>
    <div class="chk"><input type="checkbox" name="show_price" id="sp" ${m.show_price ? 'checked' : ''}><label for="sp" style="margin:0;color:inherit">Mostrar precio</label></div>
    <label>Imágenes (una URL por línea, máximo 10)</label><textarea name="images" rows="5">${esc((m.images || []).join('\n'))}</textarea>
    <p><button>Guardar</button> ${m.id ? '<a href="/admin/models" style="color:var(--mut)">cancelar</a>' : ''}</p></form></div>
  <div class="card scroll"><table><tr><th>#</th><th>Modelo</th><th></th></tr>
  ${rows.map(r => `<tr><td>${r.sort_order}</td><td><b>${esc(r.name)}</b>${r.active ? '' : ' <span class="bad">(oculto)</span>'}<div class="mut">${(r.images || []).length} imágenes · ${esc(r.link)}</div></td><td style="white-space:nowrap">
    <a href="/admin/models?edit=${r.id}" style="color:var(--acc)">Editar</a>
    <form class="inline" method="post" action="/admin/models/toggle"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="id" value="${r.id}"><button class="sec">${r.active ? 'Ocultar' : 'Mostrar'}</button></form>
    <form class="inline" method="post" action="/admin/models/delete"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="id" value="${r.id}"><button class="danger">Borrar</button></form></td></tr>`).join('') || '<tr><td colspan="3" class="mut">Sin modelos.</td></tr>'}
  </table></div>`;
}

async function pageCollaborations(pool, ctx) {
  const show = ['new', 'read', 'archived'].includes(ctx.query.s) ? ctx.query.s : 'new';
  const [counts, list] = await Promise.all([
    pool.query(`SELECT status, count(*)::int n FROM collaborations GROUP BY status`),
    pool.query(`SELECT * FROM collaborations WHERE status = $1 ORDER BY created_at DESC, id DESC LIMIT 200`, [show])
  ]);
  const n = Object.fromEntries(counts.rows.map(r => [r.status, r.n]));
  const csrf = esc(ctx.session.csrf);
  const tab = (s, l) => `<a href="/admin/collaborations?s=${s}" style="color:${s === show ? 'var(--acc)' : 'var(--mut)'};margin-right:16px">${l} (${num(n[s])})</a>`;
  const btn = (id, status, label) => `<form class="inline" method="post" action="/admin/collaborations/status"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="id" value="${id}"><input type="hidden" name="status" value="${status}"><input type="hidden" name="s" value="${show}"><button class="sec">${label}</button></form>`;
  return `<h1>Colaboraciones</h1>${flashBox(ctx.query)}<p>${tab('new', 'Nuevos')}${tab('read', 'Leídos')}${tab('archived', 'Archivados')}</p>
  ${list.rows.map(r => `<div class="card"><div class="mut">${fmtDate(r.created_at)} · ${esc(r.kind || 'Sin tipo')}</div>
    <h2>${esc(r.name)} · <a style="color:var(--acc)" href="mailto:${esc(r.email)}">${esc(r.email)}</a></h2>
    <div style="white-space:pre-wrap;margin-bottom:12px">${esc(r.message)}</div>
    ${r.status !== 'read' ? btn(r.id, 'read', 'Marcar leído') : ''} ${r.status !== 'new' ? btn(r.id, 'new', 'Marcar nuevo') : ''} ${r.status !== 'archived' ? btn(r.id, 'archived', 'Archivar') : ''}</div>`).join('') || '<div class="card mut">No hay mensajes.</div>'}`;
}

async function pageAudit(pool) {
  const { rows } = await pool.query(`SELECT * FROM audit_log ORDER BY id DESC LIMIT 100`);
  return `<h1>Auditoría</h1><div class="card scroll"><table><tr><th>Fecha</th><th>Acción</th><th>Detalle</th><th>IP</th></tr>
  ${rows.map(r => `<tr><td>${fmtDate(r.ts)}</td><td>${esc(r.action)}</td><td class="mut">${esc(JSON.stringify(r.detail))}</td><td class="mut">${esc(r.ip)}</td></tr>`).join('')}</table></div>`;
}

// ---------- Acciones (POST) ----------
async function addVideo(pool, ctx) {
  const id = extractYoutubeId(ctx.body.url);
  if (!id) return ['e', 'No reconozco ese enlace de YouTube.'];
  if ((await pool.query('SELECT 1 FROM videos WHERE youtube_id = $1', [id])).rowCount) return ['e', 'Ese vídeo ya está en la web.'];
  let meta;
  try { meta = await fetchVideoById(id); } catch (err) { return ['e', `No pude leer el vídeo en YouTube: ${err.message}`]; }
  if (!meta) return ['e', 'YouTube no devuelve datos de ese vídeo (¿es privado, oculto o no existe?). La web solo muestra vídeos públicos.'];
  if (meta.isShort) return ['e', 'Ese vídeo es un Short (un vídeo vertical de hasta 3 minutos); la web solo muestra vídeos largos.'];
  const slug = await insertVideo(pool, meta, { source: 'admin', category: String(ctx.body.category || '').slice(0, 80) || null, keyTip: String(ctx.body.tip || '').slice(0, 300) || null });
  if (!slug) return ['e', 'Ese vídeo ya estaba guardado.'];
  const deployed = await triggerDeploy();
  let extra = '';
  if (ctx.body.notify === 'on' && asBool(await getSetting(pool, 'notifications_enabled', false))) {
    await pool.query(`INSERT INTO notifications (kind, title, body, url, status, scheduled_for, youtube_id, created_by) VALUES ('new_video',$1,$2,$3,'scheduled', now() + interval '5 minutes',$4,$5)`,
      ['Nuevo vídeo en Capa Cero 3D', meta.title, `/video/${slug}`, id, ctx.session.adminId]);
    extra = ' Aviso programado para dentro de 5 minutos.';
  } else if (ctx.body.notify === 'on') extra = ' El aviso no se programó porque las notificaciones están desactivadas en Ajustes.';
  await audit(pool, ctx.session, 'video_added', { id, slug, deployed }, ctx.ip);
  return ['m', deployed
    ? `Añadido «${meta.title}». La web se está regenerando (1-2 minutos).${extra}`
    : `Añadido «${meta.title}». Falta configurar el Deploy Hook: la página saldrá en el próximo despliegue automático.${extra}`];
}

const ACCESS = makeAccessAdmin({ esc, fmtDate, num, flashBox, audit });
const NEWSLETTER = makeNewsletterAdmin({ esc, fmtDate, num, flashBox, audit });
const MESSAGES = makeMessagesAdmin({ esc, num, flashBox, audit });
const SUBSCRIBERS = makeSubscribersAdmin({ esc, fmtDate, num, flashBox, audit });

const POST_ACTIONS = {
  ...ACCESS.actions,
  ...NEWSLETTER.actions,
  ...SUBSCRIBERS.actions,
  ...MESSAGES.actions,
  async 'collaborations/status'(pool, ctx) {
    const back = `/admin/collaborations?s=${['new', 'read', 'archived'].includes(ctx.body.s) ? ctx.body.s : 'new'}`;
    const id = parseInt(ctx.body.id, 10);
    if (!Number.isInteger(id) || !['new', 'read', 'archived'].includes(ctx.body.status)) return [back, 'e', 'Petición no válida.'];
    await pool.query('UPDATE collaborations SET status = $2 WHERE id = $1', [id, ctx.body.status]);
    return [back, 'm', 'Guardado.'];
  },
  async 'videos/add'(pool, ctx) { return ['/admin/videos', ...(await addVideo(pool, ctx))]; },
  async 'videos/toggle'(pool, ctx) {
    const field = { hidden: 'hidden', is_featured: 'is_featured' }[ctx.body.field];
    if (!field || !/^[A-Za-z0-9_-]{11}$/.test(String(ctx.body.id))) return ['/admin/videos', 'e', 'Petición no válida.'];
    await pool.query(`UPDATE videos SET ${field} = NOT ${field}, updated_at = now() WHERE youtube_id = $1`, [ctx.body.id]);
    await audit(pool, ctx.session, 'video_toggle', { id: ctx.body.id, field }, ctx.ip);
    const deployed = await triggerDeploy();
    return ['/admin/videos', 'm', deployed ? 'Guardado. La web se está regenerando.' : 'Guardado. Se verá en el próximo despliegue.'];
  },
  async 'videos/release'(pool, ctx) {
    const id = String(ctx.body.id);
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return ['/admin/videos', 'e', 'Petición no válida.'];
    const rel = await releaseVideo(pool, id);
    if (!rel) return ['/admin/videos', 'e', 'Ese vídeo no está retenido o no es público.'];
    await audit(pool, ctx.session, 'video_released', { id, slug: rel.slug, deployed: rel.deployTriggered, notificationsQueued: rel.notificationsQueued }, ctx.ip);
    return ['/admin/videos', 'm', `Publicado «${rel.title}». ${rel.deployTriggered ? 'La web se está regenerando (1-2 minutos).' : 'Se verá en el próximo despliegue.'}${rel.notificationsQueued ? ' Aviso a los suscriptores programado para dentro de 5 minutos.' : ''}`];
  },
  async 'videos/edit'(pool, ctx) {
    const id = String(ctx.body.id), category = String(ctx.body.category || '').trim(), tip = String(ctx.body.tip || '').trim().slice(0, 1000);
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return ['/admin/videos', 'e', 'Petición no válida.'];
    if (category && !(await pool.query(`SELECT 1 FROM videos WHERE extra->>'category' = $1 LIMIT 1`, [category])).rowCount) return ['/admin/videos', 'e', 'Esa categoría no existe.'];
    const { rows } = await pool.query(`SELECT title, extra->>'category' AS category, key_tip FROM videos WHERE youtube_id = $1`, [id]);
    if (!rows[0]) return ['/admin/videos', 'e', 'Ese vídeo no existe.'];
    const before = { category: rows[0].category || '', tip: rows[0].key_tip || '' };
    if (before.category === category && before.tip === tip) return ['/admin/videos', 'm', 'No había cambios.'];
    await pool.query(
      `UPDATE videos SET key_tip = $2, updated_at = now(),
         extra = CASE WHEN $3 = '' THEN coalesce(extra, '{}'::jsonb) - 'category' - 'categoryAuto' ELSE (coalesce(extra, '{}'::jsonb) - 'categoryAuto') || jsonb_build_object('category', $3::text) END
       WHERE youtube_id = $1`, [id, tip || null, category]);
    await audit(pool, ctx.session, 'video_edited', { id, before, after: { category, tip } }, ctx.ip);
    const deployed = await triggerDeploy();
    return ['/admin/videos', 'm', `Guardado «${rows[0].title}». ${deployed ? 'La web se está regenerando (1-2 minutos).' : 'Se verá en el próximo despliegue.'}`];
  },
  async 'notifications/send'(pool, ctx) {
    const title = String(ctx.body.title || '').trim().slice(0, 80), body = String(ctx.body.body || '').trim().slice(0, 200);
    let url = String(ctx.body.url || '/').trim();
    if (!/^\/[^\s]*$/.test(url) && !/^https:\/\/(www\.)?capacero3d\.com(\/\S*)?$/.test(url)) return ['/admin/notifications', 'e', 'El enlace debe ser una ruta de la web (por ejemplo /video/...).'];
    if (!title || !body) return ['/admin/notifications', 'e', 'Falta el título o el mensaje.'];
    let at = new Date();
    if (ctx.body.when === 'later') {
      // El campo datetime-local viene sin zona: se interpreta como hora de Madrid.
      const m = String(ctx.body.at || '').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/);
      if (!m) return ['/admin/notifications', 'e', 'Indica la fecha y hora.'];
      const guess = new Date(`${m[1]}T${m[2]}:00Z`);
      const madrid = new Date(guess.toLocaleString('en-US', { timeZone: 'Europe/Madrid' }));
      at = new Date(guess.getTime() - (madrid.getTime() - new Date(guess.toLocaleString('en-US', { timeZone: 'UTC' })).getTime()));
      if (at.getTime() < Date.now()) return ['/admin/notifications', 'e', 'La fecha ya ha pasado.'];
    }
    const { rows } = await pool.query(`INSERT INTO notifications (kind, title, body, url, status, scheduled_for, created_by) VALUES ('manual',$1,$2,$3,'scheduled',$4,$5) RETURNING id`, [title, body, url, at, ctx.session.adminId]);
    await audit(pool, ctx.session, 'notification_created', { id: rows[0].id, title, at }, ctx.ip);
    if (ctx.body.when !== 'later') {
      if (!asBool(await getSetting(pool, 'notifications_enabled', false))) return ['/admin/notifications', 'e', 'Las notificaciones están desactivadas en Ajustes. El aviso queda programado.'];
      const r = await sendNotification(pool, rows[0].id).catch(err => ({ error: err.message }));
      return ['/admin/notifications', r.error ? 'e' : 'm', r.error ? `No se pudo enviar: ${r.error}` : `Enviado a ${r.sent} dispositivos (${r.failed} fallos).`];
    }
    return ['/admin/notifications', 'm', 'Aviso programado.'];
  },
  async 'notifications/cancel'(pool, ctx) {
    await pool.query(`UPDATE notifications SET status = 'cancelled' WHERE id = $1 AND status = 'scheduled'`, [parseInt(ctx.body.id, 10) || 0]);
    await audit(pool, ctx.session, 'notification_cancelled', { id: ctx.body.id }, ctx.ip);
    return ['/admin/notifications', 'm', 'Aviso cancelado.'];
  },
  async 'models/save'(pool, ctx) {
    const b = ctx.body;
    const name = String(b.name || '').trim().slice(0, 150);
    const link = String(b.link || '').trim().slice(0, 400);
    if (!name || !/^https:\/\/(www\.)?makerworld\.com\/\S*$/.test(link)) return ['/admin/models', 'e', 'Falta el nombre o el enlace no es de makerworld.com.'];
    const images = String(b.images || '').split(/\r?\n/).map(x => x.trim()).filter(x => /^https:\/\/\S+$/.test(x)).slice(0, 10);
    const interval = Math.max(2500, Math.round((parseFloat(b.interval) || 3.5) * 1000));
    const vals = [parseInt(b.sort_order, 10) || 0, name, link, String(b.description || '').slice(0, 600), String(b.tag || '').slice(0, 40), String(b.button_text || '').slice(0, 40) || 'IR A DISEÑO', String(b.price || '0').slice(0, 20), b.show_price === 'on', interval, JSON.stringify(images)];
    const id = parseInt(b.id, 10) || 0;
    if (id) await pool.query(`UPDATE models SET sort_order=$1, name=$2, link=$3, description=$4, tag=$5, button_text=$6, price=$7, show_price=$8, carousel_interval=$9, images=$10, updated_at=now() WHERE id=$11`, [...vals, id]);
    else await pool.query(`INSERT INTO models (sort_order, name, link, description, tag, button_text, price, show_price, carousel_interval, images) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, vals);
    await audit(pool, ctx.session, id ? 'model_updated' : 'model_created', { id, name }, ctx.ip);
    return ['/admin/models', 'm', 'Modelo guardado. En la web se verá en un minuto.'];
  },
  async 'models/toggle'(pool, ctx) {
    await pool.query('UPDATE models SET active = NOT active, updated_at = now() WHERE id = $1', [parseInt(ctx.body.id, 10) || 0]);
    await audit(pool, ctx.session, 'model_toggle', { id: ctx.body.id }, ctx.ip);
    return ['/admin/models', 'm', 'Guardado.'];
  },
  async 'models/delete'(pool, ctx) {
    await pool.query('DELETE FROM models WHERE id = $1', [parseInt(ctx.body.id, 10) || 0]);
    await audit(pool, ctx.session, 'model_deleted', { id: ctx.body.id }, ctx.ip);
    return ['/admin/models', 'm', 'Modelo borrado.'];
  },
  async 'subscribers/add'(pool, ctx) {
    const email = String(ctx.body.email || '').trim().toLowerCase().slice(0, 200);
    if (!/^[a-z0-9][a-z0-9._%+'-]*@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) return ['/admin/subscribers', 'e', 'Email no válido.'];
    const consent = ctx.body.consent === 'on';
    const r = await pool.query(
      `INSERT INTO subscribers (email, first_name, source, consent_marketing, consent_at, consent_note, tracking_ok, tracking_note) VALUES ($1,$2,$3,$4,$5,$6,true,$7) ON CONFLICT (lower(email)) DO NOTHING`,
      [email, String(ctx.body.first_name || '').slice(0, 80) || null, String(ctx.body.source || 'manual').slice(0, 60), consent, consent ? new Date() : null, consent ? 'Marcado manualmente en el panel' : null, ADMIN_TRACKING]);
    await audit(pool, ctx.session, 'subscriber_added', { added: r.rowCount }, ctx.ip);
    return ['/admin/subscribers', r.rowCount ? 'm' : 'e', r.rowCount ? 'Suscriptor añadido.' : 'Ese email ya existe.'];
  },
  async settings(pool, ctx) {
    await setSetting(pool, 'notifications_enabled', ctx.body.notifications_enabled === 'on');
    await setSetting(pool, 'auto_notify_new_video', ctx.body.auto_notify_new_video === 'on');
    await audit(pool, ctx.session, 'settings_saved', { notifications: ctx.body.notifications_enabled === 'on', auto: ctx.body.auto_notify_new_video === 'on' }, ctx.ip);
    return ['/admin/settings', 'm', 'Ajustes guardados.'];
  },
  async 'settings/sync-interval'(pool, ctx) {
    const minutes = parseInt(ctx.body.minutes, 10);
    if (!SYNC_INTERVALS.some(([m]) => m === minutes)) return ['/admin/settings', 'e', 'Frecuencia no válida.'];
    await setSetting(pool, 'sync_interval_minutes', minutes);
    await audit(pool, ctx.session, 'sync_interval_saved', { minutes }, ctx.ip);
    return ['/admin/settings', 'm', 'Frecuencia guardada.'];
  },
  async 'settings/delay'(pool, ctx) {
    const raw = String(ctx.body.days ?? '').trim();
    const days = /^\d{1,3}$/.test(raw) ? parseInt(raw, 10) : -1;
    if (days < 0 || days > MAX_DELAY_DAYS) return ['/admin/settings', 'e', `Indica un número de días entre 0 y ${MAX_DELAY_DAYS}.`];
    const before = await getDelayDays(pool);
    await setSetting(pool, 'new_video_delay_days', days);
    // Aplicación inmediata: libera los retenidos que ya cumplen el nuevo plazo y regenera la web.
    const rel = await releaseDueVideos(pool);
    let deployed = rel.deployTriggered;
    if (!rel.released && days !== before) deployed = await triggerDeploy();
    await audit(pool, ctx.session, 'new_video_delay_saved', { before, days, released: rel.released, deployed }, ctx.ip);
    return ['/admin/settings', 'm', `Retraso guardado: ${days} día${days === 1 ? '' : 's'}.${rel.released ? ` Se liberan ${rel.released} vídeo(s).` : ''}${deployed ? ' La web se está regenerando (1-2 minutos).' : ''}`];
  },
  async sync(pool, ctx) {
    const r = await runSync(pool, 'admin').catch(err => ({ error: err.message }));
    await audit(pool, ctx.session, 'sync_now', r, ctx.ip);
    return ['/admin/settings', r.error ? 'e' : 'm', r.error ? `Error: ${r.error}` : `Sincronizado: ${r.new} vídeos nuevos, ${r.updated} actualizados.${r.unpublished.length ? ` ${r.unpublished.length} ya no son públicos en YouTube y salen de la web.` : ''}${r.republished.length ? ` ${r.republished.length} vuelven a ser públicos.` : ''}${r.refreshError ? ' No se pudieron actualizar los datos de los ya guardados; se reintentará.' : ''}`];
  },
  async deploy(pool, ctx) {
    const ok = await triggerDeploy();
    await audit(pool, ctx.session, 'deploy_now', { ok }, ctx.ip);
    return ['/admin/settings', ok ? 'm' : 'e', ok ? 'Despliegue lanzado.' : 'No hay Deploy Hook configurado (DEPLOY_HOOK_URL).'];
  },
  async 'logout-all'(pool, ctx) {
    await pool.query(`UPDATE admin_sessions SET revoked_at = now() WHERE admin_id = $1 AND revoked_at IS NULL`, [ctx.session.adminId]);
    await audit(pool, ctx.session, 'logout_all', {}, ctx.ip);
    return ['/admin/login'];
  }
};

// ---------- Acceso por membresía: enganches para Llamadas rápidas y Dieta ----------
const startDietSession = async (pool, req, res, ownerId) => (await import('./_lib/dieta/handler.js')).startOwnerSession(pool, req, res, ownerId);

/** Llamadas rápidas exige sesión con acceso a «llamadas» para la página, la descarga y el emparejamiento del iPhone. */
function qpushAccess(pool) {
  return {
    async check(req) {
      const r = await checkTool(pool, req, 'llamadas');
      return { ok: r.ok, status: r.status, userId: r.ctx?.user?.id ?? null };
    },
    async bindLink(linkId, userId) { if (userId) await pool.query('UPDATE call_links SET user_id = $2 WHERE id = $1', [linkId, userId]); },
    async loggedIn(req) { return Boolean(await loadAccessContext(pool, req)); }
  };
}

// ---------- Enrutador ----------
export default async function handler(req, res) {
  // Llamadas rápidas (/qpush): PWA oculta + API propia, aditiva. Se enruta aquí para no añadir otra función.
  const qroute = String(req.query.p || '').replace(/^\/+|\/+$/g, '');
  if (qroute === 'qpush' || qroute.startsWith('qpush/')) {
    const [{ qpushHandler }, { pgStore }] = await Promise.all([import('./_lib/qpush/handler.js'), import('./_lib/qpush/store.js')]);
    return qpushHandler(req, res, qroute.slice(5), { store: pgStore(), access: qpushAccess(getPool()) });
  }
  // Inicio de sesión con Google y acceso por membresía (/api/auth/*): rutas propias, sin la CSP del panel.
  if (qroute === 'auth' || qroute.startsWith('auth/')) {
    const pool = getPool();
    return accessHandler(req, res, qroute, { pool, getAdminSession: () => getSession(pool, req), startAdminSession: startSession, startDietSession, audit });
  }
  // Newsletter: alta, confirmación y baja (públicas, sin sesión).
  if (qroute.startsWith('newsletter/')) {
    const { newsletterHandler } = await import('./_lib/newsletter/handler.js');
    return newsletterHandler(req, res, qroute, { pool: getPool() });
  }
  // Enlace corto para hacerse miembro: cuenta la pulsación y redirige a YouTube.
  if (qroute === 'unirme' || qroute.startsWith('unirme/')) return joinRedirect(req, res, qroute.slice(7), getPool);
  const nonce = crypto.randomBytes(16).toString('base64');
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  res.setHeader('Content-Security-Policy', `default-src 'none'; style-src 'nonce-${nonce}'; style-src-attr 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src 'self' data:; connect-src 'self'; frame-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`);

  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).end();
  const route = String(req.query.p || '').replace(/^\/+|\/+$/g, '');
  // Las antiguas páginas /producto/* (afiliados) ya no existen: se responde 410 para que Google las retire en vez de redirigirlas a la portada.
  if (route === 'gone') {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(410).setHeader('Content-Type', 'text/html; charset=utf-8').send('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Página eliminada</title><body style="font-family:system-ui;text-align:center;padding:60px"><h1>Esta página ya no existe</h1><p><a href="https://www.capacero3d.com/">Ir a Capa Cero 3D</a></p></body></html>');
  }
  // Módulo privado /dieta: API JSON propia (se sirve aquí para no añadir otra función).
  if (route === 'dieta' || route.startsWith('dieta/')) {
    const { dietaHandler } = await import('./_lib/dieta/handler.js');
    return dietaHandler(req, res, route);
  }
  const pool = getPool();
  try {
    if (route === 'login') return await handleLogin(pool, req, res, nonce);
    if (route === 'setup') return await handleSetup(pool, req, res, nonce);

    if (route === 'recuperar' && req.method === 'GET') return pageRecover(res, nonce);

    const session = await getSession(pool, req);
    if (!session) return route === '' && req.method === 'GET' ? loginForm(nonce, res) : redirect(res, '/admin/login');
    const ctx = { session, query: req.query, body: req.body || {}, ip: clientIp(req) };

    if (req.method === 'POST') {
      if (!sameOrigin(req)) return res.status(403).send('Origen no permitido');
      const token = req.headers['x-csrf'] || ctx.body.csrf;
      if (!token || !safeEqual(token, session.csrf)) return res.status(403).send('Token de seguridad no válido. Recarga la página.');
      if (route === 'logout') {
        await pool.query('UPDATE admin_sessions SET revoked_at = now() WHERE id = $1', [session.id]);
        res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`);
        return redirect(res, '/admin/login');
      }
      if (route === 'push/subscribe') {
        const s = req.body || {};
        if (!/^https:\/\/[^\s]+$/.test(String(s.endpoint)) || !s.keys?.p256dh || !s.keys?.auth) return res.status(400).json({ ok: false });
        await pool.query(
          `INSERT INTO push_subscriptions (endpoint, p256dh, auth, status, device, user_agent) VALUES ($1,$2,$3,'active','admin',$4)
           ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, status = 'active', last_seen_at = now()`,
          [s.endpoint, s.keys.p256dh, s.keys.auth, String(req.headers['user-agent'] || '').slice(0, 300)]);
        await audit(pool, session, 'push_device_added', {}, ctx.ip);
        return res.status(200).json({ ok: true });
      }
      if (route === 'password') return await handlePassword(pool, req, res, nonce, ctx);
      const action = POST_ACTIONS[route];
      if (!action) return res.status(404).send('No encontrado');
      const [to, kind, msg] = await action(pool, ctx);
      return redirect(res, to, kind, msg);
    }

    if (route === 'subscribers/export' && req.method === 'GET') {
      const { rows } = await pool.query(`SELECT email, first_name, last_name, country, source, consent_at FROM subscribers s WHERE ${CAN_RECEIVE} ORDER BY id`);
      // Los campos que empiezan por = + - @ se neutralizan para que Excel no los ejecute como fórmulas.
      const cell = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
      const csv = ['email,first_name,last_name,country,source,consent_at', ...rows.map(r => [r.email, r.first_name, r.last_name, r.country, r.source, r.consent_at ? new Date(r.consent_at).toISOString() : ''].map(cell).join(','))].join('\n');
      await audit(pool, session, 'subscribers_exported', { rows: rows.length }, ctx.ip);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="suscriptores.csv"');
      return res.status(200).send(csv);
    }

    if (route === 'password') return await handlePassword(pool, req, res, nonce, ctx);
    if (route === 'emails/export' && req.method === 'GET') return await NEWSLETTER.exportStats(pool, ctx, res);
    if (route === 'emails/guide-export' && req.method === 'GET') return await NEWSLETTER.exportGuide(pool, ctx, res);
    if (route === 'emails/preview' && req.method === 'GET') return await NEWSLETTER.preview(pool, req, res);

    const views = { ...ACCESS.views, ...NEWSLETTER.views, ...SUBSCRIBERS.views, ...MESSAGES.views, '': pageDashboard, videos: pageVideos, models: pageModels, collaborations: pageCollaborations, notifications: pageNotifications, stats: pageStats, settings: pageSettings, audit: pageAudit };
    if (!(route in views)) return page(res, 'No encontrado', '<h1>No encontrado</h1>', { nonce, session, status: 404, route });
    const body = await views[route](pool, ctx);
    const script = route === 'notifications' ? SUBSCRIBE_JS(session.csrf, process.env.VAPID_PUBLIC_KEY || '') : route === 'members' ? MEMBERS_JS : route === 'messages' ? MESSAGES_JS : route === 'emails' ? LIST_JS + SENDING_JS : route === 'emails/calendar' ? CALENDAR_JS : ['emails/stats', 'emails/guide'].includes(route) || (route === 'emails/templates' && ctx.query.enviar) ? LIST_JS : ['emails/templates', 'subscribers'].includes(route) ? TEMPLATES_JS : '';
    return page(res, route || 'Inicio', body, { nonce, session, script: route.startsWith('emails') ? script + READ_JS : script, route });
  } catch (err) {
    console.error('admin error:', err);
    return page(res, 'Error', '<div class="card"><h1>Algo ha fallado</h1><p>Revisa los registros del servidor.</p></div>', { nonce, status: 500, nav: false });
  }
}
