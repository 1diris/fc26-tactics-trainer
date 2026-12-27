ALTER TABLE public.photo_retention_settings ADD COLUMN IF NOT EXISTS old_photos_counted_from timestamptz;
UPDATE public.photo_retention_settings SET old_photos_counted_from = now() WHERE id AND old_photos_counted_from IS NULL;

CREATE OR REPLACE FUNCTION public.stale_career_photos(p_days integer, p_limit integer DEFAULT 500)
RETURNS TABLE(path text, uploaded_at timestamptz, saved boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  -- A photo uploaded before automatic deletion started counts its days from
  -- old_photos_counted_from; while that is empty, such photos are left alone.
  select o.name, t.counted_from, s.saved
  from storage.objects o
  cross join (select auto_delete_from, old_photos_counted_from from public.photo_retention_settings where id) r
  cross join lateral (
    select case when o.created_at >= r.auto_delete_from then o.created_at else r.old_photos_counted_from end as counted_from
  ) t
  cross join lateral (
    select exists (
      select 1 from public.screenshot_imports i
      where i.storage_path = o.name and i.status = 'approved'
        and (storage.foldername(o.name))[1] = i.user_id::text
    ) as saved
  ) s
  where o.bucket_id = 'career-screenshots'
    and t.counted_from is not null
    and (t.counted_from < now() - make_interval(days => p_days) or s.saved)
  order by t.counted_from, o.name
  limit least(greatest(p_limit, 1), 1000)
$$;

CREATE OR REPLACE FUNCTION public.stale_challenge_photos(p_days integer, p_limit integer DEFAULT 500)
RETURNS TABLE(path text, uploaded_at timestamptz, saved boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  select o.name, t.counted_from, s.saved
  from storage.objects o
  cross join (select auto_delete_from, old_photos_counted_from from public.photo_retention_settings where id) r
  cross join lateral (
    select case when o.created_at >= r.auto_delete_from then o.created_at else r.old_photos_counted_from end as counted_from
  ) t
  cross join lateral (
    select exists (
      select 1 from public.challenge_verifications v
      where o.name = any(v.storage_paths)
        and v.status in ('approved', 'not_met')
        and (storage.foldername(o.name))[1] = v.user_id::text
    ) as saved
  ) s
  where o.bucket_id = 'challenge-screenshots'
    and t.counted_from is not null
    and (t.counted_from < now() - make_interval(days => p_days) or s.saved)
  order by t.counted_from, o.name
  limit least(greatest(p_limit, 1), 1000)
$$;