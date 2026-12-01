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
