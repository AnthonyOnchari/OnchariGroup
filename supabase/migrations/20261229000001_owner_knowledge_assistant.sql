alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('customer', 'staff', 'owner'));

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'owner'
  );
$$;
grant execute on function public.is_owner() to anon, authenticated;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role in ('staff', 'owner')
  );
$$;

create or replace function public.create_customer_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
begin
  v_role := case
    when lower(coalesce(new.email, '')) in ('info.onchari@gmail.com', 'oncharigroup@gmail.com')
      then 'owner'
    else 'customer'
  end;

  insert into public.profiles (id, display_name, phone, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.phone,
    v_role
  )
  on conflict (id) do update
    set display_name = coalesce(public.profiles.display_name, excluded.display_name),
        phone = excluded.phone,
        role = case when excluded.role = 'owner' then 'owner' else public.profiles.role end;
  return new;
end;
$$;

update public.profiles p
set role = 'owner'
from auth.users u
where p.id = u.id
  and lower(coalesce(u.email, '')) in ('info.onchari@gmail.com', 'oncharigroup@gmail.com');

insert into public.profiles (id, display_name, phone, role)
select
  u.id,
  coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
  u.phone,
  'owner'
from auth.users u
where lower(coalesce(u.email, '')) in ('info.onchari@gmail.com', 'oncharigroup@gmail.com')
on conflict (id) do update set role = 'owner';

drop policy if exists "Staff manage bookings" on public.bookings;
drop policy if exists "Staff update bookings" on public.bookings;
drop policy if exists "Staff insert bookings" on public.bookings;
drop policy if exists "Staff delete bookings" on public.bookings;
create policy "Staff update bookings" on public.bookings for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy "Staff insert bookings" on public.bookings for insert to authenticated
  with check (public.is_staff());
create policy "Staff delete bookings" on public.bookings for delete to authenticated
  using (public.is_staff() and not public.is_owner());

drop policy if exists "Staff manage documents" on public.documents;
drop policy if exists "Staff insert documents" on public.documents;
drop policy if exists "Staff update documents" on public.documents;
drop policy if exists "Staff delete documents" on public.documents;
create policy "Staff insert documents" on public.documents for insert to authenticated
  with check (public.is_staff());
create policy "Staff update documents" on public.documents for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy "Staff delete documents" on public.documents for delete to authenticated
  using (public.is_staff() and not public.is_owner());

drop policy if exists "Staff manage deliverables" on public.deliverables;
drop policy if exists "Staff insert deliverables" on public.deliverables;
drop policy if exists "Staff update deliverables" on public.deliverables;
drop policy if exists "Staff delete deliverables" on public.deliverables;
create policy "Staff insert deliverables" on public.deliverables for insert to authenticated
  with check (public.is_staff());
create policy "Staff update deliverables" on public.deliverables for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy "Staff delete deliverables" on public.deliverables for delete to authenticated
  using (public.is_staff() and not public.is_owner());

drop policy if exists "Staff manage private documents" on storage.objects;
drop policy if exists "Staff insert private documents" on storage.objects;
drop policy if exists "Staff update private documents" on storage.objects;
drop policy if exists "Staff delete private documents" on storage.objects;
create policy "Staff insert private documents" on storage.objects for insert to authenticated
  with check (bucket_id = 'customer-documents' and public.is_staff());
create policy "Staff update private documents" on storage.objects for update to authenticated
  using (bucket_id = 'customer-documents' and public.is_staff())
  with check (bucket_id = 'customer-documents' and public.is_staff());
create policy "Staff delete private documents" on storage.objects for delete to authenticated
  using (bucket_id = 'customer-documents' and public.is_staff() and not public.is_owner());

