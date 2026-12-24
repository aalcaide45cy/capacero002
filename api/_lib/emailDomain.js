// api/_lib/emailDomain.js - ¿Puede recibir correo el dominio de un email? Lo consulta en el DNS público. Solo sale el dominio, nunca la dirección.
import { checkEmail } from '../../src/utils/emailCheck.js';

const DNS = 'https://cloudflare-dns.com/dns-query';

/** false solo si es seguro que no existe o que no admite correo. Si la consulta falla, se da por bueno. */
export async function domainReceives(email, fetcher = fetch) {
  try {
    const domain = email.slice(email.lastIndexOf('@') + 1);
    const r = await fetcher(`${DNS}?name=${encodeURIComponent(domain)}&type=MX`, { headers: { Accept: 'application/dns-json' }, signal: AbortSignal.timeout(2500) });
    if (!r.ok) return true;
    const { Status, Answer = [] } = await r.json();
    if (Status === 3) return false; // el dominio no existe
    const mx = Answer.filter(a => a.type === 15).map(a => String(a.data).trim());
    return !(mx.length === 1 && /^\d+\s+\.$/.test(mx[0])); // «0 .» es la forma oficial de decir que no recibe correo
  } catch {
    return true;
  }
}

/** Email que no se puede aceptar: mal escrito seguro, o de un dominio que no existe. */
export const badEmail = async (email, fetcher) => Boolean(checkEmail(email)?.sure) || !await domainReceives(email, fetcher);
