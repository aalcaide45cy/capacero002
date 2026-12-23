// cloudflare/node-adapter.js - Ejecuta en Cloudflare las funciones de api/ sin cambiarlas: imita el (req, res) que les da Vercel.

const MAX_BODY = 4.5 * 1024 * 1024; // el mismo tope que Vercel

/** Petición con la forma que esperan las funciones: method, url, headers, query y body ya interpretado. */
export async function toReq(request, extraQuery = {}) {
  const url = new URL(request.url);
  const query = {};
  for (const [k, v] of url.searchParams) query[k] = k in query ? [].concat(query[k], v) : v;
  Object.assign(query, extraQuery);

  const headers = Object.fromEntries(request.headers);
  // La IP real solo la da Cloudflare: lo que mande el visitante en estas cabeceras no vale (de ella dependen los límites de intentos).
  for (const h of ['x-vercel-forwarded-for', 'x-real-ip', 'x-forwarded-for', 'x-forwarded-host']) delete headers[h];
  const ip = headers['cf-connecting-ip'];
  if (ip) headers['x-real-ip'] = headers['x-forwarded-for'] = ip;
  headers.host = url.host;

  const req = { method: request.method, url: url.pathname + url.search, headers, query, body: undefined, socket: { remoteAddress: ip } };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    if (Number(headers['content-length']) > MAX_BODY) return { req, error: 413 };
    const raw = Buffer.from(await request.arrayBuffer());
    if (raw.length > MAX_BODY) return { req, error: 413 };
    const type = String(headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (raw.length) {
      if (type === 'application/json') {
        try { req.body = JSON.parse(raw.toString('utf8')); } catch { return { req, error: 400 }; }
      } else if (type === 'application/x-www-form-urlencoded') {
        req.body = {};
        for (const [k, v] of new URLSearchParams(raw.toString('utf8'))) req.body[k] = k in req.body ? [].concat(req.body[k], v) : v;
      } else if (type.startsWith('text/')) req.body = raw.toString('utf8');
      else if (type) req.body = raw;
    }
  }
  return { req };
}

/** Respuesta encadenable; `done` se cumple con el Response final cuando la función termina de escribir. */
export function makeRes(method = 'GET') {
  const headers = new Map();
  let status = 200, finish;
  const done = new Promise((resolve) => { finish = resolve; });
  const close = (body) => {
    const h = new Headers();
    for (const [name, value] of headers.values()) for (const v of [].concat(value)) h.append(name, String(v));
    res.headersSent = res.writableEnded = true;
    const empty = method === 'HEAD' || [204, 205, 304].includes(status);
    finish(new Response(empty ? null : body ?? null, { status, headers: h }));
    return res;
  };
  const res = {
    headersSent: false, writableEnded: false,
    get statusCode() { return status; },
    set statusCode(s) { status = s; },
    status(s) { status = s; return res; },
    setHeader(k, v) { headers.set(k.toLowerCase(), [k, v]); return res; },
    getHeader(k) { return headers.get(k.toLowerCase())?.[1]; },
    removeHeader(k) { headers.delete(k.toLowerCase()); return res; },
    json(v) { if (!res.getHeader('content-type')) res.setHeader('Content-Type', 'application/json; charset=utf-8'); return close(JSON.stringify(v)); },
    send(v) {
      if (v && typeof v === 'object' && !ArrayBuffer.isView(v)) return res.json(v);
      if (!res.getHeader('content-type')) res.setHeader('Content-Type', typeof v === 'string' ? 'text/html; charset=utf-8' : 'application/octet-stream');
      return close(typeof v === 'number' ? String(v) : v);
    },
    end(v) { return close(v); }
  };
  return { res, done };
}

/** Llama a una función de api/ y devuelve su Response. */
export async function runHandler(handler, request, extraQuery) {
  const { req, error } = await toReq(request, extraQuery);
  if (error) return new Response(null, { status: error });
  const { res, done } = makeRes(request.method);
  try {
    await handler(req, res);
    // Terminó sin responder: mejor un error claro que dejar al visitante esperando.
    if (!res.writableEnded) return new Response('Sin respuesta', { status: 500 });
  } catch (err) {
    console.error('api error:', err);
    if (!res.writableEnded) return new Response('Error interno', { status: 500 });
  }
  return done;
}
