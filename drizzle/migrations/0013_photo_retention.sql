ALTER TABLE public.screenshot_imports ADD COLUMN IF NOT EXISTS photo_deleted_at timestamptz;
CREATE INDEX IF NOT EXISTS screenshot_imports_storage_path_idx ON public.screenshot_imports (storage_path);

CREATE OR REPLACE FUNCTION public.own_photo_paths(p_career_id uuid DEFAULT NULL)
RETURNS TABLE(bucket text, path text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  select o.bucket_id, o.name
  from storage.objects o
  where auth.uid() is not null
    and o.bucket_id in ('career-screenshots', 'challenge-screenshots')
    and (storage.foldername(o.name))[1] = auth.uid()::text
    and (p_career_id is null
      or (o.bucket_id = 'career-screenshots' and (storage.foldername(o.name))[2] = p_career_id::text))
  order by o.name
  limit 1000
$$;
REVOKE EXECUTE ON FUNCTION public.own_photo_paths(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.own_photo_paths(uuid) TO authenticated, service_role;

-- Photos due for deletion: from saved imports, or older than p_days.
-- Photos uploaded before the automatic clean-up existed are left out until the owner approves deleting them.
CREATE OR REPLACE FUNCTION public.stale_career_photos(p_days integer, p_limit integer DEFAULT 500)
RETURNS TABLE(path text, uploaded_at timestamptz, saved boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  select o.name, o.created_at,
    exists (select 1 from public.screenshot_imports i where i.storage_path = o.name and i.status = 'approved')
  from storage.objects o
  where o.bucket_id = 'career-screenshots'
    and o.created_at >= timestamptz '2026-12-26 12:30:00+00'
    and (o.created_at < now() - make_interval(days => p_days)
      or exists (select 1 from public.screenshot_imports i where i.storage_path = o.name and i.status = 'approved'))
  order by o.created_at
  limit least(greatest(p_limit, 1), 1000)
$$;
REVOKE EXECUTE ON FUNCTION public.stale_career_photos(integer, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stale_career_photos(integer, integer) TO service_role;