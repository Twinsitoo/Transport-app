-- =====================================================================
-- 0013 · Trajets pré-ajoutés par le patron, complétés par le conducteur
--
--   completed_at null  : trajet prévu (« à compléter ») — le véhicule peut
--                        encore être vide, le conducteur le renseigne ;
--   completed_at rempli : trajet validé — immatriculation et modèle obligatoires.
-- =====================================================================

alter table public.trips drop constraint if exists trips_vehicle_plate_check;
alter table public.trips drop constraint if exists trips_vehicle_model_check;
alter table public.trips alter column vehicle_plate set default '';
alter table public.trips alter column vehicle_model set default '';

alter table public.trips add column completed_at timestamptz;
update public.trips set completed_at = created_at where completed_at is null;

alter table public.trips add constraint trips_vehicle_when_completed check (
  completed_at is null
  or (length(trim(vehicle_plate)) > 0 and length(trim(vehicle_model)) > 0)
);

create index trips_planned_idx on public.trips (company_id, driver_id) where completed_at is null;
