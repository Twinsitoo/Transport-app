-- =====================================================================
-- 0012 · Journal des trajets et tickets carburant
--
--   trips         : trajets du quotidien (qui, où, quand, véhicule)
--   fuel_tickets  : tickets carburant scannés, rattachés à un trajet
--
-- Le conducteur d'un ticket est TOUJOURS celui de son trajet (trigger) :
-- les tickets de conducteurs différents ne peuvent pas se mélanger.
-- Patron (admin) : tout ; chauffeur : uniquement ses trajets et ses tickets.
-- =====================================================================

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  driver_id uuid not null references public.drivers (id) on delete restrict,
  start_date date not null,
  end_date date,
  departure text not null check (length(trim(departure)) > 0),
  destination text not null check (length(trim(destination)) > 0),
  vehicle_plate text not null check (length(trim(vehicle_plate)) > 0),
  vehicle_model text not null check (length(trim(vehicle_model)) > 0),
  km int check (km >= 0),
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create index trips_company_date_idx on public.trips (company_id, start_date desc);
create index trips_driver_date_idx on public.trips (driver_id, start_date desc);
create trigger trips_updated_at before update on public.trips
  for each row execute function public.set_updated_at();

create table public.fuel_tickets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  trip_id uuid not null references public.trips (id) on delete cascade,
  driver_id uuid not null references public.drivers (id) on delete restrict,
  ticket_date date not null,
  amount_ttc numeric(10, 2) not null check (amount_ttc >= 0),
  liters numeric(8, 2) check (liters >= 0),
  station text,
  fuel_type text,
  -- Scan recadré et nettoyé, bucket privé « fuel-tickets » : <entreprise>/<conducteur>/<fichier>
  image_path text not null,
  -- Lecture automatique (n8n / IA) : montant lu, pour contrôle du montant saisi
  ocr_status text check (ocr_status in ('pending', 'done', 'error')),
  ocr_amount numeric(10, 2),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index fuel_tickets_trip_idx on public.fuel_tickets (trip_id);
create index fuel_tickets_driver_date_idx on public.fuel_tickets (driver_id, ticket_date desc);
create trigger fuel_tickets_updated_at before update on public.fuel_tickets
  for each row execute function public.set_updated_at();

-- Le ticket hérite de l'entreprise et du conducteur de son trajet.
create or replace function public.fuel_ticket_from_trip()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_trip record;
begin
  select company_id, driver_id into v_trip from public.trips where id = new.trip_id;
  if not found then
    raise exception 'Trajet introuvable';
  end if;
  new.company_id := v_trip.company_id;
  new.driver_id := v_trip.driver_id;
  return new;
end;
$$;
create trigger fuel_tickets_from_trip before insert or update of trip_id, driver_id, company_id on public.fuel_tickets
  for each row execute function public.fuel_ticket_from_trip();

-- Changement de conducteur d'un trajet : ses tickets suivent.
create or replace function public.trip_driver_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.fuel_tickets set driver_id = new.driver_id where trip_id = new.id;
  return null;
end;
$$;
create trigger trips_driver_changed after update of driver_id on public.trips
  for each row when (old.driver_id is distinct from new.driver_id)
  execute function public.trip_driver_changed();

-- ---------------------------------------------------------------------
-- Sécurité
-- ---------------------------------------------------------------------
alter table public.trips enable row level security;
alter table public.fuel_tickets enable row level security;
grant select, insert, update, delete on public.trips, public.fuel_tickets to authenticated;

create policy trips_staff on public.trips for all to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')))
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')));

create policy trips_driver on public.trips for all to authenticated
  using (company_id = (select public.auth_company_id()) and driver_id = (select public.auth_driver_id()))
  with check (company_id = (select public.auth_company_id()) and driver_id = (select public.auth_driver_id()));

create policy fuel_tickets_staff on public.fuel_tickets for all to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')))
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')));

create policy fuel_tickets_driver on public.fuel_tickets for all to authenticated
  using (company_id = (select public.auth_company_id()) and driver_id = (select public.auth_driver_id()))
  with check (company_id = (select public.auth_company_id()) and driver_id = (select public.auth_driver_id()));

-- Stockage des scans : <entreprise>/<conducteur>/<fichier>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('fuel-tickets', 'fuel-tickets', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Tickets carburant : patron et conducteur" on storage.objects for all to authenticated
  using (bucket_id = 'fuel-tickets'
         and (storage.foldername(name))[1] = (select public.auth_company_id())::text
         and ((select public.has_role('exploitant'))
              or (storage.foldername(name))[2] = (select public.auth_driver_id())::text))
  with check (bucket_id = 'fuel-tickets'
              and (storage.foldername(name))[1] = (select public.auth_company_id())::text
              and ((select public.has_role('exploitant'))
                   or (storage.foldername(name))[2] = (select public.auth_driver_id())::text));

-- ---------------------------------------------------------------------
-- Automatisation : lecture automatique des tickets
-- ---------------------------------------------------------------------
create or replace function public.setup_company_fuel_defaults()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.automations (company_id, key, name, description, trigger_label, category, config) values
    (new.id, 'fuel_ticket_ocr', 'Lecture des tickets carburant',
     'Lit le ticket scanné (montant, litres, station) pour contrôler la saisie du conducteur.',
     'Ticket carburant scanné', 'flotte', '{}')
  on conflict (company_id, key) do nothing;
  return null;
end;
$$;
create trigger companies_setup_fuel after insert on public.companies
  for each row execute function public.setup_company_fuel_defaults();

insert into public.automations (company_id, key, name, description, trigger_label, category, config)
select id, 'fuel_ticket_ocr', 'Lecture des tickets carburant',
       'Lit le ticket scanné (montant, litres, station) pour contrôler la saisie du conducteur.',
       'Ticket carburant scanné', 'flotte', '{}'
from public.companies
on conflict (company_id, key) do nothing;
