-- Acceso a herramientas protegidas por membresía de YouTube (inicio de sesión con Google).
-- Solo crea tablas nuevas; no toca ninguna existente salvo añadir call_links.user_id.

-- Registro de herramientas (editable desde /admin/tools). "path" es la ruta principal; las subrutas heredan el permiso.
CREATE TABLE IF NOT EXISTS access_tools (
  slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9-]{2,40}$'),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  path text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  owner_only boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO access_tools (slug, name, description, path, owner_only, sort_order) VALUES
  ('teleprompter', 'Teleprompter', 'Teleprompter con cámara remota (/tp y sus monitores)', '/tp', false, 10),
  ('editor', 'Editor Markdown', 'Editor de documentos Markdown', '/editor', false, 20),
  ('llamadas', 'Llamadas rápidas', 'Envía números y enlaces del ordenador al iPhone', '/qpush', false, 30),
  ('estadisticas', 'Estadísticas del canal', 'Panel de estadísticas de YouTube (solo propietario)', '/estadisticas', true, 40),
  ('dieta', 'Dieta', 'Módulo personal de dieta (solo propietario)', '/dieta', true, 50)
ON CONFLICT (slug) DO NOTHING;

-- Niveles de membresía del canal (se rellenan al sincronizar). level_id '*' = cualquier miembro, sea cual sea su nivel.
CREATE TABLE IF NOT EXISTS access_levels (
  level_id text PRIMARY KEY,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  synced_at timestamptz
);
INSERT INTO access_levels (level_id, name, sort_order) VALUES ('*', 'Cualquier miembro', -1) ON CONFLICT (level_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS access_level_tools (
  level_id text NOT NULL REFERENCES access_levels(level_id) ON DELETE CASCADE,
  tool_slug text NOT NULL REFERENCES access_tools(slug) ON DELETE CASCADE,
  PRIMARY KEY (level_id, tool_slug)
);

-- Punto de partida: cualquier miembro del canal entra en las tres herramientas abiertas (se cambia desde /admin/tools).
INSERT INTO access_level_tools (level_id, tool_slug) VALUES ('*', 'teleprompter'), ('*', 'editor'), ('*', 'llamadas') ON CONFLICT DO NOTHING;

-- Miembros del canal según la API de YouTube (members.list). status 'gone' = ya no es miembro.
CREATE TABLE IF NOT EXISTS yt_members (
  channel_id text PRIMARY KEY,
  display_name text,
  level_ids text[] NOT NULL DEFAULT '{}',
  highest_level_id text,
  highest_level_name text,
  member_since timestamptz,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'gone')),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  gone_at timestamptz
);

-- Invitados: acceso manual por email de Google (all_tools = todas las herramientas no reservadas al propietario).
CREATE TABLE IF NOT EXISTS access_guests (
  id bigserial PRIMARY KEY,
  email text NOT NULL,
  note text,
  tool_slugs text[] NOT NULL DEFAULT '{}',
  all_tools boolean NOT NULL DEFAULT false,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS access_guests_email_idx ON access_guests (lower(email)) WHERE revoked_at IS NULL;

-- Cuentas de Google que han entrado en la web. channel_id es el canal de YouTube verificado de esa cuenta (si se comprobó).
CREATE TABLE IF NOT EXISTS site_users (
  id bigserial PRIMARY KEY,
  google_sub text NOT NULL UNIQUE,
  email text NOT NULL,
  name text,
  picture text,
  channel_id text,
  is_owner boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);
CREATE INDEX IF NOT EXISTS site_users_channel_idx ON site_users (channel_id);
CREATE INDEX IF NOT EXISTS site_users_email_idx ON site_users (lower(email));

CREATE TABLE IF NOT EXISTS site_sessions (
  id bigserial PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES site_users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  ip text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  revoked_reason text
);
CREATE INDEX IF NOT EXISTS site_sessions_user_idx ON site_sessions (user_id);

-- Conexión OAuth del propietario del canal (una sola fila). El token de refresco va cifrado con ADMIN_ENC_KEY.
CREATE TABLE IF NOT EXISTS access_oauth (
  id smallint PRIMARY KEY CHECK (id = 1),
  refresh_token_enc text,
  account_email text,
  scope text,
  connected_at timestamptz,
  last_sync_at timestamptz,
  last_ok_at timestamptz,
  last_error text,
  last_counts jsonb
);

-- Llamadas rápidas: el enlace queda asociado a la cuenta que lo vinculó, para poder retirarlo si pierde el acceso.
ALTER TABLE call_links ADD COLUMN IF NOT EXISTS user_id bigint;
CREATE INDEX IF NOT EXISTS call_links_user_idx ON call_links (user_id);
