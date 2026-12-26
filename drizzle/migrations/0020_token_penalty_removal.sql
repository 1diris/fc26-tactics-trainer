DO $migration$
DECLARE
  v_sql text := pg_get_functiondef('public.change_challenge_extras(text,text,jsonb)'::regprocedure);
BEGIN
  IF position('SELECT extras INTO v_extras' in v_sql) = 0 OR position('IF v_earned - v_spent < v_cost' in v_sql) = 0 THEN RAISE EXCEPTION 'Unexpected token function'; END IF;
  v_sql := replace(v_sql, '  v_cost int;', '  v_cost int;
  v_penalty_count int;');
  v_sql := replace(v_sql, 'SELECT extras INTO v_extras FROM public.challenge_progress', 'SELECT extras, penalty_count INTO v_extras, v_penalty_count FROM public.challenge_progress');
  v_sql := replace(v_sql, '    IF v_earned - v_spent < v_cost THEN RAISE EXCEPTION ''Not enough tokens''; END IF;', '    IF v_earned - v_spent < v_cost THEN RAISE EXCEPTION ''Not enough tokens''; END IF;
    IF p_payload->>''optionId'' = ''c26-t2'' THEN
      IF v_cost <> 2 THEN RAISE EXCEPTION ''Removing one penalty costs 2 tokens''; END IF;
      IF v_penalty_count < 1 THEN RAISE EXCEPTION ''No penalties to remove''; END IF;
      v_penalty_count := v_penalty_count - 1;
    END IF;');
  v_sql := replace(v_sql, 'SET extras = v_extras, updated_at = now()', 'SET extras = v_extras, penalty_count = v_penalty_count, updated_at = now()');
  EXECUTE v_sql;
END;
$migration$;