// api/_lib/access/business.js - La membresía como negocio: miembros por nivel, altas y bajas del mes y lo que pagan (estimado).
// YouTube no da ni el precio de cada nivel ni lo que cobra el canal: el precio se escribe en el panel y lo demás es una cuenta aproximada.

/** A partir de cuántos días se avisa de que la lista de miembros (el archivo de Studio) se ha quedado vieja. */
export const STALE_DAYS = 7;
/** Parte que se queda YouTube de lo que pagan los miembros (aproximada; los impuestos van aparte). */
export const YT_CUT = 0.3;
const MAX_CENTS = 100000;

/** «3,99», «3.99 €» o «4» → céntimos. Vacío → null (sin precio). Mal escrito → undefined. */
export function parsePrice(v) {
  const t = String(v ?? '').replace(/€|\s/g, '').replace(',', '.');
  if (!t) return null;
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(t)) return undefined;
  const cents = Math.round(Number(t) * 100);
  return cents <= MAX_CENTS ? cents : undefined;
}
export const eur = (cents) => (Number(cents) / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
/** Para la casilla del formulario: «3,99». */
export const priceField = (cents) => cents == null ? '' : (cents / 100).toFixed(2).replace('.', ',');

/**
 * Cómo de al día está la lista de miembros. o = fila de access_oauth.
 * null si no hay nada que vigilar (canal sin conectar, o YouTube deja leerla sola y aún no ha habido ninguna).
 */
export function listState(o, now = Date.now()) {
  if (!o) return null;
  const manual = o.members_api === 'forbidden';
  const dates = [o.last_import_at, manual ? null : o.last_ok_at].filter(Boolean).map((d) => new Date(d).getTime());
  if (!dates.length) return manual ? { never: true, stale: true } : null;
  const days = Math.floor((now - Math.max(...dates)) / 864e5);
  return { days, stale: days >= STALE_DAYS, manual };
}

const MONTH = `date_trunc('month', now() AT TIME ZONE 'Europe/Madrid')`;
const start = (m) => `(${m}) AT TIME ZONE 'Europe/Madrid'`;
const JOINED = 'coalesce(m.member_since, m.first_seen_at)';

/** Niveles con sus miembros activos y precio, altas y bajas de este mes y del anterior, y lo que pagan al mes. */
export async function businessData(pool) {
  // `used`: todos los que han pasado por el nivel, sigan o no. Es lo que cuenta para una oferta «para los 100 primeros».
  const levelsSql = (price, seats) => `SELECT l.level_id, l.name, ${price} price_cents, ${seats} seats,
      count(m.channel_id) FILTER (WHERE m.status = 'active')::int members, count(m.channel_id)::int used
    FROM access_levels l LEFT JOIN yt_members m ON m.highest_level_id = l.level_id
    WHERE l.level_id <> '*' AND l.active GROUP BY l.level_id ORDER BY l.sort_order, l.name`;
  const [levels, other, moves, oauth] = await Promise.all([
    // Sin las columnas de precio o de plazas (migraciones 061 y 062 sin pasar) salen los niveles igual, sin esos datos.
    pool.query(levelsSql('l.price_cents', 'l.seats')).catch(() => pool.query(levelsSql('l.price_cents', 'NULL::int'))).catch(() => pool.query(levelsSql('NULL::int', 'NULL::int'))).then((r) => r.rows),
    pool.query(`SELECT count(*)::int n FROM yt_members m WHERE m.status = 'active'
      AND NOT EXISTS (SELECT 1 FROM access_levels l WHERE l.level_id = m.highest_level_id AND l.level_id <> '*' AND l.active)`).then((r) => r.rows[0].n),
    pool.query(`SELECT count(*) FILTER (WHERE m.status = 'active')::int active,
        count(*) FILTER (WHERE ${JOINED} >= ${start(MONTH)})::int joined,
        count(*) FILTER (WHERE ${JOINED} >= ${start(`${MONTH} - interval '1 month'`)} AND ${JOINED} < ${start(MONTH)})::int joined_prev,
        count(*) FILTER (WHERE m.status = 'gone' AND m.gone_at >= ${start(MONTH)})::int gone,
        count(*) FILTER (WHERE m.status = 'gone' AND m.gone_at >= ${start(`${MONTH} - interval '1 month'`)} AND m.gone_at < ${start(MONTH)})::int gone_prev
      FROM yt_members m`).then((r) => r.rows[0]),
    pool.query('SELECT last_import_at, last_ok_at, members_api FROM access_oauth WHERE id = 1').then((r) => r.rows[0] || null)
  ]);
  const priced = levels.filter((l) => l.price_cents != null);
  const gross = priced.reduce((a, l) => a + l.price_cents * l.members, 0);
  // Miembros cuyo nivel no tiene precio puesto: el total se queda corto y hay que decirlo.
  const unpriced = levels.filter((l) => l.price_cents == null && l.members).reduce((a, l) => a + l.members, 0) + other;
  return { levels, other, moves, gross, net: Math.round(gross * (1 - YT_CUT)), unpriced, list: listState(oauth), offers: offersOf(levels) };
}

/** A partir de cuántas plazas libres se avisa en Inicio. */
export const SEATS_WARN = 10;
/** Niveles con cupo: { name, used, seats, left, full, near }. */
export const offersOf = (levels) => levels.filter((l) => l.seats).map((l) => {
  const left = Math.max(0, l.seats - l.used);
  return { name: l.name, used: l.used, seats: l.seats, left, full: !left, near: left > 0 && left <= SEATS_WARN };
});

/** «100» → 100. Vacío → null (sin límite). Mal escrito → undefined. */
export function parseSeats(v) {
  const t = String(v ?? '').trim();
  if (!t) return null;
  return /^\d{1,6}$/.test(t) && Number(t) >= 1 && Number(t) <= 100000 ? Number(t) : undefined;
}

/** Guarda los precios y las plazas escritos en el panel. Devuelve { saved } o { error } sin tocar nada si algo está mal escrito. */
export async function saveLevels(pool, ids, prices, seats) {
  const at = (list, i) => [].concat(list ?? [])[i];
  const rows = [].concat(ids || []).map((id, i) => [String(id), parsePrice(at(prices, i)), parseSeats(at(seats, i))]);
  if (rows.some(([, p]) => p === undefined)) return { error: 'Algún precio está mal escrito. Ponlo así: 3,99' };
  if (rows.some(([, , n]) => n === undefined)) return { error: 'Las plazas van en número, sin letras: 100. Déjalo vacío si el nivel no tiene límite.' };
  let saved = 0;
  for (const [id, cents, n] of rows) {
    const r = await pool.query(`UPDATE access_levels SET price_cents = $2, seats = $3 WHERE level_id = $1 AND level_id <> '*' AND (price_cents IS DISTINCT FROM $2 OR seats IS DISTINCT FROM $3)`, [id, cents, n]);
    saved += r.rowCount;
  }
  return { saved };
}
