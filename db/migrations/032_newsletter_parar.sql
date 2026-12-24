-- Un envío en marcha se puede parar y seguir después.
ALTER TABLE email_campaigns DROP CONSTRAINT IF EXISTS email_campaigns_status_check;
ALTER TABLE email_campaigns ADD CONSTRAINT email_campaigns_status_check CHECK (status IN ('draft','sending','paused','sent'));
