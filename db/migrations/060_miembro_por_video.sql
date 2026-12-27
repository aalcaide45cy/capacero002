-- Bajo qué vídeo y en qué botón de la web se pulsa «Hacerme miembro». Solo recuentos por día: ni IP, ni navegador, ni cookies.
-- El total de la web sigue en join_clicks (network = 'web'); esta tabla lo reparte por vídeo.
CREATE TABLE IF NOT EXISTS join_video_clicks (
  day date NOT NULL,
  video text NOT NULL CHECK (video ~ '^[A-Za-z0-9_-]{11}$'),
  place text NOT NULL CHECK (place IN ('bajo', 'cabecera')),
  clicks integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, video, place)
);
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_web') THEN GRANT SELECT, INSERT, UPDATE, DELETE ON join_video_clicks TO app_web; END IF;
END $$;
