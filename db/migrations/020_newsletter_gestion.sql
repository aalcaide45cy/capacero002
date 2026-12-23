-- Para manejar muchas plantillas: tema (filtro) y descarte (reversible; una descartada nunca se envía).
ALTER TABLE email_templates ADD COLUMN IF NOT EXISTS topic text NOT NULL DEFAULT '';
ALTER TABLE email_templates ADD COLUMN IF NOT EXISTS discarded boolean NOT NULL DEFAULT false;
UPDATE email_templates SET topic = CASE
  WHEN kind <> 'cola' THEN 'Vídeo nuevo'
  WHEN position IN (9, 16) THEN 'Miembros'
  WHEN position = 1 THEN 'Curso'
  WHEN position IN (4, 11, 13, 15, 17, 18, 20, 21) THEN 'Diseño'
  WHEN position IN (3, 5, 6, 7, 8, 12, 19) THEN 'Laminado'
  WHEN position IN (2, 10, 14) THEN 'Fallos y medidas'
  ELSE topic END WHERE topic = '';
