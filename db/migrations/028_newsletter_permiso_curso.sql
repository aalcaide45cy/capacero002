-- Los de la lista del curso aceptaron al apuntarse, según Alfonso (24-12-2026): se anota así, sin el texto de la casilla de la web.
-- La fecha de alta solo se pone si es propia de la fila; si varias comparten el instante exacto, es la de una carga en bloque.
UPDATE subscribers s SET tracking_note = 'Aceptó al apuntarse al curso, según Alfonso'
  || CASE WHEN (SELECT count(*) FROM subscribers o WHERE o.created_at = s.created_at) = 1 THEN to_char(s.created_at AT TIME ZONE 'Europe/Madrid', '" (alta en el curso: "DD/MM/YYYY")"') ELSE '' END
WHERE s.source LIKE 'lista-espera-curso%' AND s.tracking_ok AND s.tracking_at IS NULL AND s.tracking_note LIKE 'Medido por decisión%';
