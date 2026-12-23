-- La web solo muestra vídeos públicos en YouTube. La sincronización pone yt_public = false en los que pasan a ocultos,
-- privados o eliminados, y lo devuelve a true si vuelven a ser públicos. Es independiente de hidden (decisión manual).
ALTER TABLE videos ADD COLUMN IF NOT EXISTS yt_public boolean NOT NULL DEFAULT true;
-- Copia previa: desde ahora la sincronización refresca también las descripciones con las de YouTube.
CREATE TABLE IF NOT EXISTS videos_descriptions_backup_014 AS SELECT youtube_id, title, description, now() AS saved_at FROM videos;
