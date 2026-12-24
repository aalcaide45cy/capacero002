-- Cambios hechos a mano en el calendario de envíos. Una fila por día: la plantilla fijada, o vacía si ese día no debe salir nada.
CREATE TABLE IF NOT EXISTS email_plan (
  day date PRIMARY KEY,
  template_id bigint REFERENCES email_templates(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_plan_template ON email_plan (template_id);
CREATE INDEX IF NOT EXISTS email_campaigns_template ON email_campaigns (template_id);
