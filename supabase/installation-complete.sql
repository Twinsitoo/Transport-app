-- Ares Motors : installation complète de la base (toutes les migrations, dans l'ordre).
-- À coller en une fois dans Supabase → SQL Editor → New query → Run.

-- ===== 20261201000001_enums.sql =====
-- =====================================================================
-- 0001 · Types énumérés
-- =====================================================================

create type public.user_role as enum ('admin', 'exploitant', 'chauffeur', 'commercial_vo');

-- CRM
create type public.client_type as enum ('b2b', 'b2c');
create type public.client_category as enum ('concession', 'loueur', 'garage', 'particulier', 'marchand', 'autre');
create type public.supplier_category as enum ('garage', 'carrossier', 'controle_technique', 'encheres', 'transporteur', 'nettoyage', 'autre');

-- Flotte
create type public.driver_status as enum ('actif', 'inactif');
create type public.truck_type as enum ('plateau', 'porte_voitures', 'fourgon');
create type public.truck_status as enum ('disponible', 'en_mission', 'maintenance', 'hors_service');
create type public.document_entity as enum ('driver', 'truck', 'vehicle', 'client', 'supplier', 'mission', 'company');
create type public.absence_reason as enum ('conges', 'maladie', 'formation', 'autre');

-- Transport
create type public.transport_type as enum ('plateau', 'porte_voitures', 'chauffeur');
create type public.request_source as enum ('public', 'interne');
create type public.request_status as enum ('nouvelle', 'devis_envoye', 'acceptee', 'refusee', 'convertie');
create type public.mission_status as enum (
  'devis', 'confirmee', 'planifiee', 'enlevee', 'en_transit', 'livree', 'facturee', 'annulee'
);
create type public.report_kind as enum ('enlevement', 'livraison');

-- Véhicules d'occasion
create type public.vehicle_status as enum (
  'repere', 'achete', 'en_preparation', 'en_vente', 'reserve', 'vendu', 'livre'
);
create type public.energy_type as enum ('essence', 'diesel', 'hybride', 'hybride_rechargeable', 'electrique', 'gpl', 'autre');
create type public.gearbox_type as enum ('manuelle', 'automatique');
create type public.cost_category as enum (
  'transport', 'reparation', 'carrosserie', 'pneumatiques', 'controle_technique', 'nettoyage', 'administratif', 'autre'
);

-- Facturation
create type public.vat_regime as enum ('normal', 'marge');
create type public.quote_status as enum ('brouillon', 'envoye', 'accepte', 'refuse', 'expire');
create type public.invoice_kind as enum ('transport', 'vente_vo', 'autre');
create type public.invoice_status as enum ('brouillon', 'envoyee', 'payee', 'en_retard', 'annulee');
create type public.payment_method as enum ('virement', 'carte', 'cheque', 'especes', 'prelevement', 'autre');

-- Automatisations
create type public.run_status as enum ('success', 'error');

-- ===== 20261201000002_core.sql =====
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

-- ===== 20261201000003_fleet.sql =====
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

-- ===== 20261201000004_vo.sql =====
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

-- ===== 20261201000005_transport.sql =====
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

-- ===== 20261201000006_billing.sql =====
-- =====================================================================
-- 0006 · Facturation : devis, factures, lignes, paiements
-- =====================================================================

-- ---------------------------------------------------------------------
-- Devis
-- ---------------------------------------------------------------------
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  number text,                           -- D-2026-0001 (attribué à l'envoi)
  status public.quote_status not null default 'brouillon',
  client_id uuid references public.clients (id) on delete set null,
  request_id uuid references public.transport_requests (id) on delete set null,
  mission_id uuid references public.missions (id) on delete set null,
  issue_date date not null default current_date,
  valid_until date not null default (current_date + 30),
  total_ht numeric(12, 2) not null default 0,
  total_vat numeric(12, 2) not null default 0,
  total_ttc numeric(12, 2) not null default 0,
  notes text,
  pdf_path text,
  sent_at timestamptz,
  accepted_at timestamptz,
  reminder_count int not null default 0,
  last_reminder_at timestamptz,
  public_token uuid not null default gen_random_uuid() unique,  -- lien d'acceptation
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number)
);
create index quotes_company_idx on public.quotes (company_id, status, issue_date desc);
create trigger quotes_updated_at before update on public.quotes
  for each row execute function public.set_updated_at();

create table public.quote_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  quote_id uuid not null references public.quotes (id) on delete cascade,
  position int not null default 0,
  label text not null,
  description text,
  quantity numeric(10, 2) not null default 1,
  unit_price_ht numeric(12, 2) not null default 0,
  vat_rate numeric(5, 2) not null default 20.00,
  total_ht numeric(12, 2) generated always as (round(quantity * unit_price_ht, 2)) stored
);
create index quote_lines_quote_idx on public.quote_lines (quote_id, position);

