-- Decidido por Alfonso (26-12-2026): no se ofrecen directos a los miembros. Fuera esa promesa de las plantillas; el resto del texto no cambia.
UPDATE email_templates SET updated_at = now(), body = replace(replace(replace(replace(body,
  ' También hay directos solo para miembros.', ''),
  E'\n- Directos solo para miembros.', ''),
  'La ayuda con fotos y los directos van en los niveles Taller Pro.', 'La ayuda con fotos va en los niveles Taller Pro.'),
  'te lo enseño en directo sobre tu pieza', 'te lo enseño sobre tu pieza')
WHERE body ~* 'directos solo para miembros|los directos van en los niveles|enseño en directo';
UPDATE email_templates SET updated_at = now(), subject = 'Dentro del taller hay dos cosas'
WHERE subject = 'Dentro del taller hay tres cosas' AND body !~* 'directos';
-- Este trata entero de los directos: se descarta (se puede recuperar en Plantillas).
UPDATE email_templates SET updated_at = now(), discarded = true WHERE kind = 'cola' AND subject = 'El directo de miembros';
