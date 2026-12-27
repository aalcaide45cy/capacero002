-- Nombres nuevos de los niveles (decididos por Alfonso, 27-12-2026): «APOYO ☕ - ❌SIN SOPORTE❌» 1,99 €, «SOPORTE POR DISCORD PROMO» 3,99 €,
-- «SOPORTE POR DISCORD» 9,99 € y «SOPORTE DISCORD+YouTube» 49,99 €. Sustituyen a Primera Capa, Taller Pro-Oferta inicial, Taller Pro y Dios del 3D - Mecenas 3D.
-- Donde hay que elegir un nivel sale su nombre exacto; donde «Taller Pro» era el sitio de la ayuda, «el soporte por Discord».
-- Los emails que hablan de los soportes de una pieza dicen «el Taller», para no confundir. «primera capa» en minúscula es la de la impresión: no se toca.
CREATE FUNCTION pg_temp.niveles(t text, sitio text) RETURNS text LANGUAGE plpgsql AS $f$
DECLARE r text[]; reglas text[][] := ARRAY[
  -- Frases que cambian enteras
  ['El nivel Primera Capa es otra cosa\. Sirve', 'El nivel APOYO es otra cosa: no lleva soporte. Sirve'],
  ['el nivel Primera Capa es otra cosa\. Sirve', 'el nivel APOYO es otra cosa: no lleva soporte. Sirve'],
  ['está Primera Capa, el nivel más sencillo\.', 'está APOYO, el nivel más sencillo.'],
  ['Primera Capa es para apoyar\. Cuesta 1,99 € al mes y con eso', 'APOYO es para apoyar, sin soporte. Cuesta 1,99 € al mes y con eso'],
  ['Taller Pro es para resolver\.', 'SOPORTE POR DISCORD es para resolver.'],
  ['Hay además un Taller Pro-Oferta inicial, que es', 'Hay además un SOPORTE POR DISCORD PROMO, que es'],
  ['^Primera Capa o Taller Pro$', '¿Apoyo o soporte?'],
  ['Primera Capa tiene su propio canal', 'APOYO tiene su propio canal'],
  ['se llama Dios del 3D, a 49,99', 'se llama SOPORTE DISCORD+YouTube, a 49,99'],
  ['Con Taller Pro tienes lo que la mayoría busca', 'Con SOPORTE POR DISCORD tienes lo que la mayoría busca'],
  ['^Mecenas: qué cambia$', 'El nivel de 49,99 €: qué cambia'],
  ['^Un mes de Taller Pro contra', 'Un mes de soporte contra'],
  ['es medio Taller Pro\.', 'es la mitad de lo que hacemos en el Taller.'],
  ['Si has escogido Taller Pro,', 'Si has escogido un nivel con soporte,'],
  ['(si|Si) (dudas y )?estás en Taller Pro', '\1 \2tienes soporte por Discord'],
  ['y eres Taller Pro,', 'y tienes soporte por Discord,'],
  ['insignia, emojis y prioridad en los comentarios', 'insignia, emojis y encuestas'], -- la prioridad empieza en el nivel de 3,99 €
  ['emojis del canal, prioridad en los comentarios y un canal', 'emojis del canal, encuestas para miembros y un canal'],
  -- Mensajes privados
  ['Primera Capa \(1,99 €/mes\): apoyas el canal y entras en Discord, sin soporte', 'APOYO ☕ - ❌SIN SOPORTE❌ (1,99 €/mes): apoyas el canal y entras en Discord, pero no te ayudo con tus impresiones'],
  -- Nombres exactos
  ['\*\*Taller Pro\*\*', '**SOPORTE POR DISCORD**'],
  ['Taller Pro ?- ?Oferta inicial', 'SOPORTE POR DISCORD PROMO'],
  ['Dios del 3D ?- ?Mecenas 3D', 'SOPORTE DISCORD+YouTube'],
  ['«Primera Capa»', '«APOYO ☕ - ❌SIN SOPORTE❌»'],
  -- «Taller Pro» como sitio o como tipo de miembro
  ['niveles (de )?Taller Pro\M', 'niveles con soporte'],
  ['Discord de (los miembros )?Taller Pro\M', 'Discord de soporte'],
  ['taller de (los )?(miembros )?Taller Pro\M', '§'],
  ['(miembros?) (de )?Taller Pro\M', '\1 con soporte'],
  ['\ma Taller Pro\M', 'al §'],
  ['\mde Taller Pro\M', 'del §'],
  ['(^|[.!?:]\s+|\n)Taller Pro\M', '\1El §'],
  ['\mTaller Pro\M', 'el §'],
  ['§', sitio], ['por el soporte por Discord', 'por el soporte de Discord']];