-- ---------------------------------------------------------------------
-- Factures
-- ---------------------------------------------------------------------
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  number text,                           -- F-2026-0001 (attribué à l'émission, sans trou)
  kind public.invoice_kind not null default 'transport',
  status public.invoice_status not null default 'brouillon',
  vat_regime public.vat_regime not null default 'normal',
  client_id uuid references public.clients (id) on delete set null,
  mission_id uuid references public.missions (id) on delete set null,
  vehicle_id uuid references public.vehicles_stock (id) on delete set null,
  quote_id uuid references public.quotes (id) on delete set null,
  issue_date date not null default current_date,
  due_date date not null default (current_date + 30),
  total_ht numeric(12, 2) not null default 0,
  total_vat numeric(12, 2) not null default 0,
  total_ttc numeric(12, 2) not null default 0,
  amount_paid numeric(12, 2) not null default 0,
  paid_at date,
  sent_at timestamptz,
  pdf_path text,
  reminder_count int not null default 0,
  last_reminder_at timestamptz,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number)
);
create index invoices_company_idx on public.invoices (company_id, status, issue_date desc);
create index invoices_client_idx on public.invoices (client_id);
create index invoices_mission_idx on public.invoices (mission_id);
create index invoices_vehicle_idx on public.invoices (vehicle_id);
create trigger invoices_updated_at before update on public.invoices
  for each row execute function public.set_updated_at();

create table public.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  position int not null default 0,
  label text not null,
  description text,
  quantity numeric(10, 2) not null default 1,
  unit_price_ht numeric(12, 2) not null default 0,
  vat_rate numeric(5, 2) not null default 20.00,
  total_ht numeric(12, 2) generated always as (round(quantity * unit_price_ht, 2)) stored
);
create index invoice_lines_invoice_idx on public.invoice_lines (invoice_id, position);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  method public.payment_method not null default 'virement',
  paid_at date not null default current_date,
  reference text,
  notes text,
  created_at timestamptz not null default now()
);
create index payments_invoice_idx on public.payments (invoice_id);

-- ---------------------------------------------------------------------
-- Numérotation : attribuée quand le document quitte l'état brouillon
-- ---------------------------------------------------------------------
create or replace function public.assign_document_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prefix text;
  v_year int := extract(year from coalesce(new.issue_date, current_date))::int;
  v_type text := case tg_table_name when 'invoices' then 'invoice' else 'quote' end;
begin
  if new.number is null and new.status::text <> 'brouillon' then
    select case v_type when 'invoice' then invoice_prefix else quote_prefix end
      into v_prefix
      from public.companies where id = new.company_id;
    new.number := v_prefix || '-' || v_year || '-'
      || lpad(public.next_number(new.company_id, v_type, v_year)::text, 4, '0');
  end if;
  return new;
end;
$$;
create trigger invoices_number before insert or update on public.invoices
  for each row execute function public.assign_document_number();
create trigger quotes_number before insert or update on public.quotes
  for each row execute function public.assign_document_number();

-- ---------------------------------------------------------------------
-- Recalcul des totaux à partir des lignes
-- (TVA sur marge : les lignes sont saisies avec vat_rate = 0, la TVA
--  n'apparaît pas sur la facture — art. 297 A du CGI)
-- ---------------------------------------------------------------------
create or replace function public.recompute_document_totals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if tg_table_name = 'invoice_lines' then
    v_id := coalesce(new.invoice_id, old.invoice_id);
    update public.invoices i set
      total_ht = t.ht, total_vat = t.vat, total_ttc = t.ht + t.vat
    from (
      select coalesce(sum(total_ht), 0) as ht,
             coalesce(sum(round(total_ht * vat_rate / 100, 2)), 0) as vat
      from public.invoice_lines where invoice_id = v_id
    ) t
    where i.id = v_id;
  else
    v_id := coalesce(new.quote_id, old.quote_id);
    update public.quotes q set
      total_ht = t.ht, total_vat = t.vat, total_ttc = t.ht + t.vat
    from (
      select coalesce(sum(total_ht), 0) as ht,
             coalesce(sum(round(total_ht * vat_rate / 100, 2)), 0) as vat
      from public.quote_lines where quote_id = v_id
    ) t
    where q.id = v_id;
  end if;
  return null;
end;
$$;
create trigger invoice_lines_totals after insert or update or delete on public.invoice_lines
  for each row execute function public.recompute_document_totals();
create trigger quote_lines_totals after insert or update or delete on public.quote_lines
  for each row execute function public.recompute_document_totals();

-- ---------------------------------------------------------------------
-- Paiements → montant réglé et statut « payée »
-- ---------------------------------------------------------------------
create or replace function public.recompute_invoice_paid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := coalesce(new.invoice_id, old.invoice_id);
  v_paid numeric(12, 2);
  v_last date;
begin
  select coalesce(sum(amount), 0), max(paid_at) into v_paid, v_last
    from public.payments where invoice_id = v_id;

  update public.invoices set
    amount_paid = v_paid,
    paid_at = case when v_paid >= total_ttc and total_ttc > 0 then v_last else null end,
    status = case
      when v_paid >= total_ttc and total_ttc > 0 then 'payee'::public.invoice_status
      when status = 'payee' then
        case when due_date < current_date then 'en_retard'::public.invoice_status
             else 'envoyee'::public.invoice_status end
      else status
    end
  where id = v_id;
  return null;
end;
$$;
create trigger payments_recompute after insert or update or delete on public.payments
  for each row execute function public.recompute_invoice_paid();

-- ---------------------------------------------------------------------
-- Mission livrée → facture de transport créée automatiquement (brouillon)
-- La finalisation et l'envoi passent par l'automatisation « mission_delivered ».
-- ---------------------------------------------------------------------
create or replace function public.create_invoice_on_delivery()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice uuid;
  v_terms int;
  v_label text;
begin
  if new.status = 'livree' and old.status is distinct from 'livree' and new.price_ht is not null
     and not exists (select 1 from public.invoices where mission_id = new.id and status <> 'annulee') then

    select coalesce(c.payment_terms_days, co.payment_terms_days)
      into v_terms
      from public.companies co
      left join public.clients c on c.id = new.client_id
      where co.id = new.company_id;

    v_label := 'Transport mission #' || new.number || ' — '
      || coalesce(new.pickup_city, new.pickup_address) || ' → '
      || coalesce(new.delivery_city, new.delivery_address);

    insert into public.invoices (company_id, kind, status, client_id, mission_id, due_date, notes)
    values (new.company_id, 'transport', 'brouillon', new.client_id, new.id,
            current_date + coalesce(v_terms, 30), 'Facture générée automatiquement à la livraison.')
    returning id into v_invoice;

    insert into public.invoice_lines (company_id, invoice_id, position, label, quantity, unit_price_ht, vat_rate)
    values (new.company_id, v_invoice, 0, v_label, 1, new.price_ht, new.vat_rate);
  end if;
  return new;
end;
$$;
create trigger missions_invoice_on_delivery after update of status on public.missions
  for each row execute function public.create_invoice_on_delivery();

-- ===== 20261201000007_automations.sql =====
-- =====================================================================
-- 0007 · Automatisations, journal, fil d'activité, initialisation
-- =====================================================================

create table public.automations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  key text not null,                     -- identifiant stable utilisé par triggerAutomation()
  name text not null,
  description text not null default '',
  trigger_label text not null default '',
  category text not null default 'transport',  -- transport | vo | facturation | flotte | reporting
  webhook_url text,                      -- surcharge de la variable d'environnement
  is_active boolean not null default false,
  config jsonb not null default '{}'::jsonb,  -- ex. { "days": [3, 7] }
  last_run_at timestamptz,
  last_status public.run_status,
  run_count int not null default 0,
  error_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, key)
);
create trigger automations_updated_at before update on public.automations
  for each row execute function public.set_updated_at();

