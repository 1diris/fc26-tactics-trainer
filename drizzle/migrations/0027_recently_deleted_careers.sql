ALTER TABLE public.careers
  ADD COLUMN deleted_at timestamptz,
  ADD COLUMN deleted_challenge_ids text[] NOT NULL DEFAULT '{}';

CREATE INDEX careers_deleted_at_idx ON public.careers (deleted_at) WHERE deleted_at IS NOT NULL;

-- A deleted career is invisible to its owner's ordinary reads and writes.
CREATE POLICY careers_not_deleted ON public.careers AS RESTRICTIVE FOR ALL TO authenticated
  USING (deleted_at IS NULL) WITH CHECK (deleted_at IS NULL);

-- Everything that belongs to a career follows it: hidden while the career is.
CREATE POLICY players_active_career ON public.players AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.careers c WHERE c.id = players.career_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.careers c WHERE c.id = players.career_id));
CREATE POLICY seasons_active_career ON public.seasons AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.careers c WHERE c.id = seasons.career_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.careers c WHERE c.id = seasons.career_id));
CREATE POLICY player_snapshots_active_career ON public.player_snapshots AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.careers c WHERE c.id = player_snapshots.career_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.careers c WHERE c.id = player_snapshots.career_id));
CREATE POLICY tactics_active_career ON public.tactics AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.careers c WHERE c.id = tactics.career_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.careers c WHERE c.id = tactics.career_id));
CREATE POLICY transfer_targets_active_career ON public.transfer_targets AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.careers c WHERE c.id = transfer_targets.career_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.careers c WHERE c.id = transfer_targets.career_id));
CREATE POLICY youth_players_active_career ON public.youth_players AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.careers c WHERE c.id = youth_players.career_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.careers c WHERE c.id = youth_players.career_id));
CREATE POLICY screenshot_imports_active_career ON public.screenshot_imports AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.careers c WHERE c.id = screenshot_imports.career_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.careers c WHERE c.id = screenshot_imports.career_id));

-- What the delete confirmation shows: players, stored photos and linked challenges.
CREATE FUNCTION public.career_delete_summary(p_career_id uuid)
RETURNS TABLE(players integer, photos integer, challenge_ids text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  select
    (select count(*) from public.players p where p.career_id = c.id)::integer,
    (select count(*) from storage.objects o
      where o.bucket_id = 'career-screenshots'
        and (storage.foldername(o.name))[1] = c.user_id::text
        and (storage.foldername(o.name))[2] = c.id::text)::integer,
    coalesce((select array_agg(g.challenge_id order by g.challenge_id) from public.challenge_progress g
      where g.user_id = c.user_id and g.career_id = c.id), '{}')
  from public.careers c
  where c.id = p_career_id and c.user_id = auth.uid() and c.deleted_at is null
$$;

-- Moves a career to "Recently deleted". Its challenge links are remembered and released.
CREATE FUNCTION public.soft_delete_career(p_career_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if v_user is null then raise exception 'Sign in first.'; end if;
  select id into v_id from public.careers
    where id = p_career_id and user_id = v_user and deleted_at is null for update;
  if v_id is null then raise exception 'Career not found.'; end if;
  update public.careers
    set deleted_at = now(),
        deleted_challenge_ids = coalesce((select array_agg(g.challenge_id) from public.challenge_progress g
          where g.user_id = v_user and g.career_id = p_career_id), '{}')
    where id = p_career_id;
  update public.challenge_progress set career_id = null
    where user_id = v_user and career_id = p_career_id;
end;
$$;

CREATE FUNCTION public.deleted_careers()
RETURNS TABLE(id uuid, name text, club text, league text, badge jsonb, deleted_at timestamptz, player_count integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  select c.id, c.name, c.club, c.league, c.badge, c.deleted_at,
    (select count(*) from public.players p where p.career_id = c.id)::integer
  from public.careers c
  where c.user_id = auth.uid() and c.deleted_at is not null
  order by c.deleted_at desc, c.id
$$;

-- Brings a deleted career back; its challenges are linked again unless they were linked elsewhere meanwhile.
CREATE FUNCTION public.restore_career(p_career_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
declare
  v_user uuid := auth.uid();
  v_ids text[];
begin
  if v_user is null then raise exception 'Sign in first.'; end if;
  select deleted_challenge_ids into v_ids from public.careers
    where id = p_career_id and user_id = v_user and deleted_at is not null for update;
  if not found then raise exception 'Career not found.'; end if;
  update public.careers set deleted_at = null, deleted_challenge_ids = '{}' where id = p_career_id;
  update public.challenge_progress set career_id = p_career_id
    where user_id = v_user and challenge_id = any(v_ids) and career_id is null;
end;
$$;

-- Permanently deletes a career that is already in "Recently deleted".
CREATE FUNCTION public.purge_career(p_career_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  delete from public.careers
    where id = p_career_id and user_id = auth.uid() and deleted_at is not null;
  if not found then raise exception 'Career not found.'; end if;
end;
$$;

-- For the daily clean-up only: stored photos of careers deleted more than p_days ago.
CREATE FUNCTION public.expired_career_photos(p_days integer, p_limit integer DEFAULT 500)
RETURNS TABLE(bucket text, path text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  select o.bucket_id, o.name
  from public.careers c
  join storage.objects o
    on o.bucket_id in ('career-screenshots', 'club-badges')
   and (storage.foldername(o.name))[1] = c.user_id::text
   and (storage.foldername(o.name))[2] = c.id::text
  where c.deleted_at < now() - make_interval(days => p_days)
  order by o.name
  limit least(greatest(p_limit, 1), 1000)
$$;

REVOKE ALL ON FUNCTION public.career_delete_summary(uuid), public.soft_delete_career(uuid), public.deleted_careers(),
  public.restore_career(uuid), public.purge_career(uuid), public.expired_career_photos(integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.career_delete_summary(uuid), public.soft_delete_career(uuid), public.deleted_careers(),
  public.restore_career(uuid), public.purge_career(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.expired_career_photos(integer, integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.expired_career_photos(integer, integer) TO service_role;