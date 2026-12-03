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
