-- =====================================================================
-- 0005 · Transport : grille tarifaire, demandes, missions, PV
-- =====================================================================

-- Grille tarifaire paramétrable (une ligne par type de transport)
create table public.pricing_rules (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  transport_type public.transport_type not null,
  label text not null,
  base_price numeric(10, 2) not null default 0,         -- forfait de prise en charge HT
  price_per_km numeric(8, 3) not null default 0,        -- € HT / km
  min_price numeric(10, 2) not null default 0,          -- prix plancher HT
  extra_vehicle_discount_pct numeric(5, 2) not null default 0, -- remise par véhicule supplémentaire
  urgency_multiplier numeric(4, 2) not null default 1.30,
  non_rolling_surcharge numeric(10, 2) not null default 0,     -- véhicule non roulant
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, transport_type)
);
create trigger pricing_rules_updated_at before update on public.pricing_rules
  for each row execute function public.set_updated_at();

-- Demandes de transport (formulaire public ou saisie interne)
create table public.transport_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  source public.request_source not null default 'interne',
  status public.request_status not null default 'nouvelle',
  client_id uuid references public.clients (id) on delete set null,
  -- Coordonnées du demandeur (formulaire public, avant création du client)
  contact_name text,
  contact_company text,
  contact_email text,
  contact_phone text,
  -- Trajet
  pickup_address text not null,
  pickup_lat double precision,
  pickup_lng double precision,
  delivery_address text not null,
  delivery_lat double precision,
  delivery_lng double precision,
  desired_date date,
  transport_type public.transport_type not null default 'porte_voitures',
  vehicles_count int not null default 1 check (vehicles_count > 0),
  vehicles_description text,
  is_urgent boolean not null default false,
  non_rolling boolean not null default false,
  -- Calcul
  distance_km numeric(10, 1),
  duration_min int,
  computed_price_ht numeric(12, 2),
  pricing_details jsonb,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index transport_requests_company_idx on public.transport_requests (company_id, status, created_at desc);
create trigger transport_requests_updated_at before update on public.transport_requests
  for each row execute function public.set_updated_at();

-- Missions
create table public.missions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  number int,                            -- #124 (attribué automatiquement)
  status public.mission_status not null default 'devis',
  status_changed_at timestamptz not null default now(),
  client_id uuid references public.clients (id) on delete set null,
  request_id uuid references public.transport_requests (id) on delete set null,
  vehicle_stock_id uuid references public.vehicles_stock (id) on delete set null, -- rapatriement VO
  transport_type public.transport_type not null default 'porte_voitures',
  is_urgent boolean not null default false,

  pickup_address text not null,
  pickup_city text,
  pickup_lat double precision,
  pickup_lng double precision,
  pickup_contact text,
  pickup_phone text,
  delivery_address text not null,
  delivery_city text,
  delivery_lat double precision,
  delivery_lng double precision,
  delivery_contact text,
  delivery_phone text,

  planned_pickup_at timestamptz,
  planned_delivery_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,

  driver_id uuid references public.drivers (id) on delete set null,
  truck_id uuid references public.trucks (id) on delete set null,

  distance_km numeric(10, 1),
  price_ht numeric(12, 2),
  vat_rate numeric(5, 2) not null default 20.00,

  -- Suivi en direct
  current_lat double precision,
  current_lng double precision,
  last_position_at timestamptz,
  tracking_token uuid not null default gen_random_uuid() unique,

  notes text,
  driver_notes text,
  kanban_order double precision not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number)
);
create index missions_company_status_idx on public.missions (company_id, status);
create index missions_driver_idx on public.missions (driver_id, planned_pickup_at);
create index missions_truck_idx on public.missions (truck_id, planned_pickup_at);
create index missions_client_idx on public.missions (client_id);
create index missions_planned_idx on public.missions (company_id, planned_pickup_at);
create trigger missions_updated_at before update on public.missions
  for each row execute function public.set_updated_at();

create or replace function public.missions_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.number is null then
    new.number := public.next_number(new.company_id, 'mission');
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.status_changed_at := now();
    if new.status = 'enlevee' and new.picked_up_at is null then
      new.picked_up_at := now();
    end if;
    if new.status = 'livree' and new.delivered_at is null then
      new.delivered_at := now();
    end if;
  end if;
  return new;
end;
$$;
create trigger missions_before_write before insert or update on public.missions
  for each row execute function public.missions_before_write();

-- Véhicules transportés dans une mission
create table public.mission_vehicles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  mission_id uuid not null references public.missions (id) on delete cascade,
  make text not null,
  model text,
  plate text,
  vin text,
  color text,
  is_rolling boolean not null default true,
  vehicle_stock_id uuid references public.vehicles_stock (id) on delete set null,
  created_at timestamptz not null default now()
);
create index mission_vehicles_mission_idx on public.mission_vehicles (mission_id);

-- PV d'enlèvement / de livraison
create table public.delivery_reports (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  mission_id uuid not null references public.missions (id) on delete cascade,
  mission_vehicle_id uuid references public.mission_vehicles (id) on delete cascade,
  kind public.report_kind not null default 'livraison',
  -- { front, back, left, right, odometer } → chemins dans le bucket « delivery-reports »
  photos jsonb not null default '{}'::jsonb,
  -- [{ zone, type, severity, note, photo_path }]
  damages jsonb not null default '[]'::jsonb,
  odometer int,
  fuel_level int check (fuel_level between 0 and 100),
  remarks text,
  signer_name text,
  signature_path text,
  signed_at timestamptz,
  pdf_path text,
  driver_id uuid references public.drivers (id) on delete set null,
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index delivery_reports_mission_idx on public.delivery_reports (mission_id);
create trigger delivery_reports_updated_at before update on public.delivery_reports
  for each row execute function public.set_updated_at();
