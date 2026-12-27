-- Precio al mes de cada nivel de miembro, en céntimos. YouTube no lo da: se escribe en /admin/members y sirve para estimar lo que pagan los miembros.
ALTER TABLE access_levels ADD COLUMN IF NOT EXISTS price_cents integer CHECK (price_cents IS NULL OR price_cents BETWEEN 0 AND 100000);
-- Punto de partida con los precios vigentes (27-12-2026), por el nombre nuevo o el anterior. Se cambian en el panel.
UPDATE access_levels SET price_cents = CASE
    WHEN name ILIKE '%PROMO%' OR name ILIKE '%Oferta inicial%' THEN 399
    WHEN name ILIKE '%DISCORD+YouTube%' OR name ILIKE '%Dios del 3D%' THEN 4999
    WHEN name ILIKE 'APOYO%' OR name ILIKE 'Primera Capa%' THEN 199
    WHEN name ILIKE 'SOPORTE POR DISCORD' OR name ILIKE 'Taller Pro' THEN 999 END
  WHERE price_cents IS NULL AND level_id <> '*';
