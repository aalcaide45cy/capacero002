-- Lecciones que faltaban en el «Curso BambuStudio» (lista de Alfonso, 25-12-2026). Las demás ya estaban y los próximos vídeos entran solos (assignCourseCategory).
UPDATE videos SET extra = coalesce(extra, '{}'::jsonb) || '{"category":"Curso BambuStudio"}'::jsonb, updated_at = now()
 WHERE youtube_id IN ('ozlbqVkcinE', 'mzItWgN4a5c', '3BtSMuvl8BQ', 'AeOtwvvEv7Q');
