-- Nombres de los niveles según las capturas de Alfonso (24-12-2026): el de 1,99 € es «Primera Capacero» y el de 3,99 €, «Fundador-Oferta inicial».
-- Va después de las tandas (041 a 043) porque dos de sus plantillas llevan el nombre antiguo. No toca las felicitaciones.
UPDATE email_templates SET updated_at = now(),
  subject = regexp_replace(subject, '^Primera Capa o Taller Pro$', 'Primera Capacero o Taller Pro'),
  body = regexp_replace(
    replace(replace(replace(body,
      'Taller Pro-Oferta inicial. Es el precio de lanzamiento de Taller Pro.', 'Fundador-Oferta inicial. Es el precio de lanzamiento.'),
      'Taller Pro-Oferta inicial', 'Fundador-Oferta inicial'),
      'solo para los niveles de Taller Pro en adelante', 'para los niveles de Fundador-Oferta inicial en adelante'),
    '(nivel |está )?Primera Capa(?= (es|tiene) |, el nivel)', '\1Primera Capacero', 'g')
WHERE yearly IS NULL AND (body LIKE '%Taller Pro-Oferta inicial%' OR body LIKE '%niveles de Taller Pro en adelante%' OR body ~ 'Primera Capa( (es|tiene) |, el nivel)');

DO $m$ BEGIN
  IF to_regclass('dm_messages') IS NOT NULL THEN
    UPDATE dm_messages SET updated_at = now(), body = replace(replace(body, 'Taller Pro-Oferta inicial', 'Fundador-Oferta inicial'), 'Primera Capa (1,99', 'Primera Capacero (1,99')
    WHERE body LIKE '%Taller Pro-Oferta inicial%' OR body LIKE '%Primera Capa (1,99%';
  END IF;
END $m$;
