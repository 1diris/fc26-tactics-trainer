import { normalizePosition, playerKey } from "@/lib/football";

export type MatchablePlayer = {
  name: string;
  shirt_number?: number | null | undefined;
  age?: number | null | undefined;
  position?: string | null | undefined;
};

/** Years an imported age may differ from the age the squad player should have now. */
export const IMPORT_AGE_TOLERANCE = 1;

function comparableName(name: string): string {
  return playerKey(name)
    .split(" ")
    .filter((part) => part.length > 1)
    .join(" ");
}

/** "J. Fletcher" and "Tyler Fletcher" share a surname but are different people. */
function initialsConflict(leftKey: string, rightKey: string): boolean {
  const left = leftKey.split(" ");
  const right = rightKey.split(" ");
  const leftFirst = left[0] ?? "";
  const rightFirst = right[0] ?? "";
  if (left.length < 2 || right.length < 2) return false;
  if (leftFirst.length !== 1 && rightFirst.length !== 1) return false;
  return leftFirst[0] !== rightFirst[0];
}

/**
 * How two names relate.
 * "exact": the same name. "strong": the same surname and a fitting first name
 * or initial ("T. Alexander-Arnold" / "Trent Alexander-Arnold").
 * "surname": only the surname is shared because one side has no first name
 * ("Fletcher" / "Jack Fletcher") — never enough on its own.
 */
export type NameLink = "exact" | "strong" | "surname";

export function nameLink(left: string, right: string): NameLink | null {
  const leftKey = playerKey(left);
  const rightKey = playerKey(right);
  if (!leftKey || !rightKey) return null;
  if (leftKey === rightKey || leftKey.replaceAll(" ", "") === rightKey.replaceAll(" ", "")) {
    return "exact";
  }
  if (initialsConflict(leftKey, rightKey)) return null;

  const leftComparable = comparableName(left);
  const rightComparable = comparableName(right);
  if (!leftComparable || !rightComparable) return null;
  const sameSurname =
    leftComparable === rightComparable ||
    leftComparable.endsWith(` ${rightComparable}`) ||
    rightComparable.endsWith(` ${leftComparable}`);
  if (!sameSurname) return null;

  const surnameParts = Math.min(leftComparable.split(" ").length, rightComparable.split(" ").length);
  const leftGiven = leftKey.split(" ").length - surnameParts;
  const rightGiven = rightKey.split(" ").length - surnameParts;
  return leftGiven > 0 && rightGiven > 0 ? "strong" : "surname";
}

function sameShirtAndSurname(player: MatchablePlayer, incoming: MatchablePlayer): boolean {
  return Boolean(
    player.shirt_number &&
      incoming.shirt_number &&
      player.shirt_number === incoming.shirt_number &&
      comparableName(player.name).split(" ").at(-1) === comparableName(incoming.name).split(" ").at(-1),
  );
}

/** true = supports, false = contradicts, null = cannot tell. */
function ageEvidence(player: MatchablePlayer, incoming: MatchablePlayer): boolean | null {
  if (player.age == null || incoming.age == null) return null;
  return Math.abs(player.age - incoming.age) <= IMPORT_AGE_TOLERANCE;
}

/** A changed outfield position is no contradiction: players can be retrained. */
function positionEvidence(player: MatchablePlayer, incoming: MatchablePlayer): boolean | null {
  const own = normalizePosition(player.position);
  const theirs = normalizePosition(incoming.position);
  if (!own || !theirs) return null;
  if (own === theirs) return true;
  return own === "GK" || theirs === "GK" ? false : null;
}

export type ImportResolution =
  | { status: "match"; index: number }
  | { status: "new" }
  | { status: "choose"; indexes: number[]; reason: string };

/**
 * Decides which squad player an imported row belongs to. `squad` ages must be
 * the ages the players should have in the season being imported.
 *
 * A bare surname is only merged when exactly one squad player has it and age
 * or position fits. With several candidates, or conflicting evidence, the
 * result is "choose": the user picks, and the first match is never taken.
 */
export function resolveImportPlayer(
  squad: readonly MatchablePlayer[],
  incoming: MatchablePlayer,
): ImportResolution {
  const exact: number[] = [];
  const strong: number[] = [];
  const surname: number[] = [];
  squad.forEach((player, index) => {
    const link = nameLink(player.name, incoming.name);
    if (link === "exact") exact.push(index);
    else if (link === "strong" || sameShirtAndSurname(player, incoming)) strong.push(index);
    else if (link === "surname") surname.push(index);
  });

  if (exact.length > 0) {
    // Two rows that both read "Fletcher" but are years apart are two people.
    const single = playerKey(incoming.name).split(" ").length === 1;
    const pool = single
      ? exact.filter((index) => {
          const player = squad[index];
          return player ? ageEvidence(player, incoming) !== false : false;
        })
      : exact;
    const only = pool[0];
    if (pool.length === 1 && only !== undefined) return { status: "match", index: only };
    return {
      status: "choose",
      indexes: exact,
      reason: pool.length > 1 ? "Several players have this name." : "The age does not fit the player with this name.",
    };
  }

  const firstStrong = strong[0];
  if (strong.length === 1 && firstStrong !== undefined) return { status: "match", index: firstStrong };
  if (strong.length > 1) {
    return { status: "choose", indexes: strong, reason: "Several players fit this name." };
  }

  const candidate = surname[0];
  if (candidate === undefined) return { status: "new" };
  if (surname.length > 1) {
    return { status: "choose", indexes: surname, reason: "Several players share this surname." };
  }
  const player = squad[candidate];
  if (!player) return { status: "new" };
  const age = ageEvidence(player, incoming);
  const position = positionEvidence(player, incoming);
  if (age === false || position === false) {
    return { status: "choose", indexes: surname, reason: `Age or position does not fit ${player.name}.` };
  }
  if (age || position) return { status: "match", index: candidate };
  return { status: "choose", indexes: surname, reason: "Only the surname is known." };
}