create table public.automation_logs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  automation_id uuid not null references public.automations (id) on delete cascade,
  status public.run_status not null,
  source text not null default 'app',    -- app | cron | n8n-callback | manuel
  entity_type text,
  entity_id uuid,
  payload jsonb,
  response jsonb,
  http_status int,
  duration_ms int,
  error text,
  created_at timestamptz not null default now()
);
create index automation_logs_automation_idx on public.automation_logs (automation_id, created_at desc);
create index automation_logs_company_idx on public.automation_logs (company_id, created_at desc);

-- Mise à jour des compteurs à chaque exécution journalisée
create or replace function public.automation_log_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.automations set
    last_run_at = new.created_at,
    last_status = new.status,
    run_count = run_count + 1,
    error_count = error_count + (case when new.status = 'error' then 1 else 0 end)
  where id = new.automation_id;
  return null;
end;
$$;
create trigger automation_logs_after_insert after insert on public.automation_logs
  for each row execute function public.automation_log_after_insert();

-- ---------------------------------------------------------------------
-- Fil d'activité (diffusé en temps réel)
-- ---------------------------------------------------------------------
create table public.activity_feed (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  type text not null,                    -- mission_status | vehicle_status | invoice_paid | …
  entity_type text,
  entity_id uuid,
  title text not null,
  amount numeric(12, 2),
  tone text not null default 'neutral',  -- transport | vo | success | danger | neutral
  actor_id uuid references public.profiles (id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index activity_feed_company_idx on public.activity_feed (company_id, created_at desc);

-- Mission : changement de statut
create or replace function public.activity_on_mission_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_label text;
begin
  if new.status is distinct from old.status then
    v_label := case new.status
      when 'confirmee' then 'confirmée'
      when 'planifiee' then 'planifiée'
      when 'enlevee' then 'enlevée'
      when 'en_transit' then 'en transit'
      when 'livree' then 'livrée'
      when 'facturee' then 'facturée'
      when 'annulee' then 'annulée'
      else new.status::text
    end;
    insert into public.activity_feed (company_id, type, entity_type, entity_id, title, amount, tone, actor_id, metadata)
    values (
      new.company_id, 'mission_status', 'mission', new.id,
      'Mission #' || new.number || ' ' || v_label,
      case when new.status = 'livree' then new.price_ht end,
      case when new.status = 'livree' then 'success' when new.status = 'annulee' then 'danger' else 'transport' end,
      auth.uid(),
      jsonb_build_object('from', old.status, 'to', new.status)
    );
  end if;
  return null;
end;
$$;
create trigger missions_activity after update of status on public.missions
  for each row execute function public.activity_on_mission_status();

-- Véhicule VO : changement de statut (avec marge à la vente)
create or replace function public.activity_on_vehicle_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_costs numeric(12, 2);
  v_margin numeric(12, 2);
  v_name text := new.make || ' ' || new.model;
  v_title text;
begin
  if new.status is distinct from old.status then
    if new.status = 'vendu' then
      select coalesce(sum(amount_ht), 0) into v_costs from public.vehicle_costs where vehicle_id = new.id;
      v_margin := coalesce(new.sold_price, new.target_sale_price, 0) - coalesce(new.purchase_price, 0) - v_costs;
      v_title := v_name || ' vendue';
    else
      v_title := v_name || ' → ' || case new.status
        when 'achete' then 'achetée'
        when 'en_preparation' then 'en préparation'
        when 'en_vente' then 'en vente'
        when 'reserve' then 'réservée'
        when 'livre' then 'livrée'
        else new.status::text
      end;
    end if;
    insert into public.activity_feed (company_id, type, entity_type, entity_id, title, amount, tone, actor_id, metadata)
    values (
      new.company_id, 'vehicle_status', 'vehicle', new.id, v_title, v_margin,
      case when new.status = 'vendu' then 'success' else 'vo' end,
      auth.uid(),
      jsonb_build_object('from', old.status, 'to', new.status, 'reference', new.reference)
    );
  end if;
  return null;
end;
$$;
create trigger vehicles_activity after update of status on public.vehicles_stock
  for each row execute function public.activity_on_vehicle_status();

-- Facture réglée
create or replace function public.activity_on_invoice_paid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'payee' and old.status is distinct from 'payee' then
    insert into public.activity_feed (company_id, type, entity_type, entity_id, title, amount, tone)
    values (new.company_id, 'invoice_paid', 'invoice', new.id,
            'Facture ' || coalesce(new.number, '') || ' réglée', new.total_ttc, 'success');
  end if;
  return null;
end;
$$;
create trigger invoices_activity after update of status on public.invoices
  for each row execute function public.activity_on_invoice_paid();

-- ---------------------------------------------------------------------
-- Initialisation d'une entreprise : automatisations + grille tarifaire
-- ---------------------------------------------------------------------
create or replace function public.setup_company_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.automations (company_id, key, name, description, trigger_label, category, config) values
    (new.id, 'quote_created', 'Envoi du devis', 'Génère le devis PDF et l''envoie par email au client.', 'Nouvelle demande de devis', 'transport', '{}'),
    (new.id, 'quote_reminder', 'Relance des devis', 'Relance les devis non signés.', 'Devis non signé à J+3 et J+7', 'transport', '{"days":[3,7]}'),
    (new.id, 'mission_confirmed', 'Feuille de route chauffeur', 'Envoie la feuille de route au chauffeur par SMS / WhatsApp.', 'Mission confirmée', 'transport', '{}'),
    (new.id, 'mission_status_changed', 'Suivi client', 'Informe le client à chaque étape de sa mission (email / SMS).', 'Changement de statut de mission', 'transport', '{}'),
    (new.id, 'mission_delivered', 'Facturation automatique', 'Finalise la facture de transport et l''envoie au client.', 'Mission livrée', 'facturation', '{}'),
    (new.id, 'invoice_reminder', 'Relance des impayés', 'Relance les factures non réglées.', 'Facture impayée à J+7, J+15 et J+30', 'facturation', '{"days":[7,15,30]}'),
    (new.id, 'document_expiring', 'Alertes documents', 'Prévient l''administrateur des documents flotte et chauffeurs bientôt expirés.', 'Échéance à J-30 et J-7', 'flotte', '{"days":[30,7]}'),
    (new.id, 'stock_dormant', 'Stock dormant', 'Alerte et suggestion de baisse de prix pour les véhicules immobilisés.', 'Véhicule en stock depuis plus de 60 jours', 'vo', '{"days":60}'),
    (new.id, 'vehicle_for_sale', 'Annonce IA', 'Génère l''annonce optimisée Leboncoin / La Centrale.', 'Véhicule passé « En vente »', 'vo', '{}'),
    (new.id, 'weekly_report', 'Rapport hebdomadaire', 'Envoie les KPI de la semaine au dirigeant.', 'Chaque lundi à 8 h', 'reporting', '{"weekday":1,"hour":8}'),
    (new.id, 'document_ocr', 'Lecture IA des documents', 'Lit la carte grise ou la facture d''achat et pré-remplit la fiche véhicule.', 'Document scanné importé', 'vo', '{}');

  insert into public.pricing_rules (company_id, transport_type, label, base_price, price_per_km, min_price, extra_vehicle_discount_pct, urgency_multiplier, non_rolling_surcharge) values
    (new.id, 'plateau', 'Plateau (1 véhicule)', 60, 1.10, 120, 0, 1.30, 50),
    (new.id, 'porte_voitures', 'Porte-voitures', 80, 0.85, 150, 15, 1.25, 40),
    (new.id, 'chauffeur', 'Convoyage par chauffeur', 40, 0.65, 90, 0, 1.30, 0);
  return null;
end;
$$;
create trigger companies_setup after insert on public.companies
  for each row execute function public.setup_company_defaults();

-- ---------------------------------------------------------------------
-- Nouvel utilisateur → profil
-- Entreprise et rôle lus dans app_metadata (modifiable uniquement côté serveur).
-- Premier utilisateur : création de l'entreprise et rôle admin.
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company uuid := nullif(new.raw_app_meta_data ->> 'company_id', '')::uuid;
  v_role public.user_role := coalesce(nullif(new.raw_app_meta_data ->> 'role', ''), 'chauffeur')::public.user_role;
begin
  if v_company is null then
    select id into v_company from public.companies order by created_at limit 1;
  end if;
  if v_company is null then
    insert into public.companies (name) values ('Mon entreprise') returning id into v_company;
  end if;
  if not exists (select 1 from public.profiles where company_id = v_company) then
    v_role := 'admin';
  end if;

  insert into public.profiles (id, company_id, role, full_name, email)
  values (
    new.id, v_company, v_role,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email
  );
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Temps réel
alter publication supabase_realtime add table public.activity_feed, public.missions;

-- ===== 20261201000008_views.sql =====
-- =====================================================================
-- 0008 · Vues de pilotage (security_invoker : la RLS des tables s'applique)
-- =====================================================================

-- Marge et rotation par véhicule
create view public.v_vehicle_margins
with (security_invoker = true) as
select
  v.id,
  v.company_id,
  v.reference,
  v.make,
  v.model,
  v.version,
  v.plate,
  v.status,
  v.vat_regime,
  v.purchase_date,
  v.sold_at,
  v.purchase_price,
  coalesce(c.total_costs, 0) as total_costs,
  coalesce(v.purchase_price, 0) + coalesce(c.total_costs, 0) as cost_price,
  v.target_sale_price,
  v.sold_price,
  coalesce(v.sold_price, v.target_sale_price) as sale_price,
  coalesce(v.sold_price, v.target_sale_price) - (coalesce(v.purchase_price, 0) + coalesce(c.total_costs, 0)) as margin,
  case when coalesce(v.sold_price, v.target_sale_price) > 0 then round(
    100 * (coalesce(v.sold_price, v.target_sale_price) - (coalesce(v.purchase_price, 0) + coalesce(c.total_costs, 0)))
    / coalesce(v.sold_price, v.target_sale_price), 1) end as margin_pct,
  case when v.purchase_date is not null
    then coalesce(v.sold_at, current_date) - v.purchase_date end as days_in_stock
from public.vehicles_stock v
left join (
  select vehicle_id, sum(amount_ht) as total_costs from public.vehicle_costs group by vehicle_id
) c on c.vehicle_id = v.id;

-- Chiffre d'affaires mensuel HT (factures émises) : transport vs VO
create view public.v_monthly_revenue
with (security_invoker = true) as
select
  company_id,
  date_trunc('month', issue_date)::date as month,
  sum(total_ht) filter (where kind = 'transport') as transport_ht,
  sum(total_ht) filter (where kind = 'vente_vo') as vo_ht,
  sum(total_ht) as total_ht
from public.invoices
where status not in ('brouillon', 'annulee')
group by company_id, date_trunc('month', issue_date);

-- Alertes consolidées
create view public.v_alerts
with (security_invoker = true) as
-- Échéances chauffeurs
select d.company_id, 'driver_document'::text as type, 'driver'::text as entity_type, d.id as entity_id,
       d.full_name || ' — ' || x.label as title, x.due as due_date,
       case when x.due < current_date then 'danger' else 'warning' end as severity
from public.drivers d
cross join lateral (values
  ('Permis', d.license_expiry), ('FIMO / FCO', d.fimo_fco_expiry),
  ('Visite médicale', d.medical_expiry), ('Carte conducteur', d.driver_card_expiry)
) as x(label, due)
where d.status = 'actif' and x.due is not null and x.due <= current_date + 30
union all
-- Échéances porteurs
select t.company_id, 'truck_deadline', 'truck', t.id, t.name || ' (' || t.plate || ') — ' || x.label, x.due,
       case when x.due < current_date then 'danger' else 'warning' end
from public.trucks t
cross join lateral (values
  ('Contrôle technique', t.ct_expiry), ('Assurance', t.insurance_expiry),
  ('Entretien', t.next_service_date), ('Chronotachygraphe', t.tachograph_expiry)
) as x(label, due)
where t.status <> 'hors_service' and x.due is not null and x.due <= current_date + 30
union all
-- Stock dormant
select v.company_id, 'stock_dormant', 'vehicle', v.id,
       v.make || ' ' || v.model || ' en stock depuis ' || (current_date - v.purchase_date) || ' jours',
       v.purchase_date + co.dormant_stock_days, 'warning'
from public.vehicles_stock v
join public.companies co on co.id = v.company_id
where v.status in ('achete', 'en_preparation', 'en_vente')
  and v.purchase_date is not null
  and current_date - v.purchase_date > co.dormant_stock_days
union all
-- Missions en retard
select m.company_id, 'mission_late', 'mission', m.id,
       'Mission #' || m.number || ' en retard (' || coalesce(m.delivery_city, m.delivery_address) || ')',
       m.planned_delivery_at::date, 'danger'
from public.missions m
where m.status in ('confirmee', 'planifiee', 'enlevee', 'en_transit')
  and m.planned_delivery_at < now()
union all
-- Factures impayées
select i.company_id, 'invoice_overdue', 'invoice', i.id,
       'Facture ' || i.number || ' impayée depuis ' || (current_date - i.due_date) || ' jours',
       i.due_date, 'danger'
from public.invoices i
where i.status in ('envoyee', 'en_retard') and i.due_date < current_date
union all
-- Documents expirés ou bientôt expirés
select doc.company_id, 'document_expiring', doc.entity_type::text, doc.entity_id,
       coalesce(doc.label, doc.doc_type) || ' expire le ' || to_char(doc.expires_at, 'DD/MM/YYYY'),
       doc.expires_at, case when doc.expires_at < current_date then 'danger' else 'warning' end
from public.documents doc
where doc.expires_at is not null and doc.expires_at <= current_date + 30;

-- ===== 20261201000009_rls.sql =====
-- =====================================================================
-- 0009 · Sécurité : fonctions d'identité + Row Level Security par rôle
--
--   admin          : tout
--   exploitant     : transport, flotte, clients, fournisseurs, factures transport ; VO en lecture
--   commercial_vo  : VO, clients, fournisseurs, factures VO ; missions en lecture
--   chauffeur      : uniquement ses missions (lecture) et ses PV
--
-- Les actions sensibles du chauffeur (changement de statut, position) et
-- toutes les routes publiques passent par le serveur (service_role).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Fonctions d'identité (security definer pour éviter la récursion RLS)
-- ---------------------------------------------------------------------
create or replace function public.auth_company_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select company_id from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.auth_role()
returns public.user_role language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.auth_driver_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.drivers where profile_id = auth.uid()
$$;

-- Vrai si l'utilisateur a l'un des rôles donnés (l'admin a toujours accès)
create or replace function public.has_role(variadic roles public.user_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select p.role = 'admin' or p.role = any (roles) from public.profiles p where p.id = auth.uid() and p.is_active),
    false)
$$;

-- Missions visibles par le chauffeur connecté
create or replace function public.is_my_mission(p_mission uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.missions m
    join public.drivers d on d.id = m.driver_id
    where m.id = p_mission and d.profile_id = auth.uid()
  )
$$;

grant execute on function public.auth_company_id(), public.auth_role(), public.auth_driver_id(),
  public.has_role(variadic public.user_role[]), public.is_my_mission(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Droits de base : rien pour anon, CRUD pour authenticated (filtré par RLS)
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on public.number_sequences from authenticated;

-- Profils : un utilisateur ne modifie que ses infos personnelles (pas son rôle)
revoke update on public.profiles from authenticated;
grant update (full_name, phone, avatar_url, last_seen_at) on public.profiles to authenticated;
revoke insert, delete on public.profiles from authenticated;

-- Journal et fil d'activité : écriture réservée au serveur / triggers
revoke insert, update, delete on public.automation_logs from authenticated;
revoke insert, update, delete on public.activity_feed from authenticated;

-- ---------------------------------------------------------------------
-- Activation de la RLS
-- ---------------------------------------------------------------------
alter table public.companies enable row level security;
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.suppliers enable row level security;
alter table public.number_sequences enable row level security;
alter table public.drivers enable row level security;
alter table public.trucks enable row level security;
alter table public.driver_absences enable row level security;
alter table public.documents enable row level security;
alter table public.vehicles_stock enable row level security;
alter table public.vehicle_costs enable row level security;
alter table public.vehicle_photos enable row level security;
alter table public.pricing_rules enable row level security;
alter table public.transport_requests enable row level security;
alter table public.missions enable row level security;
alter table public.mission_vehicles enable row level security;
alter table public.delivery_reports enable row level security;
alter table public.quotes enable row level security;
alter table public.quote_lines enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_lines enable row level security;
alter table public.payments enable row level security;
alter table public.automations enable row level security;
alter table public.automation_logs enable row level security;
alter table public.activity_feed enable row level security;

-- Raccourcis lisibles dans les policies
--   C = la ligne appartient à l'entreprise de l'utilisateur
--   (select …) : évalué une seule fois par requête (performance)

-- ---------------------------------------------------------------------
-- Entreprise & profils
-- ---------------------------------------------------------------------
create policy companies_select on public.companies for select to authenticated
  using (id = (select public.auth_company_id()));
create policy companies_update on public.companies for update to authenticated
  using (id = (select public.auth_company_id()) and (select public.has_role('admin')))
  with check (id = (select public.auth_company_id()));

create policy profiles_select on public.profiles for select to authenticated
  using (company_id = (select public.auth_company_id())
         and ((select public.has_role('exploitant', 'commercial_vo')) or id = (select auth.uid())));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- CRM
-- ---------------------------------------------------------------------
create policy clients_staff on public.clients for all to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant', 'commercial_vo')))
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant', 'commercial_vo')));
create policy clients_driver_read on public.clients for select to authenticated
  using (
    company_id = (select public.auth_company_id())
    and exists (select 1 from public.missions m
                where m.client_id = clients.id and m.driver_id = (select public.auth_driver_id()))
  );

create policy suppliers_staff on public.suppliers for all to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant', 'commercial_vo')))
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant', 'commercial_vo')));

-- ---------------------------------------------------------------------
-- Flotte
-- ---------------------------------------------------------------------
create policy drivers_read on public.drivers for select to authenticated
  using (company_id = (select public.auth_company_id())
         and ((select public.has_role('exploitant', 'commercial_vo')) or profile_id = (select auth.uid())));
create policy drivers_write on public.drivers for all to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')))
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')));

create policy trucks_read on public.trucks for select to authenticated
  using (company_id = (select public.auth_company_id())
         and ((select public.has_role('exploitant', 'commercial_vo'))
              or exists (select 1 from public.missions m
                         where m.truck_id = trucks.id and m.driver_id = (select public.auth_driver_id()))));
create policy trucks_write on public.trucks for all to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')))
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')));

create policy absences_read on public.driver_absences for select to authenticated
  using (company_id = (select public.auth_company_id())
         and ((select public.has_role('exploitant')) or driver_id = (select public.auth_driver_id())));
create policy absences_write on public.driver_absences for all to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')))
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')));

create policy documents_access on public.documents for all to authenticated
  using (
    company_id = (select public.auth_company_id()) and (
      (select public.has_role('exploitant'))
      or ((select public.has_role('commercial_vo')) and entity_type in ('vehicle', 'client', 'supplier'))
    )
  )
  with check (
    company_id = (select public.auth_company_id()) and (
      (select public.has_role('exploitant'))
      or ((select public.has_role('commercial_vo')) and entity_type in ('vehicle', 'client', 'supplier'))
    )
  );
create policy documents_driver_read on public.documents for select to authenticated
  using (company_id = (select public.auth_company_id())
         and entity_type = 'mission' and public.is_my_mission(entity_id));

-- ---------------------------------------------------------------------
-- Véhicules d'occasion
-- ---------------------------------------------------------------------
create policy vehicles_read on public.vehicles_stock for select to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant', 'commercial_vo')));
create policy vehicles_write on public.vehicles_stock for all to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('commercial_vo')))
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('commercial_vo')));

