import { describe, expect, test } from "bun:test";
import { analyseSquadNeeds, biggestSquadNeed, clubLevel, NO_URGENT_NEEDS, urgentNeeds } from "./squad-needs";
import { compareMarketPlayers, MARKET_SORT_KEYS, marketPage, sortMarketPlayers } from "./market-sort";

const make = (id, position, overall, contract = "2030") => ({
  player: { id, name: id, primary_position: position },
  position,
  current: { overall, potential: overall, age: 25, contract_until: contract },
});
const SEASON = 2026; // 2026/27: a contract until 2027 runs out this season.

/** The saved Manchester United squad the report came from. */
const united = [
  make("Lammens", "GK", 82), make("Darlow", "GK", 76, "2028"), make("Heaton", "GK", 67, "2027"), make("Mee", "GK", 59, "2031"),
  make("Shaw", "LB", 79, "2027"), make("Amass", "LB", 69, "2027"),
  make("Mazraoui", "RB", 80, "2028"), make("Dalot", "RB", 78, "2028"),
  make("De Ligt", "CB", 82, "2029"), make("Maguire", "CB", 82, "2027"), make("Martinez", "CB", 82, "2027"), make("Yoro", "CB", 78, "2029"), make("Heaven", "CB", 75, "2029"),
  make("Tielemans", "CDM", 85, "2031"), make("Ugarte", "CDM", 77, "2029"),
  make("Mainoo", "CM", 81, "2031"), make("Santos", "CM", 80, "2031"), make("Tyler", "CM", 65, "2027"), make("Jack", "CM", 63, "2027"),
  make("Bruno", "CAM", 89, "2027"), make("Mount", "CAM", 78, "2028"),
  make("Mbeumo", "RM", 84), make("Amad", "RM", 79), make("Lacey", "RM", 65, "2027"),
  make("Rashford", "LM", 82, "2028"), make("Dorgu", "LM", 78), make("Zainjr", "LW", 74, null),
  make("Cunha", "ST", 84), make("Sesko", "ST", 82),
];
const need = (rows, position, year = SEASON) => analyseSquadNeeds(rows, year).find((entry) => entry.position === position);

/** A level-83 squad with full depth everywhere, to change one position at a time. */
const solid = (overrides = {}) => {
  const base = {
    GK: [83, 80], RB: [83, 80], LB: [83, 80], CB: [83, 83, 80, 80], CDM: [83, 80],
    CM: [83, 83, 80], CAM: [83, 80], RW: [83, 80], LW: [83, 80], ST: [83, 80],
  };
  return Object.entries({ ...base, ...overrides }).flatMap(([position, players]) =>
    players.map((entry, index) =>
      Array.isArray(entry) ? make(`${position}${index}`, position, entry[0], entry[1]) : make(`${position}${index}`, position, entry),
    ),
  );
};

describe("biggest need ranking", () => {
  test("Manchester United: LB (79, expiring) is the biggest need, not GK (82)", () => {
    expect(clubLevel(united)).toBe(83);
    const top = biggestSquadNeed(united, SEASON);
    expect(top.position).toBe("LB");
    expect(top.gap).toBe(4);
    expect(top.bestExpiring).toBe(true);
    expect(top.reason).toContain("4 OVR below the club level (83)");
    expect(top.reason).toContain("contract expires this season");
  });
  test("a 1 OVR gap with a long contract and a backup is not a need at all", () => {
    const gk = need(united, "GK");
    expect(gk.gap).toBe(1);
    expect(gk.urgent).toBe(false);
    expect(gk.priority).toBe("low");
    expect(urgentNeeds(united, SEASON).map((entry) => entry.position)).not.toContain("GK");
  });
  test("a) no natural player comes before any OVR gap", () => {
    const rows = solid({ RB: [], LB: [70, 70] });
    expect(urgentNeeds(rows, SEASON).map((entry) => entry.position).slice(0, 2)).toEqual(["RB", "LB"]);
  });
  test("b) the largest gap to the club level comes first", () => {
    const rows = solid({ LB: [80, 80], ST: [77, 77], CAM: [81, 81] });
    expect(urgentNeeds(rows, SEASON).map((entry) => entry.position)).toEqual(["ST", "LB", "CAM"]);
  });
  test("c) with equal gaps, an expiring best player comes first", () => {
    const rows = solid({ LB: [80, 79], ST: [[80, "2027"], 79] });
    expect(urgentNeeds(rows, SEASON).map((entry) => entry.position)).toEqual(["ST", "LB"]);
  });
  test("d) with equal gaps and contracts, the position without backup comes first", () => {
    const rows = solid({ LB: [80, 80], GK: [80] });
    expect(urgentNeeds(rows, SEASON).map((entry) => entry.position)).toEqual(["GK", "LB"]);
  });
  test("a 1 OVR gap counts when the contract is expiring or there is no backup", () => {
    expect(need(solid({ GK: [[82, "2027"], 80] }), "GK").urgent).toBe(true);
    expect(need(solid({ GK: [82] }), "GK").urgent).toBe(true);
    expect(need(solid({ GK: [82, 80] }), "GK").urgent).toBe(false);
  });
  test("a larger gap outranks an expiring contract on a smaller gap", () => {
    const rows = solid({ LB: [79, 79], GK: [[82, "2027"], 80] });
    expect(urgentNeeds(rows, SEASON).map((entry) => entry.position)).toEqual(["LB", "GK"]);
  });
  test("a contract ending after this season is not expiring", () => {
    expect(need(solid({ GK: [[82, "2028"], 80] }), "GK").bestExpiring).toBe(false);
    expect(need(solid({ GK: [[82, "2027"], 80] }), "GK", null).bestExpiring).toBe(false);
  });
  test("nothing qualifies: there is no biggest need", () => {
    const rows = solid({ GK: [82, 80], ST: [82, 80] });
    expect(biggestSquadNeed(rows, SEASON)).toBeNull();
    expect(urgentNeeds(rows, SEASON)).toEqual([]);
    expect(NO_URGENT_NEEDS).toBe("No urgent needs");
  });
  test("Overview, Tactics and Transfers read the same first entry", () => {
    const ranked = analyseSquadNeeds(united, SEASON);
    expect(biggestSquadNeed(united, SEASON)).toEqual(ranked[0]);
    expect(ranked.filter((entry) => entry.urgent)).toEqual(urgentNeeds(united, SEASON));
    // Urgent positions are never listed below a position that is not urgent.
    expect(ranked.findIndex((entry) => !entry.urgent)).toBe(urgentNeeds(united, SEASON).length);
  });
});

