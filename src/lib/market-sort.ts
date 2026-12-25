/** The sort choices offered in the Transfers search. */
export type MarketSort = "overall" | "potential" | "value_asc" | "value_desc" | "age";

type SortKey = { column: "overall" | "potential" | "value_eur" | "age" | "external_id"; ascending: boolean };

/**
 * The full order for each choice. The first key is the one the user picked;
 * the rest only break ties, so the order is the same on every page.
 */
export const MARKET_SORT_KEYS: Record<MarketSort, readonly SortKey[]> = {
  overall: [
    { column: "overall", ascending: false },
    { column: "potential", ascending: false },
    { column: "external_id", ascending: true },
  ],
  potential: [
    { column: "potential", ascending: false },
    { column: "overall", ascending: false },
    { column: "external_id", ascending: true },
  ],
  value_desc: [
    { column: "value_eur", ascending: false },
    { column: "overall", ascending: false },
    { column: "external_id", ascending: true },
  ],
  value_asc: [
    { column: "value_eur", ascending: true },
    { column: "overall", ascending: false },
    { column: "external_id", ascending: true },
  ],
  age: [
    { column: "age", ascending: true },
    { column: "overall", ascending: false },
    { column: "external_id", ascending: true },
  ],
};

export type SortablePlayer = {
  overall: number | null;
  potential: number | null;
  value_eur: number | string | null;
  age: number | null;
  external_id?: number | string | null;
};

function keyValue(player: SortablePlayer, column: SortKey["column"]): number | null {
  const raw = player[column];
  if (raw == null || raw === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

/** Compares two players by the chosen sort; missing values always go last. */
export function compareMarketPlayers(a: SortablePlayer, b: SortablePlayer, sort: MarketSort): number {
  for (const key of MARKET_SORT_KEYS[sort]) {
    const left = keyValue(a, key.column);
    const right = keyValue(b, key.column);
    if (left === right) continue;
    if (left == null) return 1;
    if (right == null) return -1;
    return key.ascending ? left - right : right - left;
  }
  return 0;
}

/** Strictly orders a list by the chosen sort, without changing the input. */
export function sortMarketPlayers<T extends SortablePlayer>(players: readonly T[], sort: MarketSort): T[] {
  return [...players].sort((a, b) => compareMarketPlayers(a, b, sort));
}

/** One page of the fully sorted list: sort first, cut second. */
export function marketPage<T extends SortablePlayer>(
  players: readonly T[],
  sort: MarketSort,
  page: number,
  pageSize: number,
): T[] {
  return sortMarketPlayers(players, sort).slice(page * pageSize, (page + 1) * pageSize);
}

/** Quick picks that rank on value for money and therefore ignore the Sort choice. */
export const RANKED_PRESETS: ReadonlySet<string> = new Set(["wonderkids", "gems", "bargains"]);
export const RANKED_SORT_LABEL = "Best value";

/** True when the list follows the chosen sort rather than a quick pick's ranking. */
export function sortApplies(preset: string | null | undefined): boolean {
  return preset == null || !RANKED_PRESETS.has(preset);
}