create policy vehicle_costs_read on public.vehicle_costs for select to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant', 'commercial_vo')));
create policy vehicle_costs_write on public.vehicle_costs for all to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('commercial_vo')))
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('commercial_vo')));

create policy vehicle_photos_read on public.vehicle_photos for select to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant', 'commercial_vo')));
create policy vehicle_photos_write on public.vehicle_photos for all to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('commercial_vo')))
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('commercial_vo')));

-- ---------------------------------------------------------------------
-- Transport
-- ---------------------------------------------------------------------
create policy pricing_read on public.pricing_rules for select to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant', 'commercial_vo')));
create policy pricing_write on public.pricing_rules for all to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')))
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')));

create policy requests_staff on public.transport_requests for all to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')))
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')));
create policy requests_vo_read on public.transport_requests for select to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('commercial_vo')));

create policy missions_staff on public.missions for all to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')))
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')));
create policy missions_vo_read on public.missions for select to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('commercial_vo')));
-- Le commercial VO peut créer une mission de rapatriement d'un véhicule acheté
create policy missions_vo_insert on public.missions for insert to authenticated
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('commercial_vo'))
              and vehicle_stock_id is not null);
create policy missions_driver_read on public.missions for select to authenticated
  using (company_id = (select public.auth_company_id()) and driver_id = (select public.auth_driver_id()));

