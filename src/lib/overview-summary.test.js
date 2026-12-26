import { describe, expect, test } from "bun:test";
import { squadHeadline } from "./squad";
import { summariseSeasons } from "./season-summary";

const row = (overall, onLoan = false) => ({ onLoan, current: { overall } });

describe("Avg. OVR leaves out loaned-out players", () => {
  test("41 players with 8 on loan reads '41 players · 8 on loan'", () => {
    const rows = [...Array.from({ length: 33 }, () => row(80)), ...Array.from({ length: 8 }, () => row(60, true))];
    const headline = squadHeadline(rows);
    expect(headline.label).toBe("41 players · 8 on loan");
    expect(headline.avgOvr).toBe(80);
  });
  test("no loans: no loan text, and everyone counts", () => {
    const headline = squadHeadline([row(70), row(80)]);
    expect(headline.label).toBe("2 players");
    expect(headline.avgOvr).toBe(75);
  });
  test("an empty squad has no average", () => {
    expect(squadHeadline([]).avgOvr).toBeNull();
  });
});

describe("Snapshots show the date of the latest import", () => {
  test("a season first imported on 25 Nov and again on 26 Dec shows 26 Dec", () => {
    const result = summariseSeasons([
      { season_id: "s1", player_id: "a", created_at: "2026-11-25T08:04:19Z", updated_at: "2026-12-26T11:11:53Z" },
      { season_id: "s1", player_id: "b", created_at: "2026-12-26T11:11:52Z", updated_at: "2026-12-26T11:11:52Z" },
      { season_id: "s1", player_id: "c", created_at: "2026-11-25T08:04:19Z", updated_at: null },
    ]);
    expect(result.s1).toEqual({ players: 3, importedAt: "2026-12-26T11:11:53Z" });
  });
  test("seasons are kept apart", () => {
    const result = summariseSeasons([
      { season_id: "s1", player_id: "a", created_at: "2026-10-26T09:48:00Z" },
      { season_id: "s2", player_id: "a", created_at: "2026-12-23T20:26:04Z" },
    ]);
    expect(result.s1.importedAt).toBe("2026-10-26T09:48:00Z");
    expect(result.s2.importedAt).toBe("2026-12-23T20:26:04Z");
  });
});
