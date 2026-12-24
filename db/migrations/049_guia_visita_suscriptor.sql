-- La visita a /guia de la que viene cada suscriptor. Se guarda mientras siga suscrito (lo dice la política de privacidad) y se vacía al darse de baja.
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS visit text;
