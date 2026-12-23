// TEMPORAL (migración a Cloudflare): copia las variables de compilación de Vercel a Workers Builds (capacero3d), de servidor a servidor.
// Las de ejecución ya están copiadas. La API de Builds solo acepta un token personal de Cloudflare, no uno de la cuenta.
// Hace falta porque en Vercel están marcadas como «Sensitive» y ya no se pueden ver ni copiar a mano.
// Solo actúa si existe CLOUDFLARE_SECRETS_TOKEN (solo en Production). Nunca escribe valores en el registro. Se borra al terminar.
const token = process.env.CLOUDFLARE_SECRETS_TOKEN;
if (!token) process.exit(0);

const API = 'https://api.cloudflare.com/client/v4/accounts/3b339925b9b16d81bc7ff3ba8dc44990';
const TRIGGER = '2520da49-33f3-4fe8-b053-7325a2f344bd'; // compilación de la rama main en Workers Builds
const BUILD = ['DATABASE_URL', 'DATABASE_URL_MIGRATIONS', 'YOUTUBE_API_KEY', 'SMTP_USER', 'SMTP_PASS'];
const present = (names) => names.filter((n) => process.env[n]);

async function patch(label, path, names, toEntry, wrap) {
  try {
    const body = wrap(Object.fromEntries(names.map((n) => [n, toEntry(n, process.env[n])])));
    const res = await fetch(API + path, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    const codes = res.ok ? '' : ` (errores ${((await res.json().catch(() => ({}))).errors || []).map((e) => e.code).join(', ')})`;
    console.log(`Cloudflare, ${label}: HTTP ${res.status}${codes}. Variables: ${names.join(', ')}`);
  } catch (err) {
    console.log(`Cloudflare, ${label}: no se pudo copiar (${err.name}).`);
  }
}

// SKIP_MIGRATIONS: mientras convivan las dos plataformas, las migraciones las aplica solo Vercel.
await patch('compilación', `/builds/triggers/${TRIGGER}/environment_variables`, present(BUILD), (n, value) => ({ is_secret: true, value }), (v) => ({ ...v, SKIP_MIGRATIONS: { is_secret: false, value: '1' } }));
