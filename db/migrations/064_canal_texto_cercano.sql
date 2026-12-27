-- Invitación al canal: texto más cercano, pedido por Alfonso (28-12-2026). Si ya se ha cambiado a mano en el panel, no se toca.
UPDATE email_templates SET updated_at = now(), body = replace(replace(body,
  'Además de estos emails, tengo un canal de YouTube. Ahí te enseño a imprimir mejor, paso a paso y con la impresora delante.',
  '¿Sabías que también nos podemos ver en YouTube? Allí me pongo con la impresora y te enseño, paso a paso, cómo lo hago yo.'),
  'Ya somos más de {suscriptores}. Suscríbete gratis y no te pierdas el próximo truco.',
  'Ya somos más de {suscriptores} y me encantaría que tú también estuvieras. Suscribirte es gratis.')
WHERE kind = 'unica' AND position = 1;
