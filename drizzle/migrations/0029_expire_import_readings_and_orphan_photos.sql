ALTER TABLE public.screenshot_imports ADD COLUMN IF NOT EXISTS reading_deleted_at timestamptz;
COMMENT ON COLUMN public.screenshot_imports.reading_deleted_at IS 'When the stored reading (raw_result) of an import that was never saved was erased by the 7-day rule.';

-- Erases the stored reading of every import that was not saved once it is past
-- the limit, or once its photo has been deleted. Saved imports are never touched.
CREATE FUNCTION public.expire_import_readings(p_days integer)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
declare
  v_count integer;
begin
  update public.screenshot_imports i
     set raw_result = null, reading_deleted_at = now()
    from (select auto_delete_from, old_photos_counted_from from public.photo_retention_settings where id) r
   where i.status <> 'approved'
     and i.reading_deleted_at is null
     and (
       i.photo_deleted_at is not null
       or (case when i.created_at >= r.auto_delete_from then i.created_at else r.old_photos_counted_from end)
            < now() - make_interval(days => greatest(p_days, 1))
     );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
REVOKE ALL ON FUNCTION public.expire_import_readings(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_import_readings(integer) TO service_role;

-- Stored squad photos and badge images whose career no longer exists at all
-- (a recently deleted career still exists and keeps its files).
CREATE FUNCTION public.orphan_career_photos(p_limit integer DEFAULT 500)
RETURNS TABLE(bucket text, path text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.bucket_id in ('career-screenshots', 'club-badges')
    and not exists (
      select 1 from public.careers c
      where c.id::text = (storage.foldername(o.name))[2]
        and c.user_id::text = (storage.foldername(o.name))[1]
    )
  order by o.name
  limit least(greatest(p_limit, 1), 1000)
$$;
REVOKE ALL ON FUNCTION public.orphan_career_photos(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.orphan_career_photos(integer) TO service_role;