drop policy if exists "Staff manage private deliverables" on storage.objects;
drop policy if exists "Staff insert private deliverables" on storage.objects;
drop policy if exists "Staff update private deliverables" on storage.objects;
drop policy if exists "Staff delete private deliverables" on storage.objects;
create policy "Staff insert private deliverables" on storage.objects for insert to authenticated
  with check (bucket_id = 'customer-deliverables' and public.is_staff());
create policy "Staff update private deliverables" on storage.objects for update to authenticated
  using (bucket_id = 'customer-deliverables' and public.is_staff())
  with check (bucket_id = 'customer-deliverables' and public.is_staff());
create policy "Staff delete private deliverables" on storage.objects for delete to authenticated
  using (bucket_id = 'customer-deliverables' and public.is_staff() and not public.is_owner());

drop policy if exists "Owners manage saved items" on public.saved_items;
drop policy if exists "Customers manage own saved items" on public.saved_items;
drop policy if exists "Customers create own saved items" on public.saved_items;
drop policy if exists "Customers update own saved items" on public.saved_items;
drop policy if exists "Customers delete own saved items" on public.saved_items;
create policy "Customers manage own saved items" on public.saved_items for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "Customers create own saved items" on public.saved_items for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "Customers update own saved items" on public.saved_items for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Customers delete own saved items" on public.saved_items for delete to authenticated
  using (owner_id = (select auth.uid()) and not public.is_owner());

drop policy if exists "Staff delete chat logs" on public.chat_logs;
create policy "Staff delete chat logs" on public.chat_logs for delete to authenticated
  using (public.is_staff() and not public.is_owner());

drop policy if exists "Staff manage chat followups" on public.chat_followups;
drop policy if exists "Staff read chat followups" on public.chat_followups;
drop policy if exists "Staff insert chat followups" on public.chat_followups;
drop policy if exists "Staff update chat followups" on public.chat_followups;
drop policy if exists "Staff delete chat followups" on public.chat_followups;
create policy "Staff read chat followups" on public.chat_followups for select to authenticated
  using (public.is_staff());
create policy "Staff insert chat followups" on public.chat_followups for insert to authenticated
  with check (public.is_staff());
create policy "Staff update chat followups" on public.chat_followups for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy "Staff delete chat followups" on public.chat_followups for delete to authenticated
  using (public.is_staff() and not public.is_owner());

