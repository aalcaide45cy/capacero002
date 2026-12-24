-- Los nombres de los niveles vuelven a ser los de antes (Alfonso los había cambiado sin querer en YouTube, 24-12-2026):
-- el de 1,99 € es «Primera Capa» y el de 3,99 €, «Taller Pro-Oferta inicial». Deshace los nombres de 038 y 044, también en las felicitaciones.
UPDATE email_templates SET updated_at = now(),
  subject = replace(subject, 'Primera Capacero', 'Primera Capa'),
  body = replace(replace(body, 'Fundador-Oferta inicial', 'Taller Pro-Oferta inicial'), 'Primera Capacero', 'Primera Capa')
WHERE subject LIKE '%Primera Capacero%' OR body LIKE '%Fundador-Oferta inicial%' OR body LIKE '%Primera Capacero%';

DO $m$ BEGIN
  IF to_regclass('dm_messages') IS NOT NULL THEN
    UPDATE dm_messages SET updated_at = now(), body = replace(replace(body, 'Fundador-Oferta inicial', 'Taller Pro-Oferta inicial'), 'Primera Capacero', 'Primera Capa')
    WHERE body LIKE '%Fundador-Oferta inicial%' OR body LIKE '%Primera Capacero%';
  END IF;
  IF (SELECT count(*) FROM email_templates WHERE yearly IS NOT NULL AND NOT discarded AND body LIKE '%nivel de 3,99 €%«Taller Pro-Oferta inicial»%{/solo}%') <> 3 THEN RAISE EXCEPTION 'El nombre del nivel no ha entrado en las tres felicitaciones'; END IF;
END $m$;
