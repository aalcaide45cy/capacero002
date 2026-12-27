// api/_lib/newsletter/interested.js - Interesados: suscriptores que ya han pulsado «Hazte miembro», en un email o en un botón de la web.
// No mide nada nuevo: sale de los clics de email (email_events) y del recorrido por la web de quien se apuntó (web_steps).
// YouTube no dice quién acaba pagando, así que aquí puede haber gente que ya es miembro.

export const INTERESTED_LABEL = 'Han pulsado «Hazte miembro»';
/** Una fila por suscriptor interesado: cuándo pulsó por última vez, cuántas veces y dónde. */
export const INTERESTED = `SELECT x.subscriber_id, max(x.at) last_at, count(*)::int times, bool_or(x.src = 'email') by_email, bool_or(x.src = 'web') by_web FROM (
    SELECT d.subscriber_id, e.at, 'email' src FROM email_events e JOIN email_deliveries d ON d.id = e.delivery_id WHERE e.type = 'click' AND e.url LIKE '%/join'
    UNION ALL
    SELECT t.subscriber_id, w.at, 'web' FROM web_steps w JOIN web_trails t ON t.id = w.trail WHERE t.subscriber_id IS NOT NULL AND w.kind = 'click' AND w.label LIKE 'Hacerme miembro%') x GROUP BY 1`;
/** Dónde pulsó, en palabras. */
export const whereOf = (r) => r.by_email && r.by_web ? 'en un email y en la web' : r.by_web ? 'en la web' : 'en un email';
