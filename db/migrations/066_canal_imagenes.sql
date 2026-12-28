-- Una imagen distinta para cada versión del email del canal, pedido por Alfonso (28-12-2026). Si ya se ha cambiado a mano en el panel, no se toca.
UPDATE email_templates t SET image = v.image, updated_at = now()
FROM (VALUES (2, '/email/canal-fallos.jpg'), (3, '/email/canal-grabando.jpg'), (4, '/email/canal-solo-faltas-tu.jpg'), (5, '/email/canal-espaguetis.jpg')) v(position, image)
WHERE t.kind = 'unica' AND t.family = 'canal' AND t.position = v.position AND t.image = '/email/canal-youtube.jpg';
