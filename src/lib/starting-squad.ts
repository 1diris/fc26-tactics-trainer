import { clubIdentity } from "./club-identity";
import { foldText } from "./fold-text";

/** A club in the shared player database that a career can start from. */
export type StartingClub = {
  club: string;
  league: string | null;
  /** Country of the league, so leagues that share a name are told apart. */
  country: string | null;
  players: number;
  goalkeepers: number;
};

/** Shown wherever a starting squad is offered or in use. */
export const STARTING_SQUAD_NOTE =
  "Starting squad from FC 26, data from August 2026. Your save may differ slightly. Players out on loan may be missing, and loaned-in players are not marked.";
export const INCOMPLETE_SQUAD = "Squad may be incomplete";

/** Fewer than 18 players or fewer than 2 goalkeepers: the user is told and offered photo import. */
export function squadMayBeIncomplete(club: { players: number; goalkeepers: number }): boolean {
  return club.players > 0 && (club.players < 18 || club.goalkeepers < 2);
}

/** "Bundesliga · Austria": a league is always named with its country. */
export function leagueLabel(league: string | null, country: string | null): string {
  return [league, country].filter((part): part is string => !!part).join(" · ");
}

/**
 * The database club a career's club text stands for: the same name (in the
 * career's league when several share it), else the same club identity. Null
 * when none or more than one fits, so a squad is never loaded on a guess.
 */
export function matchStartingClub(clubs: StartingClub[], club: string, league: string | null): StartingClub | null {
  const wanted = club.trim().toLowerCase();
  if (!wanted) return null;
  const withSquad = clubs.filter((entry) => entry.players > 0);
  const pick = (found: StartingClub[]): StartingClub | null => {
    if (found.length === 1) return found[0] ?? null;
    const inLeague = found.filter((entry) => !!league && entry.league?.toLowerCase() === league.trim().toLowerCase());
    return inLeague.length === 1 ? (inLeague[0] ?? null) : null;
  };
  const sameName = withSquad.filter((entry) => entry.club.toLowerCase() === wanted);
  if (sameName.length > 0) return pick(sameName);
  const identity = clubIdentity(club);
  if (!identity.known) return null;
  return pick(withSquad.filter((entry) => clubIdentity(entry.club).fullName === identity.fullName));
}

export type FcSquadPlayer = {
  id: string;
  short_name: string;
  positions: string[] | null;
  overall: number | null;
  potential: number | null;
  age: number | null;
  value_eur: number | null;
  wage_eur: number | null;
  contract_until: number | null;
  preferred_foot: string | null;
  nationality_name: string | null;
};

export type StartingSquadRow = {
  fc_player_id: string;
  name: string;
  position: string | null;
  overall: number | null;
  potential: number | null;
  age: number | null;
  market_value: number | null;
  wage: number | null;
  contract_until: string | null;
  preferred_foot: string | null;
  nationality: string | null;
};

/**
 * Contract length as the game shows it at the start of a season ("3y 9m"),
 * the same form photo imports save. Unknown or already ended gives null.
 */
export function startingContract(endYear: number | null, startYear: number | null): string | null {
  if (endYear === null || startYear === null) return null;
  const years = endYear - startYear;
  if (years <= 0) return null;
  return years === 1 ? "9m" : `${years - 1}y 9m`;
}

/** One row per database player; a career saves these as its own copies. */
export function startingSquadRows(players: FcSquadPlayer[], startYear: number | null): StartingSquadRow[] {
  const seen = new Set<string>();
  const rows: StartingSquadRow[] = [];
  for (const player of players) {
    if (seen.has(player.id)) continue;
    seen.add(player.id);
    rows.push({
      fc_player_id: player.id,
      name: player.short_name,
      position: player.positions?.[0] ?? null,
      overall: player.overall,
      potential: player.potential,
      age: player.age,
      market_value: player.value_eur,
      wage: player.wage_eur,
      contract_until: startingContract(player.contract_until, startYear),
      preferred_foot: player.preferred_foot,
      nationality: player.nationality_name,
    });
  }
  return rows;
}

function fold(text: string): string {
  return foldText(text)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Clubs matching what the user typed, by full or short name; best matches first. */
export function searchClubs(clubs: StartingClub[], query: string, limit = 8): StartingClub[] {
  const wanted = fold(query);
  if (!wanted) return [];
  const words = wanted.split(" ");
  const scored: { club: StartingClub; rank: number }[] = [];
  for (const club of clubs) {
    const full = fold(club.club);
    const short = fold(clubIdentity(club.club).shortName);
    const hit = (text: string) => words.every((word) => text.includes(word));
    if (!hit(full) && !hit(short)) continue;
    const rank = full === wanted || short === wanted ? 0 : full.startsWith(wanted) || short.startsWith(wanted) ? 1 : 2;
    scored.push({ club, rank });
  }
  return scored
    .sort((a, b) => a.rank - b.rank || b.club.players - a.club.players || a.club.club.localeCompare(b.club.club))
    .slice(0, limit)
    .map((entry) => entry.club);
}

/**
 * Save name offered for a new career: the club's short name, numbered when the
 * user already has a career with that club ("Betis 2"), and never a name in use.
 */
export function suggestSaveName(club: string, existing: { name: string; club: string }[]): string {
  const identity = clubIdentity(club);
  const sameClub = existing.filter((career) => clubIdentity(career.club).fullName === identity.fullName);
  if (sameClub.length === 0) return identity.shortName;
  const taken = new Set(existing.map((career) => career.name.trim().toLowerCase()));
  let number = sameClub.length + 1;
  while (taken.has(`${identity.shortName} ${number}`.toLowerCase())) number += 1;
  return `${identity.shortName} ${number}`;
}
