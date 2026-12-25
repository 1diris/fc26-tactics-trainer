import { normalizePosition } from "./football";
import type { SquadRow } from "./squad";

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

/**
 * Analyses the current squad and returns every analysed position ordered by
 * how badly it needs reinforcement.
 */
export function analyseSquadNeeds(rows: SquadRow[]): PositionNeed[] {
  const withData = rows.filter((row) => row.current !== null || row.position !== null);
  const level = clubLevel(rows) ?? 70;
  const avgAge = squadAge(rows);

  const needs = ANALYSED_POSITIONS.map(({ position, required }) => {
    const natural = withData.filter((row) => needPosition(row.position) === position);
    const sources = COVER_SOURCES[position] ?? [];
    const capable = withData.filter((row) => {
      const pos = needPosition(row.position);
      return pos != null && pos !== position && sources.includes(pos);
    });

    const naturalRatings = natural
      .map((row) => row.current?.overall)
      .filter((value): value is number => typeof value === "number");
    const bestOverall = naturalRatings.length > 0 ? Math.max(...naturalRatings) : null;
    const averageValue = average(naturalRatings);
    const averageOverall = averageValue == null ? null : Math.round(averageValue);
    const depth = natural.length + capable.length * 0.5;

    let priority: NeedPriority;
    let reason: string;
    const qualityGap = bestOverall == null ? null : bestOverall - level;

    if (natural.length === 0) {
      priority = "high";
      reason = "No natural player in the squad.";
    } else if (qualityGap != null && qualityGap <= -5) {
      priority = "high";
      reason = `Best player is ${Math.abs(qualityGap)} OVR below the club level (${level}).`;
    } else if (depth < required - 1) {
      priority = "high";
      reason = `Only ${natural.length} natural player${natural.length === 1 ? "" : "s"} — the squad lacks depth (${required} recommended).`;
    } else if (depth < required) {
      priority = "medium";
      reason = `Thin depth (${required} recommended).`;
    } else if (qualityGap != null && qualityGap < 0) {
      priority = "medium";
      reason = `Covered, but the best player (${bestOverall}) is below the club level (${level}).`;
    } else {
      priority = "low";
      reason = `Well covered: ${natural.length} natural, best ${bestOverall ?? "–"} OVR.`;
    }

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
      priority,
      reason,
      suggestion: {
        minOverall,
        maxOverall: clamp(minOverall + 12, minOverall, 99),
        minPotential: clamp(Math.max(level + 2, minOverall + 2), 40, 99),
        maxAge: avgAge == null ? null : clamp(avgAge + 4, 21, 36),
      },
    } satisfies PositionNeed;
  });

  const rank: Record<NeedPriority, number> = { high: 0, medium: 1, low: 2 };
  return needs.sort(
    (a, b) =>
      rank[a.priority] - rank[b.priority] ||
      a.depth - b.depth ||
      (a.bestOverall ?? 0) - (b.bestOverall ?? 0),
  );
}

/** The same squad-wide recommendation on Overview and Tactics. */
export function biggestSquadNeed(rows: SquadRow[]): PositionNeed | null {
  return analyseSquadNeeds(rows).find((need) => need.priority !== "low") ?? null;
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
