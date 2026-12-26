/** One saved player row of a season, as far as the import summary needs it. */
export type SnapshotStamp = {
  season_id: string;
  player_id: string;
  created_at: string;
  updated_at?: string | null;
};

export type SeasonSummary = { players: number; importedAt: string };

/**
 * Players per season and the date of the latest import into it: the newest
 * time any of its players was added or updated, not the first one.
 */
export function summariseSeasons(rows: readonly SnapshotStamp[]): Record<string, SeasonSummary> {
  const bySeason = new Map<string, { players: Set<string>; latest: string }>();
  for (const row of rows) {
    const stamp = row.updated_at && row.updated_at > row.created_at ? row.updated_at : row.created_at;
    const entry = bySeason.get(row.season_id) ?? { players: new Set<string>(), latest: stamp };
    entry.players.add(row.player_id);
    if (stamp > entry.latest) entry.latest = stamp;
    bySeason.set(row.season_id, entry);
  }
  return Object.fromEntries(
    [...bySeason].map(([seasonId, entry]) => [seasonId, { players: entry.players.size, importedAt: entry.latest }]),
  );
}
