alter table public.christmas_gifts
  add column if not exists poster_path text;

alter table public.christmas_gifts drop constraint if exists christmas_gifts_poster_path_check;
alter table public.christmas_gifts add constraint christmas_gifts_poster_path_check
  check (
    poster_path is null
    or poster_path = owner_id::text || '/' || share_id::text || '/poster.png'
  );

grant insert (poster_path) on public.christmas_gifts to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('christmas-posters', 'christmas-posters', true, 12582912, array['image/png'])
on conflict (id) do update set
  public = true,
  file_size_limit = 12582912,
  allowed_mime_types = array['image/png'];

drop policy if exists "Owners upload New Year posters" on storage.objects;
create policy "Owners upload New Year posters"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'christmas-posters'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~* '^[0-9a-f-]{36}/[0-9a-f-]{36}/poster\.png$'
    and metadata->>'mimetype' = 'image/png'
    and (metadata->>'size')::bigint <= 12582912
  );

drop policy if exists "Anyone read New Year posters" on storage.objects;
create policy "Anyone read New Year posters"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'christmas-posters'
  );

drop policy if exists "Owners remove New Year posters" on storage.objects;
create policy "Owners remove New Year posters"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'christmas-posters'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop function if exists public.get_christmas_gift(uuid);
create function public.get_christmas_gift(p_share_id uuid)
returns table (
  recipient_name text,
  sender_name text,
  message text,
  template_id text,
  photo_paths text[],
  poster_path text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    gift.recipient_name,
    gift.sender_name,
    gift.message,
    gift.template_id,
    gift.photo_paths,
    gift.poster_path,
    gift.created_at
  from public.christmas_gifts gift
  where gift.share_id = p_share_id
  limit 1;
$$;

revoke all on function public.get_christmas_gift(uuid) from public;
grant execute on function public.get_christmas_gift(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
