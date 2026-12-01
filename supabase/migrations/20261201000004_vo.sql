-- =====================================================================
-- 0004 · Véhicules d'occasion : stock, frais, photos
-- =====================================================================

create table public.vehicles_stock (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  reference text,                        -- VO-0001 (attribué automatiquement)
  status public.vehicle_status not null default 'repere',
  status_changed_at timestamptz not null default now(),

  -- Identification
  make text not null,
  model text not null,
  version text,
  vin text,
  plate text,
  first_registration date,
  year int,
  mileage int,
  energy public.energy_type,
  gearbox public.gearbox_type,
  color text,
  doors int,
  seats int,
  fiscal_power int,                      -- CV fiscaux
  power_hp int,                          -- ch DIN
  co2 int,
  options text[] not null default '{}',

  -- Achat
  spotted_at date,
  source text,                           -- particulier, enchères, reprise…
  source_url text,
  supplier_id uuid references public.suppliers (id) on delete set null,
  purchase_date date,
  purchase_price numeric(12, 2),

  -- Vente
  vat_regime public.vat_regime not null default 'marge',
  target_sale_price numeric(12, 2),      -- prix affiché TTC
  sold_price numeric(12, 2),             -- prix de vente réel TTC
  sold_at date,
  delivered_at date,
  buyer_client_id uuid references public.clients (id) on delete set null,

  -- Annonce
  ad_title text,
  ad_text text,
  ad_generated_at timestamptz,

  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, reference)
);
create index vehicles_company_status_idx on public.vehicles_stock (company_id, status);
create index vehicles_vin_idx on public.vehicles_stock (company_id, vin);
create index vehicles_plate_idx on public.vehicles_stock (company_id, plate);
create trigger vehicles_updated_at before update on public.vehicles_stock
  for each row execute function public.set_updated_at();

-- Référence VO-0001 + horodatage des changements de statut
create or replace function public.vehicles_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.reference is null then
    new.reference := 'VO-' || lpad(public.next_number(new.company_id, 'vehicle')::text, 4, '0');
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.status_changed_at := now();
    if new.status = 'vendu' and new.sold_at is null then
      new.sold_at := current_date;
    end if;
    if new.status = 'livre' and new.delivered_at is null then
      new.delivered_at := current_date;
    end if;
  end if;
  if new.status = 'achete' and new.purchase_date is null then
    new.purchase_date := current_date;
  end if;
  return new;
end;
$$;
create trigger vehicles_before_write before insert or update on public.vehicles_stock
  for each row execute function public.vehicles_before_write();

-- Frais de remise en état (ligne par ligne)
create table public.vehicle_costs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  vehicle_id uuid not null references public.vehicles_stock (id) on delete cascade,
  category public.cost_category not null default 'autre',
  label text not null,
  amount_ht numeric(12, 2) not null check (amount_ht >= 0),
  vat_rate numeric(5, 2) not null default 20.00,
  supplier_id uuid references public.suppliers (id) on delete set null,
  cost_date date not null default current_date,
  document_id uuid references public.documents (id) on delete set null,
  created_at timestamptz not null default now()
);
create index vehicle_costs_vehicle_idx on public.vehicle_costs (vehicle_id);

-- Galerie photos (ordre modifiable par glisser-déposer)
create table public.vehicle_photos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  vehicle_id uuid not null references public.vehicles_stock (id) on delete cascade,
  file_path text not null,               -- chemin dans le bucket « vehicle-photos »
  position int not null default 0,
  is_cover boolean not null default false,
  caption text,
  created_at timestamptz not null default now()
);
create index vehicle_photos_vehicle_idx on public.vehicle_photos (vehicle_id, position);
create unique index vehicle_photos_one_cover on public.vehicle_photos (vehicle_id) where is_cover;
