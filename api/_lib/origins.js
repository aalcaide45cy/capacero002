// api/_lib/origins.js - Orígenes que pueden llamar a la API desde el navegador: el dominio propio, las vistas previas
// de Vercel y, solo si se define STAGING_ORIGIN, la copia de prueba de Cloudflare (por ejemplo https://capacero3d.<cuenta>.workers.dev).
const OWN = /^https:\/\/((www\.)?capacero3d\.com|capacero002b[a-z0-9-]*\.vercel\.app)$/;

export const ORIGINS = {
  test: (origin) => OWN.test(origin) || Boolean(origin && process.env.STAGING_ORIGIN && origin === process.env.STAGING_ORIGIN)
};
