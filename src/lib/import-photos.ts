/** Pure rules for reading squad photos; shared by the server reader, the import page and tests. */

type Stats = Record<string, unknown>;

function asStats(value: unknown): Stats {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Stats) : {};
}

/** "3å 9m", "3 år 9 mdr" and "3y 9m" all become "3y 9m"; a year such as "2029" is kept. */
export function normalizeContract(raw: string | null | undefined): string | null {
  const text = raw?.trim();
  if (!text) return null;
  if (/(19|20)\d{2}/.test(text)) return text;
  const lower = text.toLowerCase();
  const years = lower.match(/(\d+)\s*(?:å|år|y|yr|yrs|years?|a)(?![a-zæøå])/);
  const months = lower.match(/(\d+)\s*(?:m|md|mdr|mos?|months?|måneder?)(?![a-zæøå])/);
  if (!years && !months) return text;
  return [years ? `${Number(years[1])}y` : null, months ? `${Number(months[1])}m` : null]
    .filter(Boolean)
    .join(" ");
}

/** The year a contract ends in. "9m" ends this season, "1y 9m" the season after. */
export function contractEndYear(value: string | null | undefined, startYear: number | null): number | null {
  if (!value) return null;
  const absolute = value.match(/(19|20)\d{2}/);
  if (absolute) return Number.parseInt(absolute[0], 10);
  if (startYear === null) return null;
  const years = value.match(/(\d+)\s*y/i);
  const months = value.match(/(\d+)\s*m/i);
  if (!years && !months) return null;
  return startYear + (years ? Number(years[1]) : 0) + (months && Number(months[1]) > 0 ? 1 : 0);
}

/**
 * Sort key for a contract: months left. "9m" (9) sorts before "1y 9m" (21).
 * A plain year such as "2028" is placed by the season it ends in.
 */
export function contractSortValue(value: string | null | undefined, startYear: number | null): number | null {
  if (!value) return null;
  const absolute = value.match(/(19|20)\d{2}/);
  if (absolute) {
    const year = Number.parseInt(absolute[0], 10);
    return startYear === null ? year * 12 : (year - startYear - 1) * 12 + 9;
  }
  const years = value.match(/(\d+)\s*y/i);
  const months = value.match(/(\d+)\s*m/i);
  if (!years && !months) return null;
  return (years ? Number(years[1]) : 0) * 12 + (months ? Number(months[1]) : 0);
}

const SQUAD_ROLES: Record<string, string> = {
  nøglespiller: "Crucial",
  crucial: "Crucial",
  "vigtig spiller": "Important",
  vigtig: "Important",
  important: "Important",
  rotation: "Rotation",
  reserve: "Sporadic",
  sporadic: "Sporadic",
  lovende: "Prospect",
  prospect: "Prospect",
};

/** The squad role from the Status tab, in the game's English wording. */
export function normalizeSquadRole(raw: string | null | undefined): string | null {
  const text = raw?.trim();
  if (!text) return null;
  return SQUAD_ROLES[text.toLowerCase()] ?? text;
}

export function isOnLoan(stats: unknown): boolean {
  return asStats(stats)["on_loan"] === true;
}

export function squadRole(stats: unknown): string | null {
  const role = asStats(stats)["squad_role"];
  return typeof role === "string" && role.trim() ? role.trim() : null;
}

/**
 * Details of one player read from two photos. Later values win, except the
 * loan mark: one photo showing it is enough, since a missed icon reads as false.
 */
export function mergeStats(earlier: unknown, later: unknown): Stats {
  const left = asStats(earlier);
  const right = asStats(later);
  const merged: Stats = { ...left };
  for (const [key, value] of Object.entries(right)) {
    if (value !== null && value !== undefined) merged[key] = value;
  }
  if (left["on_loan"] === true || right["on_loan"] === true) merged["on_loan"] = true;
  return merged;
}

type TargetDraft = {
  target?: "squad" | "youth" | undefined;
  is_youth?: boolean | undefined;
  potential_min?: number | null | undefined;
  potential_max?: number | null | undefined;
};

/**
 * Academy talents are recognised by the academy screen or a potential range.
 * Age alone never decides: first-team squads hold 16-18 year olds too.
 */
export function suggestTarget(draft: TargetDraft): "squad" | "youth" {
  if (draft.target) return draft.target;
  if (draft.is_youth) return "youth";
  if (
    typeof draft.potential_min === "number" &&
    typeof draft.potential_max === "number" &&
    draft.potential_max > draft.potential_min
  ) {
    return "youth";
  }
  return "squad";
}

export function unreadPhotosMessage(failed: number, total: number): string | null {
  if (failed <= 0) return null;
  const all = Math.max(total, failed);
  return `${failed} of ${all} ${all === 1 ? "photo" : "photos"} could not be read`;
}

export function missingOvrMessage(count: number): string | null {
  if (count <= 0) return null;
  return `${count} ${count === 1 ? "player has" : "players have"} no OVR. Add the Status photo.`;
}
