create index if not exists christmas_gifts_poster_created_idx
  on public.christmas_gifts (created_at desc, share_id desc)
  where poster_path is not null;

create or replace function public.owner_list_christmas_posters(
  p_limit integer default 49,
  p_offset integer default 0
)
returns table (
  share_id uuid,
  recipient_name text,
  sender_name text,
  created_at timestamptz,
  poster_path text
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
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'Limit must be between 1 and 100' using errcode = '22023';
  end if;
  if p_offset is null or p_offset < 0 then
    raise exception 'Offset must be zero or greater' using errcode = '22023';
  end if;

  return query
    select gift.share_id, gift.recipient_name, gift.sender_name, gift.created_at, gift.poster_path
    from public.christmas_gifts gift
    where gift.poster_path is not null
    order by gift.created_at desc, gift.share_id desc
    limit p_limit
    offset p_offset;
end;
$$;

revoke all on function public.owner_list_christmas_posters(integer, integer) from public, anon;
grant execute on function public.owner_list_christmas_posters(integer, integer) to authenticated;

notify pgrst, 'reload schema';
