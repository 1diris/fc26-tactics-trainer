import { normalizePosition } from "./football";
import { findFormation } from "./formations";
import { availableRows, isContractExpiring, type SquadRow } from "./squad";

/** Positions we analyse depth for, with the number of bodies a squad wants. */
export const ANALYSED_POSITIONS: readonly { position: string; required: number }[] = [
  { position: "GK", required: 2 },
  { position: "RB", required: 2 },
  { position: "CB", required: 4 },
  { position: "LB", required: 2 },
  { position: "CDM", required: 2 },
  { position: "CM", required: 3 },
  { position: "CAM", required: 2 },
  { position: "RW", required: 2 },
  { position: "LW", required: 2 },
  { position: "ST", required: 2 },
];

/**
 * Positions whose natural players can reasonably cover the key position.
 * Used for the "kan spille positionen" count.
 */
const COVER_SOURCES: Record<string, readonly string[]> = {
  GK: [],
  RB: ["RWB", "CB", "RW"],
  LB: ["LWB", "CB", "LW"],
  CB: ["CDM", "RB", "LB"],
  CDM: ["CM", "CB"],
  CM: ["CDM", "CAM", "RW", "LW"],
  CAM: ["CM", "CF", "RW", "LW"],
  RW: ["RWB", "CAM", "LW", "CF"],
  LW: ["LWB", "CAM", "RW", "CF"],
  ST: ["CF", "RW", "LW", "CAM"],
};

/** Wide midfielders and wingers are the same squad role when judging needs. */
const WING_EQUIVALENT: Record<string, string> = { RM: "RW", LM: "LW" };
const WING_LABEL: Record<string, string> = { RW: "RW/RM", LW: "LW/LM" };

/** The analysed position a player counts towards (RM counts as RW, LM as LW). */
export function needPosition(position: string | null | undefined): string | null {
  const normalised = normalizePosition(position);
  if (!normalised) return null;
  return WING_EQUIVALENT[normalised] ?? normalised;
}

/** Database positions to search when shopping for an analysed position. */
export function needSearchPositions(position: string): string[] {
  const key = needPosition(position) ?? position;
  const twins = Object.entries(WING_EQUIVALENT)
    .filter(([, target]) => target === key)
    .map(([source]) => source);
  return [key, ...twins];
}

export type SavedSlot = { position: string; playerId: string | null };
/** Player id → the position he holds in the saved lineup, plus every slot of the saved formation. */
export type SavedPositions = ReadonlyMap<string, string> & { readonly slots?: readonly SavedSlot[] };

/**
 * Reads where each player is saved in a lineup. Slots that are not part of the
 * saved formation are ignored, and a player saved twice counts at the first slot.
 */
export function savedPositions(tactic: { formation: string; lineup: unknown } | null | undefined): Map<string, string> & { slots?: SavedSlot[] } {
  const map: Map<string, string> & { slots?: SavedSlot[] } = new Map<string, string>();
  if (!tactic || typeof tactic.lineup !== "object" || tactic.lineup === null) return map;
  const lineup = tactic.lineup as Record<string, unknown>;
  const slots: SavedSlot[] = [];
  for (const slot of findFormation(tactic.formation).slots) {
    const playerId = lineup[slot.id];
    const filled = typeof playerId === "string" && !map.has(playerId);
    if (filled) map.set(playerId, slot.position);
    slots.push({ position: slot.position, playerId: filled ? playerId : null });
  }
  // An empty lineup is not a saved lineup: the squad is then ranked as before.
  if (map.size > 0) map.slots = slots;
  return map;
}

/**
 * The one position a player counts at: where he is saved in the lineup,
 * otherwise his registered position. Never both.
 */
export function countedPosition(
  row: { player: { id: string }; position: string | null },
  saved?: SavedPositions,
): string | null {
  return needPosition(saved?.get(row.player.id) ?? row.position);
}

export type NeedPriority = "high" | "medium" | "low";

