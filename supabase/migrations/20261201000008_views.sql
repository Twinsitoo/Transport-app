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
