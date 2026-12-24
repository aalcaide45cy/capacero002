-- La visita a /guia de la que viene cada suscriptor. Se guarda mientras siga suscrito (la política de privacidad, apartado 5, avisa de que se guardan los datos de la visita) y se vacía al darse de baja.
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS visit text;
