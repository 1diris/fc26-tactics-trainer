ALTER TABLE public.challenge_progress ADD COLUMN IF NOT EXISTS extras jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.change_challenge_extras(p_challenge_id text, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_def jsonb;
  v_extras jsonb;
  v_key text;
  v_season int;
  v_period text;
  v_card text;
  v_result text;
  v_cost int;
  v_earned int;
  v_spent int;
  v_steps int;
  v_done int;
  v_story text;
  v_prev jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  -- Row-level security returns the definition to its owner only.
  SELECT definition INTO v_def FROM public.private_challenges WHERE id = p_challenge_id;
  IF v_def IS NULL THEN RAISE EXCEPTION 'Challenge not found'; END IF;
  SELECT extras INTO v_extras FROM public.challenge_progress WHERE user_id = v_uid AND challenge_id = p_challenge_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Start the challenge first'; END IF;

  IF p_action = 'draw' THEN
    v_season := (p_payload->>'season')::int;
    v_period := p_payload->>'period';
    IF v_season IS NULL OR v_season < 1 OR v_season > (v_def->>'seasons')::int
       OR NOT COALESCE(v_def->'cardPeriods', '[]'::jsonb) ? v_period THEN RAISE EXCEPTION 'No card is drawn in this period'; END IF;
    v_key := v_season || '-' || v_period;
    -- A card already drawn for this period is kept: never redrawn.
    IF v_extras->'cards'->v_key IS NULL THEN
      SELECT c->>'id' INTO v_card FROM jsonb_array_elements(COALESCE(v_def->'eventCards', '[]'::jsonb)) c
        WHERE c->>'id' NOT IN (SELECT d.value->>'cardId' FROM jsonb_each(COALESCE(v_extras->'cards', '{}'::jsonb)) d)
        ORDER BY random() LIMIT 1;
      IF v_card IS NULL THEN RAISE EXCEPTION 'No cards left to draw'; END IF;
      v_extras := jsonb_set(v_extras, ARRAY['cards'], COALESCE(v_extras->'cards', '{}'::jsonb) || jsonb_build_object(v_key, jsonb_build_object('cardId', v_card, 'drawnAt', now(), 'result', NULL)));
    END IF;

  ELSIF p_action = 'card_result' THEN
    v_key := p_payload->>'key';
    v_result := p_payload->>'result';
    IF v_extras->'cards'->v_key IS NULL THEN RAISE EXCEPTION 'Draw the card first'; END IF;
    IF v_result IS NOT NULL AND v_result NOT IN ('success', 'failed', 'skipped') THEN RAISE EXCEPTION 'Invalid card result'; END IF;
    v_extras := jsonb_set(v_extras, ARRAY['cards', v_key, 'result'], COALESCE(to_jsonb(v_result), 'null'::jsonb));
    SELECT count(*) INTO v_earned FROM jsonb_each(v_extras->'cards') d WHERE d.value->>'result' = 'success';
    SELECT COALESCE(sum((s->>'cost')::int), 0) INTO v_spent FROM jsonb_array_elements(COALESCE(v_extras->'tokensSpent', '[]'::jsonb)) s;
    IF v_earned < v_spent THEN RAISE EXCEPTION 'The token from this card is already spent'; END IF;

  ELSIF p_action = 'spend' THEN
    SELECT (t->>'cost')::int INTO v_cost FROM jsonb_array_elements(COALESCE(v_def->'tokenCosts', '[]'::jsonb)) t WHERE t->>'id' = p_payload->>'optionId';
    IF v_cost IS NULL OR v_cost < 1 THEN RAISE EXCEPTION 'Unknown token option'; END IF;
    SELECT count(*) INTO v_earned FROM jsonb_each(COALESCE(v_extras->'cards', '{}'::jsonb)) d WHERE d.value->>'result' = 'success';
    SELECT COALESCE(sum((s->>'cost')::int), 0) INTO v_spent FROM jsonb_array_elements(COALESCE(v_extras->'tokensSpent', '[]'::jsonb)) s;
    IF v_earned - v_spent < v_cost THEN RAISE EXCEPTION 'Not enough tokens'; END IF;
    v_extras := jsonb_set(v_extras, ARRAY['tokensSpent'], COALESCE(v_extras->'tokensSpent', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('optionId', p_payload->>'optionId', 'cost', v_cost, 'at', now())));

  ELSIF p_action = 'story' THEN
    v_story := p_payload->>'storyId';
    v_done := (p_payload->>'done')::int;
    SELECT jsonb_array_length(s->'steps') INTO v_steps FROM jsonb_array_elements(COALESCE(v_def->'stories', '[]'::jsonb)) s WHERE s->>'id' = v_story;
    IF v_steps IS NULL OR v_done IS NULL OR v_done < 0 OR v_done > v_steps THEN RAISE EXCEPTION 'Unknown story step'; END IF;
    v_extras := jsonb_set(v_extras, ARRAY['stories'], COALESCE(v_extras->'stories', '{}'::jsonb) || jsonb_build_object(v_story, v_done));

  ELSIF p_action = 'season' THEN
    v_season := (p_payload->>'season')::int;
    IF v_season IS NULL OR v_season < 1 OR v_season > (v_def->>'seasons')::int THEN RAISE EXCEPTION 'Unknown season'; END IF;
    IF length(COALESCE(p_payload->>'bestMoment', '')) > 500 THEN RAISE EXCEPTION 'Keep the best moment under 500 characters'; END IF;
    v_prev := v_extras->'seasons'->(v_season::text);
    v_extras := jsonb_set(v_extras, ARRAY['seasons'], COALESCE(v_extras->'seasons', '{}'::jsonb) || jsonb_build_object(v_season::text, jsonb_build_object(
      'closedAt', COALESCE(v_prev->'closedAt', to_jsonb(now())),
      'bestMoment', COALESCE(p_payload->>'bestMoment', ''),
      'trophies', CASE WHEN jsonb_typeof(p_payload->'trophies') = 'array' THEN p_payload->'trophies' ELSE '[]'::jsonb END,
      'unbeaten', COALESCE((p_payload->>'unbeaten')::boolean, false),
      'profit', COALESCE((p_payload->>'profit')::boolean, false),
      'cityWins', LEAST(20, GREATEST(0, COALESCE((p_payload->>'cityWins')::int, 0))))));
  ELSE
    RAISE EXCEPTION 'Invalid update';
  END IF;

  UPDATE public.challenge_progress SET extras = v_extras, updated_at = now() WHERE user_id = v_uid AND challenge_id = p_challenge_id;
  RETURN v_extras;
END;
$function$;

REVOKE ALL ON FUNCTION public.change_challenge_extras(text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.change_challenge_extras(text, text, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.change_challenge_progress(p_challenge_id text, p_action text, p_goal_id text DEFAULT NULL::text, p_completed boolean DEFAULT false, p_delta integer DEFAULT 1, p_source text DEFAULT 'manual'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF p_challenge_id IS NULL OR btrim(p_challenge_id) = '' THEN RAISE EXCEPTION 'Invalid challenge'; END IF;
  IF p_action NOT IN ('goal', 'penalty', 'reset') OR p_source NOT IN ('manual', 'auto') OR p_delta NOT BETWEEN -1 AND 1 THEN RAISE EXCEPTION 'Invalid progress update'; END IF;
  IF p_action = 'goal' AND (p_goal_id IS NULL OR btrim(p_goal_id) = '') THEN RAISE EXCEPTION 'Goal required'; END IF;

  UPDATE public.challenge_progress SET
    completions = CASE
      WHEN p_action = 'reset' THEN '{}'::jsonb
      WHEN p_action = 'goal' THEN jsonb_set(completions, ARRAY[p_goal_id], jsonb_build_object('completed', p_completed, 'source', p_source))
      ELSE completions
    END,
    penalty_count = CASE
      WHEN p_action = 'reset' THEN 0
      WHEN p_action = 'penalty' THEN greatest(0, penalty_count + p_delta)
      ELSE penalty_count
    END,
    extras = CASE WHEN p_action = 'reset' THEN '{}'::jsonb ELSE extras END,
    updated_at = now()
  WHERE user_id = auth.uid() AND challenge_id = p_challenge_id;

  IF NOT FOUND THEN RAISE EXCEPTION 'Start the challenge first'; END IF;
END;
$function$;