/** Index of the one player this row clearly belongs to, or -1. Never a guess. */
export function findMatchingPlayerIndex<T extends MatchablePlayer>(
  players: readonly T[],
  candidate: MatchablePlayer,
): number {
  const resolution = resolveImportPlayer(players, candidate);
  return resolution.status === "match" ? resolution.index : -1;
}

type SeasonOrder = { id: string; sort_order: number };
type StoredPlayer = { id: string; name: string; shirt_number?: number | null; primary_position?: string | null };
type StoredSnapshot = { player_id: string; season_id: string; age: number | null; position: string | null };

export type ImportSquadPlayer = MatchablePlayer & { id: string };

/**
 * The stored squad as it should look in the season being imported: each
 * player's last known age is moved forward by the seasons played since.
 */
export function squadForImport(
  players: readonly StoredPlayer[],
  snapshots: readonly StoredSnapshot[],
  seasons: readonly SeasonOrder[],
  seasonId: string | null,
): ImportSquadPlayer[] {
  const order = new Map([...seasons].sort((a, b) => a.sort_order - b.sort_order).map((season, index) => [season.id, index]));
  const target = seasonId ? order.get(seasonId) : undefined;
  const latest = new Map<string, { at: number; snapshot: StoredSnapshot }>();
  for (const snapshot of snapshots) {
    const at = order.get(snapshot.season_id);
    if (at === undefined) continue;
    const known = latest.get(snapshot.player_id);
    const better = !known || at > known.at || (at === known.at && known.snapshot.age == null && snapshot.age != null);
    if (better) latest.set(snapshot.player_id, { at, snapshot });
  }
  return players.map((player) => {
    const entry = latest.get(player.id);
    const age = entry?.snapshot.age ?? null;
    return {
      id: player.id,
      name: player.name,
      shirt_number: player.shirt_number ?? null,
      age: age == null ? null : age + (target === undefined || !entry ? 0 : target - entry.at),
      position: entry?.snapshot.position ?? player.primary_position ?? null,
    };
  });
}

export type DraftTarget = {
  name: string;
  shirt_number?: number | null | undefined;
  age?: number | null | undefined;
  position?: string | null | undefined;
  /** Squad player the user picked for this row. */
  match_player_id?: string | null | undefined;
  /** The user said this row is a new player. */
  as_new?: boolean | undefined;
};

export type DraftResolution =
  | { status: "match"; playerId: string; chosen: boolean }
  | { status: "new"; chosen: boolean }
  | { status: "choose"; playerIds: string[]; reason: string };

/**
 * Where every imported row goes. The user's own choice always wins; two rows
 * can never land on the same squad player — both then ask for a choice.
 */
export function resolveDrafts(squad: readonly ImportSquadPlayer[], drafts: readonly DraftTarget[]): DraftResolution[] {
  const first = drafts.map((draft): DraftResolution => {
    if (draft.as_new) return { status: "new", chosen: true };
    if (draft.match_player_id) {
      return squad.some((player) => player.id === draft.match_player_id)
        ? { status: "match", playerId: draft.match_player_id, chosen: true }
        : { status: "choose", playerIds: [], reason: "The chosen player is no longer in the squad." };
    }
    const resolution = resolveImportPlayer(squad, draft);
    if (resolution.status === "new") return { status: "new", chosen: false };
    if (resolution.status === "match") {
      const player = squad[resolution.index];
      return player ? { status: "match", playerId: player.id, chosen: false } : { status: "new", chosen: false };
    }
    return {
      status: "choose",
      playerIds: resolution.indexes.flatMap((index) => squad[index]?.id ?? []),
      reason: resolution.reason,
    };
  });

  const uses = new Map<string, number>();
  for (const entry of first) {
    if (entry.status === "match") uses.set(entry.playerId, (uses.get(entry.playerId) ?? 0) + 1);
  }
  return first.map((entry) => {
    if (entry.status !== "match" || (uses.get(entry.playerId) ?? 0) < 2) return entry;
    const name = squad.find((player) => player.id === entry.playerId)?.name ?? "the same player";
    return { status: "choose", playerIds: [entry.playerId], reason: `Two rows point to ${name}.` };
  });
}
