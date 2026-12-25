// api/_lib/newsletter/bounces.js - Recoge del buzón los avisos de rebote («mailer-daemon») y los apunta en su envío.
// Solo lectura: abre la bandeja con EXAMINE, así que no marca, mueve ni borra nada.
import tls from 'node:tls';

const KEY = 'newsletter_bounces', MAX_PER_RUN = 40, MAX_BYTES = 40000;

export const BOUNCES = { spam: 'Rechazado por spam o seguridad', direccion: 'La dirección no existe', lleno: 'Buzón lleno', otro: 'Otro rechazo' };

export function classifyBounce(code, text) {
  const t = `${code || ''} ${text || ''}`, enhanced = /\b[45]\.(\d)\.\d+\b/.exec(t)?.[1];
  if (enhanced === '7') return 'spam';
  if (enhanced === '1' || /user unknown|unknown user|no such user|does not exist|user not found|invalid recipient/i.test(t)) return 'direccion';
  if (/\b[45]\.2\.2\b|quota|mailbox (is )?full/i.test(t)) return 'lleno';
  if (/spam|junk|unsolicited|blacklist|blocklist|blocked|reputation/i.test(t)) return 'spam';
  return 'otro';
}

/** Lee un aviso de entrega (RFC 3464). Devuelve null si no lo es o si solo avisa de un retraso. */
export function parseBounce(raw) {
  const text = String(raw).replace(/\r\n/g, '\n').replace(/\n[ \t]+/g, ' ');
  const field = (name) => new RegExp(`^${name}:\\s*(.+)$`, 'im').exec(text)?.[1].trim();
  // Algunos servidores (Exim) no mandan el informe estándar: ponen la dirección en una cabecera y el motivo en el texto.
  const exim = /^([^\s,]+@[^\s,]+)/.exec(field('X-Failed-Recipients') || '')?.[1].toLowerCase();
  if (exim && !field('Final-Recipient')) {
    const reason = /\b(5\d\d[ -].+)$/m.exec(text)?.[1].trim() || '';
    return { email: exim, kind: classifyBounce('', reason), reason: reason.slice(0, 300) };
  }
  const email = /^(?:rfc822\s*;)?\s*<?([^\s<>;]+@[^\s<>;]+?)>?$/i.exec(field('Final-Recipient') || field('Original-Recipient') || '')?.[1].toLowerCase();
  const status = field('Status') || '';
  if (!email || !/failed/i.test(field('Action') || '') || !/^5\./.test(status)) return null;
  const reason = (field('Diagnostic-Code') || '').replace(/^smtp;\s*/i, '');
  return { email, kind: classifyBounce(status, reason), reason: `${status} ${reason}`.trim().slice(0, 300) };
}

/** Cliente IMAP mínimo: una orden cada vez. Los textos van en latin1 para que las longitudes coincidan con los bytes. */
function connect({ host, port }) {
  const socket = tls.connect({ host, port, servername: host });
  socket.setEncoding('latin1');
  let buffer = '', waiting = null, failure = null, n = 0;
  const fail = (err) => { failure ||= err; waiting?.reject(failure); waiting = null; };
  const check = () => {
    if (!waiting) return;
    const out = waiting.match(buffer);
    if (out === null) return;
    buffer = buffer.slice(out.length);
    const { resolve } = waiting;
    waiting = null;
    resolve(out);
  };
  socket.on('data', (d) => { buffer += d; check(); });
  socket.on('error', fail);
  socket.on('close', () => fail(new Error('El buzón ha cerrado la conexión')));
  const timer = setTimeout(() => { fail(new Error('El buzón no responde')); socket.destroy(); }, 12000);
  const wait = (match) => new Promise((resolve, reject) => { if (failure) return reject(failure); waiting = { match, resolve, reject }; check(); });
  const line = (b) => { const i = b.indexOf('\r\n'); return i < 0 ? null : b.slice(0, i + 2); };
  // La respuesta acaba en la línea con la etiqueta de la orden; los bloques {N} se saltan enteros.
  const until = (tag) => (b) => {
    for (let pos = 0; ;) {
      const end = b.indexOf('\r\n', pos);
      if (end < 0) return null;
      const current = b.slice(pos, end), literal = /\{(\d+)\}$/.exec(current);
      if (current.startsWith(`${tag} `)) return b.slice(0, end + 2);
      pos = end + 2 + (literal ? Number(literal[1]) : 0);
      if (pos > b.length) return null;
    }
  };
  const finish = async (tag) => {
    const out = await wait(until(tag));
    const last = out.slice(out.lastIndexOf(`${tag} `));
    if (!last.startsWith(`${tag} OK`)) throw new Error(`El buzón ha rechazado la petición: ${last.slice(tag.length + 1).trim().slice(0, 120)}`);
    return out;
  };
  return {
    greeting: () => wait(line),
    async command(text) { const tag = `a${++n}`; socket.write(`${tag} ${text}\r\n`); return finish(tag); },
    async login(user, pass) {
      const tag = `a${++n}`;
      socket.write(`${tag} AUTHENTICATE PLAIN\r\n`);
      if (!(await wait(line)).startsWith('+')) throw new Error('El buzón no admite el acceso');
      socket.write(`${Buffer.from(`\0${user}\0${pass}`).toString('base64')}\r\n`);
      return finish(tag);
    },
    close() { clearTimeout(timer); socket.destroy(); }
  };
}

