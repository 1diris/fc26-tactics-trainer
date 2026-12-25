import { playerKey } from "@/lib/football";

export type MatchablePlayer = {
  name: string;
  shirt_number?: number | null | undefined;
};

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

function namesMatch(left: string, right: string): boolean {
  const leftKey = playerKey(left);
  const rightKey = playerKey(right);
  if (!leftKey || !rightKey) return false;
  if (leftKey === rightKey || leftKey.replaceAll(" ", "") === rightKey.replaceAll(" ", "")) {
    return true;
  }
  if (initialsConflict(leftKey, rightKey)) return false;

  // FC kan vise samme navn både med fornavn og med initial, fx
  // "T. Alexander-Arnold" og "Trent Alexander-Arnold".
  const leftComparable = comparableName(left);
  const rightComparable = comparableName(right);
  if (!leftComparable || !rightComparable) return false;
  return (
    leftComparable === rightComparable ||
    leftComparable.endsWith(` ${rightComparable}`) ||
    rightComparable.endsWith(` ${leftComparable}`)
  );
}

export function findMatchingPlayerIndex<T extends MatchablePlayer>(
  players: T[],
  candidate: MatchablePlayer,
): number {
  return players.findIndex((player) => {
    if (namesMatch(player.name, candidate.name)) return true;
    return Boolean(
      player.shirt_number &&
        candidate.shirt_number &&
        player.shirt_number === candidate.shirt_number &&
        comparableName(player.name).split(" ").at(-1) === comparableName(candidate.name).split(" ").at(-1),
    );
  });
}