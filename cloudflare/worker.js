// cloudflare/worker.js - Entrada de la web en Cloudflare Workers.
// Los ficheros de dist/ los sirve Cloudflare directamente, sin pasar por aquí. Este código atiende lo demás:
// redirecciones, páginas de la SPA, 404 y la API. La API se ejecuta dentro de un Durable Object (ApiServer) porque así
// reutiliza las conexiones con Neon y tiene más margen de CPU que una petición suelta del plan gratis.
import { DurableObject } from 'cloudflare:workers';
import vercel from '../vercel.json';
import { makeRouter } from './router.js';
import { runHandler } from './node-adapter.js';
import admin from '../api/admin.js';
import authStats from '../api/auth-stats.js';
import collab from '../api/collab.js';
import counter from '../api/counter.js';
import cronSync from '../api/cron-sync.js';
import models from '../api/models.js';
import pushSubscribe from '../api/push-subscribe.js';
import stats from '../api/stats.js';
import tpRtc from '../api/tp-rtc.js';
import track from '../api/track.js';
import vault from '../api/vault.js';
import youtubeAnalytics from '../api/youtube-analytics.js';

import { getPool } from '../api/_lib/db.js';
import { GUIDE_FILE, guideKeyOk } from '../api/_lib/newsletter/core.js';
import { sendNext, setWaker } from '../api/_lib/newsletter/campaigns.js';

const HANDLERS = {
  admin, 'auth-stats': authStats, collab, counter, 'cron-sync': cronSync, models, 'push-subscribe': pushSubscribe, stats,
  'tp-rtc': tpRtc, track, vault, 'youtube-analytics': youtubeAnalytics
};
const { route, headersFor } = makeRouter(vercel);
const SITE = 'https://www.capacero3d.com';
const SECURITY_HEADERS = [['Strict-Transport-Security', 'max-age=31536000'], ['X-Content-Type-Options', 'nosniff'], ['X-Frame-Options', 'SAMEORIGIN']];

export class ApiServer extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    setWaker(() => ctx.storage.setAlarm(Date.now()));
  }

  /** Envía un email de la newsletter y se vuelve a citar para el siguiente. Si algo se corta, lo retoma la tarea programada. */
  async alarm() {
    let wait = null;
    try {
      ({ wait } = await sendNext(getPool()));
    } catch (err) {
      console.error('newsletter alarm error:', err);
    }
    if (wait !== null) await this.ctx.storage.setAlarm(Date.now() + wait);
  }

  async fetch(request) {
    const to = route(new URL(request.url).pathname);
    const handler = to.type === 'api' && Object.hasOwn(HANDLERS, to.name) && HANDLERS[to.name];
    return handler ? runHandler(handler, request, to.query) : new Response('No encontrado', { status: 404 });
  }
}

const apiServer = (env) => env.API.get(env.API.idFromName('api'), { locationHint: 'weur' });

async function callApi(request, env, ctx) {
  // Solo se guarda lo que la función marca como público con s-maxage (hoy, los modelos de la portada).
  const cacheable = request.method === 'GET' && !request.headers.has('authorization');
  if (cacheable) {
    const hit = await caches.default.match(request);
    if (hit) return hit;
    // Los navegadores piden los vídeos por trozos, y un trozo no se puede guardar: se guarda entero y se sirve el trozo desde aquí, sin volver a la base de datos.
    if (request.headers.has('range') && new URL(request.url).pathname.startsWith('/avisos/m/')) {
      const whole = await apiServer(env).fetch(new Request(request.url));
      if (whole.status !== 200) return whole;
      await caches.default.put(request.url, whole);
      const part = await caches.default.match(request);
      if (part) return part;
    }
  }
  // Lugar aproximado de la visita, solo para el enlace de la guía. Se pisa lo que mande el navegador.
  const headers = new Headers(request.headers);
  for (const k of ['country', 'region', 'city']) headers.set(`x-geo-${k}`, encodeURIComponent(request.cf?.[k] || ''));
  const res = await apiServer(env).fetch(new Request(request, { headers }));
  if (cacheable && res.status === 200 && /\bpublic\b.*s-maxage/.test(res.headers.get('Cache-Control') || '') && !res.headers.has('Set-Cookie')) {
    ctx.waitUntil(caches.default.put(request, res.clone()));
  }
  return res;
}

async function asset(env, request, path, status) {
  // Los HTML se piden sin index.html: Cloudflare redirigiría la ruta con el nombre del fichero.
  const url = new URL(path.replace(/\/index\.html$/, '') || '/', request.url);
  const res = await env.ASSETS.fetch(new Request(url, { method: request.method === 'HEAD' ? 'HEAD' : 'GET', headers: request.headers }));
  return new Response(res.body, { status: status && res.status === 200 ? status : res.status, headers: res.headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.hostname === 'capacero3d.com') return Response.redirect(SITE + url.pathname + url.search, 308);
    // El PDF de la guía solo se abre desde el email; sin su clave, al formulario.
    if (url.pathname === GUIDE_FILE) return guideKeyOk(url.searchParams.get('k')) ? env.ASSETS.fetch(request) : new Response(null, { status: 302, headers: { Location: '/guia', 'Cache-Control': 'no-store' } });
    const to = route(url.pathname);
    let res;
    if (to.type === 'redirect') {
      return new Response(null, { status: to.status, headers: { Location: to.location + url.search } });
    } else if (to.type === 'api') {
      res = await callApi(request, env, ctx);
    } else if (to.type === 'page') {
      res = await asset(env, request, to.path);
    }
    if (!res || (to.type === 'page' && res.status === 404)) {
      const headers = new Headers(request.headers);
      headers.delete('if-none-match'); // un 304 aquí convertiría la página de error en una visita correcta
      res = await asset(env, new Request(request.url, { headers }), '/404', 404);
    }
    res = new Response(res.body, res);
    for (const [k, v] of headersFor(url.pathname)) res.headers.set(k, v);
    // Las mismas protecciones que public/_headers da a los ficheros, para lo que responde este código. Lo que ya traiga la respuesta (el panel es más estricto) manda.
    for (const [k, v] of SECURITY_HEADERS) if (!res.headers.has(k)) res.headers.set(k, v);
    return res;
  },

  // Sustituye a los crons de Vercel: misma ruta y misma clave.
  async scheduled(event, env) {
    const run = async (path) => {
      const res = await apiServer(env).fetch(SITE + path, { headers: { Authorization: `Bearer ${env.CRON_SECRET}` } });
      const body = await res.text();
      if (!res.ok) throw new Error(`${path} HTTP ${res.status}: ${body.slice(0, 200)}`);
      console.log(path, body.slice(0, 1000));
    };
    try {
      await run('/api/cron-sync');
    } finally {
      await run('/api/cron-sync?tarea=copia'); // copia nocturna de la base: solo hace algo cuando toca
    }
  }
};
