-- Categorías de los 7 vídeos que quedaban sin ella, aprobadas por Alfonso (25-12-2026).
UPDATE videos v SET extra = coalesce(v.extra, '{}'::jsonb) || jsonb_build_object('category', c.category), updated_at = now()
  FROM (VALUES ('bHd9dfQ8phQ', 'Trucos Rápidos'), ('CfEjVGCQb-U', 'Trucos Rápidos'),
               ('Ui7RFHtZ5Sw', 'Modelado 3D'), ('Rea_rSc-YLw', 'Modelado 3D'),
               ('6TiNBoy1vak', 'Multicolor y AMS'), ('iFPcQDGaElA', 'Multicolor y AMS'),
               ('YGP7mmn7Dg0', 'Fusion 360')) AS c(id, category)
 WHERE v.youtube_id = c.id AND coalesce(v.extra->>'category', '') = '';
