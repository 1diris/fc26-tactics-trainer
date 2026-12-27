CREATE OR REPLACE FUNCTION public.fc_clubs()
RETURNS TABLE (club_name text, league_name text, players integer)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT p.club_name, p.league_name, COUNT(*)::int AS players
  FROM public.fc_players p
  WHERE p.club_name IS NOT NULL
  GROUP BY p.club_name, p.league_name
  ORDER BY p.club_name;
$$;

REVOKE ALL ON FUNCTION public.fc_clubs() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fc_clubs() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.create_career_with_squad(
  p_name text,
  p_club text,
  p_league text,
  p_season_label text,
  p_players jsonb
)
RETURNS TABLE (career_id uuid, season_id uuid)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_career uuid;
  v_season uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not signed in.';
  END IF;
  IF coalesce(btrim(p_name), '') = '' OR coalesce(btrim(p_club), '') = '' OR coalesce(btrim(p_season_label), '') = '' THEN
    RAISE EXCEPTION 'Club, save name and season are required.';
  END IF;
  IF p_players IS NULL OR jsonb_typeof(p_players) <> 'array' OR jsonb_array_length(p_players) > 80 THEN
    RAISE EXCEPTION 'Invalid starting squad.';
  END IF;

  -- Always a new career: an existing career with the same club is never touched.
  INSERT INTO public.careers (user_id, name, club, league)
  VALUES (v_user, btrim(p_name), btrim(p_club), nullif(btrim(coalesce(p_league, '')), ''))
  RETURNING id INTO v_career;

  INSERT INTO public.seasons (career_id, user_id, label, sort_order)
  VALUES (v_career, v_user, btrim(p_season_label), 0)
  RETURNING id INTO v_season;

  UPDATE public.careers SET current_season_id = v_season WHERE id = v_career;

  -- Each career gets its own player rows, so a change in one never reaches another.
  WITH src AS (
    SELECT gen_random_uuid() AS pid, e
    FROM jsonb_array_elements(p_players) AS e
  ), added AS (
    INSERT INTO public.players
      (id, career_id, user_id, name, primary_position, preferred_foot, nationality, fc_player_id, fc_match_source)
    SELECT pid, v_career, v_user, e->>'name', e->>'position', e->>'preferred_foot', e->>'nationality',
           (e->>'fc_player_id')::uuid, 'auto'
    FROM src
    RETURNING id
  )
  INSERT INTO public.player_snapshots
    (player_id, season_id, career_id, user_id, overall, potential, age, position, market_value, wage, contract_until)
  SELECT pid, v_season, v_career, v_user,
         (e->>'overall')::int, (e->>'potential')::int, (e->>'age')::int, e->>'position',
         (e->>'market_value')::numeric, (e->>'wage')::numeric, e->>'contract_until'
  FROM src;

  RETURN QUERY SELECT v_career, v_season;
END;
$$;

REVOKE ALL ON FUNCTION public.create_career_with_squad(text, text, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_career_with_squad(text, text, text, text, jsonb) TO authenticated;