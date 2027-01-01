ALTER TABLE public.fc_players ADD COLUMN IF NOT EXISTS position_ratings jsonb;
COMMENT ON COLUMN public.fc_players.position_ratings IS 'FC 26 base rating per position (15 upper-case keys, integers, the number before the +/- sign in the source file).';

CREATE TABLE IF NOT EXISTS public.fc_position_ratings_staging (
  external_id integer PRIMARY KEY,
  ratings jsonb NOT NULL
);
ALTER TABLE public.fc_position_ratings_staging ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fc_position_ratings_staging FROM anon, authenticated;
COMMENT ON TABLE public.fc_position_ratings_staging IS 'Import staging for fc_players.position_ratings; not used by the app.';