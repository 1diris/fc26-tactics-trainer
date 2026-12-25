import { describe, expect, test } from "bun:test";
import { findMatchingPlayerIndex, resolveDrafts, resolveImportPlayer, squadForImport } from "./player-matching";

const jack = { id: "jack", name: "Jack Fletcher", age: 18, position: "CM" };
const tyler = { id: "tyler", name: "Tyler Fletcher", age: 19, position: "ST" };
const mainoo = { id: "mainoo", name: "Kobbie Mainoo", age: 21, position: "CM" };
const lammens = { id: "lammens", name: "Senne Lammens", age: 24, position: "GK" };
const squad = [jack, tyler, mainoo, lammens];

describe("import with a bare surname: two players named Fletcher", () => {
  test("is never merged, whatever fits — the user chooses", () => {
    for (const row of [{ name: "Fletcher" }, { name: "Fletcher", age: 18, position: "CM" }, { name: "Fletcher", age: 19, position: "ST" }]) {
      expect(resolveImportPlayer(squad, row)).toEqual({ status: "choose", indexes: [0, 1], reason: "Several players share this surname." });
      expect(findMatchingPlayerIndex(squad, row)).toBe(-1);
    }
  });
  test("the first Fletcher is not picked when the order changes", () => {
    expect(resolveImportPlayer([tyler, jack], { name: "Fletcher", age: 18, position: "CM" }).status).toBe("choose");
  });
  test("a first name or initial still decides", () => {
    expect(resolveImportPlayer(squad, { name: "T. Fletcher" })).toEqual({ status: "match", index: 1 });
    expect(resolveImportPlayer(squad, { name: "Jack Fletcher" })).toEqual({ status: "match", index: 0 });
  });
  test("the user's choice is used, and two rows cannot take the same player", () => {
    const chosen = resolveDrafts(squad, [
      { name: "Fletcher", age: 18, match_player_id: "jack" },
      { name: "Fletcher", age: 19, match_player_id: "tyler" },
    ]);
    expect(chosen).toEqual([
      { status: "match", playerId: "jack", chosen: true },
      { status: "match", playerId: "tyler", chosen: true },
    ]);
    const clash = resolveDrafts(squad, [
      { name: "Fletcher", match_player_id: "jack" },
      { name: "J. Fletcher" },
    ]);
    expect(clash.map((entry) => entry.status)).toEqual(["choose", "choose"]);
    expect(resolveDrafts(squad, [{ name: "Fletcher", as_new: true }])).toEqual([{ status: "new", chosen: true }]);
    expect(resolveDrafts(squad, [{ name: "Fletcher", match_player_id: "gone" }])[0].status).toBe("choose");
  });
  test("two bare rows of different ages are kept apart in one upload", () => {
    expect(findMatchingPlayerIndex([{ name: "Fletcher", age: 18 }], { name: "Fletcher", age: 23 })).toBe(-1);
    expect(findMatchingPlayerIndex([{ name: "Fletcher", age: 18 }], { name: "Fletcher", age: 18 })).toBe(0);
  });
});

describe("import with a bare surname: one unique surname", () => {
  test("updates the player when age or position fits", () => {
    expect(resolveImportPlayer(squad, { name: "Mainoo", age: 21, position: "CM" })).toEqual({ status: "match", index: 2 });
    expect(resolveImportPlayer(squad, { name: "Mainoo", age: 22 })).toEqual({ status: "match", index: 2 });
    expect(resolveImportPlayer(squad, { name: "Mainoo", position: "CM" })).toEqual({ status: "match", index: 2 });
    // Retrained to another outfield position: the age still confirms him.
    expect(resolveImportPlayer(squad, { name: "Mainoo", age: 21, position: "CDM" })).toEqual({ status: "match", index: 2 });
  });
  test("asks when the evidence conflicts or is missing", () => {
    expect(resolveImportPlayer(squad, { name: "Mainoo", age: 27, position: "CM" }).status).toBe("choose");
    expect(resolveImportPlayer(squad, { name: "Mainoo", age: 21, position: "GK" }).status).toBe("choose");
    expect(resolveImportPlayer(squad, { name: "Lammens", age: 24, position: "ST" }).status).toBe("choose");
    expect(resolveImportPlayer(squad, { name: "Mainoo" })).toEqual({ status: "choose", indexes: [2], reason: "Only the surname is known." });
    expect(resolveImportPlayer(squad, { name: "Mainoo", position: "CB" }).status).toBe("choose");
  });
  test("a stored bare surname is treated the same way round", () => {
    const stored = [{ id: "g", name: "Garner", age: 25, position: "CM" }];
    expect(resolveImportPlayer(stored, { name: "James Garner", age: 25 })).toEqual({ status: "match", index: 0 });
    expect(resolveImportPlayer(stored, { name: "James Garner", age: 31 }).status).toBe("choose");
    expect(resolveImportPlayer(stored, { name: "Garner", age: 26, position: "CDM" })).toEqual({ status: "match", index: 0 });
  });
  test("an unknown surname is a new player", () => {
    expect(resolveImportPlayer(squad, { name: "Yoro", age: 20, position: "CB" })).toEqual({ status: "new" });
  });
});

describe("stored ages move forward with the seasons", () => {
  const seasons = [{ id: "s1", sort_order: 0 }, { id: "s2", sort_order: 1 }, { id: "s3", sort_order: 2 }];
  const players = [{ id: "mainoo", name: "Kobbie Mainoo", primary_position: "CM" }];
  const snapshots = [{ player_id: "mainoo", season_id: "s1", age: 21, position: "CM" }];
  test("a season-3 import is compared with the age he should have by then", () => {
    const now = squadForImport(players, snapshots, seasons, "s3");
    expect(now[0].age).toBe(23);
    expect(resolveImportPlayer(now, { name: "Mainoo", age: 23, position: "CDM" })).toEqual({ status: "match", index: 0 });
    expect(resolveImportPlayer(now, { name: "Mainoo", age: 21, position: "CDM" }).status).toBe("choose");
    expect(squadForImport(players, snapshots, seasons, "s1")[0].age).toBe(21);
  });
});
