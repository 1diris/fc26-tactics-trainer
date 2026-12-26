import { describe, expect, test } from "bun:test";
import { normalizePosition } from "./football";
import {
  contractEndYear,
  mergeStats,
  missingOvrMessage,
  normalizeContract,
  normalizeSquadRole,
  suggestTarget,
  unreadPhotosMessage,
} from "./import-photos";
import { mergeImportRows } from "./player-matching";
import { suggestLineup } from "./lineup";
import { analyseSquadNeeds } from "./squad-needs";
import { availableRows, isContractExpiring } from "./squad";
import { FORMATIONS } from "./formations";

describe("Danish squad screens", () => {
  test("every Danish position name maps to the app's position", () => {
    const expected = {
      MV: "GK", VB: "LB", HB: "RB", CB: "CB", CDM: "CDM", CM: "CM",
      VM: "LM", HM: "RM", COM: "CAM", VW: "LW", HW: "RW", ANG: "ST",
    };
    for (const [danish, english] of Object.entries(expected)) expect(normalizePosition(danish)).toBe(english);
  });

  test("contract lengths are read as shown", () => {
    expect(normalizeContract("3å 9m")).toBe("3y 9m");
    expect(normalizeContract("9m")).toBe("9m");
    expect(normalizeContract("1 år 9 mdr")).toBe("1y 9m");
    expect(normalizeContract("2y 9m")).toBe("2y 9m");
    expect(normalizeContract("2029")).toBe("2029");
    expect(normalizeContract("")).toBeNull();
  });

  test("a 9-month contract runs out this season, 1y 9m does not", () => {
    expect(contractEndYear("9m", 2026)).toBe(2027);
    expect(contractEndYear("1y 9m", 2026)).toBe(2028);
    expect(contractEndYear("2029", 2026)).toBe(2029);
    const row = (contract) => ({ current: { contract_until: contract } });
    expect(isContractExpiring(row("9m"), 2026)).toBe(true);
    expect(isContractExpiring(row("1y 9m"), 2026)).toBe(false);
  });

  test("squad roles are stored in the game's English wording", () => {
    expect(normalizeSquadRole("Nøglespiller")).toBe("Crucial");
    expect(normalizeSquadRole("Vigtig spiller")).toBe("Important");
    expect(normalizeSquadRole("Lovende")).toBe("Prospect");
    expect(normalizeSquadRole("Reserve")).toBe("Sporadic");
  });
});

describe("photo warnings", () => {
  test("a failed photo is announced with the count", () => {
    expect(unreadPhotosMessage(1, 10)).toBe("1 of 10 photos could not be read");
    expect(unreadPhotosMessage(2, 10)).toBe("2 of 10 photos could not be read");
    expect(unreadPhotosMessage(0, 10)).toBeNull();
  });

  test("players without OVR ask for the Status photo", () => {
    expect(missingOvrMessage(2)).toBe("2 players have no OVR. Add the Status photo.");
    expect(missingOvrMessage(1)).toBe("1 player has no OVR. Add the Status photo.");
    expect(missingOvrMessage(0)).toBeNull();
  });

  test("a 16-year-old in the first-team list goes to the squad, an academy talent does not", () => {
    expect(suggestTarget({ age: 16, is_youth: false })).toBe("squad");
    expect(suggestTarget({ is_youth: true })).toBe("youth");
    expect(suggestTarget({ potential_min: 80, potential_max: 94 })).toBe("youth");
  });
});

describe("Status and Finance photos of one player", () => {
  const status = { name: "D. León", position: "LB", overall: 65, age: 20, market_value: null, wage: null, contract_until: null, shots: ["status"], stats: { on_loan: true, squad_role: "Sporadic" } };
  const finance = { name: "D. León", position: "LB", overall: null, age: 20, market_value: 4100000, wage: 14000, contract_until: "2y 9m", shots: ["finance"], stats: { on_loan: false } };

  test("are merged into one player with every field", () => {
    for (const order of [[status, finance], [finance, status]]) {
      const rows = mergeImportRows([], order);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ overall: 65, market_value: 4100000, wage: 14000, contract_until: "2y 9m" });
      expect(rows[0].stats).toMatchObject({ on_loan: true, squad_role: "Sporadic" });
    }
  });

  test("the loan mark from either photo is kept", () => {
    expect(mergeStats({ on_loan: true }, { on_loan: false }).on_loan).toBe(true);
    expect(mergeStats({ on_loan: false }, { on_loan: false }).on_loan).toBe(false);
  });
});

describe("players on loan", () => {
  const make = (id, position, overall, onLoan = false) => ({
    player: { id, name: id, primary_position: position },
    position,
    current: { overall, potential: overall, age: 25, contract_until: "2030" },
    onLoan,
  });

  test("are never picked by Suggest lineup, even when they are the best", () => {
    const formation = FORMATIONS.find((entry) => entry.name === "4-3-3") ?? FORMATIONS[0];
    const squad = [
      make("keeper", "GK", 80), make("loanKeeper", "GK", 90, true),
      ...["RB", "CB", "CB2", "LB", "CM", "CM2", "CM3", "RW", "LW", "ST"].map((id) => make(id, id.replace(/\d/, ""), 78)),
      make("loanStriker", "ST", 95, true),
    ];
    const picked = Object.values(suggestLineup(formation, squad).lineup);
    expect(picked).toContain("keeper");
    expect(picked).not.toContain("loanKeeper");
    expect(picked).not.toContain("loanStriker");
  });

  test("give no cover in squad needs", () => {
    const squad = [make("a", "LB", 80), make("b", "LB", 79, true)];
    const lb = analyseSquadNeeds(squad, 2026).find((need) => need.position === "LB");
    const all = analyseSquadNeeds(squad.map((row) => ({ ...row, onLoan: false })), 2026).find((need) => need.position === "LB");
    expect(availableRows(squad)).toHaveLength(1);
    expect(lb.naturalCount).toBe(1);
    expect(all.naturalCount).toBe(2);
  });
});

describe("editing a player by hand", () => {
  test("does not send stats, so the saved loan mark is left alone", async () => {
    const source = await Bun.file(new URL("./career.functions.ts", import.meta.url)).text();
    expect(source).not.toContain("stats: (values.stats ?? {})");
    expect(source).toContain("...(values.stats ? { stats: values.stats as NonNullable<Json> } : {})");
  });
});
