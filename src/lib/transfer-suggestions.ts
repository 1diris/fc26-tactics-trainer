import { playerKey } from "./football";

/** The parts of a squad player needed to recognise them in the player database. */
export type SquadIdentity = {
  name: string;
  age: number | null;
  fcPlayerId: string | null;
};

/** The parts of a database player needed to recognise them in the squad. */
export type DatabaseIdentity = {
  id: string;
  short_name: string;
  long_name?: string | null;
  age: number | null;
};

function tokens(name: string | null | undefined): string[] {
  return name ? playerKey(name).split(" ").filter(Boolean) : [];
}

/** "Bryan Mbeumo", "B. Mbeumo" and "Bryan Tetsadong Marceau Mbeumo" are one name. */
function sameName(squadName: string, player: DatabaseIdentity): boolean {
  const squad = tokens(squadName);
  if (squad.length === 0) return false;
  for (const candidate of [tokens(player.short_name), tokens(player.long_name)]) {
    if (candidate.length === 0) continue;
    if (candidate.join(" ") === squad.join(" ")) return true;
    if (squad.length < 2 || candidate.length < 2) continue;
    const [squadFirst = "", ...squadRest] = squad;
    const [candidateFirst = "", ...candidateRest] = candidate;
    // Every part of the shorter full name appears in the longer one.
    if (squadFirst.length > 1 && candidateFirst.length > 1) {
      const [short, long] = squad.length <= candidate.length ? [squad, candidate] : [candidate, squad];
      if (short.every((part) => long.includes(part))) return true;
      continue;
    }
    // One side is written with an initial: the initial and the surname must agree.
    if (
      squadFirst[0] === candidateFirst[0] &&
      squadRest.at(-1) === candidateRest.at(-1) &&
      (squadFirst.length === 1
        ? squadRest.every((part) => candidateRest.includes(part))
        : candidateRest.every((part) => squadRest.includes(part)))
    ) {
      return true;
    }
  }
  return false;
}

/** Career ages run ahead of the database by the seasons played, give or take a birthday. */
function sameAge(squadAge: number | null, databaseAge: number | null, seasonsPlayed: number): boolean {
  if (squadAge == null || databaseAge == null) return true;
  const gap = squadAge - databaseAge;
  return gap >= -1 && gap <= seasonsPlayed + 2;
}

/** Database match ID first; otherwise normalised name plus age. */
export function isInSquad(
  player: DatabaseIdentity,
  squad: readonly SquadIdentity[],
  seasonsPlayed = 0,
): boolean {
  if (squad.some((member) => member.fcPlayerId != null && member.fcPlayerId === player.id)) return true;
  return squad.some(
    (member) =>
      member.fcPlayerId == null &&
      sameName(member.name, player) &&
      sameAge(member.age, player.age, seasonsPlayed),
  );
}

/** Suggestions never include a player the club already owns. */
export function excludeSquadPlayers<T extends DatabaseIdentity>(
  players: readonly T[],
  squad: readonly SquadIdentity[],
  seasonsPlayed = 0,
): T[] {
  return players.filter((player) => !isInSquad(player, squad, seasonsPlayed));
}

export const NO_BUDGET_HINT = "Set a budget to use this filter";

export type BudgetFilter = {
  /** False while no budget is set: the filter cannot be used. */
  enabled: boolean;
  checked: boolean;
  /** Upper value bound to apply, or null when the filter is off. */
  maxValue: number | null;
  hint: string | null;
};

/** "Within budget" is only on when a budget exists and the user wants it. */
export function budgetFilter(budget: number | null | undefined, wanted: boolean): BudgetFilter {
  if (budget == null) return { enabled: false, checked: false, maxValue: null, hint: NO_BUDGET_HINT };
  return { enabled: true, checked: wanted, maxValue: wanted ? Math.round(budget) : null, hint: null };
}
