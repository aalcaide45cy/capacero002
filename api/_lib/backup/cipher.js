// api/_lib/backup/cipher.js - Cifrado de las copias de la base de datos. Solo WebCrypto: sirve igual en Cloudflare y en Node.
// El servidor guarda la mitad pública de la clave y con ella solo puede cerrar copias. Para abrirlas hace falta la clave que tiene Alfonso.
// Fichero: MAGIC, largo de la cabecera (4 bytes), cabecera JSON y bloques [largo (4 bytes) + AES-256-GCM]. El último bloque va marcado: una copia cortada no se abre.

const MAGIC = new TextEncoder().encode('CC3DBK1\n');
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
const INFO = new TextEncoder().encode('capacero3d copia v1');
const FRAME = 1024 * 1024;
const subtle = globalThis.crypto.subtle;

const u32 = (n) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b; };
const readU32 = (b, at) => new DataView(b.buffer, b.byteOffset + at, 4).getUint32(0);
const b64 = (bytes) => Buffer.from(bytes).toString('base64');
export function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** Junta trozos de cualquier tamaño en trozos de `size`. El último sale con last = true, aunque esté vacío. */
export async function* rechunk(source, size) {
  let parts = [], have = 0;
  for await (const chunk of source) {
    parts.push(chunk); have += chunk.length;
    if (have <= size) continue;
    const all = concat(parts);
    let at = 0;
    for (; all.length - at > size; at += size) yield { bytes: all.subarray(at, at + size), last: false };
    parts = [all.slice(at)]; have = all.length - at;
  }
  yield { bytes: concat(parts), last: true };
}

/** Identificador corto de una clave pública, para saber con qué clave se abre cada copia. */
export async function keyId(publicKey) {
  return Buffer.from(await subtle.digest('SHA-256', Buffer.from(publicKey, 'base64'))).toString('hex').slice(0, 8);
}

/** Clave pública válida: punto P-256 sin comprimir, en base64. */
export async function isPublicKey(text) {
  const raw = Buffer.from(String(text || ''), 'base64');
  if (raw.length !== 65 || raw[0] !== 4) return false;
  return subtle.importKey('raw', raw, CURVE, false, []).then(() => true, () => false);
}

async function fileKey(privateKey, publicKey, header, usage) {
  const shared = await subtle.deriveBits({ name: 'ECDH', public: publicKey }, privateKey, 256);
  const base = await subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  // La cabecera entra en la clave: si alguien la cambia, la copia no se abre.
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: header, info: INFO }, base, { name: 'AES-GCM', length: 256 }, false, [usage]);
}
const iv = (n, last) => { const b = new Uint8Array(12); b[0] = last ? 1 : 0; b.set(u32(n), 8); return b; };

/** Cifra un flujo de bytes para quien tenga la clave privada de `publicKey`. */
export async function* seal(source, publicKey) {
  const own = await subtle.generateKey(CURVE, false, ['deriveBits']);
  const header = new TextEncoder().encode(JSON.stringify({ v: 1, kid: await keyId(publicKey), epk: b64(new Uint8Array(await subtle.exportKey('raw', own.publicKey))) }));
  const key = await fileKey(own.privateKey, await subtle.importKey('raw', Buffer.from(publicKey, 'base64'), CURVE, false, []), header, 'encrypt');
  yield concat([MAGIC, u32(header.length), header]);
  let n = 0;
  for await (const { bytes, last } of rechunk(source, FRAME)) {
    const box = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: iv(n++, last) }, key, bytes));
    yield concat([u32(box.length), box]);
  }
}

/** Saca la clave del texto que guardó Alfonso, aunque lleve otras palabras alrededor. */
export function parseKey(text) {
  const m = /(?:[0-9a-f]{4}-){15}[0-9a-f]{4}/i.exec(String(text || ''));
  if (!m) throw new Error('Eso no es una clave de copias: son 16 grupos de 4 caracteres separados por guiones');
  return Buffer.from(m[0].replace(/-/g, ''), 'hex');
}

/** Abre una copia. `createECDH` es el de node:crypto (solo se abre fuera del servidor web). */
export async function* open(file, keyText, createECDH) {
  if (Buffer.compare(file.subarray(0, MAGIC.length), MAGIC)) throw new Error('El fichero no es una copia de capacero3d.com');
  let at = MAGIC.length;
  const size = readU32(file, at); at += 4;
  const header = file.subarray(at, at + size); at += size;
  const { kid, epk } = JSON.parse(new TextDecoder().decode(header));
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(parseKey(keyText));
  const pub = ecdh.getPublicKey();
  if (await keyId(b64(pub)) !== kid) throw new Error(`Esta copia se hizo con otra clave (${kid})`);
  const url = (b) => Buffer.from(b).toString('base64url');
  const jwk = { kty: 'EC', crv: 'P-256', d: url(ecdh.getPrivateKey()), x: url(pub.subarray(1, 33)), y: url(pub.subarray(33)) };
  const key = await fileKey(await subtle.importKey('jwk', jwk, CURVE, false, ['deriveBits']), await subtle.importKey('raw', Buffer.from(epk, 'base64'), CURVE, false, []), header, 'decrypt');
  for (let n = 0; ; n++) {
    if (at + 4 > file.length) throw new Error('La copia está cortada');
    const len = readU32(file, at); at += 4;
    const last = at + len === file.length;
    if (at + len > file.length) throw new Error('La copia está cortada');
    const plain = await subtle.decrypt({ name: 'AES-GCM', iv: iv(n, last) }, key, file.subarray(at, at + len)).catch(() => { throw new Error('La copia está dañada o cortada'); });
    at += len;
    yield new Uint8Array(plain);
    if (last) return;
  }
}
