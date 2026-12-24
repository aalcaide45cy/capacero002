-- Orden de Alfonso (24-12-2026): enviarle solo a él la felicitación de Navidad de prueba antes de encender los automáticos.
-- Solo hace algo ese día y si existe la felicitación. En una base nueva no hace nada.
DO $m$
DECLARE c bigint; n int;
BEGIN
  IF (now() AT TIME ZONE 'Europe/Madrid')::date <> '2026-12-24' OR NOT EXISTS (SELECT 1 FROM subscribers WHERE 'curso' = ANY(interests)) THEN RETURN; END IF;
  SELECT count(*) INTO n FROM subscribers s WHERE lower(s.email) IN (SELECT lower(email) FROM admin_users) AND s.status = 'active' AND s.consent_marketing AND s.receives;
  IF n <> 1 THEN RAISE EXCEPTION 'La prueba debe ir a una sola persona y son %', n; END IF;
  INSERT INTO email_campaigns (subject, preheader, body, image, template_id, audience, status, started_at)
    SELECT '[Prueba] ' || subject, preheader, replace(body, '{año}', '2026'), image, id, 'sel', 'sending', now() FROM email_templates WHERE yearly = '12-24' AND NOT discarded RETURNING id INTO STRICT c;
  INSERT INTO email_deliveries (campaign_id, subscriber_id)
    SELECT c, s.id FROM subscribers s WHERE lower(s.email) IN (SELECT lower(email) FROM admin_users) AND s.status = 'active' AND s.consent_marketing AND s.receives;
END $m$;
