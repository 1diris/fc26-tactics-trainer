import { describe, expect, it } from "bun:test";
import { searchClubs, startingContract, startingSquadRows, suggestSaveName } from "./starting-squad";

const player = (id, extra = {}) => ({
  id,
  short_name: `Player ${id}`,
  positions: ["CM", "CDM"],
  overall: 80,
  potential: 84,
  age: 24,
  value_eur: 30000000,
  wage_eur: 43000,
  contract_until: 2029,
  preferred_foot: "Left",
  nationality_name: "Spain",
  ...extra,
});

describe("starting squad", () => {
  it("loads every club player once, with the values from the database", () => {
    const rows = startingSquadRows([player("a"), player("b", { positions: ["GK"] }), player("a")], 2025);
    expect(rows.length).toBe(2);
    expect(rows[0]).toEqual({
      fc_player_id: "a",
      name: "Player a",
      position: "CM",
      overall: 80,
      potential: 84,
      age: 24,
      market_value: 30000000,
      wage: 43000,
      contract_until: "3y 9m",
      preferred_foot: "Left",
      nationality: "Spain",
    });
    expect(rows[1].position).toBe("GK");
  });

  it("writes contracts as the game shows them at season start", () => {
    expect(startingContract(2026, 2025)).toBe("9m");
    expect(startingContract(2027, 2025)).toBe("1y 9m");
    expect(startingContract(2025, 2025)).toBe(null);
    expect(startingContract(null, 2025)).toBe(null);
  });
});

describe("save names", () => {
  const mine = [
    { name: "Realistisk", club: "Real Betis" },
    { name: "Manchester United", club: "Manchester United" },
  ];

  it("uses the short club name for a first career with a club", () => {
    expect(suggestSaveName("Real Sociedad", mine)).toBe("Real Sociedad");
    expect(suggestSaveName("Real Betis Balompié", [])).toBe("Betis");
  });

  it("numbers a second career with the same club, also under another spelling", () => {
    expect(suggestSaveName("Real Betis Balompié", mine)).toBe("Betis 2");
  });

  it("never offers a name already in use", () => {
    expect(suggestSaveName("Real Betis Balompié", [...mine, { name: "betis 2", club: "Arsenal" }])).toBe("Betis 3");
  });
});

describe("club search", () => {
  const clubs = [
    { club: "Real Betis Balompié", league: "La Liga", players: 32 },
    { club: "Manchester United", league: "Premier League", players: 30 },
    { club: "Manchester City", league: "Premier League", players: 29 },
  ];

  it("finds a club by short name, without accents", () => {
    expect(searchClubs(clubs, "betis").map((c) => c.club)).toEqual(["Real Betis Balompié"]);
    expect(searchClubs(clubs, "Man United")[0].club).toBe("Manchester United");
    expect(searchClubs(clubs, "balompie").length).toBe(1);
    expect(searchClubs(clubs, "").length).toBe(0);
  });
});
