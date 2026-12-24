-- Cuántas altas confirmadas trae cada frase de la línea de la web. Solo un recuento: no se guarda en la ficha de la persona.
ALTER TABLE newsletter_requests ADD COLUMN IF NOT EXISTS hook text;
CREATE TABLE IF NOT EXISTS newsletter_hooks (
  hook text PRIMARY KEY,
  signups integer NOT NULL DEFAULT 0
);
