import { normalizePosition } from "./football";

/** The parts of a squad row the cover rules read. */
export type CoverPlayer = {
  player: { id: string; name: string };
  /** Career position, already normalised. */
  position: string | null;
  current: { overall?: number | null } | null;
  fc?: { positions?: readonly string[] | null; position_ratings?: unknown } | null;
  onLoan?: boolean | undefined;
};

export type Cover = {
  kind: "natural" | "alternative";
  /** Rating at the position; null when the player has no current OVR. */
  rating: number | null;
  /** OVR points lost compared with his career position, never below 0. */
  drop: number;
};

function baseRating(ratings: unknown, position: string): number | null {
  if (!ratings || typeof ratings !== "object") return null;
  const value = (ratings as Record<string, unknown>)[position];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * How a player covers a position, or null when he does not.
 * Career position: current OVR. A position listed on his FC 26 link: current
 * OVR minus the FC 26 drop between the two positions. Without a link or with a
 * rating missing for either position he covers only his career position.
 */
export function coverAt(row: CoverPlayer, position: string): Cover | null {
  const overall = typeof row.current?.overall === "number" ? row.current.overall : null;
  if (row.position && row.position === position) return { kind: "natural", rating: overall, drop: 0 };
  if (!row.position || !row.fc) return null;
  const listed = (row.fc.positions ?? []).some((code) => normalizePosition(code) === position);
  if (!listed) return null;
  const own = baseRating(row.fc.position_ratings, row.position);
  const target = baseRating(row.fc.position_ratings, position);
  if (own === null || target === null) return null;
  const drop = Math.max(0, own - target);
  return { kind: "alternative", rating: overall === null ? null : overall - drop, drop };
}

/** The number shown for a player in a slot: his cover rating, else his current OVR. */
export function ratingAt(row: CoverPlayer, position: string): number | null {
  const cover = coverAt(row, position);
  if (cover) return cover.rating;
  return typeof row.current?.overall === "number" ? row.current.overall : null;
}

/** "CB · Natural", "RB · 82 OVR, −2 at CB", "RB · Alternative" or "ST · Out of position". */
export function coverLabel(row: CoverPlayer, position: string): string {
  const cover = coverAt(row, position);
  const own = row.position;
  if (!cover) return own ? `${own} · Out of position` : "Out of position";
  if (cover.kind === "natural") return `${position} · Natural`;
  if (cover.drop === 0) return `${own} · Alternative`;
  const overall = row.current?.overall;
  return `${own} · ${typeof overall === "number" ? `${overall} OVR, ` : ""}−${cover.drop} at ${position}`;
}

export type Candidate<T extends CoverPlayer = CoverPlayer> = { row: T; cover: Cover };

/** Highest rating first (no rating last), then the natural player, then name. */
function byCover(a: Candidate, b: Candidate): number {
  const ratingA = a.cover.rating;
  const ratingB = b.cover.rating;
  if (ratingA !== ratingB) {
    if (ratingA === null) return 1;
    if (ratingB === null) return -1;
    return ratingB - ratingA;
  }
  if (a.cover.kind !== b.cover.kind) return a.cover.kind === "natural" ? -1 : 1;
  return a.row.player.name.localeCompare(b.row.player.name);
}

/** Everyone in `rows` who covers the position, best first. */
export function coveringPlayers<T extends CoverPlayer>(rows: readonly T[], position: string): Candidate<T>[] {
  const list: Candidate<T>[] = [];
  for (const row of rows) {
    const cover = coverAt(row, position);
    if (cover) list.push({ row, cover });
  }
  return list.sort(byCover);
}

/** Backups for a position: covers it, not in the lineup, not loaned out. */
export function backupCandidates<T extends CoverPlayer>(
  rows: readonly T[],
  lineup: Record<string, string | null | undefined>,
  position: string,
): Candidate<T>[] {
  const used = new Set(Object.values(lineup).filter((id): id is string => Boolean(id)));
  return coveringPlayers(
    rows.filter((row) => row.onLoan !== true && !used.has(row.player.id)),
    position,
  );
}

export type SlotBackups<T extends CoverPlayer = CoverPlayer> = {
  /** Up to `perSlot` names shown under this slot. */
  shown: Candidate<T>[];
  /** Every backup for the slot's position, not capped. */
  total: number;
};

/**
 * Backups per slot. Slots sharing a position are dealt the sorted list in
 * turn, so a name is not repeated within that position.
 */
export function slotBackups<T extends CoverPlayer>(
  slots: readonly { id: string; position: string }[],
  lineup: Record<string, string | null | undefined>,
  rows: readonly T[],
  perSlot = 2,
): Record<string, SlotBackups<T>> {
  const result: Record<string, SlotBackups<T>> = {};
  const byPosition = new Map<string, string[]>();
  for (const slot of slots) {
    const ids = byPosition.get(slot.position) ?? [];
    ids.push(slot.id);
    byPosition.set(slot.position, ids);
  }
  for (const [position, slotIds] of byPosition) {
    const candidates = backupCandidates(rows, lineup, position);
    for (const slotId of slotIds) result[slotId] = { shown: [], total: candidates.length };
    candidates.slice(0, perSlot * slotIds.length).forEach((candidate, index) => {
      const slotId = slotIds[index % slotIds.length];
      if (slotId) result[slotId]?.shown.push(candidate);
    });
  }
  return result;
}
