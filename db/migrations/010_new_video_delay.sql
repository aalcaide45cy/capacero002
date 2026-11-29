-- Retraso de publicación de vídeos nuevos: los vídeos que detecta la sincronización entran retenidos (delay_hold)
-- y solo se muestran en la web cuando pasan N días desde su fecha de publicación en YouTube
-- (ajuste settings.new_video_delay_days, editable en el panel; 10 por defecto, 0 = inmediato).
-- Los vídeos que ya estaban en la web quedan con delay_hold = false y no se ven afectados.
ALTER TABLE videos ADD COLUMN IF NOT EXISTS delay_hold boolean NOT NULL DEFAULT false;
