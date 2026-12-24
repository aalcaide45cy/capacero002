-- Una fila por baja, con el motivo si la persona lo quiso dar.
CREATE TABLE IF NOT EXISTS newsletter_bajas (
  id bigserial PRIMARY KEY,
  subscriber_id bigint NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
  reason text,  -- clave de UNSUB_REASONS (core.js); vacío si no eligió ninguno
  comment text,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS newsletter_bajas_at ON newsletter_bajas (at);
