-- Copia de cada email tal como salió hacia cada persona (asunto y HTML), para poder verlo después en el panel.
-- Se guarda al enviarlo. Los envíos anteriores no la tienen: el panel los monta de nuevo y lo avisa.
ALTER TABLE email_deliveries ADD COLUMN IF NOT EXISTS sent_subject text;
ALTER TABLE email_deliveries ADD COLUMN IF NOT EXISTS sent_html text;
