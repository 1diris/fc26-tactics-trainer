import { describe, expect, test } from "bun:test";
import { isRankedPreset, presetPage, presetScore, qualifiesForPreset, rankPreset } from "./market-presets";

let serial = 0;
const player = (age, overall, potential, value_eur, name = `p${serial}`) => {
  serial += 1;
  return { id: name, external_id: serial, age, overall, potential, value_eur };
};

/** 600 established youngsters, all rated and valued far above the kid. */
const crowd = () =>
  Array.from({ length: 600 }, (_, index) => player(20, 76 + (index % 5), 91 + (index % 8), 40_000_000 + index * 100_000));

describe("quick picks rank the full candidate set", () => {
  test("a 17-year-old at 62 OVR and 90 POT is found among 600 higher-rated players", () => {
    const kid = player(17, 62, 90, 1_600_000, "kid");
    const rows = [...crowd(), kid];
    expect(qualifiesForPreset("wonderkids", kid)).toBe(true);
    const ranked = rankPreset("wonderkids", rows);
    expect(ranked).toHaveLength(601);
    expect(ranked[0].id).toBe("kid");
    expect(presetPage("wonderkids", rows, 0, 50).players.map((row) => row.id)).toContain("kid");
  });

  test("the kid is found wherever he sits in the candidate rows", () => {
    const kid = player(17, 62, 90, 1_600_000, "kid");
    const others = crowd();
    for (const rows of [[kid, ...others], [...others, kid], [...others.slice(0, 450), kid, ...others.slice(450)]]) {
      expect(rankPreset("wonderkids", rows)[0].id).toBe("kid");
    }
  });

  test("the total counts every qualifying player, not a capped pool", () => {
    const rows = crowd();
    const first = presetPage("wonderkids", rows, 0, 50);
    expect(first.total).toBe(600);
    expect(first.players).toHaveLength(50);
    const seen = new Set();
    for (let page = 0; page < 12; page += 1) {
      for (const row of presetPage("wonderkids", rows, page, 50).players) seen.add(row.id);
    }
    expect(seen.size).toBe(600);
  });

  test("pages follow the score, highest first", () => {
    const rows = [...crowd(), player(17, 62, 90, 1_600_000, "kid")];
    const scores = rankPreset("wonderkids", rows).map((row) => presetScore("wonderkids", row));
    for (let index = 1; index < scores.length; index += 1) {
      expect(scores[index]).toBeLessThanOrEqual(scores[index - 1]);
    }
  });
});

describe("each list's own rules", () => {
  test("wonderkids: 21 or younger, POT 80+, growth 10+, has a value", () => {
    expect(qualifiesForPreset("wonderkids", player(21, 70, 80, 2e6))).toBe(true);
    expect(qualifiesForPreset("wonderkids", player(22, 62, 90, 2e6))).toBe(false);
    expect(qualifiesForPreset("wonderkids", player(18, 60, 79, 2e6))).toBe(false);
    expect(qualifiesForPreset("wonderkids", player(18, 82, 91, 2e6))).toBe(false);
    expect(qualifiesForPreset("wonderkids", player(18, 62, 90, 0))).toBe(false);
    expect(qualifiesForPreset("wonderkids", player(null, 62, 90, 2e6))).toBe(false);
  });

  test("gems: 22-26, POT 80+, growth 4+", () => {
    expect(qualifiesForPreset("gems", player(22, 68, 84, 2e6))).toBe(true);
    expect(qualifiesForPreset("gems", player(26, 78, 82, 2e6))).toBe(true);
    expect(qualifiesForPreset("gems", player(21, 68, 84, 2e6))).toBe(false);
    expect(qualifiesForPreset("gems", player(27, 68, 84, 2e6))).toBe(false);
    expect(qualifiesForPreset("gems", player(24, 80, 83, 2e6))).toBe(false);
    expect(qualifiesForPreset("gems", player(24, 70, 79, 2e6))).toBe(false);
  });

  test("bargains: OVR 75+ at any age, ranked by rating per euro", () => {
    expect(qualifiesForPreset("bargains", player(34, 75, 75, 2e6))).toBe(true);
    expect(qualifiesForPreset("bargains", player(34, 74, 74, 2e6))).toBe(false);
    const cheap = player(33, 80, 80, 4e6, "cheap");
    const pricey = player(25, 85, 86, 60e6, "pricey");
    expect(rankPreset("bargains", [pricey, cheap]).map((row) => row.id)).toEqual(["cheap", "pricey"]);
  });

  test("equal scores keep one fixed order", () => {
    const a = player(19, 60, 85, 1e6, "a");
    const b = player(19, 60, 85, 1e6, "b");
    expect(rankPreset("wonderkids", [b, a]).map((row) => row.id)).toEqual(["a", "b"]);
    expect(rankPreset("wonderkids", [a, b]).map((row) => row.id)).toEqual(["a", "b"]);
  });

  test("only the three value lists are ranked this way", () => {
    expect(["wonderkids", "gems", "bargains"].every(isRankedPreset)).toBe(true);
    expect(isRankedPreset("expiring")).toBe(false);
    expect(isRankedPreset(null)).toBe(false);
  });
});
