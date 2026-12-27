import { describe, expect, test } from "bun:test";
import { foldText } from "./fold-text";
import { searchClubs } from "./starting-squad";

describe("search with and without special characters", () => {
  test("accented and plain spellings fold to the same text", () => {
    expect(foldText("Lech Poznań")).toBe("lech poznan");
    expect(foldText("Wisła Płock")).toBe("wisla plock");
    expect(foldText("Blau-Weiß Linz")).toBe("blau-weiss linz");
    expect(foldText("Beşiktaş JK")).toBe("besiktas jk");
    expect(foldText("Oțelul Galați")).toBe("otelul galati");
    expect(foldText("R. Højlund")).toBe("r. hojlund");
    expect(foldText("İstanbul Başakşehir")).toBe("istanbul basaksehir");
  });

  test("club search finds a club typed with or without its special characters", () => {
    const clubs = [
      { club: "Lech Poznań", league: "Ekstraklasa", country: "Poland", players: 29, goalkeepers: 3 },
      { club: "Wisła Płock", league: "Ekstraklasa", country: "Poland", players: 27, goalkeepers: 3 },
    ];
    expect(searchClubs(clubs, "Poznan")[0]?.club).toBe("Lech Poznań");
    expect(searchClubs(clubs, "Poznań")[0]?.club).toBe("Lech Poznań");
    expect(searchClubs(clubs, "wisla plock")[0]?.club).toBe("Wisła Płock");
    expect(searchClubs(clubs, "Wisła")[0]?.club).toBe("Wisła Płock");
  });
});
