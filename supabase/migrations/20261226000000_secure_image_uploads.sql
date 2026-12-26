-- Browser-side processing re-encodes accepted images as JPEG. These storage
-- policies also constrain direct Storage API requests that bypass the UI.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg'])
on conflict (id) do update set
  public = true,
  file_size_limit = 2097152,
  allowed_mime_types = array['image/jpeg'];

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('christmas-memories', 'christmas-memories', true, 3145728, array['image/jpeg'])
on conflict (id) do update set
  public = true,
  file_size_limit = 3145728,
  allowed_mime_types = array['image/jpeg'];

drop policy if exists "Users manage own avatar" on storage.objects;
drop policy if exists "Owners upload sanitized profile photos" on storage.objects;
create policy "Owners upload sanitized profile photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~* '^[0-9a-f-]{36}/(avatar|cover)-[0-9]+\.jpg$'
    and metadata->>'mimetype' = 'image/jpeg'
    and (metadata->>'size')::bigint <= 2097152
  );

drop policy if exists "Owners remove their profile photos" on storage.objects;
create policy "Owners remove their profile photos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Owners upload Christmas memories" on storage.objects;
create policy "Owners upload sanitized Christmas memories"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'christmas-memories'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~* '^[0-9a-f-]{36}/[0-9a-f-]{36}/[1-6]\.jpg$'
    and metadata->>'mimetype' = 'image/jpeg'
    and (metadata->>'size')::bigint <= 3145728
  );

drop policy if exists "Owners remove Christmas memories" on storage.objects;
create policy "Owners remove Christmas memories"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'christmas-memories'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