create table if not exists public.assistant_knowledge (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  content text not null check (char_length(btrim(content)) between 1 and 30000),
  visibility text not null default 'internal' check (visibility in ('internal', 'public')),
  is_active boolean not null default true,
  source_name text check (source_name is null or char_length(source_name) <= 255),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists assistant_knowledge_active_idx
  on public.assistant_knowledge (visibility, updated_at desc)
  where is_active;
create index if not exists assistant_knowledge_search_idx
  on public.assistant_knowledge using gin (
    to_tsvector('english', title || ' ' || content)
  );

alter table public.assistant_knowledge enable row level security;
drop policy if exists "Public and owners read assistant knowledge" on public.assistant_knowledge;
create policy "Public and owners read assistant knowledge" on public.assistant_knowledge
  for select to anon, authenticated
  using ((visibility = 'public' and is_active) or public.is_owner());
drop policy if exists "Owners insert assistant knowledge" on public.assistant_knowledge;
create policy "Owners insert assistant knowledge" on public.assistant_knowledge
  for insert to authenticated with check (public.is_owner());
drop policy if exists "Owners update assistant knowledge" on public.assistant_knowledge;
create policy "Owners update assistant knowledge" on public.assistant_knowledge
  for update to authenticated using (public.is_owner()) with check (public.is_owner());
grant select on public.assistant_knowledge to anon, authenticated;
grant insert, update on public.assistant_knowledge to authenticated;
revoke delete on public.assistant_knowledge from anon, authenticated;

create or replace function public.search_assistant_knowledge(
  p_query text,
  p_include_internal boolean default false
)
returns table (
  id uuid,
  title text,
  content text,
  visibility text,
  relevance real
)
language sql
stable
security definer
set search_path = ''
as $$
  with raw_words as (
    select distinct word
    from pg_catalog.unnest(
      pg_catalog.regexp_split_to_array(
        pg_catalog.lower(pg_catalog.left(coalesce(p_query, ''), 500)),
        '[^[:alnum:]]+'
      )
    ) as words(word)
    where word <> ''
  ),
  query_terms as (
    select pg_catalog.to_tsquery(
      'english',
      pg_catalog.array_to_string(array(select word || ':*' from raw_words), ' | ')
    ) as terms
  )
  select
    knowledge.id,
    knowledge.title,
    knowledge.content,
    knowledge.visibility,
    pg_catalog.ts_rank(
      pg_catalog.to_tsvector('english', knowledge.title || ' ' || knowledge.content),
      query_terms.terms
    ) as relevance
  from public.assistant_knowledge as knowledge
  cross join query_terms
  where knowledge.is_active
    and query_terms.terms <> ''::pg_catalog.tsquery
    and (
      knowledge.visibility = 'public'
      or (knowledge.visibility = 'internal' and coalesce(p_include_internal, false) and public.is_owner())
    )
    and pg_catalog.to_tsvector('english', knowledge.title || ' ' || knowledge.content) @@ query_terms.terms
  order by relevance desc, knowledge.updated_at desc
  limit 5;
$$;
revoke all on function public.search_assistant_knowledge(text, boolean) from public;
grant execute on function public.search_assistant_knowledge(text, boolean) to anon, authenticated;

create table if not exists public.assistant_knowledge_gaps (
  id uuid primary key default gen_random_uuid(),
  question text not null check (char_length(btrim(question)) between 1 and 500),
  status text not null default 'open' check (status in ('open', 'answered', 'dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists assistant_knowledge_gaps_status_idx
  on public.assistant_knowledge_gaps (status, created_at desc);
create index if not exists assistant_knowledge_gaps_recent_question_idx
  on public.assistant_knowledge_gaps (lower(question), created_at desc);
alter table public.assistant_knowledge_gaps enable row level security;
drop policy if exists "Owners read knowledge gaps" on public.assistant_knowledge_gaps;
create policy "Owners read knowledge gaps" on public.assistant_knowledge_gaps
  for select to authenticated using (public.is_owner());
drop policy if exists "Owners update knowledge gaps" on public.assistant_knowledge_gaps;
create policy "Owners update knowledge gaps" on public.assistant_knowledge_gaps
  for update to authenticated using (public.is_owner()) with check (public.is_owner());
grant select, update on public.assistant_knowledge_gaps to authenticated;
revoke insert, delete on public.assistant_knowledge_gaps from anon, authenticated;

create or replace function public.submit_assistant_knowledge_gap(p_question text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_question text;
begin
  v_question := pg_catalog.btrim(pg_catalog.left(coalesce(p_question, ''), 500));
  v_question := pg_catalog.regexp_replace(
    v_question,
    '[[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]]{2,}',
    '[email removed]',
    'gi'
  );
  v_question := pg_catalog.regexp_replace(
    v_question,
    '[+]?[(]?[0-9][0-9 ()-]{6,}[0-9]',
    '[phone removed]',
    'g'
  );
  v_question := pg_catalog.left(v_question, 500);
  if pg_catalog.char_length(pg_catalog.btrim(v_question)) < 3 then
    return false;
  end if;
  if exists (
    select 1
    from public.assistant_knowledge_gaps
    where lower(question) = lower(v_question)
      and created_at > now() - interval '10 minutes'
  ) then
    return false;
  end if;

  insert into public.assistant_knowledge_gaps (question)
  values (v_question);
  return true;
end;
$$;
revoke all on function public.submit_assistant_knowledge_gap(text) from public;
grant execute on function public.submit_assistant_knowledge_gap(text) to anon, authenticated;

notify pgrst, 'reload schema';
