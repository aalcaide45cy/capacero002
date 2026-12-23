// api/_lib/mail.js - Envío de emails por SMTP con el buzón propio del dominio (IONOS por defecto).
// Variables en Vercel: SMTP_USER (dirección del buzón) y SMTP_PASS. Opcionales: SMTP_HOST, SMTP_PORT y SMTP_FROM_NAME.
import nodemailer from 'nodemailer';

let transport;
let override;

export const mailConfigured = () => Boolean(override || (process.env.SMTP_USER && process.env.SMTP_PASS));
export const mailFrom = () => ({ name: process.env.SMTP_FROM_NAME || 'Capa Cero 3D', address: process.env.SMTP_USER || 'pruebas@example.com' });

/** Solo para pruebas: sustituye el envío real por una función. */
export function setMailTransport(send) { override = send; }

function getTransport() {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT) || 465;
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.ionos.es', port, secure: port === 465, requireTLS: port !== 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      pool: true, maxConnections: 1, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000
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
