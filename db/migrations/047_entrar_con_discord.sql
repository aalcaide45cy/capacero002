-- «Entrar con Discord»: reconoce a los miembros del canal por el rol que YouTube sincroniza en el servidor de Discord.
-- Las cuentas de Discord no traen email ni cuenta de Google: solo su identificador y su nombre.
ALTER TABLE site_users ALTER COLUMN google_sub DROP NOT NULL;
ALTER TABLE site_users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE site_users ADD COLUMN IF NOT EXISTS discord_id text;
CREATE UNIQUE INDEX IF NOT EXISTS site_users_discord_idx ON site_users (discord_id);

-- Conexión con el servidor (una sola fila). El token del bot va cifrado con ADMIN_ENC_KEY.
-- roles: roles de miembro del servidor, [{id, name, position, level_id}] (level_id null = miembro sin nivel concreto).
-- overrides: nivel elegido a mano en el panel, {rolId: level_id}.
CREATE TABLE IF NOT EXISTS access_discord (
  id smallint PRIMARY KEY CHECK (id = 1),
  bot_token_enc text,
  client_id text,
  guild_id text,
  guild_name text,
  roles jsonb NOT NULL DEFAULT '[]',
  overrides jsonb NOT NULL DEFAULT '{}',
  connected_at timestamptz,
  last_ok_at timestamptz,
  last_error text
);

-- Miembros reconocidos por Discord (solo los que han entrado en la web). Mismas columnas de nivel que yt_members.
CREATE TABLE IF NOT EXISTS discord_members (
  discord_id text PRIMARY KEY,
  display_name text,
  level_ids text[] NOT NULL DEFAULT '{}',
  highest_level_name text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'gone')),
  checked_at timestamptz NOT NULL DEFAULT now(),
  gone_at timestamptz
);
