import { describe, expect, test } from "bun:test";
import { decideMatch, nameFit, resolveSharedMatches, reviewFlags } from "./fc-auto-match";
import { findMatchingPlayerIndex } from "./player-matching";

const isaac = { id: "fc-isaac", short_name: "I. Fletcher", long_name: "Isaac Andrew Fletcher", age: 23, positions: ["CM", "CAM"], overall: 62 };
const jackDb = { id: "fc-jack", short_name: "J. Fletcher", long_name: "Jack Fletcher", age: 18, positions: ["CM"], overall: 60 };
const amad = { id: "fc-amad", short_name: "Amad", long_name: "Amad Diallo Traoré", age: 22, positions: ["CAM", "RW", "RM"], overall: 79 };
const sesko = { id: "fc-sesko", short_name: "B. Šeško", long_name: "Benjamin Šeško", age: 22, positions: ["ST"], overall: 81 };
const rodri = { id: "fc-rodri", short_name: "Rodri", long_name: "Rodrigo Hernández Cascante", age: 29, positions: ["CDM", "CM"], overall: 90 };
const cash = { id: "fc-cash", short_name: "M. Cash", long_name: "Matthew Stuart Cash", age: 27, positions: ["RB"], overall: 79 };

describe("shared surnames", () => {
  test("a surname alone is not a name match", () => {
    expect(nameFit("Jack Fletcher", isaac)).toBeNull();
    expect(nameFit("Tyler Fletcher", isaac)).toBeNull();
    expect(nameFit("Fletcher", isaac)).toBe("surname");
    expect(decideMatch({ name: "Fletcher", age: 23, position: "CM", overall: 62 }, [isaac]).status).toBe("review");
    expect(nameFit("Isaac Fletcher", isaac)).toBe("full");
    expect(nameFit("I. Fletcher", isaac)).toBe("full");
    expect(nameFit("I. Fletcher", { short_name: "Isaac Fletcher" })).toBe("initial");
    expect(nameFit("Jack Fletcher", { short_name: "J. Fletcher", long_name: "Jonas Fletcher" })).toBeNull();
  });
  test("Jack and Tyler Fletcher are not matched to I. Fletcher", () => {
    for (const name of ["Jack Fletcher", "Tyler Fletcher"]) {
      expect(decideMatch({ name, age: 18, position: "CM", overall: 60 }, [isaac])).toEqual({ status: "none" });
    }
  });
  test("the right Fletcher is picked when the first name fits", () => {
    expect(decideMatch({ name: "Jack Fletcher", age: 18, position: "CM", overall: 61 }, [isaac, jackDb])).toEqual({ status: "matched", id: "fc-jack" });
  });
  test("a database player already used in the squad is never given out again", () => {
    const decision = decideMatch({ name: "J. Fletcher", age: 18, position: "CM" }, [jackDb], new Set(["fc-jack"]));
    expect(decision.status).toBe("review");
  });
  test("two players that fit the same database player both go to review", () => {
    const resolved = resolveSharedMatches(new Map([["a", { status: "matched", id: "fc-jack" }], ["b", { status: "matched", id: "fc-jack" }], ["c", { status: "matched", id: "fc-amad" }]]));
    expect(resolved.get("a")?.status).toBe("review");
    expect(resolved.get("b")?.status).toBe("review");
    expect(resolved.get("c")).toEqual({ status: "matched", id: "fc-amad" });
  });
  test("imports keep J. Fletcher and Tyler Fletcher apart, and merge T. Fletcher", () => {
    expect(findMatchingPlayerIndex([{ name: "Tyler Fletcher" }], { name: "J. Fletcher" })).toBe(-1);
    expect(findMatchingPlayerIndex([{ name: "T. Fletcher" }], { name: "J. Fletcher" })).toBe(-1);
    expect(findMatchingPlayerIndex([{ name: "Tyler Fletcher" }], { name: "T. Fletcher" })).toBe(0);
  });
});

describe("single-name players", () => {
  test("Amad matches the database player known as Amad", () => {
    expect(decideMatch({ name: "Amad", age: 23, position: "RW", overall: 80 }, [amad])).toEqual({ status: "matched", id: "fc-amad" });
    expect(decideMatch({ name: "Amad Diallo", age: 23, position: "RW" }, [amad])).toEqual({ status: "matched", id: "fc-amad" });
  });
  test("a single name that is only someone's surname is never matched", () => {
    expect(decideMatch({ name: "Diallo", age: 23, position: "RW" }, [amad]).status).toBe("review");
  });
});