create policy mission_vehicles_staff on public.mission_vehicles for all to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant', 'commercial_vo')))
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant', 'commercial_vo')));
create policy mission_vehicles_driver_read on public.mission_vehicles for select to authenticated
  using (company_id = (select public.auth_company_id()) and public.is_my_mission(mission_id));

create policy reports_staff on public.delivery_reports for all to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')))
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant')));
create policy reports_vo_read on public.delivery_reports for select to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('commercial_vo')));
create policy reports_driver on public.delivery_reports for all to authenticated
  using (company_id = (select public.auth_company_id()) and public.is_my_mission(mission_id))
  with check (company_id = (select public.auth_company_id()) and public.is_my_mission(mission_id));

-- ---------------------------------------------------------------------
-- Facturation
-- ---------------------------------------------------------------------
create policy quotes_staff on public.quotes for all to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant', 'commercial_vo')))
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant', 'commercial_vo')));
create policy quote_lines_staff on public.quote_lines for all to authenticated
  using (exists (select 1 from public.quotes q where q.id = quote_id))
  with check (company_id = (select public.auth_company_id())
              and exists (select 1 from public.quotes q where q.id = quote_id));

-- Exploitant : factures transport / autres · Commercial VO : factures VO
create policy invoices_access on public.invoices for all to authenticated
  using (
    company_id = (select public.auth_company_id()) and (
      (select public.has_role('admin'))
      or ((select public.auth_role()) = 'exploitant' and kind in ('transport', 'autre'))
      or ((select public.auth_role()) = 'commercial_vo' and kind = 'vente_vo')
    )
  )
  with check (
    company_id = (select public.auth_company_id()) and (
      (select public.has_role('admin'))
      or ((select public.auth_role()) = 'exploitant' and kind in ('transport', 'autre'))
      or ((select public.auth_role()) = 'commercial_vo' and kind = 'vente_vo')
    )
  );
