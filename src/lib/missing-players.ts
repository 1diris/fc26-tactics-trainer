import type { DraftResolution } from "./player-matching";

/**
 * Squad players that no imported row points to — candidates for removal.
 * A player who is still one of the choices for an undecided row is not listed.
 */
export function missingFromImport<T extends { id: string }>(
  squad: readonly T[],
  resolutions: readonly DraftResolution[],
): T[] {
  const covered = new Set<string>();
  for (const resolution of resolutions) {
    if (resolution.status === "match") covered.add(resolution.playerId);
    else if (resolution.status === "choose") resolution.playerIds.forEach((id) => covered.add(id));
  }
  return squad.filter((player) => !covered.has(player.id));
}
