import { clubIdentity } from "./club-identity";

/** A club in the shared player database that a career can start from. */
export type StartingClub = { club: string; league: string | null; players: number };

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
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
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
