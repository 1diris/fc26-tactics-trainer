ALTER TABLE public.careers ADD COLUMN badge jsonb;
ALTER TABLE public.careers ADD CONSTRAINT careers_badge_is_object CHECK (badge IS NULL OR jsonb_typeof(badge) = 'object');

CREATE POLICY "club_badges_select_own" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'club-badges' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "club_badges_insert_own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'club-badges'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.careers c
      WHERE c.user_id = auth.uid() AND c.id::text = (storage.foldername(name))[2]
    )
    AND (metadata ->> 'mimetype') = ANY (ARRAY['image/png', 'image/jpeg', 'image/webp'])
    AND lower(name) ~ '\.(png|jpe?g|webp)$'
  );

CREATE POLICY "club_badges_delete_own" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'club-badges' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE OR REPLACE FUNCTION public.own_photo_paths(p_career_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(bucket text, path text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select o.bucket_id, o.name
  from storage.objects o
  where auth.uid() is not null
    and o.bucket_id in ('career-screenshots', 'challenge-screenshots', 'club-badges')
    and (storage.foldername(o.name))[1] = auth.uid()::text
    and (p_career_id is null
      or (o.bucket_id in ('career-screenshots', 'club-badges') and (storage.foldername(o.name))[2] = p_career_id::text))
  order by o.name
  limit 1000
$function$;