create table if not exists public.christmas_gifts (
  share_id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  recipient_name text not null check (char_length(btrim(recipient_name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create index if not exists christmas_gifts_owner_created_idx
  on public.christmas_gifts (owner_id, created_at desc);

alter table public.christmas_gifts enable row level security;

drop policy if exists "Owners read their Christmas gifts" on public.christmas_gifts;
create policy "Owners read their Christmas gifts"
  on public.christmas_gifts for select to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "Owners create their Christmas gifts" on public.christmas_gifts;
create policy "Owners create their Christmas gifts"
  on public.christmas_gifts for insert to authenticated
  with check (owner_id = (select auth.uid()));

grant select on public.christmas_gifts to authenticated;
grant insert (owner_id, recipient_name) on public.christmas_gifts to authenticated;

create or replace function public.get_christmas_gift(p_share_id uuid)
returns table (recipient_name text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select gift.recipient_name, gift.created_at
  from public.christmas_gifts gift
  where gift.share_id = p_share_id
  limit 1;
$$;

revoke all on function public.get_christmas_gift(uuid) from public;
grant execute on function public.get_christmas_gift(uuid) to anon, authenticated;
