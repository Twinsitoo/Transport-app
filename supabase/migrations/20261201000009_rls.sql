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
