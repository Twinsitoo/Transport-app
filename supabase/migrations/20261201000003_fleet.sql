-- =====================================================================
-- 0003 · Flotte : chauffeurs, porteurs, absences, documents
-- =====================================================================

create table public.drivers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  profile_id uuid unique references public.profiles (id) on delete set null,  -- compte de connexion
  first_name text not null,
  last_name text not null,
  email text,
  phone text,
  birth_date date,
  hired_at date,
  license_number text,
  license_categories text[] not null default '{}',   -- B, C, CE…
  license_expiry date,
  fimo_fco_expiry date,
  medical_expiry date,
  driver_card_number text,
  driver_card_expiry date,
  status public.driver_status not null default 'actif',
  color text not null default '#22d3ee',              -- couleur dans le planning
  notes text,
  full_name text generated always as (first_name || ' ' || last_name) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index drivers_company_idx on public.drivers (company_id);
create trigger drivers_updated_at before update on public.drivers
  for each row execute function public.set_updated_at();

create table public.trucks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null,                    -- « Porteur 1 », « Iveco plateau »…
  type public.truck_type not null default 'porte_voitures',
  plate text not null,
  brand text,
  model text,
  capacity int not null default 1,       -- nombre de véhicules transportables
  mileage int,
  ct_expiry date,
  insurance_expiry date,
  next_service_date date,
  next_service_km int,
  tachograph_expiry date,
  status public.truck_status not null default 'disponible',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, plate)
);
create index trucks_company_idx on public.trucks (company_id);
create trigger trucks_updated_at before update on public.trucks
  for each row execute function public.set_updated_at();

create table public.driver_absences (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  driver_id uuid not null references public.drivers (id) on delete cascade,
  start_date date not null,
  end_date date not null,
  reason public.absence_reason not null default 'conges',
  notes text,
  created_at timestamptz not null default now(),
  constraint absence_dates_chk check (end_date >= start_date)
);
create index driver_absences_driver_idx on public.driver_absences (driver_id, start_date);

-- Documents (polymorphes) : permis, carte grise, CT, assurance, factures…
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  entity_type public.document_entity not null,
  entity_id uuid not null,
  doc_type text not null,                -- 'permis', 'fimo', 'carte_grise', 'ct', 'assurance', 'facture_achat'…
  label text,
  file_path text not null,               -- chemin dans le bucket « documents »
  mime_type text,
  size_bytes bigint,
  issued_at date,
  expires_at date,
  ocr_data jsonb,                        -- résultat de la lecture IA
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index documents_entity_idx on public.documents (company_id, entity_type, entity_id);
create index documents_expiry_idx on public.documents (company_id, expires_at) where expires_at is not null;
