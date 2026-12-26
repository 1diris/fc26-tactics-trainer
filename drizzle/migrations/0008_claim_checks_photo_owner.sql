create or replace function public.claim_screenshot_import(p_import_id uuid, p_token uuid default null)
returns setof public.screenshot_imports
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_token is null then
    if auth.uid() is null then raise exception 'Sign in required'; end if;
    return query
      update public.screenshot_imports
        set status = 'processing', started_at = now(), attempts = attempts + 1
        where id = p_import_id and status = 'queued' and user_id = auth.uid()
        returning *;
  else
    return query
      update public.screenshot_imports i
        set status = 'processing', started_at = now(), attempts = i.attempts + 1
        from public.screenshot_import_jobs j
        where i.id = p_import_id and i.status = 'queued' and j.import_id = i.id and j.token = p_token
          and left(i.storage_path, length(i.user_id::text || '/' || i.career_id::text || '/'))
              = i.user_id::text || '/' || i.career_id::text || '/'
        returning i.*;
  end if;
end;
$$;

revoke execute on function public.claim_screenshot_import(uuid, uuid) from public, anon;
grant execute on function public.claim_screenshot_import(uuid, uuid) to authenticated, service_role;