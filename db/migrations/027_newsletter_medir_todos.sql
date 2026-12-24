-- Decisión del administrador (24-12-2026): medir también a quienes ya estaban y a los importados.
-- No aceptaron la casilla, así que no se anota fecha ni aceptación. Quien lo retiró o se dio de baja sigue sin medirse.
UPDATE subscribers SET tracking_ok = true, tracking_note = 'Medido por decisión del administrador, sin aceptación de la persona'
WHERE status = 'active' AND NOT tracking_ok AND tracking_at IS NULL AND tracking_note IS NULL;