/** Devuelve los avisos posteriores a `state.uid` y hasta dónde ha leído. */
async function readMailbox(state) {
  const host = process.env.IMAP_HOST || (process.env.SMTP_HOST || 'smtp.ionos.es').replace(/^smtp\./, 'imap.');
  const box = connect({ host, port: Number(process.env.IMAP_PORT) || 993 });
  try {
    await box.greeting();
    await box.login(process.env.SMTP_USER, process.env.SMTP_PASS);
    const validity = /UIDVALIDITY (\d+)/i.exec(await box.command('EXAMINE INBOX'))?.[1] || '';
    let uid = state.validity === validity ? Number(state.uid) || 0 : 0;
    const found = /^\* SEARCH([ \d]*)/im.exec(await box.command(`UID SEARCH UID ${uid + 1}:* OR FROM "mailer-daemon" FROM "postmaster"`))?.[1] || '';
    const uids = found.trim().split(/\s+/).map(Number).filter(u => u > uid).sort((a, b) => a - b).slice(0, MAX_PER_RUN);
    const mails = [];
    for (const u of uids) { mails.push(await box.command(`UID FETCH ${u} BODY.PEEK[]<0.${MAX_BYTES}>`)); uid = u; }
    return { mails, validity, uid };
  } finally { box.close(); }
}

let reader = readMailbox;
/** Solo para pruebas: sustituye la lectura del buzón. */
export function setMailboxReader(fn) { reader = fn || readMailbox; }

export const bounceState = async (pool) => (await pool.query('SELECT value FROM settings WHERE key = $1', [KEY])).rows[0]?.value || {};

/** Sin `force` solo entra en el buzón si se ha enviado algo en los últimos 7 días. */
export async function collectBounces(pool, { force = false } = {}) {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return { skipped: 'sin buzón' };
  if (!force && !(await pool.query(`SELECT 1 FROM email_deliveries WHERE attempted_at > now() - interval '7 days' LIMIT 1`)).rows.length) return { skipped: 'sin envíos' };
  const state = await bounceState(pool);
  const save = (value) => pool.query(`INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [KEY, JSON.stringify(value)]);
  let read;
  try { read = await reader(state); } catch (err) {
    await save({ ...state, error: String(err.message || err).slice(0, 200), error_at: new Date().toISOString() });
    throw err;
  }
  let bounced = 0, unknown = 0;
  for (const raw of read.mails) {
    const b = parseBounce(raw);
    if (!b) { unknown++; continue; }
    // Solo cuenta si hace poco se le envió algo: un aviso falso o antiguo no toca a nadie.
    const { rows } = await pool.query(
      `UPDATE email_deliveries SET status = 'failed', bounce = $2, error = $3 WHERE id = (
         SELECT d.id FROM email_deliveries d JOIN subscribers s ON s.id = d.subscriber_id
         WHERE lower(s.email) = $1 AND d.status = 'sent' AND d.attempted_at > now() - interval '7 days' ORDER BY d.attempted_at DESC LIMIT 1) RETURNING subscriber_id`, [b.email, b.kind, b.reason]);
    if (!rows.length) continue;
    bounced++;
    await retireIfDead(pool, rows[0].subscriber_id);
  }
  await save({ validity: read.validity, uid: read.uid, unknown: (Number(state.unknown) || 0) + unknown, at: new Date().toISOString() });
  return { read: read.mails.length, bounced, unknown };
}

/**
 * Un rechazo definitivo por la dirección o el buzón: no se le vuelve a enviar. Insistir daña la reputación.
 * Un rechazo por spam no es culpa de la persona. Y si en un día hay tres personas o más con un rechazo sin motivo claro,
 * el problema puede ser nuestro: entonces hacen falta dos seguidos, para no vaciar la lista de golpe.
 */
export const retireIfDead = (pool, id) => pool.query(
  `WITH last AS (SELECT status = 'failed' AND bounce IN ('direccion','lleno','otro') AS bad, bounce, row_number() OVER (ORDER BY attempted_at DESC) AS n
     FROM email_deliveries WHERE subscriber_id = $1 AND status IN ('sent','failed'))
   UPDATE subscribers SET status = 'bounced' WHERE id = $1 AND status = 'active' AND EXISTS (SELECT 1 FROM last WHERE n = 1 AND bad)
     AND (EXISTS (SELECT 1 FROM last WHERE n = 1 AND bounce <> 'otro') OR EXISTS (SELECT 1 FROM last WHERE n = 2 AND bad)
       OR (SELECT count(DISTINCT subscriber_id) FROM email_deliveries WHERE status = 'failed' AND bounce = 'otro' AND attempted_at > now() - interval '1 day') < 3)`, [id]);

/** Huella de una dirección ya eliminada por fallar. `email`: la expresión SQL que la da. */
export const REJECTED = (email) => `EXISTS (SELECT 1 FROM newsletter_rechazadas x WHERE x.email_hash = encode(sha256(convert_to(lower(${email}), 'UTF8')), 'hex'))`;
