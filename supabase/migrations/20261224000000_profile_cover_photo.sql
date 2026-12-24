alter table public.profiles add column if not exists cover_path text;

grant update (cover_path) on public.profiles to authenticated;