describe("accented names", () => {
  test("Šeško matches with or without accents", () => {
    for (const name of ["Benjamin Šeško", "Benjamin Sesko", "B. Sesko"]) {
      expect(decideMatch({ name, age: 22, position: "ST", overall: 82 }, [sesko])).toEqual({ status: "matched", id: "fc-sesko" });
    }
  });
  test("the accent does not turn a surname into a match", () => {
    expect(decideMatch({ name: "Šeško", age: 22, position: "ST" }, [sesko]).status).toBe("review");
    expect(decideMatch({ name: "Luka Šeško", age: 22, position: "ST" }, [sesko])).toEqual({ status: "none" });
  });
});

describe("names in other scripts", () => {
  test("the database's native-script suffix is ignored", () => {
    expect(nameFit("Noussair Mazraoui", { short_name: "N. Mazraoui", long_name: "Noussair MazraouiÙ†ØµÙŠØ± Ù…Ø²Ø±Ø§ÙˆÙŠ" })).toBe("full");
    expect(nameFit("Andriy Lunin", { short_name: "A. Lunin", long_name: "Andriy LuninЛунін Андрій Олексійович" })).toBe("full");
    expect(nameFit("Daichi Kamada", { short_name: "D. Kamada", long_name: "Daichi KamadaéŽŒç”° å¤§åœ°" })).toBe("full");
    expect(nameFit("Álvaro Vallés", { short_name: "Álvaro Valles", long_name: "Álvaro Vallés Rosa" })).toBe("full");
  });
});

describe("nicknames", () => {
  test("a nickname needs both age and position to agree", () => {
    expect(nameFit("Matty Cash", cash)).toBe("nickname");
    expect(decideMatch({ name: "Matty Cash", age: 28, position: "RB" }, [cash])).toEqual({ status: "matched", id: "fc-cash" });
    expect(decideMatch({ name: "Matty Cash", age: 28, position: "ST" }, [cash]).status).toBe("review");
    expect(decideMatch({ name: "Matty Cash", age: null, position: "RB" }, [cash]).status).toBe("review");
  });
  test("known-as names match their database entry", () => {
    expect(decideMatch({ name: "Rodri", age: 29, position: "CDM" }, [rodri])).toEqual({ status: "matched", id: "fc-rodri" });
    expect(decideMatch({ name: "Rodrigo", age: 29, position: "CDM" }, [rodri])).toEqual({ status: "matched", id: "fc-rodri" });
  });
});

describe("supporting checks", () => {
  test("a fitting name with the wrong age or a keeper clash goes to review", () => {
    expect(decideMatch({ name: "Isaac Fletcher", age: 17, position: "CM" }, [isaac]).status).toBe("review");
    expect(decideMatch({ name: "Isaac Fletcher", age: 23, position: "GK" }, [isaac]).status).toBe("review");
    expect(decideMatch({ name: "Isaac Fletcher", age: null, position: null }, [isaac]).status).toBe("review");
  });
  test("two equally good candidates go to review", () => {
    const twin = { ...jackDb, id: "fc-jack-2", long_name: "James Fletcher" };
    expect(decideMatch({ name: "J. Fletcher", age: 18, position: "CM", overall: 60 }, [jackDb, twin]).status).toBe("review");
  });
});

describe("existing matches", () => {
  const linked = (id, name, source, match, age = 18) => ({ id, name, age, position: "CM", source, match });
  test("duplicates and mismatches are flagged, manual matches are kept", () => {
    const flags = reviewFlags([
      linked("jack", "Jack Fletcher", "auto", isaac),
      linked("tyler", "Tyler Fletcher", "auto", isaac),
      linked("wrong", "Daniel Pérez", "auto", { id: "fc-perez", short_name: "M. Perez", long_name: "Miguel Perez", age: 18, positions: ["CM"] }),
      linked("manual", "Completely Different", "manual", cash, 27),
      linked("fine", "Jack Fletcher", "auto", jackDb),
      linked("unsure", "Sam Unknown", "review", null),
      linked("plain", "Regen Kid", null, null),
    ]);
    expect([...flags.keys()].sort()).toEqual(["jack", "tyler", "unsure", "wrong"]);
    expect(flags.get("jack")).toContain("Tyler Fletcher");
  });
  test("a manual match wins a shared database player", () => {
    const flags = reviewFlags([linked("a", "Jack Fletcher", "manual", jackDb), linked("b", "J. Fletcher", "auto", jackDb)]);
    expect([...flags.keys()]).toEqual(["b"]);
  });
});

describe("signing a player", () => {
  const reuses = (rowName) => ["full", "initial", "known-as"].includes(nameFit(rowName, isaac));
  test("only a squad player with a fitting first name is treated as the signing", () => {
    expect(reuses("Jack Fletcher")).toBe(false);
    expect(reuses("Fletcher")).toBe(false);
    expect(reuses("I. Fletcher")).toBe(true);
    expect(reuses("Isaac Fletcher")).toBe(true);
  });
});
