-- Cada herramienta tiene un modo de acceso que decide el administrador: 'admin' (solo propietario), 'members' (miembros según nivel
-- e invitados) o 'public' (cualquiera). Por defecto TODAS pasan a 'admin' hasta que se asignen desde /admin/tools.
ALTER TABLE access_tools ADD COLUMN IF NOT EXISTS access text NOT NULL DEFAULT 'admin';
ALTER TABLE access_tools DROP CONSTRAINT IF EXISTS access_tools_access_check;
ALTER TABLE access_tools ADD CONSTRAINT access_tools_access_check CHECK (access IN ('admin', 'members', 'public'));
-- El punto de partida de la migración 011 lo puso este desarrollo, no el administrador: se retira.
DELETE FROM access_level_tools WHERE level_id = '*' AND tool_slug IN ('teleprompter', 'editor', 'llamadas');
UPDATE access_tools SET access = 'admin';
