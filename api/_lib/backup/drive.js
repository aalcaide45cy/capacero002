// api/_lib/backup/drive.js - Lo justo de Google Drive para guardar copias. Con el permiso drive.file solo se ven los ficheros que crea esta web.
import crypto from 'node:crypto';
import { rechunk } from './cipher.js';

export const SCOPE_DRIVE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER = 'Copias de capacero3d.com';
const FOLDER_TYPE = 'application/vnd.google-apps.folder';
const PART = 8 * 1024 * 1024; // múltiplo de 256 KB, como pide Drive. Cloudflare gratis admite 50 peticiones por tarea: unos 350 MB por copia.

export function makeDrive(token, f = fetch) {
  async function call(url, { method = 'GET', body, headers = {}, ok = [], timeout = 30000 } = {}) {
    const json = body !== undefined && !(body instanceof Uint8Array);
    const res = await f(url, {
      method, redirect: 'manual', signal: AbortSignal.timeout(timeout),
      headers: { Authorization: `Bearer ${token}`, ...(json ? { 'Content-Type': 'application/json; charset=UTF-8' } : {}), ...headers },
      body: json ? JSON.stringify(body) : body
    });
    if (res.ok || ok.includes(res.status)) return res;
    const e = (await res.json().catch(() => ({}))).error || {};
    const reason = e.details?.find((d) => d.reason)?.reason || e.errors?.[0]?.reason || '';
    const err = new Error(`Google Drive: ${e.message || 'error'} (HTTP ${res.status}${reason ? `, ${reason}` : ''})`);
    err.status = res.status;
    err.code = ['SERVICE_DISABLED', 'accessNotConfigured'].includes(reason) ? 'api_off' : reason === 'storageQuotaExceeded' ? 'full' : '';
    if (err.code === 'api_off') err.message = 'falta activar Google Drive en tu proyecto de Google';
    if (err.code === 'full') err.message = 'no queda espacio en tu Google Drive';
    throw err;
  }
  const json = async (...a) => (await call(...a)).json();

  return {
    /** Carpeta de las copias: la misma de siempre, o una nueva si Alfonso la borró. */
    async folder(id) {
      if (id) {
        const res = await call(`${API}/${encodeURIComponent(id)}?fields=id,trashed`, { ok: [404] });
        if (res.status !== 404 && !(await res.json()).trashed) return id;
      }
      return (await json(`${API}?fields=id`, { method: 'POST', body: { name: FOLDER, mimeType: FOLDER_TYPE } })).id;
    },
    /** Sube un flujo de bytes por partes y comprueba que Drive ha guardado exactamente lo mismo. */
    async upload({ name, folder, kid }, source) {
      const start = await call(`${UPLOAD}?uploadType=resumable&fields=id,name,size,md5Checksum`, { method: 'POST', body: { name, parents: [folder], mimeType: 'application/octet-stream', appProperties: { copia: 'db', kid } } });
      const session = start.headers.get('location');
      if (!session) throw new Error('Google Drive no ha abierto la subida');
      const md5 = crypto.createHash('md5');
      let at = 0, file;
      for await (const { bytes, last } of rechunk(source, PART)) {
        md5.update(bytes);
        const end = at + bytes.length;
        const res = await call(session, { method: 'PUT', body: bytes, ok: [308], timeout: 120000, headers: { 'Content-Range': `bytes ${at}-${end - 1}/${last ? end : '*'}` } });
        at = end;
        if (last) { if (res.status === 308) throw new Error('Google Drive no ha terminado de guardar la copia'); file = await res.json(); }
      }
      if (file.md5Checksum !== md5.digest('hex') || Number(file.size) !== at) {
        await call(`${API}/${encodeURIComponent(file.id)}`, { method: 'DELETE' }).catch(() => {});
        throw new Error('La copia guardada en Google Drive no coincide con la enviada');
      }
      return { id: file.id, name: file.name, size: at };
    },
    /** Copias guardadas, de la más nueva a la más antigua. */
    async list() {
      const query = `appProperties has { key='copia' and value='db' } and trashed = false`;
      return (await json(`${API}?${new URLSearchParams({ q: query, orderBy: 'createdTime desc', pageSize: '200', fields: 'files(id,name,size,createdTime,appProperties)' })}`)).files || [];
    },
    remove: (id) => call(`${API}/${encodeURIComponent(id)}`, { method: 'DELETE', ok: [404] })
  };
}
