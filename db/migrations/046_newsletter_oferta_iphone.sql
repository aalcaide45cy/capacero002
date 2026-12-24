-- En la app de YouTube del iPhone el nivel de 3,99 € sale a 4,99 €. Aviso en la oferta de las tres felicitaciones (aprobado por Alfonso, 24-12-2026).
UPDATE email_templates SET updated_at = now(),
  body = regexp_replace(body, '(«Taller Pro-Oferta inicial»[^\n{]*)', E'\\1\n\n¿Tienes iPhone? En la app sale a 4,99 €. Desde un ordenador, a 3,99 €.')
WHERE yearly IN ('12-24', '12-31', '01-05') AND NOT discarded AND body NOT LIKE '%¿Tienes iPhone?%';

DO $m$ BEGIN
  IF (SELECT count(*) FROM email_templates WHERE yearly IS NOT NULL AND NOT discarded AND body ~ '\{solo \d+\}[^{]*/join\)[^{]*¿Tienes iPhone\?[^{]*\{/solo\}') <> 3 THEN RAISE EXCEPTION 'El aviso del iPhone no ha entrado en las tres felicitaciones'; END IF;
END $m$;
