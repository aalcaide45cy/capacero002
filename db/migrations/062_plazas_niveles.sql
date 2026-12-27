-- Plazas de un nivel de miembro con cupo (la oferta para los 100 primeros). Vacío = sin límite. Se cambia en /admin/members.
ALTER TABLE access_levels ADD COLUMN IF NOT EXISTS seats integer CHECK (seats IS NULL OR seats BETWEEN 1 AND 100000);
UPDATE access_levels SET seats = 100 WHERE seats IS NULL AND level_id <> '*' AND (name ILIKE '%PROMO%' OR name ILIKE '%Oferta inicial%');
