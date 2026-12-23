-- Los dos emails de la membresía llevan al vídeo que la explica. La mención en los demás la añade la web al final (se quita en Envíos),
-- así que se retiran las que estaban escritas a mano. Solo se cambian frases exactas, para respetar lo editado en el panel.
UPDATE email_templates SET youtube_id = 'skuAHe8m0oQ', updated_at = now(),
  body = replace(body, '[[Ver los niveles]](https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join)', E'Te lo cuento en 51 segundos. Debajo del vídeo tienes el botón «Unirme»:\n\n{video}')
WHERE kind = 'cola' AND position = 9 AND body LIKE '%[[Ver los niveles]]%';
UPDATE email_templates SET youtube_id = 'skuAHe8m0oQ', updated_at = now(),
  body = replace(body, '[[Hazte miembro]](https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join)', E'En este vídeo te explico cómo va. Dura 51 segundos, y debajo tienes el botón «Unirme»:\n\n{video}')
WHERE kind = 'cola' AND position = 16 AND body LIKE '%[[Hazte miembro]]%';
UPDATE email_templates SET updated_at = now(),
  body = replace(body, E'¿Quieres que mire tu caso concreto? Eso lo hago con los miembros. Si te interesa, [hazte miembro del canal](https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join).\n\n', '')
WHERE kind = 'video1' AND body LIKE '%¿Quieres que mire tu caso concreto?%';
UPDATE email_templates SET updated_at = now(),
  body = replace(body, 'PD2: ¿hay una pieza que se te resiste? Para mirar casos concretos están los miembros. Si te interesa, [hazte miembro del canal](https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join).', 'PD2: si te sirve, [suscríbete al canal](https://www.youtube.com/@CapaCero0?sub_confirmation=1).')
WHERE kind = 'cola' AND position = 6;