export type PositionNeed = {
  position: string;
  label: string;
  required: number;
  naturalCount: number;
  capableCount: number;
  depth: number;
  bestOverall: number | null;
  averageOverall: number | null;
  /** OVR the best natural player sits below the club level (0 when at or above it). */
  gap: number;
  /** The best natural player's contract runs out this season. */
  bestExpiring: boolean;
  /** Fewer bodies than the position wants, counting players who can cover. */
  lacksBackup: boolean;
  /** True when rated from the saved lineup: `bestOverall` is then the weakest starter. */
  lineup: boolean;
  /** Worth acting on; only urgent positions can be the biggest need. */
  urgent: boolean;
  priority: NeedPriority;
  reason: string;
  /** Filter suggestion for the transfer market. */
  suggestion: {
    minOverall: number;
    maxOverall: number;
    minPotential: number | null;
    maxAge: number | null;
  };
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Rough measure of the club's level: average OVR of its 11 best players. */
export function clubLevel(rows: SquadRow[]): number | null {
  const ratings = rows
    .map((row) => row.current?.overall)
    .filter((value): value is number => typeof value === "number")
    .sort((a, b) => b - a)
    .slice(0, 11);
  const value = average(ratings);
  return value == null ? null : Math.round(value);
}

/** Average age of the squad, used to keep suggestions in the same age profile. */
export function squadAge(rows: SquadRow[]): number | null {
  const ages = rows
    .map((row) => row.current?.age)
    .filter((value): value is number => typeof value === "number");
  const value = average(ages);
  return value == null ? null : Math.round(value);
}

/** A gap this small is not a need on its own. */
export const MINOR_GAP = 1;
/** A gap this large is a high priority. */
export const MAJOR_GAP = 4;
export const NO_URGENT_NEEDS = "No urgent needs";

/**
 * The one ranking used on Overview, Tactics and Transfers:
 * a) no natural player, b) largest OVR gap to the club level,
 * c) the best player's contract expiring this season, d) lack of backup.
 * Positions that are not urgent always come last.
 */
export function compareNeeds(a: PositionNeed, b: PositionNeed): number {
  return (
    Number(b.urgent) - Number(a.urgent) ||
    Number(b.naturalCount === 0) - Number(a.naturalCount === 0) ||
    b.gap - a.gap ||
    Number(b.bestExpiring) - Number(a.bestExpiring) ||
    Number(b.lacksBackup) - Number(a.lacksBackup) ||
    a.depth - b.depth ||
    (a.bestOverall ?? 0) - (b.bestOverall ?? 0)
  );
}

/**
 * Analyses the current squad and returns every analysed position ordered by
 * how badly it needs reinforcement. `startYear` is the year the active season
 * starts in; without it no contract counts as expiring.
 *
 * With a saved lineup only the positions of that formation are ranked. Each of
 * its slots is rated by the player saved there, or, when empty, by the best
 * available player registered in that position who is not in the lineup. The
 * position's rating is its weakest slot. Every player counts once: at his saved
 * position, otherwise at his registered one.
 */
export function analyseSquadNeeds(allRows: SquadRow[], startYear: number | null = null, saved?: SavedPositions): PositionNeed[] {
  // Loaned-out players give no cover this season.
  const rows = availableRows(allRows);
  const withData = rows.filter((row) => row.current !== null || row.position !== null || saved?.has(row.player.id));
  const level = clubLevel(rows) ?? 70;
  const avgAge = squadAge(rows);

  const present = new Set(rows.map((row) => row.player.id));
  const slots = (saved?.slots ?? []).map((slot) => ({ position: needPosition(slot.position), playerId: slot.playerId && present.has(slot.playerId) ? slot.playerId : null }));
  const lineupMode = slots.some((slot) => slot.playerId !== null);
  const inLineup = new Set(slots.map((slot) => slot.playerId).filter((id): id is string => id !== null));
  const overallOf = (row: SquadRow) => row.current?.overall ?? -1;

  const needs = ANALYSED_POSITIONS.filter(({ position }) => !lineupMode || slots.some((slot) => slot.position === position)).map(({ position, required }) => {
    const natural = withData.filter((row) => countedPosition(row, saved) === position);
    // The players who fill this position's slots, in lineup mode.
    const reserves = natural.filter((row) => !inLineup.has(row.player.id)).sort((a, b) => overallOf(b) - overallOf(a));
    const starters = !lineupMode ? [] : slots.filter((slot) => slot.position === position)
      .map((slot) => (slot.playerId ? rows.find((row) => row.player.id === slot.playerId) : undefined))
      .map((row) => row ?? reserves.shift())
      .filter((row): row is SquadRow => row !== undefined);
    const starterRatings = starters.map((row) => row.current?.overall).filter((value): value is number => typeof value === "number");
    const sources = COVER_SOURCES[position] ?? [];
    const capable = withData.filter((row) => {
      const pos = countedPosition(row, saved);
      return pos != null && pos !== position && sources.includes(pos);
    });

    const naturalRatings = natural
      .map((row) => row.current?.overall)
      .filter((value): value is number => typeof value === "number");
    const bestOverall = lineupMode
      ? (starterRatings.length > 0 ? Math.min(...starterRatings) : null)
      : naturalRatings.length > 0 ? Math.max(...naturalRatings) : null;
    const averageValue = average(naturalRatings);
    const averageOverall = averageValue == null ? null : Math.round(averageValue);
    const depth = natural.length + capable.length * 0.5;

    const gap = bestOverall == null ? 0 : Math.max(0, level - bestOverall);
    // With several equally good players, one long contract is enough.
    const best = (lineupMode ? starters : natural).filter((row) => bestOverall != null && row.current?.overall === bestOverall);
    const bestExpiring = best.length > 0 && best.every((row) => isContractExpiring(row, startYear));
    const lacksBackup = natural.length > 0 && depth < required;
    const missing = natural.length === 0;
    const urgent = missing || gap > MINOR_GAP || bestExpiring || lacksBackup;

    const parts: string[] = [];
    if (missing) {
      parts.push("No natural player in the squad.");
    } else {
      if (gap > 0) {
        parts.push(`${lineupMode ? "Starter" : "Best player"} (${bestOverall}) is ${gap} OVR below the club level (${level}).`);
      }
      if (bestExpiring) parts.push("The best player's contract expires this season.");
      if (lacksBackup) parts.push(`Thin depth (${required} recommended).`);
      if (!urgent) {
        parts.length = 0;
        parts.push(
          gap > 0
            ? `Covered: best ${bestOverall} OVR, ${gap} below the club level (${level}).`
            : `Well covered: ${natural.length} natural, best ${bestOverall ?? "–"} OVR.`,
        );
      }
    }

    const priority: NeedPriority = !urgent ? "low" : missing || gap >= MAJOR_GAP ? "high" : "medium";

    const baseline = bestOverall ?? level;
    const minOverall =
      priority === "high" ? clamp(Math.max(level - 2, baseline - 1), 40, 95) : clamp(baseline, 40, 95);

    return {
      position,
      label: WING_LABEL[position] ?? position,
      required,
      naturalCount: natural.length,
      capableCount: capable.length,
      depth: Math.round(depth * 10) / 10,
      bestOverall,
      averageOverall,
      gap,
      bestExpiring,
      lacksBackup,
      lineup: lineupMode,
      urgent,
      priority,
      reason: parts.join(" "),
      suggestion: {
        minOverall,
        maxOverall: clamp(minOverall + 12, minOverall, 99),
        minPotential: clamp(Math.max(level + 2, minOverall + 2), 40, 99),
        maxAge: avgAge == null ? null : clamp(avgAge + 4, 21, 36),
      },
    } satisfies PositionNeed;
  });

  return needs.sort(compareNeeds);
}

/** Positions worth acting on, most pressing first. */
export function urgentNeeds(rows: SquadRow[], startYear: number | null = null, saved?: SavedPositions): PositionNeed[] {
  return analyseSquadNeeds(rows, startYear, saved).filter((need) => need.urgent);
}

/** The same squad-wide recommendation on Overview, Tactics and Transfers. */
export function biggestSquadNeed(rows: SquadRow[], startYear: number | null = null, saved?: SavedPositions): PositionNeed | null {
  return urgentNeeds(rows, startYear, saved)[0] ?? null;
}

/** Truthful depth/quality text, without translating quality into a headcount. */
export function needDetail(need: PositionNeed): string {
  return `${needCoverText(need)}. ${need.reason}`;
}

/** The one cover count and wording shown on Overview, Tactics and Transfers. */
export function needCoverText(need: PositionNeed): string {
  return `${need.naturalCount} natural ${need.label} player${need.naturalCount === 1 ? "" : "s"}, ${need.capableCount} can cover`;
}

export const PRIORITY_META: Record<NeedPriority, { dot: string; label: string; tone: string }> = {
  high: {
    dot: "🔴",
    label: "High priority",
    tone: "border-destructive/50 bg-destructive/10 text-destructive",
  },
  medium: {
    dot: "🟡",
    label: "Medium priority",
    tone: "border-amber-500/50 bg-amber-500/10 text-amber-400",
  },
  low: {
    dot: "🟢",
    label: "Low priority",
    tone: "border-emerald-500/50 bg-emerald-500/10 text-emerald-400",
  },
};
