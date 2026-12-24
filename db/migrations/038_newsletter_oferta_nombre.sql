-- El nivel de 3,99 € se llama «Fundador-Oferta inicial» y no es Taller Pro (capturas de los niveles de Alfonso, 24-12-2026).
-- Corrige la oferta de las tres felicitaciones: nombre del nivel, precio que tendrá después y ventajas que trae ese nivel.
UPDATE email_templates SET updated_at = now(), body = regexp_replace(body, '\{solo 2026\}PD2:.*?\{/solo\}', $t${solo 2026}PD2: los 100 primeros miembros entran por **3,99 € al mes**. Después, el precio sube a 9,99 €. Y dentro me mandas la foto de la pieza que se te resiste y la miramos juntos.

[[Quiero mi sitio]](https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join)

Al abrirlo, elige el nivel de 3,99 €: «Fundador-Oferta inicial».{/solo}$t$)
WHERE yearly = '12-24' AND NOT discarded;

UPDATE email_templates SET updated_at = now(),
  subject = replace(subject, '(y un sitio para ti en el Taller)', '(y un sitio para ti)'),
  body = regexp_replace(body, '\{solo 2026\}Y el año que viene.*?\{/solo\}', $t${solo 2026}Y el año que viene, que no te pelees solo con la impresora.

Otra pieza despegada es otra tarde buscando qué ajuste falla. Si eres miembro, me mandas la foto y lo vemos juntos: tu pieza, tu impresora y tu material.

Los 100 primeros miembros entran por **3,99 € al mes**. Después, el precio sube a 9,99 €.

- Soporte técnico con tus fallos.
- Vídeos y Shorts exclusivos para miembros.
- Los vídeos nuevos, antes que nadie.
- Prioridad cuando comentas.
- Lo cancelas desde YouTube cuando quieras.

[[Entrar por 3,99 €]](https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join)

Al abrirlo, elige el nivel de 3,99 €: «Fundador-Oferta inicial». Ese precio es solo para los 100 primeros.

{/solo}$t$)
WHERE yearly = '12-31' AND NOT discarded;

UPDATE email_templates SET updated_at = now(), body = regexp_replace(body, '\{solo 2027\}PD2:.*?\{/solo\}', $t${solo 2027}PD2: y si este año el regalo te lo haces tú, los 100 primeros miembros entran por **3,99 € al mes**. Después, el precio sube a 9,99 €.

[[Ver si queda sitio]](https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join)

Si ves el nivel de 3,99 €, «Fundador-Oferta inicial», todavía llegas.{/solo}$t$)
WHERE yearly = '01-05' AND NOT discarded;

DO $m$ BEGIN
  IF (SELECT count(*) FROM email_templates WHERE yearly IS NOT NULL AND NOT discarded AND body LIKE '%Fundador-Oferta inicial%{/solo}%' AND body NOT LIKE '%Taller Pro%') <> 3 THEN RAISE EXCEPTION 'El nombre del nivel no ha entrado en las tres felicitaciones'; END IF;
END $m$;
