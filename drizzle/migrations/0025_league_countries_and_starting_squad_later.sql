ALTER TABLE public.fc_players ADD COLUMN league_country text;

UPDATE public.fc_players p SET league_country = m.country
FROM (VALUES
  ('2. Bundesliga','Germany'),('3. Liga','Germany'),('A-League Men','Australia'),('Allsvenskan','Sweden'),
  ('Categoría Primera A','Colombia'),('Championship','England'),('League One','England'),('League Two','England'),
  ('División de Fútbol Profesional','Bolivia'),('División Profesional','Paraguay'),('Ekstraklasa','Poland'),
  ('Eliteserien','Norway'),('Eredivisie','Netherlands'),('Hrvatska nogometna liga','Croatia'),('K League 1','South Korea'),
  ('La Liga','Spain'),('La Liga 2','Spain'),('Liga 1','Peru'),('Liga I','Romania'),('Liga Profesional de Fútbol','Argentina'),
  ('Ligue 1','France'),('Ligue 2','France'),('Major League Soccer','United States'),('Nemzeti Bajnokság I','Hungary'),
  ('Premier Division','Republic of Ireland'),('Premiership','Scotland'),('Premyer Liqa','Azerbaijan'),('Primeira Liga','Portugal'),
  ('Primera División','Uruguay'),('První liga','Czech Republic'),('Série A','Brazil'),('Serie B','Italy'),
  ('Süper Lig','Turkey'),('Superliga','Denmark'),('Veikkausliiga','Finland'),('1. Division','Cyprus')
) AS m(league, country)
WHERE p.league_name = m.league AND p.club_name IS NOT NULL;

-- Leagues whose name is shared by several countries: decided club by club.
UPDATE public.fc_players SET league_country = CASE
  WHEN club_name IN ('1. FC Heidenheim 1846','1. FC Köln','1. FC Union Berlin','1. FSV Mainz 05','Bayer 04 Leverkusen','Borussia Dortmund','Borussia Mönchengladbach','Eintracht Frankfurt','FC Augsburg','FC Bayern München','FC St. Pauli','Hamburger SV','RB Leipzig','SC Freiburg','SV Werder Bremen','TSG 1899 Hoffenheim','VfB Stuttgart','VfL Wolfsburg') THEN 'Germany'
  WHEN club_name IN ('FC Red Bull Salzburg','FK Austria Wien','Grazer AK 1902','LASK Linz','SC Rheindorf Altach','SK Rapid','SK Sturm Graz','SV Ried','TSV Hartberg','Wolfsberger AC','WSG Tirol') OR club_name LIKE 'Blau-Wei%Linz' THEN 'Austria'
END WHERE league_name = 'Bundesliga';

UPDATE public.fc_players SET league_country = CASE
  WHEN club_name IN ('Dynamo Kyiv','Shakhtar Donetsk') THEN 'Ukraine'
  WHEN club_name IN ('AFC Bournemouth','Arsenal','Aston Villa','Brentford','Brighton & Hove Albion','Burnley','Chelsea','Crystal Palace','Everton','Fulham FC','Leeds United','Liverpool','Manchester City','Manchester United','Newcastle United','Nottingham Forest','Sunderland','Tottenham Hotspur','West Ham United','Wolverhampton Wanderers') THEN 'England'
END WHERE league_name = 'Premier League';

UPDATE public.fc_players SET league_country = CASE
  WHEN club_name IN ('Barcelona de Guayaquil','Independiente del Valle','LDU Quito','Mushuc Runa','Universidad Católica del Ecuador') THEN 'Ecuador'
  WHEN club_name IN ('AC Milan','Atalanta','Bologna','Cagliari','Como','Cremonese','Fiorentina','Genoa','Hellas Verona FC','Inter','Juventus','Lazio','Lecce','Napoli','Parma','Pisa','Roma','Sassuolo','Torino','Udinese') THEN 'Italy'
END WHERE league_name = 'Serie A';

UPDATE public.fc_players SET league_country = CASE
  WHEN club_name = 'Al Ain' THEN 'United Arab Emirates'
  WHEN club_name IN ('Cercle Brugge KSV','Club Brugge KV','FCV Dender EH','KAA Gent','KRC Genk','KV Mechelen','KVC Westerlo','Oud-Heverlee Leuven','RAAL La Louvière','Royal Antwerp FC','Royal Charleroi Sporting Club','RSC Anderlecht','Sint-Truidense VV','Standard de Liège','SV Zulte Waregem','Union Saint-Gilloise') THEN 'Belgium'
  WHEN club_name IN ('Al Ahli SFC','Al Akhdoud Saudi Club','Al Ettifaq','Al Fateh','Al Fayha','Al Hazem FC','Al Hilal','Al Ittihad','Al Khaleej','Al Kholood','Al Nassr','Al Qadsiah FC','Al Riyadh','Al Shabab','Al Taawoun FC','Al-Najma SC','Damac FC','NEOM SC') THEN 'Saudi Arabia'
END WHERE league_name = 'Pro League';

