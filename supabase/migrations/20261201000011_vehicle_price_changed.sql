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
