-- Recuentos diarios de cómo se apunta la gente: veces que sale la línea o la ventana, se abre, se escribe, se envía y se confirma. Sin nada que identifique a la persona.
-- step: view, open, fill, sent y confirm cuentan solo a quien aceptó las cookies, para que el porcentaje sea justo; total cuenta todas las altas confirmadas.
CREATE TABLE IF NOT EXISTS newsletter_stats (
  day date NOT NULL,
  place text NOT NULL,
  step text NOT NULL,
  hook text NOT NULL DEFAULT '',
  n integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, place, step, hook)
);
ALTER TABLE newsletter_requests ADD COLUMN IF NOT EXISTS counted boolean NOT NULL DEFAULT false;
-- newsletter_hooks (034) deja de usarse: su recuento pasa a step = 'total'.
INSERT INTO newsletter_stats (day, place, step, hook, n) SELECT (now() AT TIME ZONE 'Europe/Madrid')::date, 'linea', 'total', hook, signups FROM newsletter_hooks ON CONFLICT DO NOTHING;
