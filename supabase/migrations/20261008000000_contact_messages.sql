create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  sender_role text not null check (sender_role in ('customer', 'staff')),
  body text not null check (char_length(body) between 1 and 2000),
  customer_email text,
  customer_read_at timestamptz,
  staff_read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists contact_messages_user_created_idx
  on public.contact_messages (user_id, created_at);
create index if not exists contact_messages_customer_unread_idx
  on public.contact_messages (created_at desc)
  where sender_role = 'customer' and staff_read_at is null;
create index if not exists contact_messages_staff_unread_idx
  on public.contact_messages (user_id, created_at desc)
  where sender_role = 'staff' and customer_read_at is null;

create or replace function public.capture_contact_customer_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.sender_role = 'customer' then
    select u.email
      into new.customer_email
      from auth.users as u
      where u.id = new.sender_id;
  else
    new.customer_email := null;
  end if;
  return new;
end;
$$;

drop trigger if exists contact_messages_capture_email on public.contact_messages;
create trigger contact_messages_capture_email
  before insert on public.contact_messages
  for each row execute procedure public.capture_contact_customer_email();
revoke all on function public.capture_contact_customer_email() from public, anon, authenticated;

alter table public.contact_messages enable row level security;

drop policy if exists "Customers and staff read contact messages" on public.contact_messages;
create policy "Customers and staff read contact messages"
  on public.contact_messages for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff()));

drop policy if exists "Customers and staff send contact messages" on public.contact_messages;
create policy "Customers and staff send contact messages"
  on public.contact_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and (
      (sender_role = 'customer' and user_id = (select auth.uid()))
      or (sender_role = 'staff' and (select public.is_staff()))
    )
  );

drop policy if exists "Customers read staff replies" on public.contact_messages;
create policy "Customers read staff replies"
  on public.contact_messages for update to authenticated
  using (user_id = (select auth.uid()) and sender_role = 'staff')
  with check (user_id = (select auth.uid()) and sender_role = 'staff');

drop policy if exists "Staff read customer messages" on public.contact_messages;
create policy "Staff read customer messages"
  on public.contact_messages for update to authenticated
  using ((select public.is_staff()) and sender_role = 'customer')
  with check ((select public.is_staff()) and sender_role = 'customer');

revoke all on public.contact_messages from anon, authenticated;
grant select, insert on public.contact_messages to authenticated;
grant update (customer_read_at, staff_read_at) on public.contact_messages to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'contact_messages'
    ) then
    alter publication supabase_realtime add table public.contact_messages;
  end if;
end;
$$;
