drop policy if exists "Owners upload New Year posters" on storage.objects;
create policy "Owners upload New Year posters"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'christmas-posters'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~* '^[0-9a-f-]{36}/[0-9a-f-]{36}/poster\.png$'
  );
