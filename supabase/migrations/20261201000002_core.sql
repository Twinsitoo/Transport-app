-- =====================================================================
-- 0002 · Cœur : entreprises, profils, CRM, numérotation
-- =====================================================================

-- Mise à jour automatique de updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Entreprises
-- ---------------------------------------------------------------------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  legal_form text,                       -- SAS, SARL…
  siret text,
  vat_number text,                       -- FR XX XXXXXXXXX
  ape_code text,
  share_capital numeric(14, 2),
  rcs text,                              -- RCS Lyon B 123 456 789
  address text,
  postal_code text,
  city text,
  country text not null default 'France',
  phone text,
  email text,
  website text,
  logo_path text,
  iban text,
  bic text,
  bank_name text,
  legal_mentions text,                   -- mentions libres en pied de facture
  payment_terms_days int not null default 30,
  late_penalty_rate numeric(5, 2) not null default 10.00,
  default_vat_rate numeric(5, 2) not null default 20.00,
  invoice_prefix text not null default 'F',
  quote_prefix text not null default 'D',
  dormant_stock_days int not null default 60,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger companies_updated_at before update on public.companies
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Profils utilisateurs (1-1 avec auth.users)
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  role public.user_role not null default 'chauffeur',
  full_name text not null default '',
  email text not null,
  phone text,
  avatar_url text,
  is_active boolean not null default true,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_company_idx on public.profiles (company_id);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Clients
-- ---------------------------------------------------------------------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  type public.client_type not null default 'b2b',
  category public.client_category not null default 'autre',
  company_name text,                     -- raison sociale (B2B)
  first_name text,
  last_name text,
  email text,
  phone text,
  siret text,
  vat_number text,
  address text,
  postal_code text,
  city text,
  country text not null default 'France',
  payment_terms_days int,                -- surcharge des conditions de l'entreprise
  notes text,
  tags text[] not null default '{}',
  is_archived boolean not null default false,
  display_name text generated always as (
    coalesce(nullif(company_name, ''), trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clients_name_chk check (coalesce(company_name, last_name, first_name) is not null)
);
create index clients_company_idx on public.clients (company_id);
create index clients_display_name_idx on public.clients (company_id, display_name);
create trigger clients_updated_at before update on public.clients
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Fournisseurs
-- ---------------------------------------------------------------------
create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  category public.supplier_category not null default 'autre',
  name text not null,
  contact_name text,
  email text,
  phone text,
  siret text,
  address text,
  postal_code text,
  city text,
  notes text,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index suppliers_company_idx on public.suppliers (company_id);
create trigger suppliers_updated_at before update on public.suppliers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Numérotation séquentielle sans trou (factures, devis, missions…)
-- ---------------------------------------------------------------------
create table public.number_sequences (
  company_id uuid not null references public.companies (id) on delete cascade,
  doc_type text not null,                -- 'mission' | 'invoice' | 'quote' | 'vehicle'
  year int not null default 0,           -- 0 = séquence continue
  last_value int not null default 0,
  primary key (company_id, doc_type, year)
);

create or replace function public.next_number(p_company uuid, p_doc_type text, p_year int default 0)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v int;
begin
  insert into public.number_sequences as s (company_id, doc_type, year, last_value)
  values (p_company, p_doc_type, p_year, 1)
  on conflict (company_id, doc_type, year)
    do update set last_value = s.last_value + 1
  returning last_value into v;
  return v;
end;
$$;
revoke all on function public.next_number(uuid, text, int) from public, anon, authenticated;
