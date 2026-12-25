/**
 * The three value-for-money quick picks on Transfers. Each list has its own
 * entry criteria and its own score; both live here so the server applies them
 * to every matching database player before it ranks and cuts out a page.
 */
export type RankedPreset = "wonderkids" | "gems" | "bargains";

export type PresetRow = {
  id: string;
  external_id?: number | string | null;
  overall: number | null;
  potential: number | null;
  value_eur: number | string | null;
  age: number | null;
};

export const WONDERKID_MAX_AGE = 21;
export const WONDERKID_MIN_GROWTH = 10;
/** Without a floor the per-euro score fills both young lists with 65-potential players. */
export const WONDERKID_MIN_POTENTIAL = 80;
export const GEM_MIN_AGE = 22;
export const GEM_MAX_AGE = 26;
export const GEM_MIN_GROWTH = 4;
export const GEM_MIN_POTENTIAL = 80;
export const BARGAIN_MIN_OVERALL = 75;

export function isRankedPreset(preset: string | null | undefined): preset is RankedPreset {
  return preset === "wonderkids" || preset === "gems" || preset === "bargains";
}

function growth(row: PresetRow): number {
  return (row.potential ?? 0) - (row.overall ?? 0);
}

function marketValue(row: PresetRow): number {
  const value = Number(row.value_eur ?? 0);
  return Number.isFinite(value) ? value : 0;
}

/** True when the player meets every entry rule of the list. No rating floor beyond the list's own. */
export function qualifiesForPreset(preset: RankedPreset, row: PresetRow): boolean {
  if (marketValue(row) <= 0) return false;
  if (preset === "bargains") return (row.overall ?? 0) >= BARGAIN_MIN_OVERALL;
  if (row.age == null) return false;
  if (preset === "wonderkids") {
    return (
      row.age <= WONDERKID_MAX_AGE &&
      (row.potential ?? 0) >= WONDERKID_MIN_POTENTIAL &&
      growth(row) >= WONDERKID_MIN_GROWTH
    );
  }
  return (
    row.age >= GEM_MIN_AGE &&
    row.age <= GEM_MAX_AGE &&
    (row.potential ?? 0) >= GEM_MIN_POTENTIAL &&
    growth(row) >= GEM_MIN_GROWTH
  );
}

/** Higher is better: quality per million euros of market value. */
function perMillion(row: PresetRow, rating: number | null): number {
  const value = marketValue(row);
  if (!rating || value <= 0) return 0;
  return rating / (value / 1_000_000);
}

/** Bargains score on current rating per euro; the young lists on potential per euro, lifted by growth. */
export function presetScore(preset: RankedPreset, row: PresetRow): number {
  if (preset === "bargains") return perMillion(row, row.overall);
  return perMillion(row, row.potential) * (1 + growth(row) / 20);
}

function tieBreak(a: PresetRow, b: PresetRow): number {
  const potential = (b.potential ?? 0) - (a.potential ?? 0);
  if (potential !== 0) return potential;
  const overall = (b.overall ?? 0) - (a.overall ?? 0);
  if (overall !== 0) return overall;
  const left = Number(a.external_id ?? 0);
  const right = Number(b.external_id ?? 0);
  if (left !== right) return left - right;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Filters the whole candidate set by the list's rules, then ranks it. The input is never cut first. */
export function rankPreset<T extends PresetRow>(preset: RankedPreset, rows: readonly T[]): T[] {
  return rows
    .filter((row) => qualifiesForPreset(preset, row))
    .map((row) => ({ row, score: presetScore(preset, row) }))
    .sort((a, b) => b.score - a.score || tieBreak(a.row, b.row))
    .map((entry) => entry.row);
}

/** One page of the full ranking: filter and rank first, cut second. */
export function presetPage<T extends PresetRow>(
  preset: RankedPreset,
  rows: readonly T[],
  page: number,
  pageSize: number,
): { players: T[]; total: number } {
  const ranked = rankPreset(preset, rows);
  return { players: ranked.slice(page * pageSize, (page + 1) * pageSize), total: ranked.length };
}
