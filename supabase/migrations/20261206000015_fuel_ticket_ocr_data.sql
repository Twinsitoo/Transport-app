-- =====================================================================
-- 0015 · Lecture IA des tickets carburant
-- Les lignes imprimées du ticket (lues par Claude au moment du scan)
-- servent à retranscrire fidèlement le ticket dans le PDF.
-- =====================================================================

alter table public.fuel_tickets add column if not exists ocr_data jsonb;
