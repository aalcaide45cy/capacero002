-- Nombres reales de los niveles de miembros en YouTube («Fundador Capa Cero» no existe). Solo cambia el nombre.
UPDATE email_templates SET updated_at = now(),
  body = replace(replace(body, '**Fundador Capa Cero** y **Taller Pro**', '**Taller Pro-Oferta inicial** y **Taller Pro**'),
    'el nivel Fundador tiene ahora un precio especial de lanzamiento', 'Taller Pro-Oferta inicial es el precio de lanzamiento')
WHERE body LIKE '%Fundador%';
