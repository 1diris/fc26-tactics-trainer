DROP POLICY "club_badges_insert_own" ON storage.objects;
CREATE POLICY "club_badges_insert_own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'club-badges'
    AND (storage.foldername(objects.name))[1] = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.careers c
      WHERE c.user_id = auth.uid() AND c.id::text = (storage.foldername(objects.name))[2]
    )
    AND (objects.metadata ->> 'mimetype') = ANY (ARRAY['image/png', 'image/jpeg', 'image/webp'])
    AND lower(objects.name) ~ '\.(png|jpe?g|webp)$'
  );