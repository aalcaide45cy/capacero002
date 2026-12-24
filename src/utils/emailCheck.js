// Emails mal escritos. Lo usan los formularios de la web y el servidor.
// `sure`: seguro que está mal y no se envía. Sin `sure` solo es una sospecha: se avisa, pero la persona decide.

const PROVIDERS = ['gmail.com', 'hotmail.com', 'hotmail.es', 'outlook.com', 'outlook.es', 'yahoo.com', 'yahoo.es', 'icloud.com', 'telefonica.net', 'protonmail.com'];
// Se parecen a los de arriba, pero existen.
const REAL = new Set(['mail.com', 'ymail.com', 'email.com', 'gmail.es', 'gmx.com', 'gmx.es', 'hotmail.co', 'hotmail.fr', 'hotmail.it', 'outlook.fr', 'outlook.it', 'outlook.pt', 'yahoo.fr', 'yahoo.it', 'yahoo.pt', 'yahoo.co', 'cloud.com']);
// Terminaciones que no existen en internet.
const ENDINGS = { con: 'com', cmo: 'com', ocm: 'com', vom: 'com', xom: 'com', cpm: 'com', cim: 'com', clm: 'com', comm: 'com', coom: 'com', ccom: 'com', conm: 'com', cok: 'com', comn: 'com', ney: 'net', nte: 'net', nett: 'net', ess: 'es', esp: 'es', orgg: 'org', ogr: 'org' };
// Nombres que nadie usa a propósito, vayan con la terminación que vayan.
const NAMES = {
  gmail: ['gmial', 'gmai', 'gamil', 'gmal', 'gmil', 'gmaill', 'gmaul', 'gnail', 'gmeil', 'ggmail', 'gimail', 'gmailc'],
  hotmail: ['hotmal', 'hotmai', 'hotmial', 'hotmil', 'hotnail', 'hotmaill', 'hormail', 'hotamil', 'hitmail', 'homail', 'hotmeil'],
  outlook: ['outlok', 'outloo', 'outlock', 'outllok', 'outluk', 'oulook', 'autlook'],
  yahoo: ['yaho', 'yahooo', 'yhoo', 'yahho'],
  icloud: ['iclod', 'icloude', 'iclud', 'icoud']
};
const FIXED = new Map(Object.entries(NAMES).flatMap(([good, bad]) => bad.map((b) => [b, good])));
const SHAPE = /^[^\s@<>"(),;:\\[\]]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]+$/i;

/** ¿Se pasa de una palabra a otra con un solo fallo? Una letra de más, de menos, cambiada, o dos seguidas al revés. */
function oneSlip(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

/** null si parece correcto. Si no, { sure, suggestion }; `suggestion` va vacía cuando no se sabe qué quería escribir. */
export function checkEmail(value) {
  const typed = String(value || '').trim().toLowerCase();
  if (!typed) return null;
  let email = typed.replace(/\s+/g, '').replace(/^mailto:/, '').replace(/,/g, '.').replace(/@{2,}/g, '@').replace(/\.{2,}/g, '.').replace(/\.?@\.?/, '@').replace(/\.+$/, '');
  // Se ha comido la arroba: «anagmail.com»
  if (!email.includes('@')) {
    const p = PROVIDERS.find((d) => email.endsWith(d) && email.length > d.length);
    if (p) email = `${email.slice(0, -p.length).replace(/\.$/, '')}@${p}`;
  }
  const at = email.lastIndexOf('@'), user = email.slice(0, at);
  let domain = email.slice(at + 1);
  if (at < 1 || !domain) return { sure: true, suggestion: '' };
  // Tildes y eñes: no se puede adivinar la dirección buena.
  if (/[^\x21-\x7e]/.test(email)) return { sure: true, suggestion: '' };

  const parts = domain.split('.');
  if (parts.length === 1) {
    const name = FIXED.get(domain) || domain, p = PROVIDERS.find((d) => d.split('.')[0] === name || d.replace('.', '') === name);
    if (!p) return { sure: true, suggestion: '' };
    domain = p;
  } else {
    const end = parts.at(-1);
    if (Object.hasOwn(ENDINGS, end)) parts[parts.length - 1] = ENDINGS[end];
    if (parts.length === 2 && FIXED.has(parts[0])) parts[0] = FIXED.get(parts[0]);
    domain = parts.join('.');
  }
  const fixed = `${user}@${domain}`;
  if (!SHAPE.test(fixed)) return { sure: true, suggestion: '' };
  if (!PROVIDERS.includes(domain) && !REAL.has(domain)) {
    const p = PROVIDERS.find((d) => oneSlip(domain, d));
    if (p) return { sure: fixed !== typed, suggestion: `${user}@${p}` };
  }
  return fixed === typed ? null : { sure: true, suggestion: fixed };
}
