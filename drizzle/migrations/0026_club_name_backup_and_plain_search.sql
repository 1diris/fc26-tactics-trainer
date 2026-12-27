CREATE OR REPLACE FUNCTION public.fold_text(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT replace(replace(replace(replace(
    translate(
      lower(regexp_replace(normalize(coalesce(p, ''), NFD), '[\u0300-\u036f]', '', 'g')),
      'łøđıð', 'lodid'),
    'ß', 'ss'), 'æ', 'ae'), 'œ', 'oe'), 'þ', 'th')
$$;

ALTER TABLE public.fc_players
  ADD COLUMN search_text text GENERATED ALWAYS AS (
    public.fold_text(coalesce(short_name, '') || ' ' || coalesce(long_name, '') || ' ' || coalesce(club_name, ''))
  ) STORED;

CREATE TABLE public.fc_club_name_backup (
  fc_player_id uuid PRIMARY KEY,
  old_club_name text NOT NULL,
  new_club_name text NOT NULL,
  backed_up_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.fc_club_name_backup TO service_role;
ALTER TABLE public.fc_club_name_backup ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.fc_club_name_backup IS 'Backup of fc_players.club_name before the broken-character repair of 27 Dec 2026; restore with UPDATE fc_players SET club_name = old_club_name.';

INSERT INTO public.fc_club_name_backup (fc_player_id, old_club_name, new_club_name)
SELECT p.id, p.club_name, m.new_name
FROM public.fc_players p
JOIN (VALUES
  ('Ã–sters IF', 'Östers IF'),
  ('Ã‡aykur Rizespor', 'Çaykur Rizespor'),
  ('AS Saint-Ã‰tienne', 'AS Saint-Étienne'),
  ('AsociaÈ›ia Clubul Sportiv Petrolul 52', 'Asociația Clubul Sportiv Petrolul 52'),
  ('BeÅŸiktaÅŸ JK', 'Beşiktaş JK'),
  ('Blau-WeiÃŸ Linz', 'Blau-Weiß Linz'),
  ('Dinamo BucureÅŸti', 'Dinamo Bucureşti'),
  ('FC ArgeÈ™', 'FC Argeș'),
  ('FC BotoÅŸani', 'FC Botoşani'),
  ('FCV Farul ConstanÈ›a', 'FCV Farul Constanța'),
  ('Jagiellonia BiaÅ‚ystok', 'Jagiellonia Białystok'),
  ('Lech PoznaÅ„', 'Lech Poznań'),
  ('Lechia GdaÅ„sk', 'Lechia Gdańsk'),
  ('Medipol BaÅŸakÅŸehir FK', 'Medipol Başakşehir FK'),
  ('Metaloglobus BucureÈ™ti', 'Metaloglobus București'),
  ('OÈ›elul GalaÈ›i', 'Oțelul Galați'),
  ('PogoÅ„ Szczecin', 'Pogoń Szczecin'),
  ('QarabaÄŸ FK', 'Qarabağ FK'),
  ('Viktoria PlzeÅˆ', 'Viktoria Plzeň'),
  ('WisÅ‚a PÅ‚ock', 'Wisła Płock'),
  ('ZagÅ‚Ä™bie Lubin', 'Zagłębie Lubin')
) AS m(old_name, new_name) ON m.old_name = p.club_name;