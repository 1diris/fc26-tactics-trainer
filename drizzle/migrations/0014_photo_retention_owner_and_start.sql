CREATE TABLE IF NOT EXISTS public.photo_retention_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  auto_delete_from timestamptz NOT NULL
);
GRANT ALL ON public.photo_retention_settings TO service_role;
ALTER TABLE public.photo_retention_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.photo_retention_settings (id, auto_delete_from) VALUES (true, now()) ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.stale_career_photos(p_days integer, p_limit integer DEFAULT 500)
RETURNS TABLE(path text, uploaded_at timestamptz, saved boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  select o.name, o.created_at, s.saved
  from storage.objects o
  cross join lateral (
    select exists (
      select 1 from public.screenshot_imports i
      where i.storage_path = o.name and i.status = 'approved'
        and (storage.foldername(o.name))[1] = i.user_id::text
    ) as saved
  ) s
  where o.bucket_id = 'career-screenshots'
    and o.created_at >= (select auto_delete_from from public.photo_retention_settings where id)
    and (o.created_at < now() - make_interval(days => p_days) or s.saved)
  order by o.created_at
  limit least(greatest(p_limit, 1), 1000)
$$;
REVOKE EXECUTE ON FUNCTION public.stale_career_photos(integer, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stale_career_photos(integer, integer) TO service_role;