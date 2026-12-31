alter table public.profiles
  add column if not exists last_seen_at timestamptz;

create or replace function public.record_my_presence()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;

  update public.profiles
  set last_seen_at = now()
  where id = v_user_id;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.staff_get_member_last_seen(p_member_id uuid)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_last_seen_at timestamptz;
begin
  if not public.is_staff() then
    raise exception 'Staff access required' using errcode = '42501';
  end if;

  select p.last_seen_at
  into v_last_seen_at
  from public.profiles p
  where p.id = p_member_id
    and p.role = 'customer';

  if not found then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;

  return v_last_seen_at;
end;
$$;

revoke all on function public.record_my_presence() from public, anon, authenticated;
grant execute on function public.record_my_presence() to authenticated;

revoke all on function public.staff_get_member_last_seen(uuid) from public, anon, authenticated;
grant execute on function public.staff_get_member_last_seen(uuid) to authenticated;

notify pgrst, 'reload schema';
