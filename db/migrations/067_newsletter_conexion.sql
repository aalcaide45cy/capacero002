-- Entre el PR #114 y el #159, un fallo de conexión con el servidor de correo contaba como rechazo y dejaba a la persona fuera de la lista.
-- Vuelven quienes tuvieron ese fallo en su último email. Los rechazos de verdad llevan siempre un código (550, 5.1.1…) y no se tocan.
WITH mal AS (
  SELECT DISTINCT ON (subscriber_id) id, subscriber_id, status, error FROM email_deliveries WHERE status IN ('sent','failed') ORDER BY subscriber_id, attempted_at DESC
), quien AS (
  SELECT id, subscriber_id FROM mal WHERE status = 'failed' AND error ~* 'no responde|connect|socket|time.?out|network|ECONN|TLS' AND error !~ '\m[45]\d\d\M|\m[45]\.\d+\.\d+'
), limpia AS (
  UPDATE email_deliveries d SET bounce = NULL FROM quien WHERE d.id = quien.id
)
UPDATE subscribers s SET status = 'active' FROM quien WHERE s.id = quien.subscriber_id AND s.status = 'bounced';
