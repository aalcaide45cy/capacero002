-- La copia de seguridad se hace con el rol de la web: tiene que poder leer todas las tablas y el contador de cada una.
-- En una base sin ese rol (pruebas) no hace nada.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_web') THEN
    GRANT SELECT ON ALL TABLES IN SCHEMA public TO app_web;
    GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO app_web;
  END IF;
END $$;
