import { describe, expect, it } from "bun:test";
import {
  leagueLabel,
  matchStartingClub,
  searchClubs,
  squadMayBeIncomplete,
  startingContract,
  startingSquadRows,
  suggestSaveName,
} from "./starting-squad";
import { resolveDrafts } from "./player-matching";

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

describe("leagues by country", () => {
  it("names a league with its country", () => {
    expect(leagueLabel("Bundesliga", "Austria")).toBe("Bundesliga · Austria");
    expect(leagueLabel("Bundesliga", null)).toBe("Bundesliga");
  });
});

describe("incomplete squads", () => {
  it("warns below 18 players or below 2 goalkeepers", () => {
    expect(squadMayBeIncomplete({ players: 17, goalkeepers: 3 })).toBe(true);
    expect(squadMayBeIncomplete({ players: 25, goalkeepers: 1 })).toBe(true);
    expect(squadMayBeIncomplete({ players: 18, goalkeepers: 2 })).toBe(false);
  });

  it("does not warn for a club with no squad at all", () => {
    expect(squadMayBeIncomplete({ players: 0, goalkeepers: 0 })).toBe(false);
  });
});

describe("starting squad for an existing career", () => {
  const club = (name, league, country, players = 25) => ({ club: name, league, country, players, goalkeepers: 3 });
  const clubs = [
    club("Real Betis Balompié", "La Liga", "Spain"),
    club("Manchester United", "Premier League", "England"),
    club("Racing Club", "Liga Profesional de Fútbol", "Argentina"),
    club("Racing Club", "Primera División", "Uruguay"),
  ];

  it("finds the club by its exact name or by another spelling of it", () => {
    expect(matchStartingClub(clubs, "manchester united", "PL")?.club).toBe("Manchester United");
    expect(matchStartingClub(clubs, "Real Betis", "La liga")?.club).toBe("Real Betis Balompié");
  });

  it("never guesses between two clubs with the same name", () => {
    expect(matchStartingClub(clubs, "Racing Club", null)).toBe(null);
    expect(matchStartingClub(clubs, "Racing Club", "Primera División")?.country).toBe("Uruguay");
  });

  it("offers nothing for a club that is not in the database", () => {
    expect(matchStartingClub(clubs, "teste", null)).toBe(null);
    expect(matchStartingClub(clubs, "", null)).toBe(null);
  });
});

describe("photos imported after a starting squad", () => {
  // Names as the starting squad saves them; rows as the game's squad screens show them.
  const squad = [
    { id: "mbeumo", name: "B. Mbeumo", age: 25, position: "RW" },
    { id: "ugarte", name: "M. Ugarte", age: 24, position: "CDM" },
    { id: "bruno", name: "Bruno Fernandes", age: 30, position: "CAM" },
    { id: "obi", name: "C. Obi", age: 17, position: "ST" },
    { id: "leon", name: "D. León", age: 18, position: "LB" },
  ];

  it("update the same players instead of adding duplicates", () => {
    const result = resolveDrafts(squad, [
      { name: "B. Mbeumo", age: 26, position: "RM" },
      { name: "Ugarte", age: 25, position: "CDM" },
      { name: "Bruno Fernandes", age: 31, position: "CM" },
      { name: "Obi", age: 18, position: "ST" },
      { name: "León", age: 19, position: "LB" },
    ]);
    expect(result.map((entry) => entry.playerId)).toEqual(["mbeumo", "ugarte", "bruno", "obi", "leon"]);
    expect(result.every((entry) => entry.status === "match")).toBe(true);
  });

  it("add only players who are not in the starting squad", () => {
    const result = resolveDrafts(squad, [{ name: "M. Rashford", age: 27, position: "LW" }, { name: "M. Ugarte" }]);
    expect(result.map((entry) => entry.status)).toEqual(["new", "match"]);
  });
});
