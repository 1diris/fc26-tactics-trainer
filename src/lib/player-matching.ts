import { normalizePosition, playerKey } from "@/lib/football";
import { mergeStats } from "@/lib/import-photos";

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

/** A row read from a screenshot, before it is saved. */
export type ImportRow = MatchablePlayer & {
  overall?: number | null | undefined;
  market_value?: number | null | undefined;
  wage?: number | null | undefined;
  contract_until?: string | null | undefined;
  /** Screenshots this row was read from. */
  shots?: string[] | undefined;
  /** Extra details such as the loan mark and squad role. */
  stats?: Record<string, unknown> | undefined;
  match_player_id?: string | null | undefined;
  as_new?: boolean | undefined;
};

function isBareName(name: string): boolean {
  return playerKey(name).split(" ").length === 1;
}

function sharesShot(left: ImportRow, right: ImportRow): boolean {
  return Boolean(left.shots?.some((shot) => right.shots?.includes(shot)));
}

/** true = both known and equal, false = both known and different, null = cannot tell. */
function sameWhenKnown<T>(left: T | null | undefined, right: T | null | undefined): boolean | null {
  if (left == null || right == null || left === "" || right === "") return null;
  return left === right;
}

/**
 * Whether two rows that only share a surname can be one player. Surname and
 * age are not enough (twins): position, OVR, value, wage and contract must
 * agree wherever both rows have them, and at least one of them must be known
 * on both sides.
 */
export function rowsConsistent(left: ImportRow, right: ImportRow): boolean {
  const checks = [
    sameWhenKnown(normalizePosition(left.position) || null, normalizePosition(right.position) || null),
    sameWhenKnown(left.overall, right.overall),
    sameWhenKnown(left.market_value, right.market_value),
    sameWhenKnown(left.wage, right.wage),
    sameWhenKnown(left.contract_until?.trim().toLowerCase(), right.contract_until?.trim().toLowerCase()),
  ];
  if (sameWhenKnown(left.age, right.age) === false || checks.includes(false)) return false;
  return checks.includes(true);
}

/**
 * Index of the earlier row in the same upload that `incoming` repeats, or -1.
 * Rows from one screenshot are separate players unless the full name is
 * identical. Rows that only share a surname are merged only when
 * `rowsConsistent`, and never when several earlier rows fit.
 */
export function importRowTarget(rows: readonly ImportRow[], incoming: ImportRow): number {
  if (incoming.as_new) return -1;
  const bare = isBareName(incoming.name);
  const strong: number[] = [];
  const weak: number[] = [];
  for (const [index, row] of rows.entries()) {
    if (row.as_new) continue;
    if (row.match_player_id && incoming.match_player_id && row.match_player_id !== incoming.match_player_id) continue;
    const link = nameLink(row.name, incoming.name);
    const shirt = sameShirtAndSurname(row, incoming);
    if (!link && !shirt) continue;
    if (link === "exact" && !bare) return index;
    if (sharesShot(row, incoming)) continue;
    if (link === "strong" || (shirt && link !== "exact")) strong.push(index);
    else if (rowsConsistent(row, incoming)) weak.push(index);
  }
  const pool = strong.length > 0 ? strong : weak;
  const only = pool[0];
  return pool.length === 1 && only !== undefined ? only : -1;
}

/**
 * Adds freshly read rows to the list for one upload. A repeated player fills
 * in the earlier row; values that could not be read never clear known ones.
 */
export function mergeImportRows<T extends ImportRow>(current: readonly T[], incoming: readonly T[]): T[] {
  const merged: T[] = [...current];
  for (const row of incoming) {
    if (!row.name.trim()) continue;
    const at = importRowTarget(merged, row);
    const previous = at >= 0 ? merged[at] : undefined;
    if (!previous) {
      merged.push(row);
      continue;
    }
    const patch = Object.fromEntries(
      Object.entries(row).filter(([, value]) => value !== null && value !== undefined),
    ) as Partial<T>;
    const shots = [...new Set([...(previous.shots ?? []), ...(row.shots ?? [])])];
    merged[at] = {
      ...previous,
      ...patch,
      // A bare surname never replaces a fuller name.
      name: playerKey(row.name).split(" ").length < playerKey(previous.name).split(" ").length ? previous.name : row.name,
      ...(shots.length > 0 ? { shots } : {}),
      ...(previous.stats || row.stats ? { stats: mergeStats(previous.stats, row.stats) } : {}),
    };
  }
  return merged;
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
  // Rows that were kept apart but carry the same bare surname (twins, or one
  // player read twice with different numbers) are the user's call.
  const bareCounts = new Map<string, number>();
  for (const draft of drafts) {
    const key = playerKey(draft.name);
    if (key && !key.includes(" ")) bareCounts.set(key, (bareCounts.get(key) ?? 0) + 1);
  }
  return first.map((entry, index) => {
    if (entry.status === "match" && (uses.get(entry.playerId) ?? 0) >= 2) {
      const name = squad.find((player) => player.id === entry.playerId)?.name ?? "the same player";
      return { status: "choose", playerIds: [entry.playerId], reason: `Two rows point to ${name}.` };
    }
    const draft = drafts[index];
    if (entry.status === "choose" || entry.chosen || !draft) return entry;
    if ((bareCounts.get(playerKey(draft.name)) ?? 0) < 2) return entry;
    return {
      status: "choose",
      playerIds: entry.status === "match" ? [entry.playerId] : [],
      reason: "Another row has the same name. Choose the player, keep it as a new player, or remove the row.",
    };
  });
}