describe("transfer search order", () => {
  const p = (short_name, overall, potential, value_eur, age, external_id) => ({ short_name, overall, potential, value_eur, age, external_id });
  const yamal = p("Lamine Yamal", 89, 95, 147000000, 17, 3);
  const salah = p("M. Salah", 91, 91, 82000000, 33, 1);
  const dembele = p("O. Dembélé", 90, 90, 122500000, 28, 2);
  const saka = p("B. Saka", 88, 90, 118500000, 23, 4);
  const unknown = p("Unknown", null, null, null, null, 5);
  const names = (list) => list.map((player) => player.short_name);

  test("Highest OVR is strictly by OVR: Salah 91, Dembélé 90, Yamal 89", () => {
    expect(names(sortMarketPlayers([yamal, saka, dembele, salah], "overall"))).toEqual([
      "M. Salah", "O. Dembélé", "Lamine Yamal", "B. Saka",
    ]);
  });
  test("potential or natural position never lifts a lower OVR above a higher one", () => {
    expect(compareMarketPlayers(yamal, salah, "overall")).toBeGreaterThan(0);
    expect(compareMarketPlayers(dembele, yamal, "overall")).toBeLessThan(0);
  });
  test("the list is sorted before it is cut into pages", () => {
    const pool = Array.from({ length: 120 }, (_, index) => p(`P${index}`, 60 + ((index * 7) % 35), 80, 1000 * index, 20, index));
    const pages = [0, 1, 2].flatMap((page) => marketPage(pool, "overall", page, 50));
    expect(pages).toHaveLength(120);
    for (let index = 1; index < pages.length; index += 1) {
      expect(pages[index - 1].overall).toBeGreaterThanOrEqual(pages[index].overall);
    }
    expect(marketPage(pool, "overall", 1, 50)[0].overall).toBeLessThanOrEqual(marketPage(pool, "overall", 0, 50)[49].overall);
  });
  test("every other sort option is strict on its own column", () => {
    const list = [yamal, saka, dembele, salah];
    expect(names(sortMarketPlayers(list, "potential"))).toEqual(["Lamine Yamal", "M. Salah", "O. Dembélé", "B. Saka"]);
    expect(names(sortMarketPlayers(list, "value_desc"))).toEqual(["Lamine Yamal", "O. Dembélé", "B. Saka", "M. Salah"]);
    expect(names(sortMarketPlayers(list, "value_asc"))).toEqual(["M. Salah", "B. Saka", "O. Dembélé", "Lamine Yamal"]);
    expect(names(sortMarketPlayers(list, "age"))).toEqual(["Lamine Yamal", "B. Saka", "O. Dembélé", "M. Salah"]);
  });
  test("equal values fall back to OVR, and missing values go last", () => {
    const twin = p("Twin", 85, 90, 118500000, 23, 9);
    expect(names(sortMarketPlayers([twin, saka], "potential"))).toEqual(["B. Saka", "Twin"]);
    for (const sort of Object.keys(MARKET_SORT_KEYS)) {
      expect(names(sortMarketPlayers([unknown, salah, yamal], sort)).at(-1)).toBe("Unknown");
    }
  });
  test("the database is asked for the same order, starting with the chosen column", () => {
    expect(MARKET_SORT_KEYS.overall[0]).toEqual({ column: "overall", ascending: false });
    expect(MARKET_SORT_KEYS.potential[0]).toEqual({ column: "potential", ascending: false });
    expect(MARKET_SORT_KEYS.value_desc[0]).toEqual({ column: "value_eur", ascending: false });
    expect(MARKET_SORT_KEYS.value_asc[0]).toEqual({ column: "value_eur", ascending: true });
    expect(MARKET_SORT_KEYS.age[0]).toEqual({ column: "age", ascending: true });
    for (const keys of Object.values(MARKET_SORT_KEYS)) expect(keys.at(-1).column).toBe("external_id");
  });
});

