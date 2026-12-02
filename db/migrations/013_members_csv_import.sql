-- YouTube no da la lista de miembros por API a la mayoría de canales (members.list exige acceso concedido por Google).
-- La lista se sube a mano desde el CSV que exporta YouTube Studio; aquí se guarda cuándo fue la última subida.
ALTER TABLE access_oauth ADD COLUMN IF NOT EXISTS last_import_at timestamptz;
ALTER TABLE access_oauth ADD COLUMN IF NOT EXISTS members_api text;
INSERT INTO access_oauth (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
