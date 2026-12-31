drop function if exists public.owner_list_christmas_posters_for_moderation(integer, integer);

create function public.owner_list_christmas_posters_for_moderation(
  p_limit integer default 49,
  p_offset integer default 0
)
returns table (
  share_id uuid,
  recipient_name text,
  sender_name text,
  created_at timestamptz,
  poster_path text,
  removed_at timestamptz,
  creator_email text,
  creator_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_owner() then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 or p_offset is null or p_offset < 0 then
    raise exception 'Invalid poster pagination' using errcode = '22023';
  end if;

  return query
    select
      gift.share_id,
      gift.recipient_name,
      gift.sender_name,
      gift.created_at,
      gift.poster_path,
      gift.removed_at,
      account.email::text,
      coalesce(
        nullif(trim(profile.display_name), ''),
        nullif(trim(account.raw_user_meta_data ->> 'full_name'), ''),
        nullif(trim(account.raw_user_meta_data ->> 'name'), ''),
        'Unknown account'
      )::text
    from public.christmas_gifts gift
    join auth.users account on account.id = gift.owner_id
    left join public.profiles profile on profile.id = gift.owner_id
    where gift.poster_path is not null
    order by gift.created_at desc, gift.share_id desc
    limit p_limit
    offset p_offset;
end;
$$;

revoke all on function public.owner_list_christmas_posters_for_moderation(integer, integer) from public, anon, authenticated;
grant execute on function public.owner_list_christmas_posters_for_moderation(integer, integer) to authenticated;

notify pgrst, 'reload schema';
