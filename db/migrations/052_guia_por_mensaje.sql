-- Mensaje privado para quien pide la guía en un reel. {guia} pone el enlace /guia?r=<red>, y cada visita guarda la red de la que viene.
ALTER TABLE guide_visits ADD COLUMN IF NOT EXISTS net text NOT NULL DEFAULT '';

INSERT INTO dm_messages (position, title, hint, body) VALUES
(5, 'Te pide la guía', 'Para quien comenta «guía» en un reel.',
$t$¡Hola, {nombre}! Aquí tienes la guía que me pediste 🎁

{frase}

«¿Por qué ha fallado?»: 10 fallos de impresión 3D y cómo arreglar cada uno. Es gratis.

1. Entra aquí y deja tu nombre y tu email:
{guia}

2. Te llega un email. Confírmalo y te mando la guía.

Si no lo ves, mira en spam. Con ella te llegarán también mis trucos por email, y te das de baja cuando quieras.

¡A por esa impresión perfecta! 💪$t$);
