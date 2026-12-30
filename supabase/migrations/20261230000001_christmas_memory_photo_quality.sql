do $$
begin
  update storage.buckets
  set file_size_limit = 8388608
  where id = 'christmas-memories';

  if not found then
    raise exception 'The christmas-memories storage bucket must exist before increasing its photo size limit.';
  end if;
end;
$$;