UPDATE public.fc_players SET league_country = CASE
  WHEN club_name IN ('AEK Athens','Olympiacos FC','Panathinaikos FC','PAOK') THEN 'Greece'
  WHEN club_name IN ('BSC Young Boys','FC Basel 1893','FC Lausanne-Sport','FC Lugano','FC Luzern','FC Sion','FC St.Gallen 1879','FC Thun','FC Winterthur','FC Zürich','Grasshopper Club Zürich','Servette FC') THEN 'Switzerland'
  WHEN club_name IN ('Beijing Guoan','Changchun Yatai','Chengdu Rongcheng','Dalian Yingbo','Henan FC','Meizhou Hakka','Qingdao Hainiu FC','Qingdao West Coast FC','Shandong Taishan','Shanghai Port','Shanghai Shenhua','Shenzhen Peng City','Tianjin Jinmen Tiger','Wuhan Three Towns','Yunnan Yukun','Zhejiang FC') THEN 'China'
  WHEN club_name IN ('Bengaluru FC','Chennaiyin FC','East Bengal FC','FC Goa','Hyderabad FC','Jamshedpur FC','Kerala Blasters FC','Mohammedan SC','Mohun Bagan Super Giant','Mumbai City FC','NorthEast United','Odisha FC','Punjab FC','United Tigers SC') THEN 'India'
END WHERE league_name = 'Super League';

UPDATE public.fc_players SET league_country = CASE
  WHEN club_name IN ('Academia Puerto Cabello','Carabobo FC','Caracas FC','Deportivo Táchira') THEN 'Venezuela'
  WHEN club_name IN ('CD Palestino','Colo-Colo','Deportes Iquique','Unión Española','Universidad Católica','Universidad de Chile') THEN 'Chile'
END WHERE league_name = 'Primera Division';

CREATE INDEX IF NOT EXISTS fc_players_league_country_idx ON public.fc_players (league_name, league_country);

CREATE OR REPLACE FUNCTION public.fc_club_list()
RETURNS TABLE (club_name text, league_name text, country text, players integer, goalkeepers integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public
AS $$
  SELECT p.club_name, p.league_name, p.league_country,
         COUNT(*)::int, (COUNT(*) FILTER (WHERE p.positions[1] = 'GK'))::int
  FROM public.fc_players p
  WHERE p.club_name IS NOT NULL
  GROUP BY p.club_name, p.league_name, p.league_country
  ORDER BY p.club_name;
$$;
REVOKE ALL ON FUNCTION public.fc_club_list() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fc_club_list() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.fc_leagues()
RETURNS TABLE (league_name text, country text, league_level integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public
AS $$
  SELECT p.league_name, p.league_country, MIN(p.league_level)::int
  FROM public.fc_players p
  WHERE p.league_name IS NOT NULL AND p.club_name IS NOT NULL
  GROUP BY p.league_name, p.league_country
  ORDER BY MIN(p.league_level) NULLS LAST, p.league_name, p.league_country;
$$;
REVOKE ALL ON FUNCTION public.fc_leagues() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fc_leagues() TO authenticated, service_role;

ALTER TABLE public.careers ADD COLUMN starting_squad_at timestamptz;

-- Loads a starting squad into the caller's own career, only while it has no players.
CREATE OR REPLACE FUNCTION public.add_starting_squad(p_career_id uuid, p_season_id uuid, p_players jsonb)
RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_count integer;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not signed in.';
  END IF;
  IF p_players IS NULL OR jsonb_typeof(p_players) <> 'array'
     OR jsonb_array_length(p_players) = 0 OR jsonb_array_length(p_players) > 80 THEN
    RAISE EXCEPTION 'Invalid starting squad.';
  END IF;
  -- The row lock makes two taps load the squad once.
  PERFORM 1 FROM public.careers c WHERE c.id = p_career_id AND c.user_id = v_user FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Career not found.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.seasons s WHERE s.id = p_season_id AND s.career_id = p_career_id AND s.user_id = v_user) THEN
    RAISE EXCEPTION 'Season not found.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.players pl WHERE pl.career_id = p_career_id) THEN
    RAISE EXCEPTION 'This career already has players.';
  END IF;

  -- Each career gets its own player rows, so a change in one never reaches another.
  WITH src AS (
    SELECT gen_random_uuid() AS pid, e
    FROM jsonb_array_elements(p_players) AS e
  ), added AS (
    INSERT INTO public.players
      (id, career_id, user_id, name, primary_position, preferred_foot, nationality, fc_player_id, fc_match_source)
    SELECT pid, p_career_id, v_user, e->>'name', e->>'position', e->>'preferred_foot', e->>'nationality',
           (e->>'fc_player_id')::uuid, 'auto'
    FROM src
    RETURNING id
  )
  INSERT INTO public.player_snapshots
    (player_id, season_id, career_id, user_id, overall, potential, age, position, market_value, wage, contract_until)
  SELECT pid, p_season_id, p_career_id, v_user,
         (e->>'overall')::int, (e->>'potential')::int, (e->>'age')::int, e->>'position',
         (e->>'market_value')::numeric, (e->>'wage')::numeric, e->>'contract_until'
  FROM src;
  GET DIAGNOSTICS v_count = ROW_COUNT;

  UPDATE public.careers SET starting_squad_at = now() WHERE id = p_career_id;
  RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.add_starting_squad(uuid, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_starting_squad(uuid, uuid, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_career_with_squad(
  p_name text, p_club text, p_league text, p_season_label text, p_players jsonb
)
RETURNS TABLE (career_id uuid, season_id uuid)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public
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

  IF jsonb_array_length(p_players) > 0 THEN
    PERFORM public.add_starting_squad(v_career, v_season, p_players);
  END IF;

  RETURN QUERY SELECT v_career, v_season;
END;
$$;