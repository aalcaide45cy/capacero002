// api/_lib/backup/run.js - Copia nocturna de la base de datos: cuándo toca, hacerla, borrar las viejas y avisar si falla.
// Todo el estado va en settings (clave db_backup), incluido el permiso de Drive, cifrado con ADMIN_ENC_KEY.
import { decrypt, encrypt } from '../adminSecurity.js';
import { refreshAccessToken } from '../access/google.js';
import { mailConfigured, sendMail } from '../mail.js';
import { seal, keyId } from './cipher.js';
import { dump, gzip } from './dump.js';
import { makeDrive } from './drive.js';

export const KEEP = 30;
export const PAGE = '/admin/settings/backups';
const HOUR = 3;       // hora de Madrid a partir de la que toca
const MAX_TRIES = 4;  // por noche: la tarea programada pasa cada 30 minutos
const LOCK_MIN = 15;  // pasado este rato, una copia a medias se da por cortada

const madrid = (d) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), time: `${p.hour}${p.minute}` };
};

export async function readState(pool) {
  const { rows } = await pool.query(`SELECT value FROM settings WHERE key = 'db_backup'`);
  return rows[0]?.value || {};
}
export async function patchState(pool, patch) {
  await pool.query(`INSERT INTO settings (key, value, updated_at) VALUES ('db_backup', $1::jsonb, now())
    ON CONFLICT (key) DO UPDATE SET value = settings.value || EXCLUDED.value, updated_at = now()`, [JSON.stringify(patch)]);
}
export const isReady = (s) => Boolean(s.publicKey && s.tokenEnc);
/** Lleva más de día y medio sin una copia buena. */
export const isLate = (s, now = new Date()) => isReady(s) && now - new Date(s.lastOkAt || s.connectedAt || 0) > 36 * 3600e3;

export async function saveDrive(pool, { refreshToken, account, expires }) {
  await patchState(pool, { tokenEnc: encrypt(refreshToken), account, tokenExpires: Boolean(expires), connectedAt: new Date().toISOString(), tries: 0, error: null, errorCode: null });
}

async function driveFor(state, f) {
  try {
    return makeDrive((await refreshAccessToken(decrypt(state.tokenEnc), process.env, f)).access_token, f);
  } catch (err) {
    if (err.code === 'invalid_grant') { err.message = 'Google ya no acepta el permiso de Drive: hay que conectarlo otra vez'; err.code = 'reconnect'; }
    throw err;
  }
}
export const listCopies = async (state, f = fetch) => (await driveFor(state, f)).list();

/** Hace una copia ahora. Nunca lanza: devuelve { ok, error, code } y lo deja apuntado. */
export async function runBackup(pool, { f = fetch, now = new Date() } = {}) {
  const state = await readState(pool);
  if (!isReady(state)) return { ok: false, error: 'Falta la clave o el permiso de Google Drive' };
  const { day, time } = madrid(now);
  // Turno único: la marca se pone en la misma orden que comprueba que no hay otra copia en marcha.
  const { rowCount } = await pool.query(`UPDATE settings SET value = value || $1::jsonb, updated_at = now() WHERE key = 'db_backup'
    AND coalesce((value->>'runningAt')::timestamptz, 'epoch') < $2::timestamptz - make_interval(mins => $3)`,
  [JSON.stringify({ runningAt: now.toISOString(), triesDay: day, tries: (state.triesDay === day ? state.tries || 0 : 0) + 1 }), now.toISOString(), LOCK_MIN]);
  if (!rowCount) return { ok: false, busy: true, error: 'Ya hay una copia en marcha' };
  let client, broken;
  try {
    const drive = await driveFor(state, f);
    const folder = await drive.folder(state.folderId);
    if (folder !== state.folderId) await patchState(pool, { folderId: folder });
    client = await pool.connect();
    const counts = {};
    const file = await drive.upload({ name: `capacero3d-${day}-${time}.copia`, folder, kid: await keyId(state.publicKey) }, seal(gzip(dump(client, counts)), state.publicKey));
    const info = { name: file.name, size: file.size, tables: Object.keys(counts).length, rows: Object.values(counts).reduce((a, b) => a + b, 0) };
    await patchState(pool, { runningAt: null, lastOkAt: now.toISOString(), lastOkDay: day, last: info, error: null, errorCode: null });
    // Las viejas se borran solo cuando la nueva ya está guardada y comprobada. Que falle el borrado no estropea la copia.
    try {
      for (const old of (await drive.list()).slice(KEEP).slice(0, 10)) await drive.remove(old.id);
    } catch (err) { console.error('backup prune error:', err.message); }
    return { ok: true, ...info };
  } catch (err) {
    broken = err;
    console.error('backup error:', err.message);
    // Sin permiso no sirve de nada insistir esta noche: se pasa directamente al aviso.
    await patchState(pool, { runningAt: null, error: String(err.message).slice(0, 300), errorCode: err.code || '', ...(err.code === 'reconnect' ? { tries: MAX_TRIES } : {}) }).catch(() => {});
    return { ok: false, error: err.message, code: err.code || '' };
  } finally {
    client?.release(Boolean(broken));
  }
}

async function alertOwner(pool, state, day) {
  const { rows: [admin] } = await pool.query('SELECT email FROM admin_users ORDER BY id LIMIT 1');
  if (!admin || !mailConfigured()) return false;
  const url = `https://www.capacero3d.com${PAGE}`;
  const last = state.lastOkAt ? new Date(state.lastOkAt).toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'long' }) : 'ninguna todavía';
  const text = `Esta noche no se ha podido guardar la copia de la base de datos.\n\nMotivo: ${state.error || 'se cortó antes de terminar'}\nÚltima copia buena: ${last}\n\nÁbrelo aquí: ${url}\n\nLa web sigue funcionando con normalidad y mañana se intentará de nuevo.`;
  await sendMail({ to: admin.email, subject: 'Ha fallado la copia de la base de datos', text });
  await patchState(pool, { alertDay: day });
  return true;
}

/** La llama la tarea programada. Hace la copia de hoy si falta y, agotados los intentos, avisa por email una vez al día. */
export async function backupIfDue(pool, { f = fetch, now = new Date() } = {}) {
  const state = await readState(pool);
  const { day, hour } = madrid(now);
  if (!isReady(state)) return { skipped: 'sin configurar' };
  if (hour < HOUR || state.lastOkDay === day) return { skipped: 'no toca' };
  if (state.triesDay === day && (state.tries || 0) >= MAX_TRIES) {
    return state.alertDay === day ? { skipped: 'avisado' } : { alerted: await alertOwner(pool, state, day) };
  }
  return runBackup(pool, { f, now });
}
