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
