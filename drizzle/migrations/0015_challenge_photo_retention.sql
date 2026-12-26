ALTER TABLE public.challenge_verifications ADD COLUMN IF NOT EXISTS photos_deleted_at timestamptz;

CREATE OR REPLACE FUNCTION public.stale_challenge_photos(p_days integer, p_limit integer DEFAULT 500)
RETURNS TABLE(path text, uploaded_at timestamptz, saved boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  select o.name, o.created_at, s.saved
  from storage.objects o
  cross join lateral (
    select exists (
      select 1 from public.challenge_verifications v
      where o.name = any(v.storage_paths)
        and v.status in ('approved', 'not_met')
        and (storage.foldername(o.name))[1] = v.user_id::text
    ) as saved
  ) s
  where o.bucket_id = 'challenge-screenshots'
    and o.created_at >= (select auto_delete_from from public.photo_retention_settings where id)
    and (o.created_at < now() - make_interval(days => p_days) or s.saved)
  order by o.created_at
  limit least(greatest(p_limit, 1), 1000)
$$;
REVOKE EXECUTE ON FUNCTION public.stale_challenge_photos(integer, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stale_challenge_photos(integer, integer) TO service_role;