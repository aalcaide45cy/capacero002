// api/_lib/mail.js - Envío de emails por SMTP con el buzón propio del dominio (IONOS por defecto).
// Variables: SMTP_USER (dirección del buzón) y SMTP_PASS. Opcionales: SMTP_HOST, SMTP_PORT y SMTP_FROM_NAME.
import tls from 'node:tls';
import nodemailer from 'nodemailer';

let transport;
let override;

export const mailConfigured = () => Boolean(override || (process.env.SMTP_USER && process.env.SMTP_PASS));
export const mailFrom = () => ({ name: process.env.SMTP_FROM_NAME || 'Capa Cero 3D', address: process.env.SMTP_USER || 'pruebas@example.com' });

/** Solo para pruebas: sustituye el envío real por una función. */
export function setMailTransport(send) { override = send; }

// En Cloudflare la conexión segura se abre por nombre: nodemailer se conecta a la IP, y allí el certificado no se puede validar así.
const ON_CLOUDFLARE = globalThis.navigator?.userAgent === 'Cloudflare-Workers';
function cloudflareSocket({ host, port }, done) {
  let settled = false;
  const finish = (err) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    if (err) { socket.destroy(); done(Object.assign(err, { command: 'CONN' })); } else done(null, { connection: socket, secured: true });
  };
  const socket = tls.connect({ host, port, servername: host });
  const timer = setTimeout(() => finish(new Error('El servidor de correo no responde')), 10000);
  socket.once('secureConnect', () => finish());
  socket.on('error', finish); // se queda puesto: un error posterior ya lo gestiona nodemailer
}

function getTransport() {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT) || 465;
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.ionos.es', port, secure: port === 465, requireTLS: port !== 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      pool: true, maxConnections: 1, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
      ...(ON_CLOUDFLARE && port === 465 ? { getSocket: cloudflareSocket } : {})
    });
  }
  return transport;
}

/** message: { to, subject, html, text, replyTo?, headers? } */
export async function sendMail(message) {
  if (!mailConfigured()) throw new Error('El correo no está configurado (SMTP_USER / SMTP_PASS)');
  const full = { from: mailFrom(), ...message };
  return override ? override(full) : getTransport().sendMail(full);
}
