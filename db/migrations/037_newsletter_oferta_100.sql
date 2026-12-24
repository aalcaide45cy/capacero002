-- Oferta de los 100 primeros miembros en las felicitaciones, solo estas fiestas (pedido por Alfonso, 24-12-2026).
-- Lo que va entre {solo AAAA} y {/solo} sale únicamente si el email se envía ese año: después, la felicitación vuelve a ser la de siempre.
UPDATE email_templates SET updated_at = now(), body = body || $t$

{solo 2026}PD2: los 100 primeros miembros entran en Taller Pro por **3,99 € al mes**, en lugar de 9,99 €. Me mandas la foto de la pieza que se te resiste y la miramos juntos.

[[Quiero mi sitio]](https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join)

Al abrirlo, elige «Taller Pro-Oferta inicial».{/solo}$t$
WHERE yearly = '12-24' AND NOT discarded AND body NOT LIKE '%{solo %';

UPDATE email_templates SET updated_at = now(),
  subject = 'Feliz {año_nuevo}{solo 2026} (y un sitio para ti en el Taller){/solo}',
  body = replace(body, 'Para {año_nuevo} te deseo salud', $t${solo 2026}Y el año que viene, que no te pelees solo con la impresora.

Otra pieza despegada es otra tarde buscando qué ajuste falla. En el Taller me mandas la foto y lo vemos juntos: tu pieza, tu impresora y tu material.

Los 100 primeros miembros entran por **3,99 € al mes**. Taller Pro cuesta 9,99 €.

- Ayuda con tus fallos en el Discord privado.
- Directos solo para miembros.
- Lo cancelas desde YouTube cuando quieras.

[[Entrar al Taller por 3,99 €]](https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join)

Al abrirlo, elige «Taller Pro-Oferta inicial». Ese precio es solo para los 100 primeros.

{/solo}Para {año_nuevo} te deseo salud$t$)
WHERE yearly = '12-31' AND NOT discarded AND body NOT LIKE '%{solo %';

UPDATE email_templates SET updated_at = now(), body = body || $t$

{solo 2027}PD2: y si este año el regalo te lo haces tú, los 100 primeros miembros entran en Taller Pro por **3,99 € al mes**, en lugar de 9,99 €.

[[Ver si queda sitio]](https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join)

Si ves «Taller Pro-Oferta inicial» en la lista, todavía llegas.{/solo}$t$
WHERE yearly = '01-05' AND NOT discarded AND body NOT LIKE '%{solo %';

DO $m$ BEGIN
  IF (SELECT count(*) FROM email_templates WHERE yearly IS NOT NULL AND NOT discarded AND body LIKE '%{solo 202_}%/join)%{/solo}%') <> 3 THEN RAISE EXCEPTION 'La oferta no ha entrado en las tres felicitaciones'; END IF;
END $m$;