describe("quick picks and the Sort choice", () => {
  const { sortApplies } = require("./market-sort");
  test("the chosen sort applies to a plain search and to filter-only quick picks", () => {
    expect(sortApplies(null)).toBe(true);
    expect(sortApplies("expiring")).toBe(true);
    expect(sortApplies("free_agents")).toBe(true);
  });
  test("value-ranked quick picks say so instead of claiming the chosen sort", () => {
    for (const preset of ["wonderkids", "gems", "bargains"]) expect(sortApplies(preset)).toBe(false);
  });
});

import { savedPositions, countedPosition } from "./squad-needs";
describe("saved lineup positions", () => {
  // The reported save: Spence (84) is registered LB, Baum (75) is the only senior RB,
  // Dorgu (81) is registered LM, Tielemans (87) is registered CM and saved in a CDM slot.
  const squad = [
    ...solid({ RB: [75, 63], LB: [84, 70], LW: [83, 81], CM: [87, 80, 78], CB: [83, 79, 76, 74] }),
  ];
  const byId = (id) => squad.find((row) => row.player.id === id);
  const spence = byId("LB0");
  const lineup = { gk: "GK0", rb: "LB0", lb: "LW1", lcb: "CB0", ldm: "CM0", rdm: "CDM0", lw: "LW0", st: "ST0", rw: "RW0" };
  const tactic = { formation: "4-2-1-3", lineup: { ...lineup, lcm: "RB0" } };
  const saved = savedPositions(tactic);
  const ranked = analyseSquadNeeds(squad, SEASON, saved);
  const at = (position) => ranked.find((entry) => entry.position === position);

  test("without a saved lineup RB is the biggest need", () => {
    expect(biggestSquadNeed(squad, SEASON)?.position).toBe("RB");
    expect(need(squad, "RB").bestOverall).toBe(75);
  });
  test("only positions of the saved formation are ranked: 4-2-1-3 has no CM", () => {
    expect(at("CM")).toBeUndefined();
    expect(ranked.map((entry) => entry.position).sort()).toEqual(["CAM", "CB", "CDM", "GK", "LB", "LW", "RB", "RW", "ST"]);
    expect(urgentNeeds(squad, SEASON, saved).some((entry) => entry.position === "CM")).toBe(false);
  });
  test("a filled slot uses the player saved there", () => {
    expect(at("RB").bestOverall).toBe(84); // Spence, registered LB
    expect(at("LB").bestOverall).toBe(81); // Dorgu, registered LM
    expect(at("CDM").bestOverall).toBe(83); // Tielemans 87 and the 83 CDM: the weaker slot
    expect(biggestSquadNeed(squad, SEASON, saved)?.position).not.toBe("RB");
  });
  test("an empty slot uses the best available player registered there who is not in the lineup", () => {
    expect(at("CAM").bestOverall).toBe(83); // nobody saved at CAM: the best CAM
    expect(at("CB").bestOverall).toBe(79); // CB0 (83) is saved, so the empty slot takes the next CB
    const noCam = analyseSquadNeeds(squad.filter((row) => row.position !== "CAM"), SEASON, saved).find((entry) => entry.position === "CAM");
    expect(noCam.naturalCount).toBe(0);
    expect(noCam.urgent).toBe(true);
  });
  test("each player counts once: at his saved position, not also at his registered one", () => {
    expect(countedPosition(spence, saved)).toBe("RB");
    expect(at("LB").naturalCount).toBe(2); // Amass + Dorgu, not Spence
    expect(at("RB").naturalCount).toBe(3);
    expect(at("CDM").naturalCount).toBe(3); // Tielemans counts here only
  });
  test("slots outside the formation are ignored; no lineup or an empty one keeps the old ranking", () => {
    expect(saved.has("RB0")).toBe(false);
    expect(analyseSquadNeeds(squad, SEASON, savedPositions(null))).toEqual(analyseSquadNeeds(squad, SEASON));
    expect(analyseSquadNeeds(squad, SEASON, savedPositions({ formation: "4-2-1-3", lineup: {} }))).toEqual(analyseSquadNeeds(squad, SEASON));
  });
  test("Overview, Tactics and Transfers get the same result", () => {
    expect(biggestSquadNeed(squad, SEASON, saved)).toEqual(ranked[0] ?? null);
    expect(urgentNeeds(squad, SEASON, saved)).toEqual(ranked.filter((entry) => entry.urgent));
  });
});
