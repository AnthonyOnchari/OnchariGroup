create or replace function public.staff_list_members(
  p_search text default '',
  p_limit integer default 100,
  p_offset integer default 0
)
returns table (
  member_id uuid,
  email text,
  display_name text,
  phone text,
  username text,
  country text,
  joined_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := nullif(trim(coalesce(p_search, '')), '');
begin
  if not public.is_staff() then
    raise exception 'Staff access required' using errcode = '42501';
  end if;
  if char_length(coalesce(p_search, '')) > 100 then
    raise exception 'Member search must be 100 characters or fewer' using errcode = '22023';
  end if;

  return query
    select
      u.id,
      u.email::text,
      coalesce(
        nullif(trim(p.display_name), ''),
        nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
        nullif(trim(u.raw_user_meta_data ->> 'name'), '')
      ),
      coalesce(nullif(trim(p.phone), ''), nullif(trim(u.phone), '')),
      p.username,
      p.country,
      u.created_at
    from auth.users as u
    left join public.profiles as p on p.id = u.id
    where coalesce(p.role, 'customer') = 'customer'
      and (
        v_search is null
        or coalesce(p.display_name, '') ilike '%' || v_search || '%'
        or coalesce(u.raw_user_meta_data ->> 'full_name', '') ilike '%' || v_search || '%'
        or coalesce(u.raw_user_meta_data ->> 'name', '') ilike '%' || v_search || '%'
        or coalesce(u.email, '') ilike '%' || v_search || '%'
        or coalesce(p.username, '') ilike '%' || v_search || '%'
        or coalesce(p.phone, u.phone, '') ilike '%' || v_search || '%'
      )
    order by u.created_at desc, u.id
    limit least(greatest(coalesce(p_limit, 100), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke all on function public.staff_list_members(text, integer, integer) from public, anon, authenticated;
grant execute on function public.staff_list_members(text, integer, integer) to authenticated;

notify pgrst, 'reload schema';