-- Lignes et paiements : visibles si la facture l'est (la RLS des factures s'applique dans la sous-requête)
create policy invoice_lines_access on public.invoice_lines for all to authenticated
  using (exists (select 1 from public.invoices i where i.id = invoice_id))
  with check (company_id = (select public.auth_company_id())
              and exists (select 1 from public.invoices i where i.id = invoice_id));
create policy payments_access on public.payments for all to authenticated
  using (exists (select 1 from public.invoices i where i.id = invoice_id))
  with check (company_id = (select public.auth_company_id())
              and exists (select 1 from public.invoices i where i.id = invoice_id));

-- ---------------------------------------------------------------------
-- Automatisations & activité
-- ---------------------------------------------------------------------
create policy automations_admin on public.automations for all to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('admin')))
  with check (company_id = (select public.auth_company_id()) and (select public.has_role('admin')));
create policy automation_logs_admin on public.automation_logs for select to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('admin')));

create policy activity_read on public.activity_feed for select to authenticated
  using (company_id = (select public.auth_company_id()) and (select public.has_role('exploitant', 'commercial_vo')));

-- ===== 20261201000010_storage.sql =====
-- =====================================================================
-- 0010 · Stockage des fichiers
-- Convention de chemin : <company_id>/<entité>/<id>/<fichier>
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('vehicle-photos', 'vehicle-photos', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic']),
  ('company-assets', 'company-assets', true, 2097152, array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']),
  ('documents', 'documents', false, 20971520, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic']),
  ('delivery-reports', 'delivery-reports', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']),
  ('pdfs', 'pdfs', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;

-- Le premier segment du chemin doit être l'entreprise de l'utilisateur.
-- Les chauffeurs ne lisent que les PV de leurs missions.
create policy "Lecture des fichiers de l'entreprise" on storage.objects for select to authenticated
  using (
    bucket_id in ('vehicle-photos', 'company-assets', 'documents', 'delivery-reports', 'pdfs')
    and (storage.foldername(name))[1] = (select public.auth_company_id())::text
    and (
      (select public.has_role('exploitant', 'commercial_vo'))
      or bucket_id = 'company-assets'
      or (bucket_id = 'delivery-reports' and public.is_my_mission(((storage.foldername(name))[2])::uuid))
    )
  );

create policy "Photos VO : écriture commercial VO" on storage.objects for all to authenticated
  using (bucket_id = 'vehicle-photos'
         and (storage.foldername(name))[1] = (select public.auth_company_id())::text
         and (select public.has_role('commercial_vo')))
  with check (bucket_id = 'vehicle-photos'
              and (storage.foldername(name))[1] = (select public.auth_company_id())::text
              and (select public.has_role('commercial_vo')));

create policy "Logo : écriture admin" on storage.objects for all to authenticated
  using (bucket_id = 'company-assets'
         and (storage.foldername(name))[1] = (select public.auth_company_id())::text
         and (select public.has_role('admin')))
  with check (bucket_id = 'company-assets'
              and (storage.foldername(name))[1] = (select public.auth_company_id())::text
              and (select public.has_role('admin')));

create policy "Documents : écriture équipe" on storage.objects for all to authenticated
  using (bucket_id = 'documents'
         and (storage.foldername(name))[1] = (select public.auth_company_id())::text
         and (select public.has_role('exploitant', 'commercial_vo')))
  with check (bucket_id = 'documents'
              and (storage.foldername(name))[1] = (select public.auth_company_id())::text
              and (select public.has_role('exploitant', 'commercial_vo')));

-- PV : l'équipe transport et les chauffeurs (sur leurs missions : <company>/<mission_id>/…)
create policy "PV : écriture transport et chauffeurs" on storage.objects for all to authenticated
  using (bucket_id = 'delivery-reports'
         and (storage.foldername(name))[1] = (select public.auth_company_id())::text
         and ((select public.has_role('exploitant'))
              or public.is_my_mission(((storage.foldername(name))[2])::uuid)))
  with check (bucket_id = 'delivery-reports'
              and (storage.foldername(name))[1] = (select public.auth_company_id())::text
              and ((select public.has_role('exploitant'))
                   or public.is_my_mission(((storage.foldername(name))[2])::uuid)));

-- Les PDF (devis, factures, PV) sont générés côté serveur (service_role).

-- ===== 20261201000011_vehicle_price_changed.sql =====
-- =====================================================================
-- 0011 · Date du dernier changement de prix affiché (VO)
-- Sert à espacer les suggestions de baisse de prix pour le stock dormant.
-- =====================================================================

alter table public.vehicles_stock add column price_changed_at timestamptz;

create or replace function public.vehicles_price_changed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.target_sale_price is distinct from old.target_sale_price then
    new.price_changed_at := now();
  end if;
  return new;
end;
$$;

create trigger vehicles_price_changed before update of target_sale_price on public.vehicles_stock
  for each row execute function public.vehicles_price_changed();

-- ===== 20261203000012_trips_fuel_tickets.sql =====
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

-- ===== 20261204000013_planned_trips.sql =====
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

-- ===== 20261205000014_driver_profile_sync.sql =====
-- =====================================================================
-- 0014 · Fiche conducteur automatique pour chaque compte « chauffeur »
-- Un compte créé directement dans Supabase (Authentication → Add user)
-- reçoit le rôle chauffeur : sans fiche conducteur, il n'apparaît pas
-- dans les trajets. On la crée à la création du profil, et on rattrape
-- les comptes existants.
-- =====================================================================

create or replace function public.ensure_driver_for_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := coalesce(nullif(trim(new.full_name), ''), split_part(new.email, '@', 1));
  v_first text := split_part(v_name, ' ', 1);
  v_last text := trim(substr(v_name, length(split_part(v_name, ' ', 1)) + 1));
  v_colors text[] := array['#f5a524', '#7f8a99', '#e04810', '#c2410c', '#a8a29e', '#d97706'];
  v_count int;
begin
  if new.role <> 'chauffeur' or new.company_id is null then
    return new;
  end if;
  if exists (select 1 from public.drivers where profile_id = new.id) then
    return new;
  end if;
  select count(*) into v_count from public.drivers where company_id = new.company_id;
  insert into public.drivers (company_id, profile_id, first_name, last_name, email, color)
  values (new.company_id, new.id, v_first, v_last, new.email, v_colors[(v_count % 6) + 1])
  on conflict (profile_id) do nothing;
  return new;
end;
$$;

create trigger profiles_ensure_driver after insert on public.profiles
  for each row execute function public.ensure_driver_for_profile();

-- Rattrapage : comptes chauffeurs existants sans fiche.
do $$
declare
  p record;
  v_name text;
  v_count int;
  v_colors text[] := array['#f5a524', '#7f8a99', '#e04810', '#c2410c', '#a8a29e', '#d97706'];
begin
  for p in
    select pr.* from public.profiles pr
    where pr.role = 'chauffeur' and pr.is_active
      and not exists (select 1 from public.drivers d where d.profile_id = pr.id)
    order by pr.created_at
  loop
    v_name := coalesce(nullif(trim(p.full_name), ''), split_part(p.email, '@', 1));
    select count(*) into v_count from public.drivers where company_id = p.company_id;
    insert into public.drivers (company_id, profile_id, first_name, last_name, email, color)
    values (
      p.company_id, p.id,
      split_part(v_name, ' ', 1),
      trim(substr(v_name, length(split_part(v_name, ' ', 1)) + 1)),
      p.email,
      v_colors[(v_count % 6) + 1]
    );
  end loop;
end;
$$;

-- ===== 20261206000015_fuel_ticket_ocr_data.sql =====
-- =====================================================================
-- 0015 · Lecture IA des tickets carburant
-- Les lignes imprimées du ticket (lues par Claude au moment du scan)
-- servent à retranscrire fidèlement le ticket dans le PDF.
-- =====================================================================

alter table public.fuel_tickets add column if not exists ocr_data jsonb;
