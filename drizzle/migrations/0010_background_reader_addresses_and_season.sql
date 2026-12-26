create or replace function public.screenshot_import_worker_url(p_origin text)
returns text language sql immutable set search_path=public as $$
select case
 when p_origin is null or p_origin='none' or p_origin ~ '^https?://(localhost|127\.0\.0\.1)' then null
 when p_origin in ('https://id-preview--9a2334a8-5309-496d-a16f-25a2a99aaf46.lovable.app','https://project--9a2334a8-5309-496d-a16f-25a2a99aaf46-dev.lovable.app')
 then 'https://id-preview--9a2334a8-5309-496d-a16f-25a2a99aaf46.lovable.app/api/public/import-worker'
 else 'https://careerchronicles.app/api/public/import-worker' end
$$;
create or replace function public.validate_screenshot_import_season()
returns trigger language plpgsql set search_path=public as $$
begin
 if new.batch_id is not null and new.season_id is not null and not exists(select 1 from public.seasons where id=new.season_id and career_id=new.career_id) then
 raise exception 'Season does not belong to this career'; end if;
 return new;
end;
$$;
create trigger trg_screenshot_import_season before insert or update of season_id,career_id,batch_id on public.screenshot_imports for each row execute function public.validate_screenshot_import_season();