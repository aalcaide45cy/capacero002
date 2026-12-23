// api/_lib/newsletter/adminUi.js - Página /admin/emails: escribir, probar y enviar la newsletter.
import { mailConfigured, mailFrom, sendMail } from '../mail.js';
import { SITE, campaignEmail, oneLine } from './core.js';
import { campaignVideo, processCampaigns, startCampaign } from './campaigns.js';

const BACK = '/admin/emails';
const AUDIENCES = { all: 'Todos los suscriptores', curso: 'Solo la lista de espera del curso' };
const STATUS = { draft: 'borrador', sending: 'enviando', sent: 'enviado' };

export function makeNewsletterAdmin({ esc, fmtDate, num, flashBox, audit }) {
  const field = (ctx, id) => `<input type="hidden" name="csrf" value="${esc(ctx.session.csrf)}">${id ? `<input type="hidden" name="id" value="${id}">` : ''}`;
  const getCampaign = async (pool, id) => (await pool.query('SELECT * FROM email_campaigns WHERE id = $1', [parseInt(id, 10) || 0])).rows[0];

  async function pageEmails(pool, ctx) {
    const [aud, list, videos, edit] = await Promise.all([
      pool.query(`SELECT count(*)::int "all", count(*) FILTER (WHERE 'curso' = ANY(interests))::int curso FROM subscribers WHERE status = 'active' AND consent_marketing`),
      pool.query(`SELECT c.*, count(d.id)::int total, count(d.id) FILTER (WHERE d.status = 'sent')::int sent, count(d.id) FILTER (WHERE d.status = 'failed')::int failed, count(d.id) FILTER (WHERE d.status IN ('pending','sending'))::int left_n
                  FROM email_campaigns c LEFT JOIN email_deliveries d ON d.campaign_id = c.id GROUP BY c.id ORDER BY c.id DESC LIMIT 50`),
      pool.query(`SELECT youtube_id, title FROM videos WHERE NOT hidden AND yt_public AND NOT delay_hold AND NOT is_short ORDER BY published_at DESC LIMIT 60`),
      ctx.query.edit ? getCampaign(pool, ctx.query.edit) : null
    ]);
    const n = aud.rows[0], ready = mailConfigured();
    const c = edit?.status === 'draft' ? edit : { subject: '', preheader: '', body: '', youtube_id: '', audience: 'all' };
    return `<h1>Newsletter</h1>${flashBox(ctx.query)}
  ${ready ? '' : '<div class="flash err">Falta conectar el buzón: añade <code>SMTP_USER</code> y <code>SMTP_PASS</code> en Vercel y vuelve a desplegar. Mientras tanto puedes preparar borradores, y el formulario no aparece en la web.</div>'}
  <div class="grid"><div class="card"><div class="mut">Pueden recibir emails</div><div class="big">${num(n.all)}</div></div><div class="card"><div class="mut">Esperan el curso</div><div class="big">${num(n.curso)}</div></div>
    <div class="card"><div class="mut">Remitente</div><div style="margin-top:8px;word-break:break-all">${ready ? esc(mailFrom().address) : '—'}</div></div></div>
  <div class="card"><h2>${c.id ? 'Editar borrador' : 'Escribir un email'}</h2>
  <form method="post" action="/admin/emails/save">${field(ctx, c.id)}
    <label for="es">Asunto</label><input id="es" name="subject" required maxlength="150" value="${esc(c.subject)}">
    <label for="ep">Texto de vista previa (opcional, sale junto al asunto)</label><input id="ep" name="preheader" maxlength="150" value="${esc(c.preheader)}">
    <label for="eb">Mensaje</label><textarea id="eb" name="body" rows="10" required maxlength="20000">${esc(c.body)}</textarea>
    <p class="mut">Deja una línea en blanco entre párrafos. <code>**negrita**</code> · <code>## Título</code> · <code>- lista</code> · <code>[texto](https://enlace)</code>. El enlace de baja se añade solo.</p>
    <div class="row"><div><label for="ev">Vídeo destacado (opcional)</label><select id="ev" name="youtube_id"><option value="">Ninguno</option>${videos.rows.map(v => `<option value="${esc(v.youtube_id)}"${v.youtube_id === c.youtube_id ? ' selected' : ''}>${esc(v.title)}</option>`).join('')}</select></div>
    <div><label for="ea">Para quién</label><select id="ea" name="audience">${Object.entries(AUDIENCES).map(([k, l]) => `<option value="${k}"${k === c.audience ? ' selected' : ''}>${l} (${num(n[k])})</option>`).join('')}</select></div></div>
    <p><button>Guardar borrador</button> ${c.id ? `<a href="${BACK}" style="color:var(--mut)">cancelar</a>` : ''}</p></form></div>
  <div class="card scroll"><h2>Emails</h2><table><tr><th>Email</th><th>Estado</th><th></th></tr>
  ${list.rows.map(r => `<tr><td><b>${esc(r.subject)}</b><div class="mut">${AUDIENCES[r.audience]} · ${fmtDate(r.finished_at || r.started_at || r.updated_at)}</div></td>
    <td>${STATUS[r.status]}${r.status === 'draft' ? '' : `<div class="mut">${num(r.sent)} de ${num(r.total)} enviados${r.failed ? `, ${num(r.failed)} fallidos` : ''}</div>`}${r.last_error ? `<div class="bad">${esc(r.last_error)}</div>` : ''}</td>
    <td><a href="/admin/emails/preview?id=${r.id}" target="_blank" rel="noopener">Ver</a>
    ${r.status === 'draft' ? `· <a href="${BACK}?edit=${r.id}">Editar</a>
      <form class="inline" method="post" action="/admin/emails/test">${field(ctx, r.id)}<button class="sec">Enviarme una prueba</button></form>
      <details style="margin-top:8px"><summary style="cursor:pointer">Enviar a ${num(n[r.audience])} persona${n[r.audience] === 1 ? '' : 's'}…</summary><p class="mut">No se puede deshacer.</p><form class="inline" method="post" action="/admin/emails/send">${field(ctx, r.id)}<button>Enviar ahora</button></form></details>
      <form method="post" action="/admin/emails/delete" style="margin-top:8px">${field(ctx, r.id)}<button class="link">Borrar borrador</button></form>` : ''}
    ${r.status === 'sending' ? `<form class="inline" method="post" action="/admin/emails/continue">${field(ctx)}<button class="sec">Continuar ahora (quedan ${num(r.left_n)})</button></form>` : ''}</td></tr>`).join('') || '<tr><td colspan="3" class="mut">Todavía no hay emails.</td></tr>'}
  </table></div>`;
  }

  const result = (r) => r.skipped ? ['e', 'El correo no está configurado.']
    : r.stopped === 'error' ? ['e', `Enviados ${r.sent}. El servidor de correo ha dado un error; el resto queda en cola y se reintentará solo.`]
      : ['m', `Enviados ${r.sent}${r.failed ? `, ${r.failed} fallidos` : ''}.${r.stopped ? ' El resto queda en cola y saldrá solo.' : ''}`];

  const actions = {
    async 'emails/save'(pool, ctx) {
      const b = ctx.body, id = parseInt(b.id, 10) || 0;
      const subject = oneLine(b.subject, 150), body = String(b.body || '').trim().slice(0, 20000);
      if (!subject || !body) return [BACK, 'e', 'Falta el asunto o el mensaje.'];
      const youtubeId = /^[\w-]{11}$/.test(String(b.youtube_id)) ? b.youtube_id : null;
      const vals = [subject, oneLine(b.preheader, 150), body, youtubeId, b.audience in AUDIENCES ? b.audience : 'all'];
      const { rowCount } = id
        ? await pool.query(`UPDATE email_campaigns SET subject=$1, preheader=$2, body=$3, youtube_id=$4, audience=$5, updated_at=now() WHERE id=$6 AND status='draft'`, [...vals, id])
        : await pool.query(`INSERT INTO email_campaigns (subject, preheader, body, youtube_id, audience) VALUES ($1,$2,$3,$4,$5)`, vals);
      if (!rowCount) return [BACK, 'e', 'Ese email ya se envió y no se puede cambiar.'];
      await audit(pool, ctx.session, 'email_saved', { id, subject }, ctx.ip);
      return [BACK, 'm', 'Borrador guardado.'];
    },
    async 'emails/delete'(pool, ctx) {
      const { rowCount } = await pool.query(`DELETE FROM email_campaigns WHERE id = $1 AND status = 'draft'`, [parseInt(ctx.body.id, 10) || 0]);
      if (rowCount) await audit(pool, ctx.session, 'email_deleted', { id: ctx.body.id }, ctx.ip);
      return [BACK, rowCount ? 'm' : 'e', rowCount ? 'Borrador borrado.' : 'Solo se pueden borrar los borradores.'];
    },
    async 'emails/test'(pool, ctx) {
      const c = await getCampaign(pool, ctx.body.id);
      if (!c) return [BACK, 'e', 'Ese email no existe.'];
      try {
        const mail = campaignEmail(c, await campaignVideo(pool, c.youtube_id), `${SITE}/newsletter/baja`);
        await sendMail({ to: ctx.session.email, ...mail, subject: `[Prueba] ${mail.subject}` });
      } catch (err) { return [BACK, 'e', `No se pudo enviar la prueba: ${err.message}`]; }
      return [BACK, 'm', `Prueba enviada a ${ctx.session.email}.`];
    },
    async 'emails/send'(pool, ctx) {
      if (!mailConfigured()) return [BACK, 'e', 'El correo no está configurado.'];
      const id = parseInt(ctx.body.id, 10) || 0;
      const total = await startCampaign(pool, id);
      if (total === null) return [BACK, 'e', 'Ese email ya se envió o no tiene destinatarios.'];
      await audit(pool, ctx.session, 'email_sent', { id, total }, ctx.ip);
      return [BACK, ...result(await processCampaigns(pool, 35000))];
    },
    async 'emails/continue'(pool) { return [BACK, ...result(await processCampaigns(pool, 35000))]; }
  };

  /** Vista previa en pestaña aparte: necesita su propia CSP (estilos en línea y la miniatura de YouTube). */
  async function preview(pool, req, res) {
    const c = await getCampaign(pool, req.query.id);
    if (!c) return res.status(404).send('No encontrado');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src https:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    return res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(campaignEmail(c, await campaignVideo(pool, c.youtube_id), `${SITE}/newsletter/baja`).html);
  }

  return { views: { emails: pageEmails }, actions, preview };
}