BEGIN
  FOREACH r SLICE 1 IN ARRAY reglas LOOP t := regexp_replace(t, r[1], r[2], 'g'); END LOOP;
  RETURN t;
END $f$;
CREATE FUNCTION pg_temp.sitio(b text) RETURNS text LANGUAGE sql AS $f$ SELECT CASE WHEN b ~* '\msoportes?\M' THEN 'Taller' ELSE 'soporte por Discord' END $f$;
CREATE FUNCTION pg_temp.antiguo(t text) RETURNS boolean LANGUAGE sql AS $f$ SELECT t ~ 'Taller Pro|Primera Capa (o|es|tiene|\()|(nivel|está|«)\s?Primera Capa|Dios del 3D|^Mecenas' $f$;

-- Copia de los textos anteriores, por si hay que volver atrás.
CREATE TABLE textos_backup_059 AS SELECT 'email_templates' AS tabla, id, subject, preheader, body FROM email_templates WHERE pg_temp.antiguo(subject) OR pg_temp.antiguo(preheader) OR pg_temp.antiguo(body);
UPDATE email_templates SET updated_at = now(), subject = pg_temp.niveles(subject, pg_temp.sitio(body)), preheader = pg_temp.niveles(preheader, pg_temp.sitio(body)), body = pg_temp.niveles(body, pg_temp.sitio(body))
WHERE pg_temp.antiguo(subject) OR pg_temp.antiguo(preheader) OR pg_temp.antiguo(body);

DO $m$ BEGIN
  -- La copia nocturna se hace con el rol de la web, que tiene que poder leer todas las tablas.
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_web') THEN GRANT SELECT ON textos_backup_059 TO app_web; END IF;
  -- Emails ya creados que aún pueden salir, y la bienvenida de la guía, que es un solo envío al que se va sumando gente. Lo enviado no se toca.
  IF to_regclass('email_campaigns') IS NOT NULL THEN
    UPDATE email_campaigns SET updated_at = now(), subject = pg_temp.niveles(subject, pg_temp.sitio(body)), preheader = pg_temp.niveles(preheader, pg_temp.sitio(body)), body = pg_temp.niveles(body, pg_temp.sitio(body))
    WHERE (status <> 'sent' OR kind IN ('guia1', 'guia2')) AND (pg_temp.antiguo(subject) OR pg_temp.antiguo(preheader) OR pg_temp.antiguo(body));
  END IF;
  IF to_regclass('dm_messages') IS NOT NULL THEN
    INSERT INTO textos_backup_059 SELECT 'dm_messages', id, title, hint, body FROM dm_messages WHERE pg_temp.antiguo(title) OR pg_temp.antiguo(hint) OR pg_temp.antiguo(body);
    UPDATE dm_messages SET updated_at = now(), title = pg_temp.niveles(title, 'soporte por Discord'), hint = pg_temp.niveles(hint, 'soporte por Discord'), body = pg_temp.niveles(body, 'soporte por Discord')
    WHERE pg_temp.antiguo(title) OR pg_temp.antiguo(hint) OR pg_temp.antiguo(body);
  END IF;
  IF to_regclass('web_campaigns') IS NOT NULL THEN
    UPDATE web_campaigns SET updated_at = now(), design = pg_temp.niveles(design::text, 'soporte por Discord')::jsonb WHERE design::text ~ 'Taller Pro|«Primera Capa»|Dios del 3D';
  END IF;
  -- Solo avisa: un texto retocado a mano no debe parar la publicación de la web.
  IF EXISTS (SELECT 1 FROM email_templates WHERE pg_temp.antiguo(subject) OR pg_temp.antiguo(preheader) OR pg_temp.antiguo(body)) THEN RAISE WARNING 'Quedan nombres antiguos en alguna plantilla'; END IF;
END $m$;
