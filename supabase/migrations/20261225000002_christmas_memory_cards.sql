alter table public.christmas_gifts
  add column if not exists sender_name text not null default 'A loved one',
  add column if not exists message text not null default 'Wishing you a warm Christmas filled with beautiful memories.',
  add column if not exists template_id text not null default 'evergreen',
  add column if not exists photo_paths text[] not null default '{}'::text[];

alter table public.christmas_gifts drop constraint if exists christmas_gifts_sender_name_check;
alter table public.christmas_gifts add constraint christmas_gifts_sender_name_check
  check (char_length(btrim(sender_name)) between 1 and 80);

alter table public.christmas_gifts drop constraint if exists christmas_gifts_message_check;
alter table public.christmas_gifts add constraint christmas_gifts_message_check
  check (char_length(btrim(message)) between 1 and 160);

alter table public.christmas_gifts drop constraint if exists christmas_gifts_template_id_check;
alter table public.christmas_gifts add constraint christmas_gifts_template_id_check
  check (template_id in ('scrapbook', 'evergreen'));

alter table public.christmas_gifts drop constraint if exists christmas_gifts_photo_paths_check;
alter table public.christmas_gifts add constraint christmas_gifts_photo_paths_check
  check (cardinality(photo_paths) <= 6);

revoke insert (owner_id, recipient_name) on public.christmas_gifts from authenticated;
grant insert (share_id, owner_id, recipient_name, sender_name, message, template_id, photo_paths)
  on public.christmas_gifts to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('christmas-memories', 'christmas-memories', true, 3145728, array['image/jpeg'])
on conflict (id) do update set
  public = true,
  file_size_limit = 3145728,
  allowed_mime_types = array['image/jpeg'];

drop policy if exists "Owners upload Christmas memories" on storage.objects;
create policy "Owners upload Christmas memories"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'christmas-memories'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Owners remove Christmas memories" on storage.objects;
create policy "Owners remove Christmas memories"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'christmas-memories'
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
    gift.created_at
  from public.christmas_gifts gift
  where gift.share_id = p_share_id
  limit 1;
$$;

revoke all on function public.get_christmas_gift(uuid) from public;
grant execute on function public.get_christmas_gift(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
