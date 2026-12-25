import { describe, expect, test } from "bun:test";
import { suggestLineup } from "./lineup";
import { findFormation } from "./formations";
import { analyseSquadNeeds, biggestSquadNeed, needCoverText, needDetail, needSearchPositions } from "./squad-needs";
import { budgetFilter, excludeSquadPlayers, isInSquad, NO_BUDGET_HINT } from "./transfer-suggestions";

const make = (id, position, overall, age = 25) => ({ player: { id, name: id, primary_position: position }, position, current: { overall, potential: overall, age } });
const need = (rows, position) => analyseSquadNeeds(rows).find((entry) => entry.position === position);

describe("1. transfer suggestions never include squad players", () => {
  const mbeumo = { id: "fc-mbeumo", short_name: "B. Mbeumo", long_name: "Bryan Tetsadong Marceau Mbeumo", age: 25 };
  const other = { id: "fc-saka", short_name: "B. Saka", long_name: "Bukayo Saka", age: 23 };

  test("the database match ID wins, whatever the squad name says", () => {
    expect(isInSquad(mbeumo, [{ name: "Renamed Player", age: 40, fcPlayerId: "fc-mbeumo" }])).toBe(true);
  });
  test("an unmatched Bryan Mbeumo is recognised as B. Mbeumo by name and age", () => {
    expect(isInSquad(mbeumo, [{ name: "Bryan Mbeumo", age: 27, fcPlayerId: null }], 1)).toBe(true);
    expect(isInSquad(mbeumo, [{ name: "B. Mbeumo", age: 26, fcPlayerId: null }])).toBe(true);
    expect(isInSquad(mbeumo, [{ name: "Bryan Mbéumo", age: null, fcPlayerId: null }])).toBe(true);
  });
  test("same surname with another first name or a different age is another player", () => {
    expect(isInSquad(mbeumo, [{ name: "Jack Mbeumo", age: 25, fcPlayerId: null }])).toBe(false);
    expect(isInSquad(mbeumo, [{ name: "Bryan Mbeumo", age: 17, fcPlayerId: null }])).toBe(false);
    expect(isInSquad(mbeumo, [{ name: "Bryan Mbeumo", age: 34, fcPlayerId: null }], 1)).toBe(false);
  });
  test("only the owned player is removed from the list", () => {
    const squad = [{ name: "Bryan Mbeumo", age: 27, fcPlayerId: "fc-mbeumo" }];
    expect(excludeSquadPlayers([mbeumo, other], squad).map((p) => p.id)).toEqual(["fc-saka"]);
  });
});

describe("2. RM/RW and LM/LW are one position in squad needs", () => {
  test("three RMs mean RW is covered, not missing", () => {
    const rw = need([make("Mbeumo", "RM", 84), make("Amad", "RM", 79), make("Lacey", "RM", 65)], "RW");
    expect(rw.naturalCount).toBe(3);
    expect(rw.bestOverall).toBe(84);
    expect(rw.reason).not.toContain("No natural");
  });
  test("LM and LW players are counted together", () => {
    expect(need([make("Rashford", "LM", 82), make("Zain", "LW", 74)], "LW").naturalCount).toBe(2);
  });
  test("a right winger never counts as a left winger", () => {
    expect(need([make("Amad", "RM", 79)], "LW").naturalCount).toBe(0);
  });
  test("shopping for RW searches RW and RM", () => {
    expect(needSearchPositions("RW")).toEqual(["RW", "RM"]);
    expect(needSearchPositions("LM")).toEqual(["LW", "LM"]);
    expect(needSearchPositions("CB")).toEqual(["CB"]);
  });
});

describe("3. one cover count and wording everywhere", () => {
  const rows = [make("Amad", "RM", 79), make("Dalot", "RWB", 80), make("Bruno", "CAM", 89), make("Cunha", "CF", 84), make("Shaw", "LB", 79)];
  test("the count is whole players: natural, then others who can cover", () => {
    const rw = need(rows, "RW");
    expect([rw.naturalCount, rw.capableCount]).toEqual([1, 3]);
    expect(needCoverText(rw)).toBe("1 natural RW/RM player, 3 can cover");
  });
  test("Overview and Tactics text is built from the same wording as Transfers", () => {
    const rw = need(rows, "RW");
    expect(needDetail(rw).startsWith(needCoverText(rw))).toBe(true);
    expect(biggestSquadNeed(rows)).toEqual(analyseSquadNeeds(rows).find((entry) => entry.priority !== "low"));
  });
  test("the reason never repeats a second, different count", () => {
    for (const entry of analyseSquadNeeds(rows)) expect(entry.reason).not.toMatch(/can cover|backup/);
  });
});

describe("4. Within budget needs a budget", () => {
  test("no budget: disabled, unchecked, no value limit, with the hint", () => {
    expect(budgetFilter(null, true)).toEqual({ enabled: false, checked: false, maxValue: null, hint: NO_BUDGET_HINT });
    expect(NO_BUDGET_HINT).toBe("Set a budget to use this filter");
  });
  test("with a budget the user's choice applies", () => {
    expect(budgetFilter(50_000_000, true)).toEqual({ enabled: true, checked: true, maxValue: 50_000_000, hint: null });
    expect(budgetFilter(50_000_000, false)).toEqual({ enabled: true, checked: false, maxValue: null, hint: null });
  });
});

describe("5. Suggest lineup prefers natural positions", () => {
  const cmSlot = { name: "test", slots: [{ id: "cm", position: "CM" }] };
  test("a secondary player 2 OVR better does not displace the natural one", () => {
    expect(suggestLineup(cmSlot, [make("Natural", "CM", 80), make("Secondary", "CAM", 82)]).lineup.cm).toBe("Natural");
  });
  test("a secondary player 3 OVR better does", () => {
    expect(suggestLineup(cmSlot, [make("Natural", "CM", 80), make("Secondary", "CAM", 83)]).lineup.cm).toBe("Secondary");
  });
  test("equal ratings go to the natural player", () => {
    expect(suggestLineup(cmSlot, [make("Secondary", "CAM", 80), make("Natural", "CM", 80)]).lineup.cm).toBe("Natural");
  });
  test("a secondary position is still used when nobody natural exists", () => {
    expect(suggestLineup(cmSlot, [make("Secondary", "CAM", 70)]).lineup.cm).toBe("Secondary");
  });
  test("no player is used twice, even when listed twice or wanted by two slots", () => {
    const star = make("Star", "CM", 90);
    const result = suggestLineup(findFormation("4-3-3"), [star, star, make("Mate", "CM", 70), make("Keeper", "GK", 75)]);
    const ids = Object.values(result.lineup).filter(Boolean);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => id === "Star").length).toBe(1);
  });
});
