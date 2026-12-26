create extension if not exists pg_net with schema extensions;

alter table public.screenshot_imports
  add column batch_id uuid,
  add column file_name text,
  add column mime_type text,
  add column started_at timestamptz,
  add column attempts integer not null default 0;

create unique index screenshot_imports_batch_path_idx
  on public.screenshot_imports (batch_id, storage_path) where batch_id is not null;
create index screenshot_imports_career_created_idx
  on public.screenshot_imports (career_id, created_at desc);

create table public.screenshot_import_jobs (
  import_id uuid primary key references public.screenshot_imports(id) on delete cascade,
  token uuid not null default gen_random_uuid(),
  worker_url text,
  dispatched_at timestamptz
);
grant all on public.screenshot_import_jobs to service_role;
alter table public.screenshot_import_jobs enable row level security;

-- Where the database asks the app to read a photo. Published addresses use the
-- stable published address, previews the stable preview address.
create or replace function public.screenshot_import_worker_url(p_origin text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when p_origin is null or p_origin = 'none' or p_origin ~ '^https?://(localhost|127\.0\.0\.1)' then null
    when p_origin in (
      'https://id-preview--9a2334a8-5309-496d-a16f-25a2a99aaf46.lovable.app',
      'https://project--9a2334a8-5309-496d-a16f-25a2a99aaf46-dev.lovable.app'
    ) then 'https://project--9a2334a8-5309-496d-a16f-25a2a99aaf46-dev.lovable.app/api/public/import-worker'
    else 'https://project--9a2334a8-5309-496d-a16f-25a2a99aaf46.lovable.app/api/public/import-worker'
  end
$$;

-- Hands queued photos to the reader, at most two per career at a time.
create or replace function public.dispatch_screenshot_imports(p_career_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inflight integer;
  r record;
begin
  perform pg_advisory_xact_lock(hashtext('screenshot_imports:' || p_career_id::text));

  select count(*) into v_inflight
  from public.screenshot_imports i
  left join public.screenshot_import_jobs j on j.import_id = i.id
  where i.career_id = p_career_id
    and i.batch_id is not null
    and (
      (i.status = 'processing' and i.started_at > now() - interval '10 minutes')
      or (i.status = 'queued' and j.dispatched_at > now() - interval '2 minutes')
    );

  for r in
    select i.id, j.token, j.worker_url
    from public.screenshot_imports i
    join public.screenshot_import_jobs j on j.import_id = i.id
    where i.career_id = p_career_id
      and i.status = 'queued'
      and j.dispatched_at is null
      and j.worker_url is not null
    order by i.created_at, i.id
    limit greatest(0, 2 - v_inflight)
  loop
    update public.screenshot_import_jobs set dispatched_at = now() where import_id = r.id;
    perform net.http_post(
      url := r.worker_url,
      body := jsonb_build_object('importId', r.id, 'token', r.token),
      headers := '{"Content-Type":"application/json"}'::jsonb,
      timeout_milliseconds := 240000
    );
  end loop;
end;
$$;

create or replace function public.enqueue_screenshot_imports(
  p_career_id uuid,
  p_season_id uuid,
  p_batch_id uuid,
  p_paths text[],
  p_names text[],
  p_mimes text[],
  p_origin text
)
returns setof uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_prefix text;
  v_url text := public.screenshot_import_worker_url(p_origin);
  v_id uuid;
  i integer;
begin
  if v_user is null then raise exception 'Sign in required'; end if;
  if not exists (select 1 from public.careers where id = p_career_id and user_id = v_user) then
    raise exception 'Career not found';
  end if;
  if p_batch_id is null or coalesce(cardinality(p_paths), 0) < 1 or cardinality(p_paths) > 10 then
    raise exception 'Choose 1 to 10 photos';
  end if;
  if (select count(*) from public.screenshot_imports where batch_id = p_batch_id) + cardinality(p_paths) > 40 then
    raise exception 'Too many photos in one import';
  end if;
  if exists (select 1 from public.screenshot_imports where batch_id = p_batch_id and (user_id <> v_user or career_id <> p_career_id)) then
    raise exception 'Invalid import';
  end if;
  v_prefix := v_user::text || '/' || p_career_id::text || '/';
  if exists (select 1 from unnest(p_paths) as path where path is null or left(path, length(v_prefix)) <> v_prefix) then
    raise exception 'Invalid photo owner';
  end if;

  for i in 1 .. cardinality(p_paths) loop
    insert into public.screenshot_imports (career_id, season_id, user_id, storage_path, status, batch_id, file_name, mime_type)
    values (p_career_id, p_season_id, v_user, p_paths[i], 'queued', p_batch_id, left(p_names[i], 200), left(p_mimes[i], 100))
    on conflict (batch_id, storage_path) where batch_id is not null do nothing
    returning id into v_id;
    if v_id is not null then
      insert into public.screenshot_import_jobs (import_id, worker_url) values (v_id, v_url);
      return next v_id;
    end if;
    v_id := null;
  end loop;

  perform public.dispatch_screenshot_imports(p_career_id);
end;
$$;

create or replace function public.retry_screenshot_imports(p_ids uuid[], p_origin text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_url text := public.screenshot_import_worker_url(p_origin);
  v_new_batch uuid := gen_random_uuid();
  v_batch uuid;
  r record;
begin
  if v_user is null then raise exception 'Sign in required'; end if;
  if coalesce(cardinality(p_ids), 0) < 1 or cardinality(p_ids) > 40 then raise exception 'Nothing to retry'; end if;

  for r in
    select id, career_id, batch_id from public.screenshot_imports
    where id = any(p_ids) and user_id = v_user
      and (status in ('failed', 'empty', 'pending')
        or (status = 'processing' and coalesce(started_at, created_at) < now() - interval '10 minutes'))
    for update
  loop
    v_batch := coalesce(r.batch_id, v_new_batch);
    update public.screenshot_imports
      set status = 'queued', error_message = null, started_at = null, batch_id = v_batch
      where id = r.id;
    insert into public.screenshot_import_jobs (import_id, worker_url) values (r.id, v_url)
    on conflict (import_id) do update
      set token = gen_random_uuid(), worker_url = excluded.worker_url, dispatched_at = null;
    perform public.dispatch_screenshot_imports(r.career_id);
  end loop;
  return v_batch;
end;
$$;

-- One reader per photo: the owner (no token) or the background reader (token).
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
        returning i.*;
  end if;
end;
$$;

create or replace function public.screenshot_imports_dispatch_next()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.dispatch_screenshot_imports(new.career_id);
  return null;
end;
$$;

create trigger trg_screenshot_imports_next
  after update of status on public.screenshot_imports
  for each row
  when (old.status = 'processing' and new.status <> 'processing' and new.batch_id is not null)
  execute function public.screenshot_imports_dispatch_next();

revoke execute on function public.dispatch_screenshot_imports(uuid) from public, anon, authenticated;
revoke execute on function public.screenshot_imports_dispatch_next() from public, anon, authenticated;
revoke execute on function public.enqueue_screenshot_imports(uuid, uuid, uuid, text[], text[], text[], text) from public, anon;
revoke execute on function public.retry_screenshot_imports(uuid[], text) from public, anon;
revoke execute on function public.claim_screenshot_import(uuid, uuid) from public, anon;
grant execute on function public.enqueue_screenshot_imports(uuid, uuid, uuid, text[], text[], text[], text) to authenticated, service_role;
grant execute on function public.retry_screenshot_imports(uuid[], text) to authenticated, service_role;
grant execute on function public.claim_screenshot_import(uuid, uuid) to authenticated, service_role;
grant execute on function public.dispatch_screenshot_imports(uuid) to service_role;