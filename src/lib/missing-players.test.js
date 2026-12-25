import { describe, expect, it } from "bun:test";
import { missingFromImport } from "./missing-players";
import { resolveDrafts } from "./player-matching";

describe("missingFromImport", () => {
  const squad = [
    { id: "1", name: "Lukas Brenner" },
    { id: "2", name: "Mateo Ferreira" },
    { id: "3", name: "Jonas Ekdahl" },
  ];
  const missing = (drafts) => missingFromImport(squad, resolveDrafts(squad, drafts)).map((p) => p.name);
  it("lists players not in the upload", () =>
    expect(missing([{ name: "Lukas Brenner" }, { name: "Jonas Ekdahl" }])).toEqual(["Mateo Ferreira"]));
  it("lists nobody when all are uploaded", () => expect(missing(squad)).toEqual([]));
  it("does not list a player who is still a choice for an undecided row", () =>
    expect(missing([{ name: "Lukas Brenner" }, { name: "Ferreira" }, { name: "J. Ekdahl" }])).toEqual([]));
});
