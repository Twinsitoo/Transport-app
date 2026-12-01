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
